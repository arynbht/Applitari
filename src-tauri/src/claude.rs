//! Asks the Claude Code already installed on this computer, signed in as the person.
//! Applitari never sees that sign-in. Claude gets no tools, no settings, no files and no memory:
//! only the text it is sent, and it can answer only in the shape it is given.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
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

/// What to start. Claude Code is one file, or a script that Node.js runs.
#[derive(Debug, PartialEq)]
struct Program {
    file: PathBuf,
    script: Option<PathBuf>,
}

/// Where the launcher npm or pnpm writes on Windows leads. The launcher itself is a batch file, which
/// can't be handed a question with quotes and line breaks in it, and would outlive the time limit.
fn behind_launcher(launcher: &str, folder: &Path) -> Option<PathBuf> {
    let inside = |quoted: &str| {
        let path = ["%dp0%\\", "%~dp0\\"]
            .iter()
            .find_map(|here| quoted.strip_prefix(here))?;
        let runs = [".js", ".cjs", ".mjs", ".exe"]
            .iter()
            .any(|end| path.ends_with(end));
        (runs && !path.ends_with("node.exe")).then(|| {
            path.split('\\')
                .fold(folder.to_owned(), |at, step| at.join(step))
        })
    };
    launcher.split('"').filter_map(inside).next_back()
}

/// Claude Code in the first folder that has it. On Windows an npm install has only a launcher there.
fn program_in(folders: &[PathBuf], windows: bool) -> Option<Program> {
    let one_file = |file: PathBuf| file.is_file().then_some(Program { file, script: None });
    if !windows {
        return folders.iter().find_map(|f| one_file(f.join("claude")));
    }
    folders.iter().find_map(|folder| {
        one_file(folder.join("claude.exe")).or_else(|| {
            let launcher = std::fs::read_to_string(folder.join("claude.cmd")).ok()?;
            let target = behind_launcher(&launcher, folder).filter(|file| file.is_file())?;
            if target.extension().is_some_and(|end| end == "exe") {
                return one_file(target);
            }
            let node = std::iter::once(folder)
                .chain(folders)
                .map(|f| f.join("node.exe"))
                .find(|file| file.is_file())
                .unwrap_or_else(|| "node.exe".into());
            Some(Program {
                file: node,
                script: Some(target),
            })
        })
    })
}

/// A desktop app often starts without the person's PATH, so the usual places are tried too.
fn usual_places() -> Vec<PathBuf> {
    let home = std::env::home_dir().unwrap_or_default();
    if cfg!(windows) {
        let inside = |variable: &str, rest: &str| {
            std::env::var_os(variable).map(|folder| Path::new(&folder).join(rest))
        };
        let places = [
            Some(home.join(".local").join("bin")),
            inside("APPDATA", "npm"),
            inside("LOCALAPPDATA", "pnpm"),
            inside("ProgramFiles", "nodejs"),
        ];
        return places.into_iter().flatten().collect();
    }
    let mut places = vec![
        home.join(".local/bin"),
        home.join(".claude/local"),
        home.join(".npm-global/bin"),
        "/usr/local/bin".into(),
        "/opt/homebrew/bin".into(),
    ];
    // Node's version manager keeps what npm installs beside each version.
    if let Ok(versions) = std::fs::read_dir(home.join(".nvm/versions/node")) {
        places.extend(versions.flatten().map(|version| version.path().join("bin")));
    }
    places
}

/// The folders on a PATH, without any that depends on where a program is started. Claude Code starts in
/// the shared folder for temporary files, where anybody could have left one of its name.
fn folders_on(path: &OsStr) -> Vec<PathBuf> {
    std::env::split_paths(path)
        .filter(|folder| folder.is_absolute())
        .collect()
}

fn command() -> Command {
    let on_path = folders_on(&std::env::var_os("PATH").unwrap_or_default());
    let folders = [on_path.clone(), usual_places()].concat();
    let program = program_in(&folders, cfg!(windows)).unwrap_or_else(|| Program {
        file: "claude".into(),
        script: None,
    });
    let mut command = Command::new(&program.file);
    command
        .args(&program.script)
        .current_dir(std::env::temp_dir())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    // One that npm installed looks for Node.js on the PATH, and it is in the same folder.
    let own_folder = program.file.parent().map(Path::to_owned);
    let own_folder = own_folder.filter(|folder| !folder.as_os_str().is_empty());
    if let Ok(path) = std::env::join_paths(on_path.into_iter().chain(own_folder)) {
        command.env("PATH", path);
    }
    #[cfg(windows)]
    command.creation_flags(0x0800_0000); // No console window.
    command
}

const MISSING: &str = "Claude Code isn't on this computer. Install it and sign in, then try again.";

/// The first start after an update can be slow.
const PATIENCE_FOR_VERSION: Duration = Duration::from_secs(60);

pub async fn find() -> Result<Found, String> {
    let version = command().arg("--version").output();
    let out = tokio::time::timeout(PATIENCE_FOR_VERSION, version)
        .await
        .map_err(|_| "Claude Code didn't answer. Try again.")?
        .map_err(|_| MISSING)?;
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

const TOO_OLD: &str = "This Claude Code is too old for Applitari. Open a terminal, run “claude update”, then try again.";

/// Whether it didn't know something it was asked to do.
fn is_too_old(stderr: &[u8]) -> bool {
    String::from_utf8_lossy(stderr).contains("unknown option")
}

pub async fn ask(question: Question) -> Result<Value, String> {
    let mut child = command()
        .args(arguments(&question))
        .spawn()
        .map_err(|_| MISSING.to_owned())?;
    let mut stdin = child.stdin.take().ok_or(MISSING)?;
    let work = async {
        // The prompt goes in this way, not as an argument, so other programs can't list it. One that
        // stops before it has read all of it says why in what it answers.
        let _ = stdin.write_all(question.prompt.as_bytes()).await;
        drop(stdin);
        child.wait_with_output().await
    };
    match tokio::time::timeout(PATIENCE, work).await {
        Ok(Ok(out)) if is_too_old(&out.stderr) => Err(TOO_OLD.into()),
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

    fn write(file: &Path, words: &str) {
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(file, words).unwrap();
    }

    #[test]
    fn on_windows_an_npm_install_is_started_without_its_batch_file() {
        let folder = tempfile::tempdir().unwrap();
        // A person's folder can have a space and an accent in its name.
        let npm = folder.path().join("Zoë Brånström").join("npm");
        let nodejs = folder.path().join("nodejs");
        let package = npm.join("node_modules/@anthropic-ai/claude-code");
        let places = [npm.clone(), nodejs.clone()];
        assert_eq!(program_in(&places, true), None);

        // As npm writes it for a script.
        write(
            &npm.join("claude.cmd"),
            "@ECHO off\r\nIF EXIST \"%dp0%\\node.exe\" (\r\n  SET \"_prog=%dp0%\\node.exe\"\r\n)\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & \"%_prog%\"  \"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\cli.js\" %*\r\n",
        );
        assert_eq!(program_in(&places, true), None, "the script is gone");
        write(&package.join("cli.js"), "");
        write(&nodejs.join("node.exe"), "");
        let script = Some(package.join("cli.js"));
        assert_eq!(
            program_in(&places, true),
            Some(Program {
                file: nodejs.join("node.exe"),
                script: script.clone()
            })
        );
        // One that isn't in a known place is left to the PATH.
        let found = program_in(&places[..1], true);
        assert_eq!(
            found,
            Some(Program {
                file: "node.exe".into(),
                script
            })
        );

        // As npm writes it for a program.
        write(
            &npm.join("claude.cmd"),
            "@ECHO off\r\n\"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe\"   %*\r\n",
        );
        write(&package.join("bin/claude.exe"), "");
        let program = program_in(&places, true).unwrap();
        assert_eq!(program.file, package.join("bin").join("claude.exe"));
        assert_eq!(program.script, None);

        write(&npm.join("claude.exe"), "");
        let program = program_in(&places, true).unwrap();
        assert_eq!(program.file, npm.join("claude.exe"));
    }

    #[test]
    fn elsewhere_the_first_folder_that_has_claude_is_used() {
        let folder = tempfile::tempdir().unwrap();
        let places = [folder.path().join("a"), folder.path().join("b")];
        assert_eq!(program_in(&places, false), None);
        write(&places[1].join("claude"), "");
        std::fs::create_dir_all(places[0].join("claude")).unwrap();
        let found = program_in(&places, false).unwrap();
        assert_eq!(found.file, places[1].join("claude"));
    }

    #[test]
    fn a_folder_that_depends_on_where_the_app_was_started_is_passed_over() {
        let folder = std::env::temp_dir().join("bin");
        let here = [Path::new(""), Path::new("."), Path::new("bin"), &folder];
        assert_eq!(folders_on(&std::env::join_paths(here).unwrap()), [folder]);
    }

    #[test]
    fn one_that_does_not_know_what_it_is_asked_is_too_old() {
        assert!(is_too_old(b"error: unknown option '--json-schema'\n"));
        assert!(!is_too_old(b"(node:1) Warning: something else"));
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
