// Reads a table from an .xlsx (first sheet) or a .csv file without a library. Returns an array of rows (arrays of strings).
const td = new TextDecoder('utf-8');
async function inflate(bytes) { const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()); }
/** name -> bytes for every file of a zip (stored or deflated). */
async function unzip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf); let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('zip');
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true), out = new Map();
  for (let i = 0; i < n; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('zip');
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), name = td.decode(u.subarray(p + 46, p + 46 + nl));
    const ln = v.getUint16(lo + 26, true), lx = v.getUint16(lo + 28, true), data = u.subarray(lo + 30 + ln + lx, lo + 30 + ln + lx + csize);
    out.set(name, { method, data }); p += 46 + nl + xl + cl;
  }
  return out;
}
const read = async f => f ? new Uint8Array(f.method === 0 ? f.data : await inflate(f.data)) : null;
const colNo = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
async function xlsxRows(buf) {
  const files = await unzip(buf), xml = async name => { const b = await read(files.get(name)); return b ? new DOMParser().parseFromString(td.decode(b), 'application/xml') : null; };
  const ss = await xml('xl/sharedStrings.xml'), strings = ss ? [...ss.getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const sheetName = [...files.keys()].filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]))[0];
  const doc = sheetName && await xml(sheetName); if (!doc) throw new Error('sheet');
  const rows = [];
  for (const r of doc.getElementsByTagName('row')) {
    const row = []; for (const c of r.getElementsByTagName('c')) {
      const t = c.getAttribute('t'), vEl = c.getElementsByTagName('v')[0]; let val = '';
      if (t === 's') val = strings[+vEl?.textContent] ?? ''; else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join(''); else val = vEl?.textContent ?? '';
      if (t !== 's' && t !== 'inlineStr' && t !== 'str' && /^-?\d+\.0+$/.test(val)) val = val.replace(/\.0+$/, '');
      row[colNo(c.getAttribute('r') || 'A1')] = String(val).trim();
    }
    rows.push([...row].map(x => x ?? ''));
  }
  return rows;
}
function csvRows(text) {
  text = text.replace(/^\uFEFF/, ''); const first = text.split(/\r?\n/, 1)[0], d = [',', ';', '\t'].map(c => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === d) { row.push(cur.trim()); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur.trim()); rows.push(row); row = []; cur = ''; } else cur += ch; }
  if (cur || row.length) { row.push(cur.trim()); rows.push(row); } return rows;
}
/** File -> rows (empty rows removed). Throws when the file cannot be read. */
export async function readTable(file) {
  const buf = await file.arrayBuffer(), isZip = new Uint8Array(buf, 0, 2).join() === '80,75';
  const rows = isZip ? await xlsxRows(buf) : csvRows(td.decode(buf));
  return rows.filter(r => r.some(x => String(x).trim()));
}
