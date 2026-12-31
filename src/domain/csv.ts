/** Excel reads a file as plain letters, without accents, unless it starts with this. */
const BYTE_ORDER_MARK = "\uFEFF";

/** A cell that starts like this can run as a formula when the file is opened. A posting's words could. */
const RUNS = /^[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]|^[\t\r\n]/u;

/** Where a spreadsheet splits cells at ";" or a tab, a formula could start in the middle of one. */
const RUNS_INSIDE = /(?<=;|[^]\t)(?=[=+\-@＝＋－＠])/gu;

/** Quoted, with a mark in front that makes a spreadsheet read it as words. */
function cell(text: string): string {
  const words = text.replace(RUNS_INSIDE, "'");
  return `"${(RUNS.test(text) ? `'${words}` : words).replaceAll('"', '""')}"`;
}

/** Rows as a file any spreadsheet opens. */
export const csv = (rows: string[][]): string =>
  BYTE_ORDER_MARK + rows.map((row) => `${row.map(cell).join(",")}\r\n`).join("");
