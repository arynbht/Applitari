/** When a review question comes back: the longer it has been answered rightly, the later. */

/** Days until a question in each box is due. */
const WAIT = [1, 2, 4, 8, 16, 32];

/** `today` and `due` are days, such as "2026-12-09". */
export function nextReview(box: number, right: boolean, today: string): { box: number; due: string } {
  const next = right ? Math.min(box + 1, WAIT.length - 1) : 0;
  const due = new Date(`${today}T00:00:00Z`);
  due.setUTCDate(due.getUTCDate() + WAIT[next]!);
  return { box: next, due: due.toISOString().slice(0, 10) };
}
