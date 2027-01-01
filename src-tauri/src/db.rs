//! The one database file. The screens send SQL; the rules that must hold are in the schema.

use rusqlite::functions::FunctionFlags;
use rusqlite::types::{ToSqlOutput, Value as Sql, ValueRef};
use rusqlite::{Connection, ErrorCode, params_from_iter};
use serde::Deserialize;
use serde_json::{Map, Value};
use std::error::Error;
use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;

/// Each file runs once, in order. Add new ones at the end and never change an old one.
const MIGRATIONS: &[&str] = &[
    include_str!("../../migrations/0001_base.sql"),
    include_str!("../../migrations/0002_applied.sql"),
    include_str!("../../migrations/0003_searches.sql"),
    include_str!("../../migrations/0004_put_back.sql"),
    include_str!("../../migrations/0005_start_and_versions.sql"),
    include_str!("../../migrations/0006_letters.sql"),
    include_str!("../../migrations/0007_rules_and_roles.sql"),
    include_str!("../../migrations/0008_places.sql"),
    include_str!("../../migrations/0009_kept_words.sql"),
    include_str!("../../migrations/0010_more_sources.sql"),
];

const STILL_OPEN: &str = "Vocatari, this app under its old name, is still open. Quit it from its icon near the clock, close this window, then open Applitari again.";

/// A whole copy of a file that is about to be updated, beside it, so a wrong step can be undone.
/// It is written under another name first: an earlier copy stays until the new one is on the disk.
fn copy_before_update(db: &Connection, path: &Path, done: usize) -> Answer<()> {
    if done == 0 || done >= MIGRATIONS.len() {
        return Ok(());
    }
    let stem = path.file_stem().unwrap_or_default().to_string_lossy();
    let copy = path.with_file_name(format!("{stem}-before-update-{done}.db"));
    let part = copy.with_extension("db.part");
    write_copy(db, &part, &copy).map_err(|e| {
        // The reason the copy failed matters more than a leftover that can't be removed.
        let _ = std::fs::remove_file(&part);
        format!(
            "Your data couldn't be copied before the update, so nothing was changed. Check that the disk has room, then open Applitari again: {e}"
        )
    })
}

fn write_copy(db: &Connection, part: &Path, copy: &Path) -> Result<(), Box<dyn Error>> {
    // Left by a copy that was cut off, and `vacuum into` won't write over it.
    if part.exists() {
        std::fs::remove_file(part)?;
    }
    db.execute("vacuum into ?1", [part.to_string_lossy()])?;
    // SQLite doesn't wait for this copy to reach the disk.
    std::fs::OpenOptions::new()
        .write(true)
        .open(part)?
        .sync_all()?;
    std::fs::rename(part, copy)?;
    Ok(())
}

/// Deletes the copies made before updates, cut-off ones too. Each one holds words the file held
/// then. Every copy is tried, whatever happens to the others.
pub fn delete_copies(folder: &Path) -> Answer<()> {
    delete_copies_with(folder, |path| std::fs::remove_file(path))
}

fn delete_copies_with(folder: &Path, remove: impl Fn(&Path) -> std::io::Result<()>) -> Answer<()> {
    let unread = |e: std::io::Error| format!("{} couldn't be read: {e}", folder.display());
    let mut stuck = Vec::new();
    for entry in std::fs::read_dir(folder).map_err(unread)? {
        let path = entry.map_err(unread)?.path();
        let name = path.file_name().unwrap_or_default().to_string_lossy();
        let whole = name.strip_suffix(".part").unwrap_or(&name);
        let copy = whole.contains("-before-update-") && whole.ends_with(".db") && !path.is_dir();
        if let Some(e) = copy.then(|| remove(&path).err()).flatten() {
            stuck.push(format!("{} ({e})", path.display()));
        }
    }
    if stuck.is_empty() {
        return Ok(());
    }
    stuck.sort();
    Err(format!("These couldn't be deleted: {}", stuck.join(", ")))
}

pub struct Db(Mutex<Connection>);

#[derive(Deserialize)]
pub struct Statement {
    sql: String,
    #[serde(default)]
    params: Vec<Value>,
}

type Answer<T> = Result<T, String>;

fn said(error: rusqlite::Error) -> String {
    match error {
        rusqlite::Error::SqliteFailure(_, Some(message)) => message,
        other => other.to_string(),
    }
}

struct Param<'a>(&'a Value);

impl rusqlite::ToSql for Param<'_> {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        Ok(match self.0 {
            Value::Null => ToSqlOutput::Owned(Sql::Null),
            Value::Bool(b) => ToSqlOutput::Owned(Sql::Integer(i64::from(*b))),
            Value::Number(n) => ToSqlOutput::Owned(match n.as_i64() {
                Some(i) => Sql::Integer(i),
                None => Sql::Real(n.as_f64().unwrap_or(0.0)),
            }),
            Value::String(s) => ToSqlOutput::Borrowed(ValueRef::Text(s.as_bytes())),
            other => ToSqlOutput::Owned(Sql::Text(other.to_string())),
        })
    }
}

fn to_json(value: ValueRef<'_>) -> Value {
    match value {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(i) => i.into(),
        ValueRef::Real(f) => f.into(),
        ValueRef::Text(t) | ValueRef::Blob(t) => String::from_utf8_lossy(t).into_owned().into(),
    }
}

/// The two functions the schema's rules call.
fn add_functions(db: &Connection) -> Answer<()> {
    let flags = FunctionFlags::SQLITE_UTF8 | FunctionFlags::SQLITE_DETERMINISTIC;
    for (name, read) in [
        (
            "numbers_in",
            crate::numbers::numbers_in as fn(&str) -> Vec<String>,
        ),
        ("claims_in", crate::numbers::claims_in),
    ] {
        db.create_scalar_function(name, 1, flags, move |ctx| {
            let text = ctx.get::<Option<String>>(0)?.unwrap_or_default();
            Ok(Value::from(read(&text)).to_string())
        })
        .map_err(said)?;
    }
    Ok(())
}

/// Moves a database kept under another path to a new one, once. A file that is already there is
/// never written over, and nothing moves while another app has the old one open: what that app
/// saved afterwards would be lost.
pub fn bring_over(old: &Path, new: &Path) -> Answer<()> {
    if new.exists() || !old.exists() {
        return Ok(());
    }
    let from = Connection::open(old).map_err(said)?;
    from.busy_timeout(Duration::from_millis(500))
        .map_err(said)?;
    // Leaving this mode puts the journal back into the file, and only works for the last one there.
    from.pragma_update(None, "journal_mode", "delete")
        .map_err(|e| match e.sqlite_error_code() {
            Some(ErrorCode::DatabaseBusy | ErrorCode::DatabaseLocked) => STILL_OPEN.to_owned(),
            _ => said(e),
        })?;
    drop(from);
    std::fs::rename(old, new)
        .map_err(|e| format!("Your data couldn't be moved to its new place: {e}"))
}

impl Db {
    pub fn open(path: &Path) -> Answer<Self> {
        Self::prepare(Connection::open(path).map_err(said)?, path)
    }

    fn prepare(mut db: Connection, path: &Path) -> Answer<Self> {
        add_functions(&db)?;
        let done: usize = db
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .map_err(said)?;
        copy_before_update(&db, path, done)?;
        db.pragma_update(None, "journal_mode", "wal")
            .map_err(said)?;
        db.pragma_update(None, "foreign_keys", true).map_err(said)?;
        for (i, sql) in MIGRATIONS.iter().enumerate().skip(done) {
            let tx = db.transaction().map_err(said)?;
            tx.execute_batch(sql).map_err(said)?;
            tx.pragma_update(None, "user_version", i + 1)
                .map_err(said)?;
            tx.commit().map_err(said)?;
        }
        Ok(Self(Mutex::new(db)))
    }

    fn with<T>(&self, work: impl FnOnce(&mut Connection) -> rusqlite::Result<T>) -> Answer<T> {
        let mut db = self.0.lock().unwrap_or_else(|broken| broken.into_inner());
        work(&mut db).map_err(said)
    }

    pub fn all(&self, statement: &Statement) -> Answer<Vec<Map<String, Value>>> {
        self.with(|db| {
            let mut query = db.prepare_cached(&statement.sql)?;
            let names: Vec<String> = query
                .column_names()
                .iter()
                .map(|n| (*n).to_owned())
                .collect();
            let mut rows = query.query(params_from_iter(statement.params.iter().map(Param)))?;
            let mut found = Vec::new();
            while let Some(row) = rows.next()? {
                let mut one = Map::new();
                for (i, name) in names.iter().enumerate() {
                    one.insert(name.clone(), to_json(row.get_ref(i)?));
                }
                found.push(one);
            }
            Ok(found)
        })
    }

    /// All of them, or none of them.
    pub fn batch(&self, statements: &[Statement]) -> Answer<()> {
        self.with(|db| {
            let tx = db.transaction()?;
            for s in statements {
                tx.prepare_cached(&s.sql)?
                    .execute(params_from_iter(s.params.iter().map(Param)))?;
            }
            tx.commit()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::{Seek, SeekFrom, Write};

    fn run(sql: &str, params: Value) -> Statement {
        serde_json::from_value(json!({ "sql": sql, "params": params })).unwrap()
    }

    fn with_a_fact(path: &Path) -> Db {
        let db = Db::open(path).unwrap();
        db.batch(&[
            run("insert into places (id, kind, name, created_at) values ('p', 'work', 'Ferry line', 'now')", json!([])),
            run("insert into facts (id, place_id, text, created_at) values ('f', 'p', ?, 'now')", json!(["Cut waits by 40%"])),
            run("insert into resumes (id, created_at) values ('r', 'now')", json!([])),
        ])
        .unwrap();
        db
    }

    #[test]
    fn keeps_what_was_saved_and_runs_each_migration_once() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("applitari.db");
        drop(with_a_fact(&path));
        let rows = Db::open(&path)
            .unwrap()
            .all(&run(
                "select text, 1 as one, null as none from facts where id = ?",
                json!(["f"]),
            ))
            .unwrap();
        assert_eq!(
            json!(rows),
            json!([{ "text": "Cut waits by 40%", "one": 1, "none": null }])
        );
    }

    #[test]
    fn brings_a_file_over_once_and_never_over_another() {
        let folder = tempfile::tempdir().unwrap();
        let old = folder.path().join("vocatari.db");
        let new = folder.path().join("applitari.db");
        let facts = |db: &Db| json!(db.all(&run("select text from facts", json!([]))).unwrap());
        bring_over(&old, &new).unwrap();
        assert!(!new.exists());

        // Still open somewhere, so nothing moves and what is saved next is kept too.
        let open = with_a_fact(&old);
        assert_eq!(bring_over(&old, &new), Err(STILL_OPEN.to_owned()));
        assert!(!new.exists());
        open.batch(&[run("update facts set text = 'Cut waits by 45%'", json!([]))])
            .unwrap();
        drop(open);
        bring_over(&old, &new).unwrap();
        assert!(!old.exists());
        let db = Db::open(&new).unwrap();
        assert_eq!(facts(&db), json!([{ "text": "Cut waits by 45%" }]));
        let done = db.all(&run("pragma user_version", json!([]))).unwrap();
        assert_eq!(json!(done), json!([{ "user_version": MIGRATIONS.len() }]));

        db.batch(&[run("update facts set text = 'Newer'", json!([]))])
            .unwrap();
        drop(with_a_fact(&old));
        bring_over(&old, &new).unwrap();
        assert!(old.exists());
        assert_eq!(facts(&db), json!([{ "text": "Newer" }]));
    }

    #[test]
    fn an_older_file_keeps_its_applications_and_their_answers() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("applitari.db");
        let old = Connection::open(&path).unwrap();
        add_functions(&old).unwrap();
        old.execute_batch(MIGRATIONS[0]).unwrap();
        old.execute_batch(
            "pragma user_version = 1;
            insert into jobs (id, company, title, posting, found_at) values ('j', 'Tidewell', 'Engineer', '', 'now');
            insert into resumes (id, job_id, created_at) values ('r', 'j', 'now');
            insert into applications (job_id, resume_id) values ('j', 'r');
            insert into application_answers (job_id, key, question, answer) values ('j', 'start', 'Start?', 'May');
            update applications set state = 'approved', approved_at = 'then';
            update applications set state = 'sent', sent_at = 'then';
            update applications set state = 'interview';",
        )
        .unwrap();
        drop(old);
        let rows = Db::open(&path)
            .unwrap()
            .all(&run(
                "select a.state, a.resume_id, a.outside, a.heard_at is not null as heard, n.answer
                from applications a join application_answers n on n.job_id = a.job_id",
                json!([]),
            ))
            .unwrap();
        assert_eq!(
            json!(rows),
            json!([{ "state": "interview", "resume_id": "r", "outside": 0, "heard": 1, "answer": "May" }])
        );
    }

    #[test]
    fn an_older_file_keeps_its_rules_as_the_first_search_and_its_jobs() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("applitari.db");
        let old = Connection::open(&path).unwrap();
        add_functions(&old).unwrap();
        old.execute_batch(MIGRATIONS[0]).unwrap();
        old.execute_batch(
            r#"pragma user_version = 1;
            update settings set value =
              '{"titles":["engineer"],"places":["Boston"],"remote":true,"minPay":120000,"avoid":["Acme"]}'
            where key = 'rules';
            insert into jobs (id, source_id, company, title, place, posting, found_at)
            values ('j', '7', 'Tidewell', 'Engineer', 'Remote in the US', '', 'then');"#,
        )
        .unwrap();
        drop(old);
        let db = Db::open(&path).unwrap();
        let rows = |sql: &str| json!(db.all(&run(sql, json!([]))).unwrap());
        assert_eq!(
            rows("select titles, places, remote, min_pay from searches"),
            json!([{ "titles": "[\"engineer\"]", "places": "[\"Boston\"]", "remote": 1, "min_pay": 120000 }])
        );
        assert_eq!(
            rows("select value from settings where key in ('rules', 'never_show')"),
            json!([{ "value": "[\"Acme\"]" }])
        );
        assert_eq!(
            rows("select id, source_id, remote, public_list, first_posted_at from jobs"),
            json!([{ "id": "j", "source_id": "7", "remote": 1, "public_list": null, "first_posted_at": null }])
        );
    }

    #[test]
    fn an_older_file_keeps_the_companies_it_followed_and_their_jobs() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("applitari.db");
        let old = Connection::open(&path).unwrap();
        add_functions(&old).unwrap();
        old.pragma_update(None, "foreign_keys", true).unwrap();
        for sql in &MIGRATIONS[..9] {
            old.execute_batch(sql).unwrap();
        }
        old.execute_batch(
            "pragma user_version = 9;
            insert into boards (id, kind, token, company, created_at, checked_at, problem, unfollowed_at) values
                ('b', 'lever', 'tidewell', 'Tidewell', 'then', 'later', null, null),
                ('a', 'ashby', 'ashgrove', 'Ashgrove', 'then', null, 'Broken.', 'now');
            insert into jobs (id, board_id, source_id, company, title, posting, found_at) values
                ('j', 'b', '7', 'Tidewell', 'Engineer', '', 'now'),
                ('k', 'a', '7', 'Ashgrove', 'Baker', '', 'now'),
                ('p', null, null, 'Pasted', 'Sailor', '', 'now');
            insert into applications (job_id, state) values ('j', 'ready');",
        )
        .unwrap();
        let rows = |db: &Connection, sql: &str| {
            let mut asked = db.prepare(sql).unwrap();
            let wide = asked.column_count();
            let read = asked.query_map([], |row| {
                (0..wide)
                    .map(|i| row.get(i))
                    .collect::<rusqlite::Result<Vec<rusqlite::types::Value>>>()
            });
            read.unwrap().collect::<rusqlite::Result<Vec<_>>>().unwrap()
        };
        let all = ["boards", "jobs", "applications"]
            .map(|table| format!("select rowid, * from {table} order by rowid"));
        let before = all.each_ref().map(|sql| rows(&old, sql));
        drop(old);

        drop(Db::open(&path).unwrap());
        let new = Connection::open(&path).unwrap();
        add_functions(&new).unwrap();
        assert_eq!(all.each_ref().map(|sql| rows(&new, sql)), before);
        assert!(rows(&new, "pragma foreign_key_check").is_empty());
        new.pragma_update(None, "foreign_keys", true).unwrap();
        new.execute_batch("delete from boards where id = 'a'")
            .unwrap();
        let apart = "select 1 from jobs where id = 'k' and board_id is null";
        assert_eq!(rows(&new, apart).len(), 1);
    }

    /// A file as an older app left it, one step in, with a job in it.
    fn an_older_file(path: &Path) {
        let old = Connection::open(path).unwrap();
        add_functions(&old).unwrap();
        old.execute_batch(MIGRATIONS[0]).unwrap();
        old.execute_batch(
            "pragma user_version = 1;
            insert into jobs (id, company, title, posting, found_at) values ('j', 'Tidewell', 'Engineer', '', 'now');",
        )
        .unwrap();
    }

    fn companies_and_version(path: &Path) -> (String, usize) {
        Connection::open(path)
            .unwrap()
            .query_row(
                "select company, user_version from jobs, pragma_user_version",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap()
    }

    fn files_in(folder: &Path) -> Vec<String> {
        let mut names: Vec<String> = std::fs::read_dir(folder)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn keeps_a_copy_of_an_older_file_before_updating_it() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("applitari.db");
        an_older_file(&path);
        // The job is only in the write-ahead log while this other connection stays open.
        let other = Connection::open(&path).unwrap();
        other.pragma_update(None, "journal_mode", "wal").unwrap();
        other
            .execute("update jobs set company = 'Ferry line'", [])
            .unwrap();
        drop(Db::open(&path).unwrap());
        let copy = folder.path().join("applitari-before-update-1.db");
        assert_eq!(companies_and_version(&copy), ("Ferry line".to_owned(), 1));
        assert_eq!(
            companies_and_version(&path),
            ("Ferry line".to_owned(), MIGRATIONS.len())
        );
    }

    #[test]
    fn deletes_every_copy_made_before_an_update_and_nothing_else() {
        let folder = tempfile::tempdir().unwrap();
        let kept = [
            "applitari.db",
            "applitari.db-wal",
            "before-update.db",
            "notes.txt",
            "resume.part",
        ];
        let copies = [
            "applitari-before-update-1.db",
            "applitari-before-update-1.db.part",
            "applitari-before-update-2.db",
            "vocatari-before-update-1.db",
        ];
        for name in kept.iter().chain(&copies) {
            std::fs::write(folder.path().join(name), "words").unwrap();
        }
        let inside = folder.path().join("older");
        std::fs::create_dir(&inside).unwrap();
        std::fs::write(inside.join(copies[0]), "words").unwrap();
        delete_copies(folder.path()).unwrap();
        let mut left = kept.to_vec();
        left.push("older");
        left.sort();
        assert_eq!(files_in(folder.path()), left);
        assert_eq!(files_in(&inside), [copies[0]]);
        delete_copies(folder.path()).unwrap();
        assert_eq!(files_in(folder.path()), left);
    }

    #[test]
    fn tries_every_copy_and_names_all_that_could_not_be_deleted() {
        let folder = tempfile::tempdir().unwrap();
        for name in [
            "applitari-before-update-1.db",
            "applitari-before-update-2.db",
            "applitari-before-update-3.db",
        ] {
            std::fs::write(folder.path().join(name), "words").unwrap();
        }
        let error = delete_copies_with(folder.path(), |path| {
            if path.ends_with("applitari-before-update-2.db") {
                std::fs::remove_file(path)
            } else {
                Err(std::io::Error::other("in use"))
            }
        })
        .unwrap_err();
        let stuck = |n: u8| {
            let name = format!("applitari-before-update-{n}.db");
            format!("{} (in use)", folder.path().join(name).display())
        };
        assert_eq!(
            error,
            format!("These couldn't be deleted: {}, {}", stuck(1), stuck(3))
        );
        assert_eq!(
            files_in(folder.path()),
            [
                "applitari-before-update-1.db",
                "applitari-before-update-3.db"
            ]
        );
    }

    #[test]
    fn makes_no_copy_of_a_new_file_or_one_that_is_up_to_date() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("applitari.db");
        drop(with_a_fact(&path));
        drop(Db::open(&path).unwrap());
        assert_eq!(files_in(folder.path()), ["applitari.db"]);
    }

    #[test]
    fn changes_nothing_when_the_copy_cannot_be_written() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("applitari.db");
        an_older_file(&path);
        // A folder with something in it can't be replaced by the copy.
        let in_the_way = folder.path().join("applitari-before-update-1.db");
        std::fs::create_dir_all(in_the_way.join("kept")).unwrap();
        let before = std::fs::read(&path).unwrap();
        let error = Db::open(&path).err().unwrap();
        assert!(
            error.starts_with(
                "Your data couldn't be copied before the update, so nothing was changed."
            ),
            "{error}"
        );
        assert_eq!(std::fs::read(&path).unwrap(), before);
        assert_eq!(
            files_in(folder.path()),
            ["applitari-before-update-1.db", "applitari.db"]
        );
    }

    #[test]
    fn keeps_the_last_copy_until_a_new_one_is_whole() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("applitari.db");
        let copy = folder.path().join("applitari-before-update-1.db");
        an_older_file(&copy);
        an_older_file(&path);
        let (page, size): (u64, u64) = Connection::open(&path)
            .unwrap()
            .query_row(
                "select rootpage, page_size from sqlite_schema, pragma_page_size where name = 'jobs'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        // A damaged page stops the copy part of the way through.
        let mut file = std::fs::OpenOptions::new().write(true).open(&path).unwrap();
        file.seek(SeekFrom::Start((page - 1) * size)).unwrap();
        file.write_all(&vec![0xff; size as usize]).unwrap();
        drop(file);
        let error = Db::open(&path).err().unwrap();
        assert!(error.starts_with("Your data couldn't be copied"), "{error}");
        assert_eq!(companies_and_version(&copy), ("Tidewell".to_owned(), 1));
    }

    #[test]
    fn replaces_an_earlier_copy_with_the_new_one() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("applitari.db");
        let copy = folder.path().join("applitari-before-update-1.db");
        an_older_file(&copy);
        an_older_file(&path);
        Connection::open(&path)
            .unwrap()
            .execute("update jobs set company = 'Ferry line'", [])
            .unwrap();
        drop(Db::open(&path).unwrap());
        assert_eq!(companies_and_version(&copy), ("Ferry line".to_owned(), 1));
    }

    #[test]
    fn refuses_a_number_the_fact_does_not_have_and_undoes_the_whole_batch() {
        let folder = tempfile::tempdir().unwrap();
        let db = with_a_fact(&folder.path().join("applitari.db"));
        let line = |id: &str, at: i64, text: &str| {
            run(
                "insert into resume_lines (id, resume_id, fact_id, position, text) values (?, 'r', 'f', ?, ?)",
                json!([id, at, text]),
            )
        };
        let error = db
            .batch(&[
                line("a", 1, "Cut waits by 40 percent"),
                line("b", 2, "Cut waits by 90%"),
            ])
            .unwrap_err();
        assert_eq!(error, "That line states a number its fact doesn't have.");
        let left = db
            .all(&run("select count(*) as n from resume_lines", json!([])))
            .unwrap();
        assert_eq!(json!(left), json!([{ "n": 0 }]));
    }
}
