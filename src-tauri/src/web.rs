//! The only places Applitari goes on the web by itself: four job boards' public lists, one public
//! list of remote jobs, Sweden's public employment service, the US government's list for a person who
//! asked it for a key, and a look at whether a link opens. No website is read through an account.

use reqwest::header::{HeaderMap, HeaderName, HeaderValue, LOCATION, USER_AGENT};
use serde::{Deserialize, Serialize};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::time::{Duration, Instant};
use url::{Host, Url};

const MOST_BYTES: usize = 30_000_000;
const MOST_REDIRECTS: usize = 5;
const LONGEST_WAIT: Duration = Duration::from_secs(30);
const LEADS_INSIDE: &str = "That link leads into a private network.";

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Board {
    Greenhouse,
    Lever,
    Ashby,
    Smartrecruiters,
}

/// A public list any company can put a job on.
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum List {
    Himalayas,
    Usajobs,
    Platsbanken,
}

/// What USAJOBS lets a question in with. It has no Debug, so it can't end up in a message.
#[derive(Deserialize)]
pub struct Access {
    email: String,
    key: String,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ListQuestion {
    /// Jobs for these words, open to people in this country, or in any when it is empty.
    Search {
        words: String,
        country: String,
        /// Remote jobs alone, or only the others.
        remote: Option<bool>,
        access: Option<Access>,
    },
    /// Whether one job is still open, by the names in its address.
    Job { company: String, job: String },
}

/// What a list said. The body is only there when it answered.
#[derive(Debug, Serialize)]
pub struct ListAnswer {
    status: u16,
    body: String,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Looked {
    opens: bool,
    title: String,
}

/// For the lists this app names itself. Their hosts are fixed here, so it may go through the person's
/// own proxy, which looks the name up again. A redirect is followed only to where `may_follow` says.
fn client(
    may_follow: impl Fn(&Url) -> bool + Send + Sync + 'static,
) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("Applitari")
        .timeout(LONGEST_WAIT)
        .redirect(reqwest::redirect::Policy::custom(move |attempt| {
            if attempt.previous().len() > MOST_REDIRECTS || !may_follow(attempt.url()) {
                attempt.stop()
            } else {
                attempt.follow()
            }
        }))
        .build()
        .map_err(|e| e.to_string())
}

fn is_on(host: &str, url: &Url) -> bool {
    safe(url.as_str()).is_ok() && url.host_str() == Some(host)
}

impl Board {
    fn host(self) -> &'static str {
        match self {
            Board::Greenhouse => "boards-api.greenhouse.io",
            Board::Lever => "api.lever.co",
            Board::Ashby => "api.ashbyhq.com",
            Board::Smartrecruiters => "api.smartrecruiters.com",
        }
    }
}

/// A company's name or a job's number on a board: one step of an address that leads nowhere else.
fn is_plain(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 80
        && name != "."
        && name != ".."
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
}

/// `from` counts the jobs to pass over on a board that lists them in pages. The others give them all.
fn board_url(board: Board, token: &str, from: u32) -> Result<Url, String> {
    if !is_plain(token) {
        return Err("That isn't a job board's name.".into());
    }
    let host = board.host();
    let address = match board {
        Board::Greenhouse => format!("https://{host}/v1/boards/{token}/jobs?content=true"),
        Board::Lever => format!("https://{host}/v0/postings/{token}?mode=json"),
        Board::Ashby => {
            format!("https://{host}/posting-api/job-board/{token}?includeCompensation=true")
        }
        Board::Smartrecruiters => {
            format!("https://{host}/v1/companies/{token}/postings?limit=100&offset={from}")
        }
    };
    Url::parse(&address).map_err(|e| e.to_string())
}

/// One job, on a board whose list leaves out what the jobs say.
fn board_job_url(board: Board, token: &str, job: &str) -> Result<Url, String> {
    if !matches!(board, Board::Smartrecruiters) || !is_plain(token) || !is_plain(job) {
        return Err("That isn't a job on a board.".into());
    }
    let host = board.host();
    Url::parse(&format!(
        "https://{host}/v1/companies/{token}/postings/{job}"
    ))
    .map_err(|e| e.to_string())
}

/// Reads a reply piece by piece, so a huge one can't fill the memory.
async fn read(mut reply: reqwest::Response, most: usize) -> Result<Vec<u8>, String> {
    let mut body = Vec::new();
    while let Some(piece) = reply
        .chunk()
        .await
        .map_err(|_| "The connection dropped. Try again.")?
    {
        if body.len() + piece.len() > most {
            return Err("That page is too big to read.".into());
        }
        body.extend_from_slice(&piece);
    }
    Ok(body)
}

pub async fn board(board: Board, token: &str, from: u32) -> Result<String, String> {
    let reply = client(move |url| is_on(board.host(), url))?
        .get(board_url(board, token, from)?)
        .send()
        .await
        .map_err(|_| "Couldn't reach the job board. Check your connection.")?;
    match reply.status().as_u16() {
        200 => String::from_utf8(read(reply, MOST_BYTES).await?)
            .map_err(|_| "The job board sent something unreadable.".into()),
        404 => Err("There is no job board by that name.".into()),
        other => Err(format!(
            "The job board answered with an error ({other}). It may work later."
        )),
    }
}

/// What a board says about one job. Any answer comes back, so the caller can tell one that is gone.
pub async fn board_job(board: Board, token: &str, job: &str) -> Result<ListAnswer, String> {
    let reply = client(move |url| is_on(board.host(), url))?
        .get(board_job_url(board, token, job)?)
        .send()
        .await
        .map_err(|_| "Couldn't reach the job board. Check your connection.")?;
    let status = reply.status().as_u16();
    let body = if status == 200 {
        String::from_utf8(read(reply, 5_000_000).await?)
            .map_err(|_| "The job board sent something unreadable.")?
    } else {
        String::new()
    };
    Ok(ListAnswer { status, body })
}

impl List {
    fn name(self) -> &'static str {
        match self {
            List::Himalayas => "Himalayas",
            List::Usajobs => "USAJOBS",
            List::Platsbanken => "Platsbanken",
        }
    }

    fn host(self) -> &'static str {
        match self {
            List::Himalayas => "himalayas.app",
            List::Usajobs => "data.usajobs.gov",
            List::Platsbanken => "jobsearch.api.jobtechdev.se",
        }
    }

    /// Himalayas answers with twenty jobs at most, and the others with a hundred long ones.
    fn most_bytes(self) -> usize {
        match self {
            List::Himalayas => 5_000_000,
            List::Usajobs | List::Platsbanken => MOST_BYTES,
        }
    }
}

/// The names in a job's address, each as one step of a path whatever it holds.
fn is_one_step(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 200
        && name != "."
        && name != ".."
        && !name.contains(['/', '\\', '%'])
        && !name.chars().any(char::is_control)
}

fn list_url(list: List, question: &ListQuestion) -> Result<Url, String> {
    let mut url = Url::parse(&format!("https://{}", list.host())).map_err(|e| e.to_string())?;
    match question {
        ListQuestion::Search {
            words,
            country,
            remote,
            ..
        } => {
            let words = words.trim();
            if words.is_empty() || words.chars().count() > 100 {
                return Err("Search for a job title of up to 100 characters.".into());
            }
            match list {
                List::Himalayas => {
                    let code =
                        country.len() == 2 && country.chars().all(|c| c.is_ascii_uppercase());
                    if !country.is_empty() && !code {
                        return Err("That isn't a country's code.".into());
                    }
                    url.set_path("/jobs/api/search");
                    let mut query = url.query_pairs_mut();
                    query.append_pair("q", words).append_pair("sort", "recent");
                    if code {
                        query.append_pair("country", country);
                    }
                }
                List::Usajobs => {
                    url.set_path("/api/Search");
                    let mut query = url.query_pairs_mut();
                    query
                        .append_pair("PositionTitle", words)
                        .append_pair("WhoMayApply", "Public")
                        .append_pair("Fields", "Full")
                        .append_pair("ResultsPerPage", "100")
                        .append_pair("SortField", "opendate")
                        .append_pair("SortDirection", "desc");
                    if let Some(remote) = remote {
                        query
                            .append_pair("RemoteIndicator", if *remote { "True" } else { "False" });
                    }
                }
                // It takes places among the words, and needs no key since version 1.25.
                List::Platsbanken => {
                    url.set_path("/search");
                    let mut query = url.query_pairs_mut();
                    query.append_pair("q", words).append_pair("limit", "100");
                    if *remote == Some(true) {
                        query.append_pair("remote", "true");
                    }
                }
            }
        }
        ListQuestion::Job { job, .. } if matches!(list, List::Platsbanken) => {
            if job.is_empty() || job.len() > 30 || !job.chars().all(|c| c.is_ascii_digit()) {
                return Err("That isn't a job on Platsbanken.".into());
            }
            url.set_path(&format!("/ad/{job}"));
        }
        ListQuestion::Job { company, job } => {
            if !matches!(list, List::Himalayas) || !is_one_step(company) || !is_one_step(job) {
                return Err(format!("That isn't a job on {}.", list.name()));
            }
            url.path_segments_mut()
                .map_err(|()| "That isn't a job on Himalayas.")?
                .extend(["jobs", "api", "companies", company, "jobs", job]);
        }
    }
    Ok(url)
}

/// USAJOBS knows a person by their key, and by the email they asked for it with as the program's name.
fn list_headers(list: List, question: &ListQuestion) -> Result<HeaderMap, String> {
    let mut headers = HeaderMap::new();
    if let List::Usajobs = list {
        let ListQuestion::Search {
            access: Some(Access { email, key }),
            ..
        } = question
        else {
            return Err("USAJOBS needs your key. Add it in Settings.".into());
        };
        let secret = |text: &str| {
            let mut value = HeaderValue::from_str(text)
                .map_err(|_| "That email or key can't be sent. Check them in Settings.")?;
            value.set_sensitive(true);
            Ok::<_, String>(value)
        };
        headers.insert(USER_AGENT, secret(email)?);
        headers.insert(HeaderName::from_static("authorization-key"), secret(key)?);
    }
    Ok(headers)
}

/// Asks a public list one thing. Any answer from it comes back, so the caller can stop when told to.
pub async fn list(list: List, question: &ListQuestion) -> Result<ListAnswer, String> {
    let name = list.name();
    // A list may send a question on only to itself, so a key goes nowhere else.
    let reply = client(move |url| is_on(list.host(), url))?
        .get(list_url(list, question)?)
        .headers(list_headers(list, question)?)
        .send()
        .await
        .map_err(|_| format!("Couldn't reach {name}. Check your connection."))?;
    let status = reply.status().as_u16();
    let body = if status == 200 {
        String::from_utf8(read(reply, list.most_bytes()).await?)
            .map_err(|_| format!("{name} sent something unreadable."))?
    } else {
        String::new()
    };
    Ok(ListAnswer { status, body })
}

fn is_private(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            let [a, b, ..] = v4.octets();
            v4.is_private()
                || v4.is_loopback()
                || v4.is_link_local()
                || v4.is_unspecified()
                || v4.is_multicast()
                || a == 0
                || (a == 100 && (64..128).contains(&b))
                || v4.octets().starts_with(&[192, 0, 0])
                // Networks that test themselves, and those kept for later.
                || (a == 198 && (18..20).contains(&b))
                || a >= 240
        }
        IpAddr::V6(v6) => {
            v4_inside(v6).is_some_and(|v4| is_private(v4.into()))
                || v6.is_multicast()
                || is_local_v6(v6)
                // NAT64 inside one network, and Teredo.
                || matches!(v6.segments(), [0x64, 0xff9b, 1, ..] | [0x2001, 0, ..])
        }
    }
}

fn is_local_v6(ip: Ipv6Addr) -> bool {
    matches!(ip.segments()[0] & 0xffc0, 0xfe80 | 0xfec0) || ip.segments()[0] & 0xfe00 == 0xfc00
}

/// The IPv4 address an IPv6 one stands for, which a gateway would go on to. On a phone's hotspot
/// every ordinary website can have one of these. `::` and `::1` read as 0.0.0.0 and 0.0.0.1.
fn v4_inside(ip: Ipv6Addr) -> Option<Ipv4Addr> {
    let (high, low) = match ip.segments() {
        // Compatible, mapped, translated and NAT64, in that order, and then 6to4.
        [0, 0, 0, 0, 0, 0 | 0xffff, high, low]
        | [0, 0, 0, 0, 0xffff, 0, high, low]
        | [0x64, 0xff9b, 0, 0, 0, 0, high, low]
        | [0x2002, high, low, ..] => (high, low),
        _ => return None,
    };
    Some(Ipv4Addr::from((u32::from(high) << 16) | u32::from(low)))
}

/// A link can come from a stranger's posting, so it may only lead to a public website.
fn safe(address: &str) -> Result<Url, String> {
    let url = Url::parse(address).map_err(|_| "That isn't a web address.")?;
    let named = matches!(url.host(), Some(Host::Domain(name)) if name.contains('.') && !name.ends_with(".local"));
    let plain = url.username().is_empty()
        && url.password().is_none()
        && matches!(url.port(), None | Some(443));
    if url.scheme() == "https" && named && plain {
        Ok(url)
    } else {
        Err("Use a link that starts with https.".into())
    }
}

fn title_of(page: &str) -> String {
    let lower = page.to_ascii_lowercase();
    let found = lower.find("<title").and_then(|at| {
        let start = at + lower[at..].find('>')? + 1;
        let end = start + lower[start..].find("</title")?;
        page.get(start..end)
    });
    found
        .unwrap_or_default()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(200)
        .collect()
}

/// The addresses a request may be pinned to, unless any of them is inside the person's network.
fn public_only(addresses: Vec<SocketAddr>) -> Result<Vec<SocketAddr>, String> {
    if addresses.iter().any(|a| is_private(a.ip())) {
        Err(LEADS_INSIDE.into())
    } else {
        Ok(addresses)
    }
}

/// Whether an address says by itself that it is inside, with nothing to look up.
fn is_inside(url: &Url) -> bool {
    match url.host() {
        Some(Host::Ipv4(ip)) => is_private(ip.into()),
        Some(Host::Ipv6(ip)) => is_private(ip.into()),
        Some(Host::Domain(name)) => {
            let name = name.trim_end_matches('.');
            !name.contains('.') || name.ends_with(".local") || name.ends_with(".localhost")
        }
        None => false,
    }
}

/// Where a redirect goes on to, or nothing when it isn't a link that may be opened.
fn redirected(from: &Url, to: &str) -> Result<Option<Url>, String> {
    let Ok(next) = from.join(to) else {
        return Ok(None);
    };
    if matches!(next.scheme(), "http" | "https") && is_inside(&next) {
        return Err(LEADS_INSIDE.into());
    }
    Ok(safe(next.as_str()).ok())
}

enum Answer<Page> {
    Moved(String),
    Came(Page),
}

/// Goes where a link leads, one redirect at a time, and asks only addresses it has checked.
/// Nothing comes back when the link doesn't open.
async fn follow<Page, Finding, Asking>(
    mut url: Url,
    find: impl Fn(String) -> Finding,
    ask: impl Fn(Url, Vec<SocketAddr>) -> Asking,
) -> Result<Option<Page>, String>
where
    Finding: Future<Output = Option<Vec<SocketAddr>>>,
    Asking: Future<Output = Option<Answer<Page>>>,
{
    for _ in 0..=MOST_REDIRECTS {
        let host = url.host_str().unwrap_or_default().to_owned();
        let Some(addresses) = find(host).await else {
            return Ok(None);
        };
        match ask(url.clone(), public_only(addresses)?).await {
            Some(Answer::Came(page)) => return Ok(Some(page)),
            Some(Answer::Moved(to)) => match redirected(&url, &to)? {
                Some(next) => url = next,
                None => return Ok(None),
            },
            None => return Ok(None),
        }
    }
    Ok(None)
}

async fn find(host: String) -> Option<Vec<SocketAddr>> {
    let addresses = tokio::net::lookup_host((host, 443)).await.ok()?;
    Some(addresses.collect())
}

/// A client that reaches this host only at these addresses. A proxy would look the name up again,
/// so it uses none.
fn pinned(
    host: &str,
    addresses: &[SocketAddr],
    wait: Duration,
) -> Result<reqwest::Client, reqwest::Error> {
    reqwest::Client::builder()
        .user_agent("Applitari")
        .timeout(wait)
        .redirect(reqwest::redirect::Policy::none())
        .no_proxy()
        .resolve_to_addrs(host, addresses)
        .build()
}

async fn ask(
    url: Url,
    addresses: Vec<SocketAddr>,
    until: Instant,
) -> Option<Answer<reqwest::Response>> {
    let wait = until.saturating_duration_since(Instant::now());
    let client = pinned(url.host_str()?, &addresses, wait).ok()?;
    let reply = client.get(url).send().await.ok()?;
    match reply.status().as_u16() {
        301 | 302 | 303 | 307 | 308 => {
            let to = reply.headers().get(LOCATION)?;
            let to = std::str::from_utf8(to.as_bytes()).ok()?;
            Some(Answer::Moved(to.to_owned()))
        }
        _ if reply.status().is_success() => Some(Answer::Came(reply)),
        _ => None,
    }
}

pub async fn look(address: &str) -> Result<Looked, String> {
    let url = safe(address)?;
    let until = Instant::now() + LONGEST_WAIT;
    let Some(reply) = follow(url, find, |url, addresses| ask(url, addresses, until)).await? else {
        return Ok(Looked {
            opens: false,
            title: String::new(),
        });
    };
    let page = read(reply, 3_000_000).await.unwrap_or_default();
    Ok(Looked {
        opens: true,
        title: title_of(&String::from_utf8_lossy(&page)),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_board_name_cannot_change_the_address() {
        assert!(
            board_url(Board::Lever, "tidewell", 0)
                .unwrap()
                .as_str()
                .starts_with("https://api.lever.co/v0/postings/tidewell")
        );
        for bad in [
            "",
            ".",
            "..",
            "../v1",
            "a/b",
            "a?x=1",
            "a@evil.example",
            "a b",
        ] {
            assert!(board_url(Board::Greenhouse, bad, 0).is_err(), "{bad}");
            assert!(board_job_url(Board::Smartrecruiters, bad, "1").is_err());
            assert!(board_job_url(Board::Smartrecruiters, "tidewell", bad).is_err());
        }
    }

    #[test]
    fn smartrecruiters_is_asked_page_by_page_and_job_by_job() {
        let page = board_url(Board::Smartrecruiters, "TidewellEnergy", 100).unwrap();
        assert_eq!(
            page.as_str(),
            "https://api.smartrecruiters.com/v1/companies/TidewellEnergy/postings?limit=100&offset=100"
        );
        let job = board_job_url(Board::Smartrecruiters, "TidewellEnergy", "744000012345678");
        assert_eq!(
            job.unwrap().as_str(),
            "https://api.smartrecruiters.com/v1/companies/TidewellEnergy/postings/744000012345678"
        );
        assert!(board_job_url(Board::Lever, "tidewell", "1").is_err());
    }

    #[test]
    fn platsbanken_is_asked_as_its_documentation_says() {
        let ask = |words: &str, remote| {
            list_url(List::Platsbanken, &usajobs(words, remote, None)).unwrap()
        };
        assert_eq!(
            ask("sjuksköterska Umeå", None).as_str(),
            "https://jobsearch.api.jobtechdev.se/search?q=sjuksk%C3%B6terska+Ume%C3%A5&limit=100"
        );
        assert!(ask("kock", Some(true)).as_str().ends_with("&remote=true"));
        let job = |job: &str| {
            let company = "annonser".into();
            let job = job.into();
            list_url(List::Platsbanken, &ListQuestion::Job { company, job })
        };
        assert_eq!(
            job("30001234").unwrap().as_str(),
            "https://jobsearch.api.jobtechdev.se/ad/30001234"
        );
        for bad in ["", "..", "1/logo", "1?x=1", "abc"] {
            assert!(job(bad).is_err(), "{bad}");
        }
    }

    fn search(words: &str, country: &str) -> Result<Url, String> {
        let question = ListQuestion::Search {
            words: words.into(),
            country: country.into(),
            remote: None,
            access: None,
        };
        list_url(List::Himalayas, &question)
    }

    fn one_job(company: &str, job: &str) -> Result<Url, String> {
        let question = ListQuestion::Job {
            company: company.into(),
            job: job.into(),
        };
        list_url(List::Himalayas, &question)
    }

    #[test]
    fn a_search_goes_to_the_list_with_its_words_as_words() {
        assert_eq!(
            search(" react engineer ", "US").unwrap().as_str(),
            "https://himalayas.app/jobs/api/search?q=react+engineer&sort=recent&country=US"
        );
        let hostile = search("a&country=BR#x/../?q=b", "").unwrap();
        assert_eq!(hostile.path(), "/jobs/api/search");
        assert_eq!(hostile.host_str(), Some("himalayas.app"));
        let pairs: Vec<_> = hostile.query_pairs().into_owned().collect();
        assert_eq!(pairs[0], ("q".into(), "a&country=BR#x/../?q=b".into()));
        assert_eq!(pairs.len(), 2);
        assert!(search("  ", "").is_err());
        assert!(search(&"a".repeat(101), "").is_err());
        for bad in ["us", "USA", "U&", "United States", "é"] {
            assert!(search("engineer", bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn a_job_is_looked_up_by_its_own_names_only() {
        assert_eq!(
            one_job("example-company", "example job").unwrap().as_str(),
            "https://himalayas.app/jobs/api/companies/example-company/jobs/example%20job"
        );
        assert_eq!(one_job("a?b", "c#d").unwrap().query(), None);
        for bad in ["", ".", "..", "a/b", "a\\b", "%2e%2e", "a\nb"] {
            assert!(one_job(bad, "job").is_err(), "{bad}");
            assert!(one_job("company", bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn a_board_or_list_can_only_redirect_to_itself() {
        let hosts = [
            Board::Greenhouse.host(),
            Board::Lever.host(),
            Board::Ashby.host(),
            Board::Smartrecruiters.host(),
            List::Himalayas.host(),
            List::Usajobs.host(),
            List::Platsbanken.host(),
        ];
        for host in hosts {
            let may = |address: &str| is_on(host, &Url::parse(address).unwrap());
            assert!(may(&format!("https://{host}/jobs?q=a")), "{host}");
            for bad in [
                format!("http://{host}/jobs"),
                format!("https://{host}:8443/jobs"),
                format!("https://me@{host}/jobs"),
                format!("https://{host}.evil.example/jobs"),
                format!("https://www.{host}/jobs"),
                "https://127.0.0.1/jobs".into(),
            ] {
                assert!(!may(&bad), "{bad}");
            }
        }
    }

    fn usajobs(words: &str, remote: Option<bool>, access: Option<(&str, &str)>) -> ListQuestion {
        ListQuestion::Search {
            words: words.into(),
            country: "US".into(),
            remote,
            access: access.map(|(email, key)| Access {
                email: email.into(),
                key: key.into(),
            }),
        }
    }

    #[test]
    fn usajobs_is_asked_as_its_documentation_says() {
        let url = list_url(List::Usajobs, &usajobs("IT & data", Some(false), None)).unwrap();
        assert_eq!(
            url.as_str(),
            "https://data.usajobs.gov/api/Search?PositionTitle=IT+%26+data&WhoMayApply=Public&Fields=Full\
            &ResultsPerPage=100&SortField=opendate&SortDirection=desc&RemoteIndicator=False"
        );
        let job = ListQuestion::Job {
            company: "a".into(),
            job: "b".into(),
        };
        assert!(list_url(List::Usajobs, &job).is_err());
    }

    #[test]
    fn a_key_goes_in_its_header_and_is_never_shown() {
        let question = usajobs("nurse", None, Some(("me@example.com", "the-key")));
        let headers = list_headers(List::Usajobs, &question).unwrap();
        assert_eq!(headers[USER_AGENT], "me@example.com");
        assert_eq!(headers["authorization-key"], "the-key");
        let shown = format!("{headers:?}{}", list_url(List::Usajobs, &question).unwrap());
        assert!(
            !shown.contains("the-key") && !shown.contains("me@"),
            "{shown}"
        );
        assert!(list_headers(List::Himalayas, &question).unwrap().is_empty());
        assert!(list_headers(List::Usajobs, &usajobs("nurse", None, None)).is_err());
        let split = usajobs("nurse", None, Some(("me@example.com", "a\r\nHost: b")));
        assert!(list_headers(List::Usajobs, &split).is_err());
    }

    #[test]
    fn the_screens_can_ask_a_list_two_things() {
        let read = |json: &str| serde_json::from_str::<ListQuestion>(json);
        assert!(read(r#"{"kind":"search","words":"web","country":""}"#).is_ok());
        assert!(
            read(r#"{"kind":"search","words":"web","country":"","remote":true,"access":{"email":"a@b","key":"k"}}"#)
                .is_ok()
        );
        assert!(read(r#"{"kind":"job","company":"a","job":"b"}"#).is_ok());
        assert!(read(r#"{"kind":"apply","url":"https://x.example"}"#).is_err());
        assert!(serde_json::from_str::<List>("\"himalayas\"").is_ok());
        assert!(serde_json::from_str::<List>("\"usajobs\"").is_ok());
        assert!(serde_json::from_str::<List>("\"evil.example\"").is_err());
    }

    #[test]
    fn a_link_cannot_lead_into_this_computer_or_its_network() {
        for bad in [
            "http://example.com",
            "https://localhost/",
            "https://127.0.0.1/",
            "https://[::1]/",
            "https://10.0.0.8/",
            "https://router.local/",
            "https://me@example.com/",
            "https://example.com:8443/",
            "file:///etc/passwd",
        ] {
            assert!(safe(bad).is_err(), "{bad}");
        }
        assert!(safe("https://example.com/a?b=c").is_ok());
        for ip in [
            "192.168.1.1",
            "169.254.169.254",
            "100.64.0.1",
            "::ffff:10.0.0.1",
            "fd00::1",
            "fe80::1",
            "192.0.0.8",
            "198.18.0.1",
            "198.19.255.255",
            "240.0.0.1",
            "255.255.255.255",
            "::",
            "::1",
            "::ffff:198.18.0.1",
            "::ffff:240.0.0.1",
            "::10.0.0.1",
            "::ffff:0:10.0.0.1",
            "64:ff9b::10.0.0.1",
            "64:ff9b::198.18.0.1",
            "64:ff9b:1::1",
            "64:ff9b:1::5db8:d822",
            "2001:0:4136:e378::1",
            "2002:a00:1::1",
            "2002:c0a8:101::1",
        ] {
            assert!(is_private(ip.parse().unwrap()), "{ip}");
        }
        for ip in [
            "93.184.216.34",
            "198.17.255.255",
            "198.20.0.1",
            "223.255.255.1",
            "::ffff:93.184.216.34",
            "::ffff:0:93.184.216.34",
            "64:ff9b::93.184.216.34",
            "2002:5db8:d822::1",
            "2606:2800:220:1::1",
            "2001:4860:4860::8888",
            "64:ff9c::1",
            "2003::1",
        ] {
            assert!(!is_private(ip.parse().unwrap()), "{ip}");
        }
    }

    #[test]
    fn the_title_is_read_from_any_page() {
        assert_eq!(
            title_of("<html><TITLE data-x=\"1\">\n Learn  Terraform </title>"),
            "Learn Terraform"
        );
        assert_eq!(title_of("İ<title>ok</title>"), "ok");
        assert_eq!(title_of("no title here"), "");
    }

    fn at(ip: &str) -> Vec<SocketAddr> {
        vec![SocketAddr::new(ip.parse().unwrap(), 443)]
    }

    const PUBLIC: &str = "93.184.216.34";

    type Asked = Vec<(String, Vec<SocketAddr>)>;

    /// Follows a link through made-up lookups and answers, and keeps what was asked, and where.
    async fn walk(
        lookup: impl Fn(&str) -> Vec<SocketAddr>,
        answer: impl Fn(&Url) -> Answer<()>,
    ) -> (Result<Option<()>, String>, Asked) {
        let asked = std::cell::RefCell::new(Vec::new());
        let end = follow(
            safe("https://start.example/").unwrap(),
            |host| std::future::ready(Some(lookup(&host))),
            |url, addresses| {
                asked.borrow_mut().push((url.to_string(), addresses));
                std::future::ready(Some(answer(&url)))
            },
        )
        .await;
        (end, asked.into_inner())
    }

    fn moved_once(to: &str) -> impl Fn(&Url) -> Answer<()> {
        move |url| {
            if url.host_str() == Some("start.example") {
                Answer::Moved(to.into())
            } else {
                Answer::Came(())
            }
        }
    }

    #[tokio::test]
    async fn a_redirect_into_a_private_network_is_refused_before_it_is_asked() {
        let lookup = |host: &str| match host {
            "inside.example" => [at(PUBLIC), at("10.0.0.8")].concat(),
            _ => at(PUBLIC),
        };
        for to in [
            "https://inside.example/admin",
            "//inside.example/",
            "https://127.0.0.1/",
            "http://169.254.169.254/latest",
            "https://[::1]/",
            "http://localhost:8080/",
            "https://router.local/",
            "https://localhost./",
        ] {
            let (end, asked) = walk(lookup, moved_once(to)).await;
            assert_eq!(end, Err(LEADS_INSIDE.into()), "{to}");
            assert_eq!(asked.len(), 1, "{to}");
        }
    }

    #[tokio::test]
    async fn a_link_that_starts_inside_is_refused_before_it_is_asked() {
        let (end, asked) = walk(|_| at("192.168.1.1"), |_| Answer::Came(())).await;
        assert_eq!(end, Err(LEADS_INSIDE.into()));
        assert!(asked.is_empty());
    }

    #[tokio::test]
    async fn each_address_is_asked_where_it_was_checked() {
        let looked = std::cell::Cell::new(0);
        let changes_its_answer = |_: &str| {
            looked.set(looked.get() + 1);
            if looked.get() == 1 {
                at(PUBLIC)
            } else {
                at("127.0.0.1")
            }
        };
        let (end, asked) = walk(changes_its_answer, |_| Answer::Came(())).await;
        assert_eq!(end, Ok(Some(())));
        assert_eq!(asked, [("https://start.example/".into(), at(PUBLIC))]);
        assert_eq!(looked.get(), 1);
    }

    /// A server on this computer that gives one answer, and then listens to no one.
    fn answers(
        reply: impl Into<String>,
    ) -> (Url, Vec<SocketAddr>, std::thread::JoinHandle<String>) {
        use std::io::{Read, Write};
        let reply = reply.into();
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let address = server.local_addr().unwrap();
        let heard = std::thread::spawn(move || {
            let (mut stream, _) = server.accept().unwrap();
            let mut asked = [0; 2048];
            let length = stream.read(&mut asked).unwrap();
            stream.write_all(reply.as_bytes()).unwrap();
            String::from_utf8_lossy(&asked[..length]).into_owned()
        });
        let url = format!("http://nowhere.invalid:{}/", address.port());
        (Url::parse(&url).unwrap(), vec![address], heard)
    }

    #[tokio::test]
    async fn a_pinned_request_goes_to_the_checked_address_and_not_where_the_name_points() {
        let (url, addresses, heard) =
            answers("HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n");
        let client = pinned("nowhere.invalid", &addresses, LONGEST_WAIT).unwrap();
        assert_eq!(client.get(url).send().await.unwrap().status(), 204);
        heard.join().unwrap();
    }

    #[test]
    fn a_pinned_request_goes_through_no_proxy() {
        // The test above again, on its own, where every request is told to use a proxy that isn't there.
        let again = "web::tests::a_pinned_request_goes_to_the_checked_address_and_not_where_the_name_points";
        let mut run = std::process::Command::new(std::env::current_exe().unwrap());
        run.args(["--exact", again]);
        for name in ["http_proxy", "HTTP_PROXY", "all_proxy", "ALL_PROXY"] {
            run.env(name, "http://127.0.0.1:9");
        }
        let said = run
            .env_remove("no_proxy")
            .env_remove("NO_PROXY")
            .output()
            .unwrap();
        let said = String::from_utf8_lossy(&said.stdout);
        assert!(said.contains("1 passed"), "{said}");
    }

    #[tokio::test]
    async fn a_pinned_request_follows_no_redirect_by_itself() {
        let (url, addresses, heard) = answers(
            "HTTP/1.1 302 Found\r\nLocation: /inside\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        );
        let client = pinned("nowhere.invalid", &addresses, LONGEST_WAIT).unwrap();
        assert_eq!(client.get(url).send().await.unwrap().status(), 302);
        heard.join().unwrap();
    }

    #[tokio::test]
    async fn a_key_is_not_sent_on_to_another_host() {
        let elsewhere = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        elsewhere.set_nonblocking(true).unwrap();
        let (_, addresses, heard) = answers(format!(
            "HTTP/1.1 302 Found\r\nLocation: http://localhost:{}/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
            elsewhere.local_addr().unwrap().port()
        ));
        let question = usajobs("nurse", None, Some(("me@example.com", "the-key")));
        let reply = client(|url| url.host_str() == Some("127.0.0.1"))
            .unwrap()
            .get(format!("http://{}/", addresses[0]))
            .headers(list_headers(List::Usajobs, &question).unwrap())
            .send()
            .await
            .unwrap();
        assert_eq!(reply.status(), 302);
        let heard = heard.join().unwrap().to_lowercase();
        assert!(heard.contains("authorization-key: the-key"), "{heard}");
        assert!(heard.contains("user-agent: me@example.com"), "{heard}");
        assert!(elsewhere.accept().is_err());
    }

    #[tokio::test]
    async fn boards_and_lists_are_asked_through_the_persons_own_proxy() {
        const AGAIN: &str = "APPLITARI_TEST_BEHIND_A_PROXY";
        if std::env::var_os(AGAIN).is_some() {
            let reply = client(|_| false)
                .unwrap()
                .get("http://nowhere.invalid/")
                .send()
                .await;
            assert_eq!(reply.unwrap().status(), 204);
            return;
        }
        // This test again, on its own, where a proxy on this computer is the only one that answers.
        let (_, addresses, _) = answers("HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n");
        let said = std::process::Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "web::tests::boards_and_lists_are_asked_through_the_persons_own_proxy",
            ])
            .env(AGAIN, "1")
            .env("http_proxy", format!("http://{}", addresses[0]))
            .env_remove("no_proxy")
            .env_remove("NO_PROXY")
            .output()
            .unwrap();
        let said = String::from_utf8_lossy(&said.stdout);
        assert!(said.contains("1 passed"), "{said}");
    }

    #[tokio::test]
    async fn a_link_that_moves_to_another_public_page_still_opens() {
        for to in ["https://other.example/jobs", "//other.example/"] {
            let (end, asked) = walk(|_| at(PUBLIC), moved_once(to)).await;
            assert_eq!(end, Ok(Some(())), "{to}");
            assert_eq!(asked.len(), 2, "{to}");
        }
    }

    #[tokio::test]
    async fn a_link_may_move_five_times_and_no_more() {
        for (moves, opens) in [(5, Some(())), (6, None)] {
            let left = std::cell::Cell::new(moves);
            let answer = |_: &Url| {
                if left.get() == 0 {
                    return Answer::Came(());
                }
                left.set(left.get() - 1);
                Answer::Moved("/next".into())
            };
            let (end, asked) = walk(|_| at(PUBLIC), answer).await;
            assert_eq!(end, Ok(opens), "{moves}");
            assert_eq!(asked.len(), 6, "{moves}");
        }
    }

    #[tokio::test]
    async fn a_redirect_to_a_link_that_may_not_be_opened_does_not_open() {
        for to in [
            "http://other.example/",
            "https://other.example:8443/",
            "https://me@other.example/",
            "https://93.184.216.34/",
            "mailto:jobs@other.example",
            "https://[",
        ] {
            let (end, asked) = walk(|_| at(PUBLIC), moved_once(to)).await;
            assert_eq!(end, Ok(None), "{to}");
            assert_eq!(asked.len(), 1, "{to}");
        }
    }
}
