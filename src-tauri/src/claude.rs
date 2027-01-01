//! Asks the Claude Code already installed on this computer, signed in as the person.
//! Applitari never sees that sign-in. Claude gets no tools, no settings, no files and no memory:
//! only the text it is sent, and it can answer only in the shape it is given.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use std::process::Stdio;
use std::time::Duration;
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

const PATIENCE: Duration = Duration::from_secs(180);

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Model {
    Haiku,
    Sonnet,
}

#[derive(Deserialize)]
pub struct Question {
    model: Model,
    system: String,
    prompt: String,
    schema: Value,
}

#[derive(Serialize)]
pub struct Found {
    version: String,
}

/// A desktop app often starts without the person's PATH, so the usual places are tried too.
fn program() -> PathBuf {
    let name = if cfg!(windows) {
        "claude.exe"
    } else {
        "claude"
    };
    let home = std::env::home_dir().unwrap_or_default();
    let on_path = std::env::var_os("PATH")
        .map(|all| std::env::split_paths(&all).collect::<Vec<_>>())
        .unwrap_or_default();
    on_path
        .into_iter()
        .chain([
            home.join(".local/bin"),
            home.join(".claude/local"),
            "/usr/local/bin".into(),
            "/opt/homebrew/bin".into(),
        ])
        .map(|folder| folder.join(name))
        .find(|file| file.is_file())
        .unwrap_or_else(|| name.into())
}

fn command() -> Command {
    let mut command = Command::new(program());
    command
        .current_dir(std::env::temp_dir())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(0x0800_0000); // No console window.
    command
}

const MISSING: &str = "Claude Code isn't on this computer. Install it and sign in, then try again.";

pub async fn find() -> Result<Found, String> {
    let out = command()
        .arg("--version")
        .output()
        .await
        .map_err(|_| MISSING.to_owned())?;
    let version = String::from_utf8_lossy(&out.stdout).trim().to_owned();
    if out.status.success() {
        Ok(Found { version })
    } else {
        Err(MISSING.into())
    }
}

const PATIENCE_FOR_STATUS: Duration = Duration::from_secs(20);

/// Whether it is signed in, or nothing when this version can't say. Only the yes or no leaves here:
/// the answer also names the person's account.
pub async fn signed_in() -> Result<Option<bool>, String> {
    let status = command()
        .args(["auth", "status"])
        .stdin(Stdio::null())
        .output();
    match tokio::time::timeout(PATIENCE_FOR_STATUS, status).await {
        Ok(Ok(out)) => Ok(logged_in(&out.stdout)),
        Ok(Err(_)) => Err(MISSING.into()),
        Err(_) => Ok(None),
    }
}

fn logged_in(stdout: &[u8]) -> Option<bool> {
    let status: Value = serde_json::from_slice(stdout).ok()?;
    status["loggedIn"].as_bool()
}

fn arguments(question: &Question) -> Vec<String> {
    let model = match question.model {
        Model::Haiku => "haiku",
        Model::Sonnet => "sonnet",
    };
    [
        "-p",
        "--output-format",
        "json",
        "--tools",
        "",
        "--strict-mcp-config",
        "--disable-slash-commands",
        "--setting-sources",
        "",
        "--no-session-persistence",
        "--model",
        model,
        "--system-prompt",
        &question.system,
        "--json-schema",
        &question.schema.to_string(),
    ]
    .map(str::to_owned)
    .into()
}

fn read(stdout: &[u8]) -> Result<Value, String> {
    let mut reply: Value = serde_json::from_slice(stdout).map_err(|_| {
        "Claude Code gave no answer. Open it once to check you're signed in.".to_owned()
    })?;
    if reply["is_error"] == true {
        return Err(match reply["result"].as_str() {
            Some(said) if !said.is_empty() => format!("Claude Code said: {said}"),
            _ => "Claude Code stopped before it answered. Try again.".into(),
        });
    }
    match reply["structured_output"].take() {
        Value::Null => Err("Claude answered in a shape Applitari can't read. Try again.".into()),
        answer => Ok(answer),
    }
}

pub async fn ask(question: Question) -> Result<Value, String> {
    let mut child = command()
        .args(arguments(&question))
        .spawn()
        .map_err(|_| MISSING.to_owned())?;
    let mut stdin = child.stdin.take().ok_or(MISSING)?;
    let work = async {
        // The prompt goes in this way, not as an argument, so other programs can't list it.
        stdin.write_all(question.prompt.as_bytes()).await?;
        drop(stdin);
        child.wait_with_output().await
    };
    match tokio::time::timeout(PATIENCE, work).await {
        Ok(Ok(out)) => read(&out.stdout),
        Ok(Err(error)) => Err(format!("Claude Code stopped: {error}")),
        Err(_) => Err("Claude Code took more than three minutes. Try again.".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn question() -> Question {
        serde_json::from_value(json!({
            "model": "haiku",
            "system": "You read job postings.",
            "prompt": "List what this asks for: <posting>You know Terraform.</posting>",
            "schema": {
                "type": "object",
                "properties": { "asks": { "type": "array", "items": { "type": "string" } } },
                "required": ["asks"],
                "additionalProperties": false
            }
        }))
        .unwrap()
    }

    #[test]
    fn claude_is_started_with_no_tools_and_the_prompt_is_not_an_argument() {
        let args = arguments(&question());
        let after = |flag: &str| {
            args.iter()
                .position(|a| a == flag)
                .map(|i| args[i + 1].as_str())
        };
        assert_eq!(after("--tools"), Some(""));
        assert_eq!(after("--setting-sources"), Some(""));
        assert!(args.contains(&"--strict-mcp-config".to_owned()));
        assert!(!args.iter().any(|a| a.contains("Terraform")));
    }

    #[test]
    fn only_an_answer_in_the_right_shape_is_an_answer() {
        assert_eq!(
            read(br#"{"is_error":false,"structured_output":{"asks":[]}}"#),
            Ok(json!({ "asks": [] }))
        );
        assert!(read(br#"{"is_error":false,"result":"Sure! Here you go"}"#).is_err());
        assert!(
            read(br#"{"is_error":true,"result":"Limit reached"}"#)
                .unwrap_err()
                .contains("Limit reached")
        );
        assert!(read(b"not json").is_err());
    }

    #[test]
    fn signed_in_is_a_yes_a_no_or_not_known() {
        assert_eq!(logged_in(br#"{"loggedIn":true}"#), Some(true));
        assert_eq!(logged_in(br#"{"loggedIn":false}"#), Some(false));
        assert_eq!(logged_in(br#"{"email":"a@b.example"}"#), None);
        assert_eq!(logged_in(b"error: unknown command"), None);
    }

    /// Costs a little of a real plan, so it runs only when asked: cargo test -- --ignored
    #[tokio::test]
    #[ignore = "starts the real Claude Code"]
    async fn the_real_claude_code_answers() {
        let answer = ask(question()).await.unwrap();
        assert!(answer["asks"][0].as_str().unwrap().contains("Terraform"));
    }
}
