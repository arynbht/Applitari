//! The only places Applitari goes on the web by itself: three job boards' public lists, one public
//! list of remote jobs, and a look at whether a link opens. No website is read through an account.

use serde::{Deserialize, Serialize};
use std::net::{IpAddr, Ipv6Addr, SocketAddr};
use std::time::{Duration, Instant};
use url::{Host, Url};

const MOST_BYTES: usize = 30_000_000;
/// A public list answers with twenty jobs at most.
const MOST_LIST_BYTES: usize = 5_000_000;
const MOST_REDIRECTS: usize = 5;
const LONGEST_WAIT: Duration = Duration::from_secs(30);
const LEADS_INSIDE: &str = "That link leads into a private network.";

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Board {
    Greenhouse,
    Lever,
    Ashby,
}

/// A public list any company can put a job on.
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum List {
    Himalayas,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ListQuestion {
    /// Jobs for these words, open to people in this country, or in any when it is empty.
    Search { words: String, country: String },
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

fn is_safe(url: &Url) -> bool {
    safe(url.as_str()).is_ok()
}

fn board_url(board: Board, token: &str) -> Result<Url, String> {
    if token.is_empty()
        || token.len() > 80
        || !token
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
    {
        return Err("That isn't a job board's name.".into());
    }
    let address = match board {
        Board::Greenhouse => {
            format!("https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true")
        }
        Board::Lever => format!("https://api.lever.co/v0/postings/{token}?mode=json"),
        Board::Ashby => format!(
            "https://api.ashbyhq.com/posting-api/job-board/{token}?includeCompensation=true"
        ),
    };
    Url::parse(&address).map_err(|e| e.to_string())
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

pub async fn board(board: Board, token: &str) -> Result<String, String> {
    let reply = client(is_safe)?
        .get(board_url(board, token)?)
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

const HIMALAYAS: &str = "himalayas.app";

fn on_himalayas(url: &Url) -> bool {
    is_safe(url) && url.host_str() == Some(HIMALAYAS)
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
    let List::Himalayas = list;
    let mut url =
        Url::parse(&format!("https://{HIMALAYAS}/jobs/api")).map_err(|e| e.to_string())?;
    match question {
        ListQuestion::Search { words, country } => {
            let words = words.trim();
            if words.is_empty() || words.chars().count() > 100 {
                return Err("Search for a job title of up to 100 characters.".into());
            }
            let code = country.len() == 2 && country.chars().all(|c| c.is_ascii_uppercase());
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
        ListQuestion::Job { company, job } => {
            if !is_one_step(company) || !is_one_step(job) {
                return Err("That isn't a job on Himalayas.".into());
            }
            url.path_segments_mut()
                .map_err(|()| "That isn't a job on Himalayas.")?
                .extend(["companies", company, "jobs", job]);
        }
    }
    Ok(url)
}

/// Asks a public list one thing. Any answer from it comes back, so the caller can stop when told to.
pub async fn list(list: List, question: &ListQuestion) -> Result<ListAnswer, String> {
    let reply = client(on_himalayas)?
        .get(list_url(list, question)?)
        .send()
        .await
        .map_err(|_| "Couldn't reach Himalayas. Check your connection.")?;
    let status = reply.status().as_u16();
    let body = if status == 200 {
        String::from_utf8(read(reply, MOST_LIST_BYTES).await?)
            .map_err(|_| "Himalayas sent something unreadable.")?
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
                || v4.is_broadcast()
                || a == 0
                || (a == 100 && (64..128).contains(&b))
        }
        IpAddr::V6(v6) => {
            v6.to_ipv4_mapped().is_some_and(|v4| is_private(v4.into()))
                || v6.is_loopback()
                || v6.is_unspecified()
                || v6.is_multicast()
                || is_local_v6(v6)
        }
    }
}

fn is_local_v6(ip: Ipv6Addr) -> bool {
    matches!(ip.segments()[0] & 0xffc0, 0xfe80 | 0xfec0) || ip.segments()[0] & 0xfe00 == 0xfc00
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
            let to = reply.headers().get(reqwest::header::LOCATION)?;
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
            board_url(Board::Lever, "tidewell")
                .unwrap()
                .as_str()
                .starts_with("https://api.lever.co/v0/postings/tidewell")
        );
        for bad in ["", "../v1", "a/b", "a?x=1", "a@evil.example", "a b"] {
            assert!(board_url(Board::Greenhouse, bad).is_err(), "{bad}");
        }
    }

    fn search(words: &str, country: &str) -> Result<Url, String> {
        let question = ListQuestion::Search {
            words: words.into(),
            country: country.into(),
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
    fn a_list_can_only_redirect_to_itself() {
        let may = |address: &str| on_himalayas(&Url::parse(address).unwrap());
        assert!(may("https://himalayas.app/jobs/api/search?q=a"));
        for bad in [
            "http://himalayas.app/jobs",
            "https://himalayas.app:8443/jobs",
            "https://me@himalayas.app/jobs",
            "https://himalayas.app.evil.example/jobs",
            "https://www.himalayas.app/jobs",
            "https://127.0.0.1/jobs",
        ] {
            assert!(!may(bad), "{bad}");
        }
    }

    #[test]
    fn the_screens_can_ask_a_list_two_things() {
        let read = |json: &str| serde_json::from_str::<ListQuestion>(json);
        assert!(read(r#"{"kind":"search","words":"web","country":""}"#).is_ok());
        assert!(read(r#"{"kind":"job","company":"a","job":"b"}"#).is_ok());
        assert!(read(r#"{"kind":"apply","url":"https://x.example"}"#).is_err());
        assert!(serde_json::from_str::<List>("\"himalayas\"").is_ok());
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
        ] {
            assert!(is_private(ip.parse().unwrap()), "{ip}");
        }
        assert!(!is_private("93.184.216.34".parse().unwrap()));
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

    #[tokio::test]
    async fn a_pinned_request_goes_to_the_checked_address_and_not_where_the_name_points() {
        use std::io::{Read, Write};
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let address = server.local_addr().unwrap();
        let answered = std::thread::spawn(move || {
            let (mut stream, _) = server.accept().unwrap();
            let _ = stream.read(&mut [0; 1024]).unwrap();
            stream
                .write_all(b"HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n")
                .unwrap();
        });
        let client = pinned("nowhere.invalid", &[address], LONGEST_WAIT).unwrap();
        let url = format!("http://nowhere.invalid:{}/", address.port());
        assert_eq!(client.get(url).send().await.unwrap().status(), 204);
        answered.join().unwrap();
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
