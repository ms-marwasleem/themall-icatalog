// Minimal .xlsx writer (one sheet, text/number cells, right-to-left view) so the dashboard can export tables to Excel without a library. ZIP "stored" (no compression).
const enc = new TextEncoder();
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const esc = v => String(v).replace(/[&<>"\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] || '');
const col = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
function zip(files) {
  const parts = [], cen = []; let pos = 0; const u16 = n => [n & 255, n >> 8 & 255], u32 = n => [n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24];
  for (const [name, text] of files) {
    const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const head = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0, ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), 0, 0]);
    parts.push(head, nb, data);
    cen.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0, ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(pos)]), nb);
    pos += head.length + nb.length + data.length;
  }
  const cl = cen.reduce((n, x) => n + x.length, 0), end = new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(cl), ...u32(pos), 0, 0]);
  return new Blob([...parts, ...cen, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
/** sheets: [{ name, rows }] (first row of each = headers). One worksheet per entry. Returns a Blob. */
export function xlsxBook(sheets, rtl = true) {
  const used = new Set(), sd = rows => rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => v == null || v === '' ? '' : typeof v === 'number' && isFinite(v) ? `<c r="${col(x)}${y + 1}"><v>${v}</v></c>` : `<c r="${col(x)}${y + 1}" t="inlineStr"${y === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join('')}</row>`).join('');
  const names = sheets.map((x, i) => { let n = String(x.name || 'Sheet' + (i + 1)).replace(/[\\/?*\[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet' + (i + 1), k = 2, base = n; while (used.has(n.toLowerCase())) n = base.slice(0, 28) + ' ' + k++; used.add(n.toLowerCase()); return n; });
  const W = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = 'http://schemas.openxmlformats.org/', ids = sheets.map((_, i) => i + 1);
  return zip([
    ['[Content_Types].xml', `${W}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${ids.map(i => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${W}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${W}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><sheets>${ids.map(i => `<sheet name="${esc(names[i - 1])}" sheetId="${i}" r:id="rId${i}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${W}<Relationships xmlns="${NS}package/2006/relationships">${ids.map(i => `<Relationship Id="rId${i}" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('')}<Relationship Id="rId${ids.length + 1}" Type="${NS}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${W}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`],
    ...sheets.map((x, i) => [`xl/worksheets/sheet${i + 1}.xml`, `${W}<worksheet xmlns="${NS}spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}/></sheetViews><cols><col min="1" max="${Math.max(1, ...x.rows.map(r => r.length))}" width="22" customWidth="1"/></cols><sheetData>${sd(x.rows)}</sheetData></worksheet>`])
  ]);
}
/** rows: array of arrays (first row = headers). Returns a Blob. */
export const xlsx = (rows, sheet = 'Sheet1', rtl = true) => xlsxBook([{ name: sheet, rows }], rtl);
/** Saves a generated file on ANY device. Call it straight from the tap handler.
 *  iPhone / iPad (browser or installed app): the system share sheet («Save to Files», Mail, WhatsApp...), because a blob link there opens a blank page with no download.
 *  Everywhere else (and if sharing is refused): a normal download link. No spreadsheet app needs to be installed to produce the file. */
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const link = (blob, name) => { const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.rel = 'noopener'; a.style.display = 'none'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
export async function download(blob, name) {
  if (isIOS() && navigator.canShare && navigator.share) {
    try { const f = new File([blob], name, { type: blob.type || 'application/octet-stream' }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } }
    catch (e) { if (e?.name === 'AbortError') return; }
  }
  link(blob, name);
}
