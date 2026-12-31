/** A stretch of a posting, with the asks that quote it. A plain stretch has none. */
export interface Piece {
  text: string;
  asks: string[];
}

interface Span {
  id: string;
  from: number;
  to: number;
}

/** Splits a posting where a quote starts or ends. A quote said twice is marked where it comes first. */
export function markQuotes(posting: string, quotes: { id: string; quote: string }[]): Piece[] {
  const spans: Span[] = quotes.flatMap(({ id, quote }) => {
    const from = quote ? posting.indexOf(quote) : -1;
    return from < 0 ? [] : [{ id, from, to: from + quote.length }];
  });
  const cuts = [...new Set([0, posting.length, ...spans.flatMap((s) => [s.from, s.to])])].sort((a, b) => a - b);
  return cuts.slice(1).map((to, i) => {
    const from = cuts[i]!;
    const asks = spans.filter((s) => s.from <= from && s.to >= to).map((s) => s.id);
    return { text: posting.slice(from, to), asks };
  });
}
