export type Param = string | number | boolean | null;

export interface Statement {
  sql: string;
  params?: Param[];
}

/** The database, whichever one is running: the app's file, or one in memory for the sample. */
export interface Db {
  all: <T>(sql: string, params?: Param[]) => Promise<T[]>;
  /** Runs all of them, or none of them. */
  batch: (statements: Statement[]) => Promise<void>;
}

type Row = Record<string, Param | undefined>;

const filled = (row: Row) => Object.entries(row).filter((e): e is [string, Param] => e[1] !== undefined);

export function insert(table: string, row: Row): Statement {
  const cells = filled(row);
  return {
    sql: `insert into ${table} (${cells.map(([name]) => name).join(", ")}) values (${cells.map(() => "?").join(", ")})`,
    params: cells.map(([, value]) => value),
  };
}

export function update(table: string, row: Row, where: Row): Statement {
  const cells = filled(row);
  const keys = filled(where);
  return {
    sql: `update ${table} set ${cells.map(([n]) => `${n} = ?`).join(", ")} where ${keys.map(([n]) => `${n} = ?`).join(" and ")}`,
    params: [...cells, ...keys].map(([, value]) => value),
  };
}

export const newId = (): string => crypto.randomUUID();
