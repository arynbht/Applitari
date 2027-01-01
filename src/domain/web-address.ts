/** What was typed as a web address, with https where nothing was said. Nothing when it isn't one. */
export function webAddress(typed: string): string | null {
  const said = typed.trim();
  const address = /^[a-z][a-z\d+.-]*:\/\//i.test(said) ? said : `https://${said}`;
  if (!/^https?:/i.test(address) || /\s/.test(address) || !URL.canParse(address)) return null;
  return new URL(address).hostname.includes(".") ? address : null;
}
