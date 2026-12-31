//! The only places Vocatari goes on the web by itself: three job boards' public lists, and a
//! look at whether a link opens. No website is read through an account.

use serde::{Deserialize, Serialize};
use std::net::{IpAddr, Ipv6Addr};
use std::time::Duration;
use url::{Host, Url};

const MOST_BYTES: usize = 30_000_000;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Board {
    Greenhouse,
    Lever,
    Ashby,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Looked {
    opens: bool,
    title: String,
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("Vocatari")
        .timeout(Duration::from_secs(30))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() > 5 || safe(attempt.url().as_str()).is_err() {
                attempt.stop()
            } else {
                attempt.follow()
            }
        }))
        .build()
        .map_err(|e| e.to_string())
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
    let reply = client()?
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

pub async fn look(address: &str) -> Result<Looked, String> {
    let url = safe(address)?;
    let host = url.host_str().unwrap_or_default().to_owned();
    let closed = Looked {
        opens: false,
        title: String::new(),
    };
    let Ok(mut addresses) = tokio::net::lookup_host((host, 443)).await else {
        return Ok(closed);
    };
    if addresses.any(|a| is_private(a.ip())) {
        return Err("That link leads into a private network.".into());
    }
    let Ok(reply) = client()?.get(url).send().await else {
        return Ok(closed);
    };
    if !reply.status().is_success() {
        return Ok(closed);
    }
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
}
