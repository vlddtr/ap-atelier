// extract-lib.js — funcții comune de extragere text, partajate de extract.js și check-facts.js.
// Dependențe (o singură dată într-un folder de lucru): npm i pdf-parse@1.1.1 mammoth
const fs = require('fs');
const path = require('path');

async function quiet(fn) { const l = console.log, w = console.warn; console.log = () => {}; console.warn = () => {}; try { return await fn(); } finally { console.log = l; console.warn = w; } }

// textul unui PDF pe pagini (o intrare per pagină)
async function pdfPages(file) {
  const pdf = require('pdf-parse'); const pages = [];
  const d = await quiet(() => pdf(fs.readFileSync(file), { pagerender: pg => pg.getTextContent().then(tc => { const s = tc.items.map(i => i.str).join(' ').replace(/\s+/g, ' ').trim(); pages.push(s); return s; }) }));
  while (pages.length < d.numpages) pages.push('');
  return pages;
}

async function fullText(file) {
  const ext = path.extname(file).toLowerCase();
  const buf = fs.readFileSync(file);
  if (ext === '.pdf') {
    const pdf = require('pdf-parse');
    const d = await quiet(() => pdf(buf));
    return { text: d.text, pages: d.numpages };
  }
  if (ext === '.docx') {
    const mammoth = require('mammoth');
    const r = await mammoth.extractRawText({ buffer: buf });
    return { text: r.value, pages: null };
  }
  if (ext === '.doc') {
    // .doc binar: încearcă mammoth (uneori merge), altfel semnalează
    try { const mammoth = require('mammoth'); const r = await mammoth.extractRawText({ buffer: buf }); return { text: r.value, pages: null }; }
    catch (e) { return { text: '', pages: null, err: '.doc binar — convertește în .docx/.pdf (Word) înainte' }; }
  }
  if (ext === '.txt' || ext === '.md') return { text: buf.toString('utf8'), pages: null };
  throw new Error('Format neacceptat: ' + ext + ' (pdf/docx/doc/txt/md)');
}

function norm(t) { return t.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); }

// normalizare agresivă pentru comparații literale (spații colapsate, ghilimele unificate, lowercase)
function normFlat(t) {
  return t
    .replace(/[„""»«]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/[‐-―]/g, '-')
    .toLowerCase()
    .trim();
}

// ---------- articolul INTEGRAL dintr-un text de lege ----------
// Bug reparat la 11.12.2026: varianta veche se oprea la prima notă de modificare din textul oficial
// („(la 13-07-2020, Alineatul (1) din Articolul 17 … a fost modificat de …)"), fiindcă nota conține
// cuvântul „Articolul" urmat de un număr. Pentru articolele modificate întorcea doar începutul.
// Acum: granița unui articol este un TITLU de articol la început de rând („Articolul 17 (1) …"),
// nu orice apariție a cuvântului; notele de modificare se scot și se numără.
function articleText(text, n) {
  const t = text.replace(/\r\n/g, '\n');
  const lines = t.split('\n');
  const id = String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const NOTE = '(?!\\s*(?:din\\b|,|a fost\\b|au fost\\b|și\\b|si\\b|-\\s*\\d|\\)))';
  const headN = new RegExp('^\\s*(?:Articolul|ARTICOLUL|Art\\.)\\s*' + id + '(?![\\d^])' + NOTE);
  const headAny = new RegExp('^\\s*(?:Articolul|ARTICOLUL|Art\\.)\\s*(\\d+(?:\\^\\d+)?)(?![\\d^])' + NOTE);
  const STRUCT = /^\s*(Capitolul|CAPITOLUL|Secțiunea|Secţiunea|SECȚIUNEA|SECŢIUNEA|Titlul|TITLUL|Anexa|ANEXA|Paragraful|PARAGRAFUL)\s/;
  let start = -1;
  for (let i = 0; i < lines.length; i++) if (headN.test(lines[i])) { start = i; break; }
  let brut;
  if (start >= 0) {
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) {
      const m = headAny.exec(lines[i]);
      if ((m && m[1] !== String(n)) || (STRUCT.test(lines[i]) && !/a fost|au fost/.test(lines[i].slice(0, 90)))) { end = i; break; }
    }
    brut = lines.slice(start, end).join('\n');
  } else {
    // format fără titluri la început de rând (exporturi): regex, cu oprirea corectă la ALT număr de articol
    const re = new RegExp('Art(?:icolul)?\\.?\\s*' + id + '(?![\\d^])[\\s\\S]*?(?=\\n\\s*Art(?:icolul)?\\.?\\s*(?!' + id + '(?![\\d^]))\\d+|$)');
    const m = t.match(re); if (!m) return null; brut = m[0];
  }
  const note = brut.match(/\(la \d{2}-\d{2}-\d{4},[\s\S]*?MONITORUL OFICIAL[^)]*\)/g) || [];
  const date = note.map(x => x.slice(4, 14)).map(d => d.split('-').reverse().join('-')).sort();
  let curat = brut.replace(/\(la \d{2}-\d{2}-\d{4},[\s\S]*?MONITORUL OFICIAL[^)]*\)/g, ' ').replace(/[ \t]+\+\s*$/gm, '').replace(/\n(?=(?:art\.|alin\.|lit\.)\s)/g, ' ').replace(/[ \t]{2,}/g, ' ').replace(/\n{2,}/g, '\n').trim();
  const alin = [...new Set((curat.match(/\((\d{1,2}(?:\^\d+)?)\)/g) || []).map(x => x.slice(1, -1)))];
  return { text: curat, brut, note: note.length, ultimaModificare: date.length ? date[date.length - 1].split('-').reverse().join('.') : null, alineate: alin };
}

const DOC_EXTS = ['.pdf', '.docx', '.doc', '.txt', '.md'];
function walkDocs(dir) {
  const out = [];
  (function w(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) w(p);
      else if (DOC_EXTS.includes(path.extname(e.name).toLowerCase())) out.push(p);
    }
  })(dir);
  return out;
}

module.exports = { fullText, norm, normFlat, walkDocs, DOC_EXTS, articleText, pdfPages, quiet };
