const LEGAL_FORM = /\b(?:inc|incorporated|llc|ltd|limited|corp|corporation|co|company|plc|gmbh)\b/g;

const bare = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}\s]/gu, "");

const joined = (text: string) => text.replace(/\s+/g, "");

/**
 * The same for one job written two ways: "Quillon Labs, Inc." on a list and "Quillon Labs" on its
 * own page. A followed company is named after its link, so spaces don't count.
 */
export function sameJobKey(company: string, title: string): string {
  const name = joined(bare(company).replace(LEGAL_FORM, "")) || joined(bare(company));
  return `${name} ${joined(bare(title))}`;
}
