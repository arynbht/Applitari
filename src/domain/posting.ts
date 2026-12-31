/** A job as its board lists it, before anyone has read it. The same shape for every board. */
export interface Posting {
  /** The board's own id for it. */
  sourceId: string;
  /** Where to apply. Always https. */
  url: string;
  title: string;
  /** "Boston", "Remote in the US", or empty. */
  place: string;
  remote: boolean;
  payMin: number | null;
  payMax: number | null;
  /** The posting as plain text, with its line breaks. */
  text: string;
}

/** What the person will consider. Kept in settings under "rules". */
export interface Rules {
  /** Words a title has to have one of. Empty means any title. */
  titles: string[];
  /** Words a place has to have one of. Empty means any place. */
  places: string[];
  /** Remote jobs pass whatever `places` says. */
  remote: boolean;
  /** The least a year's pay may be. A job that gives no pay still passes. */
  minPay: number | null;
  /** Companies never to show. */
  avoid: string[];
}
