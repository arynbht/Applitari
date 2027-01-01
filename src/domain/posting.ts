/** A job as its source lists it, before anyone has read it. The same shape for every source. */
export interface Posting {
  /** The source's own id for it. */
  sourceId: string;
  /** Where to apply. Always https. */
  url: string;
  title: string;
  /** "Boston", "Remote in the US", or empty. */
  place: string;
  remote: boolean;
  /** For a whole year, or null when the source doesn't give that. */
  payMin: number | null;
  payMax: number | null;
  /** The currency of those two, as three letters. US dollars when it isn't here. */
  payCurrency?: string;
  /** Pay in the source's own terms when it isn't for a year, such as "$60 an hour". */
  paySaid?: string;
  /** Dates as ISO times. Each is there only when the source gave a sensible one. */
  firstPostedAt?: string;
  updatedAt?: string;
  closesAt?: string;
  /** The posting as plain text, with its line breaks. */
  text: string;
  /** Its words are a question of their own that wasn't asked, so it can't be kept as a new job. */
  wordless?: true;
}

/** A job on a public list, where every job can be a different company's. */
export interface ListedPosting extends Posting {
  company: string;
}

/** One thing the person is looking for. */
export interface Search {
  id: string;
  name: string;
  /** Words a title has to have one of. Empty means any title. */
  titles: string[];
  /** Words a place has to have one of. Empty, without `remote`, means anywhere. */
  places: string[];
  /** Remote jobs count, wherever they are. */
  remote: boolean;
  /** The least a year's pay may be. A job that gives no yearly pay in the same currency still passes. */
  minPay: number | null;
  payCurrency: string;
}

/** Whether a place someone wrote says the job is remote. */
export const saysRemote = (place: string): boolean => /(?<!\b(?:no|not|non)[ -])\bremote\b/i.test(place);
