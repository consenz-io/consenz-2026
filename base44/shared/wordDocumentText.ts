// Reads the text of a Word document (.docx) without any external dependency:
// a .docx is a ZIP archive, and its body lives in word/document.xml.
// The archive is read through its central directory and inflated with the
// runtime's built-in DecompressionStream, then the XML is flattened to text.

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const DOCUMENT_ENTRY = 'word/document.xml';

export function isWordFile(fileName) {
  return typeof fileName === 'string' && /\.docx?$/i.test(fileName.trim());
}

function findEndOfCentralDirectory(view) {
  const min = Math.max(0, view.byteLength - 66000);
  for (let offset = view.byteLength - 22; offset >= min; offset--) {
    if (view.getUint32(offset, true) === EOCD_SIGNATURE) return offset;
  }
  return -1;
}

async function readZipEntry(bytes, entryName) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEndOfCentralDirectory(view);
  if (eocd < 0) return null;

  const entries = view.getUint16(eocd + 10, true);
  const decoder = new TextDecoder();
  let pointer = view.getUint32(eocd + 16, true);

  for (let i = 0; i < entries; i++) {
    if (view.getUint32(pointer, true) !== CENTRAL_SIGNATURE) return null;
    const method = view.getUint16(pointer + 10, true);
    const compressedSize = view.getUint32(pointer + 20, true);
    const nameLength = view.getUint16(pointer + 28, true);
    const extraLength = view.getUint16(pointer + 30, true);
    const commentLength = view.getUint16(pointer + 32, true);
    const localOffset = view.getUint32(pointer + 42, true);
    const name = decoder.decode(bytes.subarray(pointer + 46, pointer + 46 + nameLength));

    if (name === entryName) {
      if (view.getUint32(localOffset, true) !== LOCAL_SIGNATURE) return null;
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) return decoder.decode(compressed);
      if (method !== 8) return null;
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(stream).text();
    }

    pointer += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

function decodeEntities(text) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&');
}

function cellText(cellXml) {
  return decodeEntities(cellXml.replace(/<[^>]+>/g, ''))
    .replace(/[ \t\u00a0]+/g, ' ')
    .trim();
}

// Tables become one readable line per row, cells separated by " | ", so the
// relation between a value and its heading survives the conversion.
function flattenTables(xml) {
  return xml.replace(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g, (table) => {
    const rows = table
      .split('</w:tr>')
      .map(row => row.split('</w:tc>').map(cellText).filter(Boolean).join(' | '))
      .filter(Boolean);
    return `\n${rows.join('\n')}\n`;
  });
}

function xmlToText(xml) {
  const flattened = flattenTables(xml)
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<w:cr\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:p\b[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '');

  return decodeEntities(flattened)
    .split('\n')
    .map(line => line.replace(/[ \t\u00a0]+/g, ' ').replace(/ \| $/, ' |').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Returns the document body as plain text, or null when the file is not a
 * readable .docx (a legacy .doc, a corrupt archive, or a missing body).
 */
export async function extractWordText(bytes) {
  const xml = await readZipEntry(bytes, DOCUMENT_ENTRY);
  if (!xml) return null;
  const text = xmlToText(xml);
  return text || null;
}