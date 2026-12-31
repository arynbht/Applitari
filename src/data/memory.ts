import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import base from "../../migrations/0001_base.sql?raw";
import { claimsIn, numbersIn } from "@/domain/numbers";
import type { Db, Param, Statement } from "./db";

/** The same migrations the installed app runs, in the same order. */
const MIGRATIONS = [base];

/** A real SQLite in memory, with the real rules. The sample and every test run on it. */
export async function memoryDb(locateFile?: (file: string) => string): Promise<Db> {
  const sqlite: SqlJsStatic = await initSqlJs(locateFile ? { locateFile } : {});
  const db = new sqlite.Database();
  db.create_function("numbers_in", (text: string | null) => JSON.stringify(numbersIn(text ?? "")));
  db.create_function("claims_in", (text: string | null) => JSON.stringify(claimsIn(text ?? "")));
  db.run("pragma foreign_keys = on");
  for (const sql of MIGRATIONS) db.exec(sql);
  return wrap(db);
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
