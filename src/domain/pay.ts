/** Reads pay a person typed, such as "$110k to $130k", "110,000 - 130,000" or "120k". Empty is not given. */
export function readPay(typed: string): { min: number | null; max: number | null } {
  if (!typed.trim()) return { min: null, max: null };
  const found = [...typed.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k\b)?/gi)];
  if (found.length === 0 || found.length > 2) throw new Error("Write the pay like $110k to $130k.");
  const last = found.at(-1)!;
  const amounts = found.map(([, digits = "", k]) => {
    const amount = Number(digits.replaceAll(",", ""));
    // "110 to 130k" means thousands both times.
    return Math.round((k ?? last[2]) && amount < 1000 ? amount * 1000 : amount);
  });
  return { min: Math.min(...amounts), max: Math.max(...amounts) };
}
