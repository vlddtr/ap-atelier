// test.js — suite de REGRESIE pentru porțile mecanice. Fiecare caz = un bug real reparat;
// dacă un test pică, poarta respectivă a regresat și nu mai e de încredere.
//   node scripts/test.js        (exit 0 = toate trec)
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const S = __dirname;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-test-'));
let pass = 0, fail = 0;

function run(script, args) {
  try { return execFileSync('node', [path.join(S, script), ...args], { encoding: 'utf8' }); }
  catch (e) { return (e.stdout || '') + (e.stderr || ''); }
}
function fixture(name, content) { const p = path.join(TMP, name); fs.writeFileSync(p, content, 'utf8'); return p; }
function T(desc, ok) { if (ok) { pass++; console.log('  ✓ ' + desc); } else { fail++; console.log('  ✗ ' + desc); } }

console.log('=== check-citations.js (bug: „alin." bloca filler-ul; art. dublu spre aceeași lege) ===');
{
  const p = fixture('cit1.md', 'Temeiul este art. 209 alin. (5) lit. b) din Legea nr. 99/2016, verificat.\n');
  const out = run('check-citations.js', [p]);
  T('citare cu „alin." + „lit." în filler e detectată (art. 209 L99)', /art\. 209 L99/.test(out));
}
{
  const p = fixture('cit2.md', 'Potrivit art. 178 alin. (1) și art. 179 din Legea nr. 99/2016, cerințele sunt legale.\n');
  const out = run('check-citations.js', [p]);
  T('două articole spre ACEEAȘI mențiune de lege → ambele detectate', /art\. 178 L99/.test(out) && /art\. 179 L99/.test(out));
}

console.log('=== lint.js (opoziție, deschideri repetitive, cratimă, sursă după citat) ===');
{
  const p = fixture('l1.txt', 'Oferta este conformă, iar nu inacceptabilă, potrivit art. 137.\n');
  T('„iar nu" e flagat (§16)', /iar nu/.test(run('lint.js', [p])));
}
{
  const para = 'Avizul conform condiționat a dispus măsura de remediere privind reformularea cerinței, astfel cum rezultă din documentele procedurii analizate integral, iar entitatea contractantă a pus în aplicare măsura prin erata publicată ulterior în SEAP.';
  const p = fixture('l2.txt', para + '\n\n' + para.replace('reformularea', 'eliminarea') + '\n');
  T('deschideri repetitive între secțiuni sunt flagate', /deschideri repetitive/.test(run('lint.js', [p])));
}
{
  const s = 'Cerința este legală — potrivit documentației — astfel cum rezultă. ';
  const filler = 'Autoritatea contractantă a analizat oferta depusă în termen. ';
  const p = fixture('l3.txt', (s + filler.repeat(2)).repeat(3) + '\n');
  T('densitatea cratimei lungi e flagată (§12)', /densitate cratimă/.test(run('lint.js', [p])));
}
{
  const bad = fixture('l4.txt', 'Comisia a reținut: „ofertantul nu a nominalizat procedura de lucru” (Raportul procedurii nr. 6713/23.06.2026, pag. 19). Critica e nefondată.\n');
  const good = fixture('l5.txt', 'Comisia a reținut:\n\nRaportul procedurii nr. 6713/23.06.2026, pag. 19: „ofertantul nu a nominalizat procedura de lucru”.\n\nCritica e nefondată.\n');
  T('sursa în paranteză DUPĂ citat e flagată (§10)', /sursă după citat/.test(run('lint.js', [bad])));
  T('formatul §10 corect (sursa în capul paragrafului de citat) NU e flagat', !/sursă după citat/.test(run('lint.js', [good])));
}

console.log('=== lint.js §14 lexic (cuvinte respinse, adjective de umplutură) ===');
{
  const p = fixture('lx1.txt', 'Redau verbatim textul normei aplicabile în speță.\n');
  const q = fixture('lx2.txt', 'Argumentul este solid și temeinic, susținut de înscrisuri.\n');
  T('„verbatim" e flagat (§14)', /cuvânt respins/.test(run('lint.js', [p])));
  T('perechea de adjective sinonime e flagată (§14)', /adjective sinonime/.test(run('lint.js', [q])));
}

console.log('=== gate.js (harta probatorie, condiționată de prezența raportului în dosar) ===');
{
  const dosar = path.join(TMP, 'dosar'); fs.mkdirSync(dosar, { recursive: true });
  fs.writeFileSync(path.join(dosar, 'Raportul procedurii nr 100.txt'), 'continut raport de evaluare\n', 'utf8');
  const fara = fixture('g1.txt', 'CERERE DE INTERVENȚIE\n\nContestatoarea critică rezultatul procedurii. Susținerile sunt nefondate.\n');
  const cu = fixture('g2.txt', 'CERERE DE INTERVENȚIE\n\nRaportul procedurii nr. 100, pag. 3, consemnează constatarea comisiei. Susținerile sunt nefondate.\n');
  T('raport în dosar + act care NU-l citează → ⚠', /raport necitat/.test(run('gate.js', [fara, dosar])));
  T('raport în dosar + act care ÎL citează → ✓', !/raport necitat/.test(run('gate.js', [cu, dosar])));
  T('fără folder-dosar → poarta hărții probatorii nu apare', !/harta probatorie/.test(run('gate.js', [fara])));
}

console.log('=== gate.js (poarta de jurisprudență pe acte argumentative lungi) ===');
{
  const filler = 'Autoritatea contractantă a analizat oferta depusă în termen, potrivit documentației de atribuire aplicabile procedurii. '.repeat(80);
  const fara = fixture('j1.txt', 'CONTESTAȚIE\n\n' + filler);
  const cuBO = fixture('j2.txt', 'CONTESTAȚIE\n\nÎn același sens, BO2024_1456 reține. ' + filler);
  const cuGol = fixture('j3.txt', 'CONTESTAȚIE\n\nNu există în corpusul inclus pe acest punct o speță aplicabilă. ' + filler);
  T('act argumentativ lung fără nicio speță → ⚠', /jurispruden[țt][ăa].*⚠|⚠ 0 citări/.test(run('gate.js', [fara])));
  T('act cu citare BO → ✓', !/⚠ 0 citări/.test(run('gate.js', [cuBO])));
  T('gol declarat explicit (protocol fallback) → N/A, nu ⚠', !/⚠ 0 citări/.test(run('gate.js', [cuGol])));
}

console.log('=== verify-refs (canar: fereastra artText nelimitată pe articole lungi) ===');
{
  // bug reparat: fereastra {0,900} dădea fals NEGĂSIT pe articole lungi (art. 3 HG395)
  const t = fs.readFileSync(path.join(S, '..', 'references', 'legislatie', 'hg-395-2016-norme-oficial-legislatie-just-ro.txt'), 'utf8');
  const m = t.match(new RegExp('Art(?:icolul)?\\.?\\s*3\\b[\\s\\S]*?(?=Art(?:icolul)?\\.?\\s*\\d+\\b|$)'));
  T('art. 3 HG395 (multi-alineat) e regăsit integral cu fereastra nelimitată', !!m && m[0].includes('Referatul de necesitate'));
}

console.log('=== suggest-jurisprudenta.js (tema + candidați reali din corpus) ===');
{
  const out = run('suggest-jurisprudenta.js', ['tardivitate documentatie']);
  T('tema „Tardivitate" e găsită și scoate candidați CNSC', /Tardivitate/.test(out) && /\[CNSC\] BO\d{4}_\d+/.test(out));
}

console.log('=== lint.js v3 (reguli din corecturile iul.–dec. 2026; HARD vs de verificat; citate mascate) ===');
{
  const J = p => JSON.parse(run('lint.js', [p, '--json']));
  const has = (j, tip, cls) => j.hits.some(h => h.tip.includes(tip) && (!cls || h.cls === cls));
  const a = J(fixture('v3a.txt', 'Contestația invocă art. 137 din HG nr. 395/2016, iar decizia respinge critica. Caietul de sarcini cere o pompă cuaternară.\n'));
  T('§15 act personificat („Contestația invocă", „decizia respinge", „Caietul cere") → HARD', a.hits.filter(h => h.tip.includes('§15')).length >= 2 && has(a, '§15', 'H'));
  const b = J(fixture('v3b.txt', 'Contestatoarea a invocat prin contestație art. 137 din HG nr. 395/2016. Prin caietul de sarcini, autoritatea contractantă a impus o pompă cuaternară. Potrivit art. 34 alin. (4), instanța reține cauza.\n'));
  T('forma corectă (persoana/organul subiect; norma poate fi subiect) NU e flagată', !has(b, '§15'));
  const c = J(fixture('v3c.txt', 'Comisia a reținut: „Contestația invocă în mod evident un motiv verificabil pe minuta anexată, iar nu altul”.\n'));
  T('textul din CITAT e mascat: nicio semnalare din interiorul ghilimelelor', c.hits.length === 0);
  const d = J(fixture('v3d.txt', 'Este, în mod evident, nelegal. Soluția este fără îndoială greșită.\n'));
  T('granița de cuvânt cu diacritice („în mod evident", „fără îndoială") funcționează', d.hits.filter(h => h.tip.includes('intensificator')).length === 2);
  const e = J(fixture('v3e.txt', 'I. Ce au dispus deciziile\n\nExperiența similară. Secțiunea III.1.3.a) din Fișa de date, pag. 7, cuprinde cerința minimă aplicabilă.\n\nSusținerea este verificabilă pe Minuta nr. 1/01.01.2099, anexată contestației.\n'));
  T('§16 titlu-întrebare fără „?" → HARD', has(e, '§16 titlu-întrebare', 'H'));
  T('§18 etichetă-propoziție („Experiența similară. Secțiunea…") → HARD', has(e, '§18 etichetă', 'H'));
  T('§14 formă meta („verificabilă pe Minuta…") → HARD', has(e, 'formă meta', 'H'));
  const g = J(fixture('v3g.txt', 'CONTESTAȚIE\n\nMotivele au căzut, pur și simplu. Comitetul de evaluare a greșit. În cele 1.000 pagini nu există niciun contract. Solicităm cheltuieli de judecată.\n\nConcluzii\n\nOferta este neconformă.\n'));
  T('§20 registru colocvial + accent dramatic → de verificat', has(g, 'registru colocvial', 'V') && has(g, 'accent dramatic', 'V'));
  T('§21 „comitetul de evaluare" → HARD; cheltuieli de judecată → de verificat', has(g, 'termen impropriu', 'H') && has(g, 'cheltuieli', 'V'));
  T('capitol „Concluzii" într-un act de procedură → HARD', has(g, 'capitol străin', 'H'));
  const h = J(fixture('v3h.txt', 'MEMORANDUM\n\nContext\n\nClientul a solicitat o analiză a clauzei de revizuire a prețului din contractul de lucrări.\n\nConcluzii\n\nClauza este aplicabilă.\n'));
  T('„Concluzii" într-un memorandum NU e flagat (structura casei pentru memo)', !has(h, 'capitol străin'));
  const k = J(fixture('v3k.txt', 'Curtea a anulat raportul. Curtea a obligat autoritatea. Oferta este conformă. Termenul este scurt. Autoritatea reevaluează.\n'));
  T('§17 text sacadat (patru propoziții scurte la rând) → de verificat', has(k, 'sacadat', 'V'));
  const o = run('gate.js', [fixture('v3o.txt', 'Contestația invocă art. 137 din HG nr. 395/2016.\n')]);
  T('gate: o semnalare HARD blochează („NU E FINAL")', /⚠ 1 HARD/.test(o) && /NU E FINAL/.test(o));
  const o2 = run('gate.js', [fixture('v3p.txt', 'Contestatoarea a invocat art. 137 din HG nr. 395/2016, în mod evident aplicabil.\n')]);
  T('gate: doar semnalări „de verificat" NU blochează stilul', /✓ \(1 de verificat\)/.test(o2));
}

console.log('=== inventar-dosar.js + poarta de inventar/proporție din gate.js ===');
{
  const d = path.join(TMP, 'dosar-inv'); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'act.txt'), 'Text suficient de lung pentru o pagină. '.repeat(40), 'utf8');
  fs.writeFileSync(path.join(d, 'poza.jpg'), Buffer.from([0xff, 0xd8, 0xff]));
  fs.writeFileSync(path.join(d, 'anexe.zip'), Buffer.from('PK'));
  const j = JSON.parse(run('inventar-dosar.js', [d, '--json']));
  T('inventar: imaginea = pagină fără text, arhiva = nedesfăcută', j.tot.paginiFaraText === 1 && j.tot.arhive === 1 && j.tot.documente === 3);
  const act = fixture('inv-act.txt', 'Contestatoarea a invocat art. 137 din HG nr. 395/2016.\n');
  T('gate: dosar cu pagini fără text, nedeclarate → ⚠ blocant', /⚠ 1 pag fără text/.test(run('gate.js', [act, d])));
  T('gate: cu --scanuri-citite → poarta trece (declarație explicită)', /declarat: 1 pag citite vizual/.test(run('gate.js', [act, d, '--scanuri-citite'])));
  const adv = fixture('advers.txt', 'Critica contestatoarei privind oferta. '.repeat(400));
  T('gate: --advers → proporția apare în linia raportată', /proporție ⚠ \d+%/.test(run('gate.js', [act, '--advers', adv])));
}

console.log('=== motor.js (conectorul la baza de jurisprudență) ===');
{
  // bază sintetică, aceeași schemă ca baza reală (unitati + fts, control, norme; doc + ftx cu text zlib)
  const emit = process.emitWarning; process.emitWarning = (w, ...r) => (/SQLite/i.test(String(w)) ? undefined : emit.call(process, w, ...r));
  let ok = true;
  try {
    const { DatabaseSync } = require('node:sqlite'); const zlib = require('zlib');
    const md = path.join(TMP, 'motor', '_app', 'date'); fs.mkdirSync(md, { recursive: true });
    const b = new DatabaseSync(path.join(md, 'baza.db'));
    b.exec("CREATE TABLE unitati (id TEXT, organ TEXT, bo TEXT, data TEXT, citare TEXT, citabil INTEGER, solutie TEXT, verdict TEXT, fel TEXT, autor TEXT, text TEXT); CREATE VIRTUAL TABLE fts USING fts5(text, content='unitati', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2'); CREATE TABLE control (unitate TEXT, citare TEXT, instanta TEXT, soarta TEXT, eticheta TEXT); CREATE TABLE norme (unitate TEXT, norma TEXT); CREATE TABLE vecini (unitate TEXT, vecin TEXT, apropiere REAL); CREATE TABLE teze (id INTEGER, teza TEXT, context TEXT, confirmari INTEGER, desfiintari INTEGER, are_instanta INTEGER, are_cjue INTEGER, variante INTEGER, articole TEXT, surse TEXT);");
    b.prepare('INSERT INTO unitati VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('u1', 'CNSC', 'BO2099_1', null, 'CNSC, Decizia nr. 1/C1/1 din 01.01.2099 (Buletin Oficial 1/2099)', 1, 'admite', 'primit', 'motivare', 'CNSC', 'Consiliul reține că prețul neobișnuit de scăzut nu a fost justificat prin oferte ale furnizorilor. Documentele depuse de ofertant nu poartă asumarea vreunui furnizor, iar comisia de evaluare nu a verificat proveniența prețurilor declarate în listele de cantități.');
    b.prepare('INSERT INTO unitati VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('u2', 'CNSC', 'BO2099_2', null, 'CNSC, Decizia nr. 2/C1/2 din 02.01.2099 (Buletin Oficial 2/2099)', 1, 'admite', 'primit', 'motivare', 'CNSC', 'Consiliul constată că dovezile furnizate nu justifică în mod corespunzător nivelul scăzut al prețului, în lipsa unor oferte asumate de furnizori, astfel că justificarea prețului neobișnuit de scăzut nu poate fi primită.');
    b.exec("INSERT INTO fts(rowid, text) SELECT rowid, text FROM unitati; INSERT INTO control VALUES ('u1', 'Curtea de Apel X, hotărâre nr. 5/2099', 'Curtea de Apel X', 'desfiintata', ''); INSERT INTO norme VALUES ('u1', 'art. 210 alin. (3) L.98/2016');");
    b.close();
    const t = new DatabaseSync(path.join(md, 'texte.db'));
    t.exec("CREATE TABLE doc (rowid INTEGER PRIMARY KEY, id TEXT, sursa TEXT, organ TEXT, an INTEGER, data TEXT, citare TEXT, original TEXT, solutie TEXT, caractere INTEGER, text BLOB); CREATE VIRTUAL TABLE ftx USING fts5(text, content='', tokenize='unicode61 remove_diacritics 2');");
    const full = 'Contestatoarea susține că prețul este justificat. CONSILIUL, asupra cauzei de față, constată următoarele: prețul neobișnuit de scăzut nu a fost justificat.';
    t.prepare('INSERT INTO doc VALUES (1,?,?,?,?,?,?,?,?,?,?)').run('BO2099_1', 'CNSC', 'CNSC', 2099, null, 'CNSC, Decizia nr. 1/C1/1 din 01.01.2099', '', 'Admite', full.length, zlib.deflateSync(Buffer.from(full, 'utf8')));
    t.prepare('INSERT INTO ftx(rowid, text) VALUES (1, ?)').run(full);
    const full2 = 'Autoritatea susține că documentele depuse erau suficiente pentru justificarea prețului. CONSILIUL, asupra cauzei de față, constată următoarele: dovezile furnizate nu justifică în mod corespunzător nivelul scăzut al prețului, în lipsa unor oferte asumate de furnizori.';
    t.prepare('INSERT INTO doc VALUES (2,?,?,?,?,?,?,?,?,?,?)').run('BO2099_2', 'CNSC', 'CNSC', 2099, null, 'CNSC, Decizia nr. 2/C1/2 din 02.01.2099', '', 'Admite', full2.length, zlib.deflateSync(Buffer.from(full2, 'utf8')));
    t.prepare('INSERT INTO ftx(rowid, text) VALUES (2, ?)').run(full2);
    // decizie cu citare ÎNDOIELNICĂ: citarea e din 2099, datele din text sunt din 2090
    const full3 = 'Prin contestația nr. 10 din 05.03.2090, completată la 09.03.2090, s-a criticat rezultatul comunicat la 01.03.2090. CONSILIUL, asupra cauzei de față, constată următoarele: garanția de participare a fost constituită în forma cerută prin documentația de atribuire.';
    t.prepare('INSERT INTO doc VALUES (3,?,?,?,?,?,?,?,?,?,?)').run('BO2099_3', 'CNSC', 'CNSC', 2099, null, 'CNSC, Decizia nr. 3/C1/3 din 03.01.2099', '', 'Respinge', full3.length, zlib.deflateSync(Buffer.from(full3, 'utf8')));
    t.prepare('INSERT INTO ftx(rowid, text) VALUES (3, ?)').run(full3); t.close();
    const env = Object.assign({}, process.env, { MOTOR_ARGUMENTE: path.join(TMP, 'motor') });
    const M = a => { try { return execFileSync('node', [path.join(S, 'motor.js'), ...a], { encoding: 'utf8', env }); } catch (e) { return (e.stdout || '') + (e.stderr || ''); } };
    const o1 = M(['pret neobisnuit scazut']);
    T('motor: caută fără diacritice, cu terminații libere, și afișează citarea', /Decizia nr\. 1\/C1\/1 din 01\.01\.2099/.test(o1));
    T('motor: avertizează când decizia CNSC a fost DESFIINȚATĂ de instanță', /SOARTA LA INSTANȚĂ: desfiintata/.test(o1) && /⚠/.test(o1));
    T('motor: --norma găsește considerentul după articol', /Decizia nr\. 1\/C1\/1/.test(M(['--norma', 'art. 210 alin. (3) L.98/2016'])));
    const o2 = M(['--doc', 'BO2099_1', '--around', 'Contestatoarea susține']);
    T('motor: --doc dezarhivează textul (zlib) și semnalează pasajul din SUSȚINERILE părții', /prețul este justificat/.test(o2) && /ÎNAINTE de considerente/.test(o2));
    const env0 = Object.assign({}, process.env, { MOTOR_ARGUMENTE: path.join(TMP, 'inexistent') });
    let code = 0; try { execFileSync('node', [path.join(S, 'motor.js'), '--diag'], { encoding: 'utf8', env: env0, stdio: 'pipe' }); } catch (e) { code = e.status; }
    T('motor: --diag rulează (bază reală conectată) sau iese curat cu cod 3 (neconectată)', code === 0 || code === 3);
  } catch (e) { ok = false; console.log('  (motor: test sărit — ' + String(e.message).slice(0, 80) + ')'); }
}

console.log('=== extract.js --article (bug: articolul modificat era întors trunchiat la prima notă de modificare) ===');
{
  const L = path.join(S, '..', 'references', 'legislatie');
  const a26 = run('extract.js', [path.join(L, 'legea-101-2016-oficial-legislatie-just-ro.txt'), '--article', '26']);
  T('art. 26 L101 vine cu toate alineatele, inclusiv (10^1) și (11)', /\(10\^1\) În situația în care contestația vizează rezultatul/.test(a26) && /\(11\) Consiliul are obligația de a motiva/.test(a26));
  T('notele de modificare sunt scoase din text și numărate', /note de modificare scoase/.test(a26) && !/a fost modificat de Punctul/.test(a26));
  const a34 = run('extract.js', [path.join(L, 'legea-101-2016-oficial-legislatie-just-ro.txt'), '--article', '34']);
  T('art. 34 L101: alin. (4) (motive neanalizate de Consiliu) e prezent', /\(4\) În cazul în care Consiliul a analizat doar o parte dintre motivele/.test(a34));
  const a31 = run('extract.js', [path.join(L, 'legea-98-2016-oficial-legislatie-just-ro.txt'), '--article', '31']);
  T('art. 31 L98 nu se oprește la alin. (3)', /\(4\)/.test(a31) && /\(5\)/.test(a31));
  const a30 = run('extract.js', [path.join(L, 'legea-101-2016-oficial-legislatie-just-ro.txt'), '--article', '30']);
  T('art. 30 nu înghite art. 31 (granița corectă a articolului)', /nu poate invoca alte motive/.test(a30) && !/Articolul 31/.test(a30));
}

console.log('=== clasament.js (punctajul financiar se recalculează la excludere) ===');
{
  const cfg = { criteriu: 'calitate-pret', pondere_pret: 40, oferte: [
    { id: 'NOI', denumire: 'Client', pret: 100000, tehnic: 52, admisibila: true, punctaj_raportat: 88 },
    { id: 'A', denumire: 'A', pret: 90000, tehnic: 50, admisibila: true, punctaj_raportat: 90 },
    { id: 'B', denumire: 'B', pret: 95000, tehnic: 54, admisibila: true } ] };
  const o = run('clasament.js', [fixture('cl.json', JSON.stringify(cfg)), '--auto', 'NOI']);
  T('formula reproduce raportul (NOI: 40×90000/100000 + 52 = 88)', /Formula reproduce punctajele/.test(o));
  T('excluderea ofertei cu preț minim schimbă punctajele: {A} singură nu ajunge, {A + B} da', /excluse: A\s+→ locul 2/.test(o) && /\{(A \+ B|B \+ A)\}/.test(o));
  cfg.oferte[0].punctaj_raportat = 80;
  T('formulă care nu reproduce raportul → avertisment explicit', /NU reproduce raportul/.test(run('clasament.js', [fixture('cl2.json', JSON.stringify(cfg))])));
}

console.log('=== cauta-dosar.js + harta-cauzei.js (legături verificate, citate regăsite literal) ===');
{
  process.env.MOTOR_ARGUMENTE = path.join(TMP, 'motor'); // harta verifică deciziile în baza sintetică de mai sus
  const d = path.join(TMP, 'dosar-h'); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'Solicitare clarificari nr 5.txt'), 'Vă rugăm să prezentați ofertele de preț ale furnizorilor pentru materialele principale, în vederea justificării prețului.\n', 'utf8');
  fs.writeFileSync(path.join(d, 'Raspuns ofertant nr 6.txt'), 'Materialele principale au oferte de preț ferme, anexate prezentului răspuns, valabile pe durata contractului.\n', 'utf8');
  fs.writeFileSync(path.join(d, 'Plangere proprie.txt'), 'Subscrisa a arătat că justificarea prețului nu a fost verificată de comisie în raport cu documentele depuse.\n', 'utf8');
  const cd = run('cauta-dosar.js', [d, 'justific pret', '--doar', 'plangere']);
  T('cauta-dosar: găsește poziția proprie (fără diacritice, pe început de cuvânt) cu locator', /Plangere proprie\.txt/.test(cd) && /¶ 1/.test(cd) && !/Solicitare/.test(cd));
  const baza = () => ({
    cauza: { obiect: 'Procedura X, dosar nr. 1/2099', lege: 'L98', stadiu: 'plângere la curtea de apel', ce_s_a_cerut: 'concluzii scrise pe ofertele de pe locurile 2 și 3', obiectiv_client: 'oferta clientului să fie declarată câștigătoare', teoria_cauzei: 'Comisia a acceptat justificarea prețului fără documente asumate de furnizori, contrar art. 210 din Legea nr. 98/2016; cerem anularea raportului și reevaluarea ofertei, iar adversarul va susține că documentele depuse erau suficiente.' },
    parti: [{ id: 'C', denumire: 'Asocierea Client', calitate: 'petent, loc 4', client: true }, { id: 'P2', denumire: 'Asocierea Doi', calitate: 'ofertant loc 2' }],
    acte: [{ id: 'A1', tip: 'solicitare de clarificări', autor: 'AC', data: '01.02.2099', fisier: 'Solicitare clarificari nr 5.txt', citit: 'integral' }, { id: 'A2', tip: 'răspuns', autor: 'P2', data: '03.02.2099', fisier: 'Raspuns ofertant nr 6.txt', citit: 'integral' }, { id: 'A3', tip: 'plângere', autor: 'C', data: '01.03.2099', fisier: 'Plangere proprie.txt', citit: 'integral' }],
    critici: [{ id: 'K1', rol: 'a noastră', enunt: 'Comisia nu a verificat justificarea prețului ofertei Asocierii Doi', autor: 'C', tinta: 'P2', in_act: 'A3',
      temei: [{ norma: 'art. 210 alin. (3) L.98/2016', text: 'respinge respectiva ofertă numai atunci când dovezile furnizate nu justifică în mod corespunzător nivelul scăzut al prețului' }],
      subsumare: 'Răspunsul afirmă existența unor oferte ferme, dar documentele anexate nu sunt asumate de furnizori; dovezile furnizate nu justifică deci nivelul prețului în sensul art. 210 alin. (3).',
      raspuns_advers: 'Adversarul va susține că ofertele de preț anexate sunt suficiente; nu ține, pentru că niciuna nu poartă asumarea unui furnizor.',
      practica: { interogari: ['motor.js --confrunta "justificare pret oferte furnizori"'], favorabile: [{ decizie: 'BO2099_2', citat: 'dovezile furnizate nu justifică în mod corespunzător nivelul scăzut al prețului', de_ce: 'aceeași lipsă a ofertelor asumate de furnizori' }], contrare: [], contrare_cautate: 'motor.js --confrunta „oferte ferme furnizori acceptate" — niciun considerent contrar', lectura: 'convergentă favorabil' },
      lant: [{ veriga: 'solicitare', act: 'A1', loc: '¶ 1', citat: 'prezentați ofertele de preț ale furnizorilor pentru materialele principale', stare: 'citit' }, { veriga: 'răspuns', act: 'A2', loc: '¶ 1', citat: 'Materialele principale au oferte de preț ferme, anexate prezentului răspuns', stare: 'citit' }],
      test_contrar: 'Răspunsul afirmă că ofertele ferme sunt anexate; trebuie verificat în anexe dacă există documente asumate de furnizori și dacă documentația permitea altă formă de justificare.',
      oglinda: { oferta_proprie: 'Oferta clientului nu are această vulnerabilitate: a depus oferte semnate de furnizori (răspuns nr. 7, pag. 3).', pozitii_anterioare: 'Compatibilă cu plângerea, ¶ 1, unde s-a susținut lipsa verificării.' },
      procedural: { termen: 'în termen', motiv_nou: 'nu — dezvoltă critica din contestație', interes: 'clientul urcă în clasament dacă oferta e respinsă', solutionata: 'nesoluționată' },
      depinde_de: [], incompatibila_cu: [], remediu: 'anularea raportului în partea privind oferta și reevaluarea ei (art. 34 alin. (6))', client: 'N/A — nu s-a pronunțat', greutate: 'tare', certitudine: 'VERIFICAT', decizie: 'intră în act' }],
    jurisprudenta: [], petit: [{ capat: 'anularea raportului și reevaluarea ofertei Asocierii Doi', sustinut_de: ['K1'] }],
    rezultate: 'Dacă oferta de pe locul 2 e respinsă, clientul urcă pe locul 3; pentru locul 1 trebuie admise și criticile pe locurile 1 și 3.', goluri: [] });
  const hp = fixture('harta.json', JSON.stringify(baza()));
  const ok = run('harta-cauzei.js', [hp, d]);
  T('hartă completă: 0 blocante, citatele regăsite literal 2 din 2', /— 0 blocante/.test(ok) && /regăsite literal: 2 din 2/.test(ok));
  T('norma e regăsită literal în lege, decizia e verificată în bază', /norme regăsite în lege: 1 din 1/.test(ok) && /decizii verificate \(baza completă\): 1 din 1/.test(ok));
  const V = h => run('harta-cauzei.js', [fixture('hv' + Math.random().toString(36).slice(2, 7) + '.json', JSON.stringify(h)), d]);
  const p1 = baza(); p1.critici[0].temei[0].text = 'respinge oferta ori de câte ori prețul este mai mic decât valoarea estimată a contractului';
  T('conținut atribuit greșit normei (nu e în articol) → blocant', /NU se regăsește în articol/.test(V(p1)));
  const p2 = baza(); p2.critici[0].practica.favorabile[0] = { decizie: 'BO2099_1', citat: 'prețul neobișnuit de scăzut nu a fost justificat', de_ce: 'aceeași lipsă a ofertelor asumate de furnizori' };
  T('decizie favorabilă DESFIINȚATĂ de instanță → blocant', /la instanță/.test(V(p2)) && /desfiintata/.test(V(p2)));
  const p3 = baza(); p3.critici[0].practica.favorabile[0].citat = 'Autoritatea susține că documentele depuse erau suficiente pentru justificarea prețului';
  T('pasaj din SUSȚINERILE părții, citat drept considerent → blocant', /ÎNAINTEA considerentelor/.test(V(p3)));
  const p4 = baza(); p4.critici[0].practica.favorabile[0].decizie = 'BO2099_999';
  T('decizie care nu există în bază → blocant', /nu se regăsește în bază/.test(V(p4)));
  const p5 = baza(); p5.critici[0].practica.contrare_cautate = '';
  T('practica contrară necăutată → blocant', /CONTRARĂ nu a fost căutată/.test(V(p5)));
  const p7 = baza(); p7.critici[0].practica.favorabile[0] = { decizie: 'BO2099_3', citat: 'garanția de participare a fost constituită în forma cerută prin documentația de atribuire', de_ce: 'același element decisiv privind forma garanției' };
  T('decizie a cărei citare nu se potrivește cu textul ei → blocant până la verificarea pe sursa oficială', /citarea deciziei .* ÎNDOIELNICĂ/.test(V(p7)));
  p7.critici[0].practica.favorabile[0].citare_verificata = true;
  T('aceeași decizie, cu citare_verificata: true → trece', /— 0 blocante/.test(V(p7)));
  const p6 = baza(); delete p6.critici[0].subsumare;
  T('fără pasul de subsumare → blocant', /subsumare lipsește/.test(V(p6)));
  const h1 = baza(); h1.critici[0].lant[1].citat = 'Materialele principale au contracte ferme semnate cu toți furnizorii';
  T('citat reconstituit din memorie (nu e în document) → blocant', /NU se regăsește literal/.test(run('harta-cauzei.js', [fixture('h1.json', JSON.stringify(h1)), d])));
  const h2 = baza(); h2.critici[0].lant.pop(); h2.critici[0].lant.push({ veriga: 'constatare', act: 'A1', loc: '¶ 1', citat: null, stare: 'citit' });
  T('solicitarea fără RĂSPUNS în lanț → blocant („faptul că a întrebat nu dovedește neregula")', /NU răspunsul/.test(run('harta-cauzei.js', [fixture('h2.json', JSON.stringify(h2)), d])));
  const h3 = baza(); h3.critici.push(Object.assign({}, h3.critici[0], { id: 'K2', enunt: 'Clarificarea ofertei Asocierii Doi a modificat propunerea financiară', incompatibila_cu: ['K1'] })); h3.petit[0].sustinut_de.push('K2');
  T('două teze incompatibile, ambele principale → blocant', /incompatibile și intră amândouă/.test(run('harta-cauzei.js', [fixture('h3.json', JSON.stringify(h3)), d])));
  const h4 = baza(); h4.critici[0].temei[0].text = '';
  T('temei fără textul normei la o critică ce intră în act → blocant', /lipsește „text"/.test(run('harta-cauzei.js', [fixture('h4.json', JSON.stringify(h4)), d])));
  const h5 = baza(); h5.critici[0].oglinda.pozitii_anterioare = 'Contrazice ce am susținut în plângere, ¶ 1.';
  T('teză care contrazice o poziție anterioară → blocant', /contrazice o poziție susținută anterior/.test(run('harta-cauzei.js', [fixture('h5.json', JSON.stringify(h5)), d])));
  const lung = 'CONTESTAȚIE\n\n' + 'Autoritatea contractantă a analizat oferta depusă în termen, potrivit art. 137 din HG nr. 395/2016. '.repeat(100);
  const actL = fixture('act-lung.txt', lung);
  T('gate: act de procedură lung FĂRĂ harta cauzei → blocant', /harta cauzei/.test(run('gate.js', [actL])) && /⚠ lipsește/.test(run('gate.js', [actL])));
  T('gate: cu --fara-harta "<motiv>" → N/A declarat', /declarat: act de formă/.test(run('gate.js', [actL, '--fara-harta', 'act de formă, fără critici'])));
  const g = run('gate.js', [actL, d, '--harta', hp]);
  T('gate: cu --harta validă → ✓ și semnalează articolul citat în act, dar absent din hartă', /harta ✓/.test(g) || /harta cauzei/.test(g) && /✓ \(\d+ de lămurit, citate 2\/2\)/.test(g));
}

console.log('=== dosar.js (dosarul deschis o singură dată; starea pe disc) + motor.js --confrunta ===');
{
  process.env.DOSARE_CLAUDE = path.join(TMP, 'spatiu');
  const d = path.join(TMP, 'dosar-e'); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'Raport procedura.txt'), 'Comisia a constatat că oferta este conformă.\n\nAl doilea paragraf al raportului.\n', 'utf8');
  fs.writeFileSync(path.join(d, 'Contestatie.txt'), 'Contestatoarea critică evaluarea ofertei.\n', 'utf8');
  const o1 = run('dosar.js', ['deschide', d, '--fara-ocr']);
  const ws = (/Spațiu de lucru: (.+)/.exec(o1) || [])[1];
  T('prima deschidere: memoria de text e construită în afara folderului dosarului', !!ws && fs.existsSync(path.join(ws.trim(), 'text')) && !ws.includes('dosar-e' + path.sep) && fs.readdirSync(d).length === 2);
  const o2 = run('dosar.js', ['deschide', d, '--fara-ocr']);
  T('a doua deschidere: nimic nou de citit', !/NOU|MODIFICAT/.test(o2));
  fs.appendFileSync(path.join(d, 'Contestatie.txt'), 'Paragraf adăugat ulterior, mai lung decât restul textului.\n', 'utf8');
  T('document modificat → semnalat, doar el se recitește', /MODIFICAT \| Contestatie\.txt/.test(run('dosar.js', ['deschide', d, '--fara-ocr'])));
  T('dosar.js text: paginile cerute, din memorie', /Al doilea paragraf al raportului/.test(run('dosar.js', ['text', d, 'raport', '--pag', '1-1'])));
  fs.writeFileSync(path.join(ws.trim(), 'stare.md'), 'Obiectiv: oferta clientului declarată câștigătoare. Utilizatorul a decis: nu invocăm tardivitatea.\n', 'utf8');
  T('starea lucrului (stare.md) e reafișată la redeschidere', /nu invocăm tardivitatea/.test(run('dosar.js', ['deschide', d, '--fara-ocr'])));
  T('cauta-dosar folosește memoria de text', /Raport procedura\.txt/.test(run('cauta-dosar.js', [d, 'oferta conforma'])));
  const cf = run('motor.js', ['--confrunta', 'pretul neobisnuit de scazut nu a fost justificat prin oferte ale furnizorilor']);
  T('motor --confrunta: tabăra „critica primită", cu decizia și soarta ei', /CONFRUNTARE CU PRACTICA/.test(cf) && /CRITICA PRIMITĂ:[\s\S]*Decizia nr\. 1\/C1\/1/.test(cf) && /SOARTA LA INSTANȚĂ: desfiintata/.test(cf));
}

console.log('=== treptele de rezervă: fără baza completă, pe pachetul portabil; fără pachet, pe corpusul din skill ===');
{
  const pk = path.join(TMP, 'pachet');
  run('build-practica-portabila.js', ['--out', pk]);   // din baza sintetică (MOTOR_ARGUMENTE)
  T('pachetul portabil se construiește din bază (fișiere + manifest)', fs.existsSync(path.join(pk, 'MANIFEST.json')) && fs.readdirSync(pk).some(f => /^p-\d+\.jsonl\.gz$/.test(f)));
  const E = Object.assign({}, process.env, { MOTOR_FARA_BAZA: '1', PRACTICA_PORTABILA: pk });
  const R = (s, a) => { try { return execFileSync('node', [path.join(S, s), ...a], { encoding: 'utf8', env: E }); } catch (e) { return (e.stdout || '') + (e.stderr || ''); } };
  const c = R('motor.js', ['--confrunta', 'pretul neobisnuit de scazut nu a fost justificat prin oferte ale furnizorilor']);
  T('fără bază: motor.js trece singur pe pachetul portabil și spune asta', /PACHETUL PORTABIL/.test(c) && /Decizia nr\. [12]\/C1\/[12]/.test(c));
  T('pachetul păstrează soarta la instanță (decizia desființată e semnalată)', /SOARTA LA INSTANȚĂ: desfiintata/.test(c));
  const dh = path.join(TMP, 'dosar-h'); const hp2 = path.join(TMP, 'harta.json');
  const h = R('harta-cauzei.js', [hp2, dh]);
  T('harta verifică decizia în pachetul portabil și numește sursa', /decizii verificate \(pachetul portabil\): 1 din 1/.test(h) && /— 0 blocante/.test(h));
  const hx = JSON.parse(fs.readFileSync(hp2, 'utf8')); hx.critici[0].practica.favorabile[0].decizie = 'CNSC, Decizia nr. 777/C3/900 din 05.05.2099';
  const hf = path.join(TMP, 'hx.json'); fs.writeFileSync(hf, JSON.stringify(hx), 'utf8');
  const h2 = R('harta-cauzei.js', [hf, dh]);
  T('decizie absentă din sursa parțială → NEVERIFICATĂ (avertisment vizibil), nu „inexistentă"', /NEVERIFICATĂ aici/.test(h2) && /1 NEVERIFICATE/.test(h2) && /— 0 blocante/.test(h2));
  const E3 = Object.assign({}, process.env, { MOTOR_FARA_BAZA: '1', PRACTICA_PORTABILA: path.join(TMP, 'gol') });
  let c3 = ''; try { c3 = execFileSync('node', [path.join(S, 'motor.js'), 'tardivitate contestatie termen'], { encoding: 'utf8', env: E3 }); } catch (e) { c3 = (e.stdout || '') + (e.stderr || ''); }
  T('fără bază și fără pachet: corpusul din skill, cu avertismentul de acoperire mică', /CORPUSUL DIN SKILL/.test(c3) && /acoperire MICĂ/.test(c3));
}

console.log('=== lint.js v3.4 (teză-dublură, abrevieri la segmentare, marcajul de completat) ===');
{
  const J = p => JSON.parse(run('lint.js', [p, '--json']));
  const dub = j => j.hits.filter(h => h.tip.includes('teză-dublură'));
  const a = J(fixture('v34a.txt', 'Penalitățile sunt datorate. În conformitate cu art. 12 din contract, penalitățile sunt datorate pentru fiecare zi de întârziere în executarea obligațiilor asumate.\n'));
  T('teza-dublură („X. În conformitate cu art. …, X pentru …") e semnalată, neblocant', dub(a).length === 1 && dub(a)[0].cls === 'V');
  const a2 = J(fixture('v34a2.txt', 'Penalitățile sunt datorate. Penalitățile sunt datorate pentru fiecare zi de întârziere, potrivit art. 12 din contractul încheiat între părți.\n'));
  T('dublura care reia și deschiderea e semnalată (nu trece drept serie paralelă)', dub(a2).length === 1);
  const b = J(fixture('v34b.txt', 'Penalitățile sunt datorate în temeiul art. 12 din contract, pentru fiecare zi de întârziere în executarea obligațiilor asumate de antreprenor.\n'));
  T('forma unită (teza și temeiul într-o singură frază) NU e semnalată', dub(b).length === 0);
  const c = J(fixture('v34c.txt', 'Procedura de atribuire. Autoritatea contractantă a publicat în SEAP anunțul de participare la procedura de atribuire a contractului de lucrări.\n\nCOMUNA Exemplu, cu sediul în comuna Exemplu. Exemplu nr. 46, comuna Exemplu, cod poștal 000000, reprezentată legal prin primar.\n\nTemperatura aerului exterior: Așternerea nu începe decât atunci când temperatura aerului exterior depășește pragul din caietul de sarcini.\n'));
  T('eticheta fără predicat, blocul de adresă și eticheta cu „:" NU sunt teză-dublură', dub(c).length === 0);
  const d = J(fixture('v34d.txt', 'Fișa tehnică nr. 1 nu indică puterea pompei. Fișa tehnică nr. 2 nu indică debitul pompei. Fișa tehnică nr. 3 nu indică presiunea de lucru a pompei.\n'));
  T('seria paralelă (combaterea în serie, §12) NU e teză-dublură', dub(d).length === 0);
  const e = J(fixture('v34e.txt', 'Potrivit art. 12 alin. (3) din Legea nr. 98/2016 și Art. 5 din contract, lucrarea din Str. Exemplu nr. 7, jud. Exemplu, se recepționează la termen. Autoritatea a aplicat textul.\n'));
  T('abrevierile (art., nr., Art., Str., jud.) nu rup fraza la segmentare', e.fraze === 2);
  const f = J(fixture('v34f.txt', 'Contractul a fost semnat la data de [DE COMPLETAT: data semnării], iar ordinul de începere a fost emis de autoritatea contractantă în aceeași lună.\n'));
  T('marcajul [DE COMPLETAT: …] nu e semnalat ca „două puncte în frază" (§18)', !f.hits.some(h => /§18/.test(h.tip)));
}

console.log('=== check-citations.js v3.4.2 (decizia CNSC citată cu număr și dată, confruntată cu baza) ===');
if (fs.existsSync(path.join(TMP, 'motor', '_app', 'date', 'texte.db'))) {
  const envM = Object.assign({}, process.env, { MOTOR_ARGUMENTE: path.join(TMP, 'motor') }); delete envM.MOTOR_FARA_BAZA;
  const X = (s, a) => { try { return execFileSync('node', [path.join(S, s), ...a], { encoding: 'utf8', env: envM }); } catch (e) { return (e.stdout || '') + (e.stderr || ''); } };
  const p1 = fixture('cit1.txt', 'Prin Decizia nr. 3/C1/3 din 03.01.2099, Consiliul Național de Soluționare a Contestațiilor a reținut că garanția a fost constituită în forma cerută.\n');
  const o1 = X('check-citations.js', [p1]);
  T('decizia CNSC a cărei citare nu se potrivește cu textul ei din bază → CITARE ÎNDOIELNICĂ', /CITARE ÎNDOIELNICĂ/.test(o1) && /· 1 de verificat/.test(o1) && /Istoric dosare/.test(o1));
  const o2 = X('check-citations.js', [fixture('cit2.txt', 'Prin Decizia nr. 2/C1/2 din 02.01.2099, Consiliul a reținut că dovezile furnizate nu justifică nivelul scăzut al prețului.\n')]);
  T('decizia cu citare coerentă → confirmată în sursa disponibilă', /regăsită în baza completă \(BO2099_2\)/.test(o2) && /· 0 de verificat/.test(o2));
  T('același număr cu altă dată → semnalată', /poartă data 02\.01\.2099/.test(X('check-citations.js', [fixture('cit3.txt', 'Prin Decizia nr. 2/C1/2 din 05.05.2099, Consiliul a reținut că dovezile nu justifică prețul.\n')])));
  T('decizia desființată de instanță → nu se citează ca practică', /desființată de instanță/.test(X('check-citations.js', [fixture('cit6.txt', 'Prin Decizia nr. 1/C1/1 din 01.01.2099, Consiliul a reținut că prețul nu a fost justificat.\n')])));
  const p4 = fixture('cit4.txt', 'Prin Decizia nr. 777/C1/669 din 05.04.2099, Consiliul a reținut că autoritatea trebuia să ceară un punct de vedere.\n');
  const o4 = X('check-citations.js', [p4]);
  T('decizia care nu se regăsește după număr → de verificat pe portalul CNSC', /nu se regăsește după număr/.test(o4) && /· 1 de verificat/.test(o4));
  const o5 = X('check-citations.js', [p4, '--verificate', '777/C1/669@portal.cnsc.ro']);
  T('--verificate „număr@sursă" închide semnalarea și apare în rezumat', /verificată pe portal\.cnsc\.ro \(declarat\)/.test(o5) && /· 0 de verificat · 1 declarate/.test(o5));
  T('declarația fără „@sursa" nu închide nimic', /· 1 de verificat/.test(X('check-citations.js', [p4, '--verificate', '777/C1/669'])));
  T('gate.js duce declarația mai departe și o arată în linia raportată', /citări ✓ \(1 declarate\)/.test(X('gate.js', [p4, '--verificate', '777/C1/669@portal.cnsc.ro'])));
} else console.log('  (sărit: baza sintetică nu s-a putut construi pe acest Node)');

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${pass} trecute · ${fail} picate`);
process.exit(fail ? 1 : 0);
