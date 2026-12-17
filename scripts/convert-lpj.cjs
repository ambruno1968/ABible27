const fs = require('node:fs');
const path = require('node:path');

const lpjPath = process.argv[2];
const outPath = process.argv[3] || path.resolve(__dirname, '../data/default_bible.json');
const versionLabel = process.argv[4] || 'NR 2006';
const booksPath = path.resolve(__dirname, '../data/books.json');

if (!lpjPath || !fs.existsSync(lpjPath)) {
  console.error('Uso: node convert-lpj.cjs <percorso_file.lpj> [output.json]');
  process.exit(1);
}

const books = JSON.parse(fs.readFileSync(booksPath, 'utf8'));
const bookById = new Map(books.map((b) => [b.id, b]));

const buf = fs.readFileSync(lpjPath);
const genIdx = buf.indexOf('Nel principio');
if (genIdx < 0) {
  throw new Error('Impossibile trovare l\'inizio del testo biblico nel file .lpj');
}
const lptIdx = buf.lastIndexOf('<lpt>', genIdx);
const anchor = (lptIdx > 0 && genIdx - lptIdx < 500) ? lptIdx : genIdx;
const txtStart = buf.readUInt32BE(anchor - 40);
if (txtStart !== anchor) {
  throw new Error(`Header .lpj non allineato: txtStart=${txtStart}, anchor=${anchor}`);
}
const chapTable = buf.readUInt32BE(anchor - 36);
const verseTable = buf.readUInt32BE(anchor - 32);
const verseTableEnd = buf.readUInt32BE(anchor - 28);

function decodeEntities(str) {
  return str
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function cleanVerseHtml(raw) {
  return decodeEntities(
    raw
      .replace(/\u0000/g, '')
      .replace(/<lpt>[\s\S]*?<\/lpt>/gi, '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

const result = [];
let chapCursor = chapTable + 73;
let verseIdx = 0;

for (let lpBookId = 1; lpBookId <= 73; lpBookId++) {
  const numChapters = buf[chapTable + (lpBookId - 1)];
  if (numChapters === 0) continue;

  const bookMeta = bookById.get(lpBookId);
  if (!bookMeta) {
    throw new Error(`Book ID ${lpBookId} non trovato in books.json`);
  }
  if (bookMeta.chapters !== numChapters) {
    console.warn(`Avviso capitoli per ${bookMeta.name}: books.json=${bookMeta.chapters}, lpj=${numChapters}`);
  }

  for (let ch = 1; ch <= numChapters; ch++) {
    const numVerses = buf[chapCursor++];
    for (let v = 1; v <= numVerses; v++) {
      const startOff = buf.readUInt32BE(verseTable + verseIdx * 4);
      const endOff = (verseIdx + 1) * 4 < (verseTableEnd - verseTable)
        ? buf.readUInt32BE(verseTable + (verseIdx + 1) * 4)
        : chapTable;

      // Some .lpj files store the last verse end at chapTable
      const safeEnd = endOff > startOff && endOff <= chapTable ? endOff : chapTable;
      const rawText = buf.subarray(startOff, safeEnd).toString('utf8');
      const text = cleanVerseHtml(rawText);

      result.push({
        language: 'Italian',
        version: versionLabel,
        testament: bookMeta.testament === 'AT' ? 'Old' : 'New',
        book: bookMeta.code66,
        chapter: ch,
        verse: v,
        text
      });
      verseIdx++;
    }
  }
}

fs.writeFileSync(outPath, JSON.stringify(result, null, 2), 'utf8');
console.log(`Convertiti ${result.length} versetti in ${outPath}`);
