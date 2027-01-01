import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import base from "../../migrations/0001_base.sql?raw";
import applied from "../../migrations/0002_applied.sql?raw";
import searches from "../../migrations/0003_searches.sql?raw";
import putBack from "../../migrations/0004_put_back.sql?raw";
import startAndVersions from "../../migrations/0005_start_and_versions.sql?raw";
import letters from "../../migrations/0006_letters.sql?raw";
import rulesAndRoles from "../../migrations/0007_rules_and_roles.sql?raw";
import places from "../../migrations/0008_places.sql?raw";
import keptWords from "../../migrations/0009_kept_words.sql?raw";
import moreSources from "../../migrations/0010_more_sources.sql?raw";
import { claimsIn, numbersIn } from "@/domain/numbers";
import type { Db, Param, Statement } from "./db";

/** The same migrations the installed app runs, in the same order. */
const MIGRATIONS = [
  base,
  applied,
  searches,
  putBack,
  startAndVersions,
  letters,
  rulesAndRoles,
  places,
  keptWords,
  moreSources,
];

/** A real SQLite in memory, with the real rules. The sample and every test run on it. */
export async function memoryDb(locateFile?: (file: string) => string): Promise<Db> {
  const { db, upgrade } = await olderDb(0, locateFile);
  upgrade();
  return db;
}

/** A database as an older version left it, and a way to bring it up to date as the app does. */
export async function olderDb(version: number, locateFile?: (file: string) => string) {
  const sqlite: SqlJsStatic = await initSqlJs(locateFile ? { locateFile } : {});
  const db = new sqlite.Database();
  db.create_function("numbers_in", (text: string | null) => JSON.stringify(numbersIn(text ?? "")));
  db.create_function("claims_in", (text: string | null) => JSON.stringify(claimsIn(text ?? "")));
  db.run("pragma foreign_keys = on");
  const run = (migrations: string[]) => {
    for (const sql of migrations) {
      db.exec("begin");
      db.exec(sql);
      db.exec("commit");
    }
  };
  run(MIGRATIONS.slice(0, version));
  return { db: wrap(db), upgrade: () => run(MIGRATIONS.slice(version)) };
}

const plain = (params: Param[] = []) => params.map((p) => (typeof p === "boolean" ? Number(p) : p));

function wrap(db: Database): Db {
  return {
    async all<T>(sql: string, params?: Param[]) {
      const query = db.prepare(sql, plain(params));
      try {
        const rows: T[] = [];
        while (query.step()) rows.push(query.getAsObject() as T);
        return rows;
      } finally {
        query.free();
      }
    },
    async batch(statements: Statement[]) {
      db.run("begin");
      try {
        for (const { sql, params } of statements) db.run(sql, plain(params));
        db.run("commit");
      } catch (error) {
        db.run("rollback");
        throw error;
      }
    },
  };
}
