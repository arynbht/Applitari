import type { Native } from "@/native/native";

/** Whether Claude has done the day's share, counted the way `ask` counts it. */
export async function limitReached({ db, now }: Native): Promise<boolean> {
  const [row] = await db.all<{ reached: number }>(
    `select (select count(*) from claude_runs where day = ?)
      >= (select cast(value as integer) from settings where key = 'daily_limit') as reached`,
    [now().toISOString().slice(0, 10)],
  );
  return row!.reached === 1;
}

export const said = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Claude Code words its own usage limit, so it is known by that word. */
export const isUsageLimit = (error: unknown) => /\blimit\b/i.test(said(error));
