const BIGGEST_BYTES = 5_000_000;
const MOST_PAGES = 10;

/** The words in a PDF, a line for each line. The PDF reader is only downloaded when this runs. */
export async function pdfText(bytes: Uint8Array): Promise<string> {
  if (bytes.length > BIGGEST_BYTES) throw new Error("That PDF is over 5 MB. Paste your résumé’s words instead.");
  const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
    // The build for older browsers: the window of an installed app can be a few years behind.
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  GlobalWorkerOptions.workerSrc = worker.default;
  const text = await wordsIn(getDocument({ data: bytes }));
  if (text === null) throw new Error("That PDF is over ten pages. Paste your résumé’s words instead.");
  if (!text) throw new Error("That PDF has no words in it, only a picture. Paste your résumé’s words instead.");
  return text;
}

/** Nothing when there are too many pages to be a résumé. */
async function wordsIn(loading: ReturnType<typeof import("pdfjs-dist").getDocument>): Promise<string | null> {
  try {
    const pdf = await loading.promise;
    if (pdf.numPages > MOST_PAGES) return null;
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const { items } = await (await pdf.getPage(number)).getTextContent();
      pages.push(items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join(""));
    }
    return pages.join("\n").trim();
  } catch (cause) {
    throw new Error("That file couldn’t be read as a PDF. Paste your résumé’s words instead.", { cause });
  } finally {
    await loading.destroy();
  }
}
