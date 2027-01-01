/** A zip of a few small files, kept as they are and not squeezed: all that a Word file needs. */

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Numbers as a zip holds them, smallest byte first: [value, how many bytes]. */
function fields(...numbers: [value: number, size: 2 | 4][]): Uint8Array {
  return Uint8Array.from(
    numbers.flatMap(([value, size]) => Array.from({ length: size }, (_, i) => (value >>> (8 * i)) & 0xff)),
  );
}

function joined(parts: Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

const VERSION = 20;
/** January 1, 1980, the first day a zip can say. The real time would make two same files differ. */
const FIRST_DAY = 0x21;

/** `files` are plain names and their text, in the order they are written. */
export function zip(files: [name: string, text: string][]): Uint8Array {
  const encoder = new TextEncoder();
  const entries: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const [path, text] of files) {
    const [name, bytes] = [encoder.encode(path), encoder.encode(text)];
    const about: [number, 2 | 4][] = [
      [VERSION, 2],
      [0, 2], // flags
      [0, 2], // kept as it is
      [0, 2], // time
      [FIRST_DAY, 2],
      [crc32(bytes), 4],
      [bytes.length, 4],
      [bytes.length, 4],
      [name.length, 2],
      [0, 2], // extra
    ];
    const entry = joined([fields([0x04034b50, 4], ...about), name, bytes]);
    entries.push(entry);
    directory.push(
      // Comment, disk, and the two kinds of file marks are all empty.
      fields([0x02014b50, 4], [VERSION, 2], ...about, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]),
      name,
    );
    offset += entry.length;
  }
  const listed = joined(directory);
  const end = fields(
    [0x06054b50, 4],
    [0, 2],
    [0, 2],
    [files.length, 2],
    [files.length, 2],
    [listed.length, 4],
    [offset, 4],
    [0, 2],
  );
  return joined([...entries, listed, end]);
}
