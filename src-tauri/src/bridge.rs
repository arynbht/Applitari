//! Lets the browser extension talk to the app, on this computer only.
//!
//! Every request needs the key the person pasted into the extension, and has to come from an
//! extension, not a web page. The app's screens decide the answer; this only carries it.

use axum::Router;
use axum::extract::{DefaultBodyLimit, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::routing::post;
use rand::distr::{Alphanumeric, SampleString};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::io::ErrorKind;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::oneshot;

pub const PORT: u16 = 47_615;

type Send = Box<dyn Fn(Value) + std::marker::Send + Sync>;

pub struct Bridge {
    key: Mutex<String>,
    send: Send,
    waiting: Mutex<HashMap<String, oneshot::Sender<Value>>>,
    problem: Mutex<Option<String>>,
}

const TAKEN: &str = "The extension can't connect, because another program has its place on this computer. It may be Applitari, open under another person's account. Close it there, and the extension can connect.";

pub fn random(length: usize) -> String {
    Alphanumeric.sample_string(&mut rand::rng(), length)
}

fn same(a: &str, b: &str) -> bool {
    a.len() == b.len()
        && a.bytes()
            .zip(b.bytes())
            .fold(0, |all, (x, y)| all | (x ^ y))
            == 0
}

impl Bridge {
    pub fn new(key: String, send: Send) -> Arc<Self> {
        Arc::new(Self {
            key: Mutex::new(key),
            send,
            waiting: Mutex::default(),
            problem: Mutex::default(),
        })
    }

    fn waiting(&self) -> std::sync::MutexGuard<'_, HashMap<String, oneshot::Sender<Value>>> {
        self.waiting
            .lock()
            .unwrap_or_else(|broken| broken.into_inner())
    }

    fn key(&self) -> std::sync::MutexGuard<'_, String> {
        self.key.lock().unwrap_or_else(|broken| broken.into_inner())
    }

    /// From the next request on, only this key is let in.
    pub fn change_key(&self, key: String) {
        *self.key() = key;
    }

    pub fn allowed(&self, headers: &HeaderMap) -> bool {
        let read = |name: &str| {
            headers
                .get(name)
                .and_then(|v| v.to_str().ok())
                .unwrap_or_default()
        };
        let from_extension = ["chrome-extension://", "moz-extension://"]
            .iter()
            .any(|s| read("origin").starts_with(s));
        let to_here = read(header::HOST.as_str()) == format!("127.0.0.1:{PORT}");
        from_extension && to_here && same(read("x-applitari-key"), &self.key())
    }

    /// The screens' answer to one question.
    pub fn answer(&self, id: &str, answer: Value) {
        if let Some(waiting) = self.waiting().remove(id) {
            let _ = waiting.send(answer);
        }
    }

    pub fn router(self: &Arc<Self>) -> Router {
        Router::new()
            .route("/ask", post(ask))
            .layer(DefaultBodyLimit::max(200_000))
            .with_state(self.clone())
    }

    /// Why the extension can't reach this app, or nothing when it can.
    pub fn problem(&self) -> Option<String> {
        self.problem
            .lock()
            .unwrap_or_else(|broken| broken.into_inner())
            .clone()
    }

    fn note(&self, problem: Option<String>) {
        *self
            .problem
            .lock()
            .unwrap_or_else(|broken| broken.into_inner()) = problem;
    }

    /// Answers the extension for as long as the app runs. While the door can't be had it tries again.
    pub async fn serve(self: Arc<Self>) {
        self.serve_on(PORT, Duration::from_secs(15)).await;
    }

    async fn serve_on(self: Arc<Self>, port: u16, again: Duration) {
        loop {
            let ended = match tokio::net::TcpListener::bind(("127.0.0.1", port)).await {
                Ok(listener) => {
                    self.note(None);
                    axum::serve(listener, self.router()).await
                }
                Err(error) => Err(error),
            };
            if let Err(error) = ended {
                self.note(Some(if error.kind() == ErrorKind::AddrInUse {
                    TAKEN.into()
                } else {
                    format!("The extension can't reach Applitari: {error}")
                }));
            }
            tokio::time::sleep(again).await;
        }
    }
}

async fn ask(
    State(bridge): State<Arc<Bridge>>,
    headers: HeaderMap,
    body: String,
) -> Result<String, StatusCode> {
    if !bridge.allowed(&headers) {
        return Err(StatusCode::FORBIDDEN);
    }
    let question: Value = serde_json::from_str(&body).map_err(|_| StatusCode::BAD_REQUEST)?;
    let id = random(16);
    let (tell, told) = oneshot::channel();
    bridge.waiting().insert(id.clone(), tell);
    (bridge.send)(json!({ "id": id, "question": question }));
    match tokio::time::timeout(Duration::from_secs(20), told).await {
        Ok(Ok(answer)) => Ok(answer.to_string()),
        _ => {
            bridge.waiting().remove(&id);
            Err(StatusCode::GATEWAY_TIMEOUT)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn status(change: impl FnOnce(&mut HeaderMap)) -> Result<String, StatusCode> {
        let here: Arc<Mutex<Option<Arc<Bridge>>>> = Arc::default();
        let app = here.clone();
        let bridge = Bridge::new(
            "right".into(),
            Box::new(move |m| {
                let bridge = app.lock().unwrap().clone().unwrap();
                bridge.answer(
                    m["id"].as_str().unwrap(),
                    json!({ "heard": m["question"]["type"] }),
                );
            }),
        );
        *here.lock().unwrap() = Some(bridge.clone());
        let mut headers = HeaderMap::new();
        headers.insert("origin", "chrome-extension://abc".parse().unwrap());
        headers.insert("host", format!("127.0.0.1:{PORT}").parse().unwrap());
        headers.insert("x-applitari-key", "right".parse().unwrap());
        change(&mut headers);
        ask(State(bridge), headers, r#"{"type":"hello"}"#.into()).await
    }

    #[tokio::test]
    async fn the_paired_extension_gets_the_apps_answer() {
        assert_eq!(status(|_| ()).await, Ok(r#"{"heard":"hello"}"#.into()));
    }

    #[tokio::test]
    async fn a_door_another_program_holds_is_said_and_taken_once_it_is_free() {
        let other = tokio::net::TcpListener::bind(("127.0.0.1", 0))
            .await
            .unwrap();
        let port = other.local_addr().unwrap().port();
        let bridge = Bridge::new("key".into(), Box::new(|_| ()));
        let serving = tokio::spawn(bridge.clone().serve_on(port, Duration::from_millis(20)));
        let settled = async |taken: bool| {
            while bridge.problem().is_some() != taken {
                tokio::time::sleep(Duration::from_millis(5)).await;
            }
        };
        let soon = Duration::from_secs(5);
        tokio::time::timeout(soon, settled(true)).await.unwrap();
        assert_eq!(bridge.problem().as_deref(), Some(TAKEN));
        drop(other);
        tokio::time::timeout(soon, settled(false)).await.unwrap();
        tokio::net::TcpStream::connect(("127.0.0.1", port))
            .await
            .unwrap();
        serving.abort();
    }

    #[tokio::test]
    async fn anyone_else_is_turned_away() {
        for (name, value) in [
            ("x-applitari-key", "wrong"),
            ("x-applitari-key", ""),
            ("origin", "https://jobs.example"),
            ("host", "evil.example:47615"),
        ] {
            let refused = status(|h| {
                h.insert(name, value.parse().unwrap());
            });
            assert_eq!(refused.await, Err(StatusCode::FORBIDDEN), "{name}: {value}");
        }
        assert_eq!(
            status(|h| {
                h.remove("origin");
            })
            .await,
            Err(StatusCode::FORBIDDEN)
        );
    }
}
