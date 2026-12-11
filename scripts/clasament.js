#!/usr/bin/env node
/*
 * clasament.js — clasamentul recalculat pe SCENARII: cine câștigă dacă o ofertă e exclusă, dacă
 * oferta clientului e readmisă, dacă un punctaj tehnic se schimbă.
 *
 * De ce: punctajul financiar se calculează de regulă față de prețul MINIM dintre ofertele admisibile.
 * Excluderea ofertei cu prețul cel mai mic schimbă punctajul TUTUROR celorlalte. Calculul „din cap"
 * a dat în practică răspunsuri greșite („diferența nu poate fi recuperată prin contestație").
 *
 *   node scripts/clasament.js <fisier.json> [--auto <id-ul ofertei clientului>]
 *   node scripts/clasament.js --sablon
 *
 * Fișierul JSON se scrie în scratchpad (NU în folderul dosarului), cu datele din raportul procedurii
 * și formula din fișa de date. Tot ce introduci vine din documente, cu pagina notată în „sursa".
 */
const fs = require('fs');
const argv = process.argv.slice(2);
const SABLON = {
  _instructiuni: 'Datele se iau din raportul procedurii și din fișa de date (algoritmul de calcul). Nu se estimează nimic.',
  criteriu: 'calitate-pret  (sau: pret)',
  pondere_pret: 40,
  formula_pret: 'pmin/p  (punctaj = preț minim / preț ofertă × pondere; pentru altă formulă: pune „financiar" pe fiecare ofertă și recalculeaza_pret: false)',
  recalculeaza_pret: true,
  sursa: 'Fișa de date, secțiunea …, pag. …; Raportul procedurii nr. …, pag. …',
  oferte: [
    { id: 'NOI', denumire: 'Asocierea X (client)', pret: 100000.0, tehnic: 48.5, admisibila: true, punctaj_raportat: 86.5 },
    { id: 'A', denumire: 'Asocierea A', pret: 95000.0, tehnic: 55.0, admisibila: true, punctaj_raportat: 95.0 },
    { id: 'B', denumire: 'Ofertantul B', pret: 90000.0, tehnic: 0, admisibila: false },
  ],
  scenarii: [
    { nume: 'A exclusă', exclude: ['A'] },
    { nume: 'B readmisă cu 50 p tehnic', admite: ['B'], set_tehnic: { B: 50 } },
    { nume: 'NOI +5 p la factorul F2', delta_tehnic: { NOI: 5 } },
  ],
};
if (argv.includes('--sablon')) { console.log(JSON.stringify(SABLON, null, 2)); process.exit(0); }
const iAuto0 = argv.indexOf('--auto');
const file = argv.find((a, i) => !a.startsWith('--') && !(iAuto0 >= 0 && i === iAuto0 + 1));
if (!file || !fs.existsSync(file)) { console.error('Folosire: node scripts/clasament.js <fisier.json> [--auto <id client>]   |   --sablon'); process.exit(2); }
const cfg = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const PRET = /^pret/i.test(cfg.criteriu || '');
const W = +cfg.pondere_pret || 0;
const r2 = x => Math.round(x * 100) / 100;
const fmt = x => r2(x).toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function calc(mod = {}) {
  const ex = new Set(mod.exclude || []), ad = new Set(mod.admite || []);
  const act = cfg.oferte.filter(o => (o.admisibila !== false || ad.has(o.id)) && !ex.has(o.id)).map(o => {
    let teh = +o.tehnic || 0;
    if (mod.set_tehnic && mod.set_tehnic[o.id] != null) teh = +mod.set_tehnic[o.id];
    if (mod.delta_tehnic && mod.delta_tehnic[o.id] != null) teh += +mod.delta_tehnic[o.id];
    return { id: o.id, denumire: o.denumire || o.id, pret: +o.pret, tehnic: teh, finFix: o.financiar };
  });
  if (!act.length) return [];
  const pmin = Math.min(...act.map(o => o.pret));
  for (const o of act) {
    if (PRET) { o.fin = 0; o.total = -o.pret; }
    else { o.fin = cfg.recalculeaza_pret === false && o.finFix != null ? +o.finFix : W * pmin / o.pret; o.total = o.fin + o.tehnic; }
  }
  act.sort((a, b) => b.total - a.total || a.pret - b.pret);
  act.forEach((o, i) => { o.loc = i + 1; });
  return act;
}
function show(title, rows) {
  console.log('\n' + title);
  if (!rows.length) { console.log('   (nicio ofertă admisibilă → procedura nu poate fi atribuită)'); return; }
  for (const o of rows) console.log(`   ${o.loc}. ${o.denumire.padEnd(34).slice(0, 34)} preț ${fmt(o.pret).padStart(16)}` + (PRET ? '' : ` | financiar ${fmt(o.fin).padStart(6)} | tehnic ${fmt(o.tehnic).padStart(6)} | TOTAL ${fmt(o.total).padStart(6)}`));
}
console.log(`CLASAMENT — criteriu: ${PRET ? 'prețul cel mai scăzut' : 'cel mai bun raport calitate-preț, ' + W + ' p pentru preț'}${cfg.sursa ? '\nSursa datelor: ' + cfg.sursa : ''}`);
const base = calc();
show('SITUAȚIA DIN RAPORT (recalculată):', base);
// controlul formulei: dacă nu reproduce punctajele din raport, scenariile nu sunt de încredere
let abateri = 0;
if (!PRET) for (const o of cfg.oferte) { const b = base.find(x => x.id === o.id); if (b && o.punctaj_raportat != null && Math.abs(b.total - +o.punctaj_raportat) > 0.05) { abateri++; console.log(`   ⚠ ${o.id}: raportul dă ${fmt(+o.punctaj_raportat)}, formula dă ${fmt(b.total)} — verifică formula din fișa de date și datele introduse`); } }
if (abateri) console.log('   ⚠ Formula NU reproduce raportul: nu folosi scenariile până nu lămurești diferența.');
else if (!PRET && cfg.oferte.some(o => o.punctaj_raportat != null)) console.log('   ✓ Formula reproduce punctajele din raport.');
for (const s of cfg.scenarii || []) show(`SCENARIU: ${s.nume}`, calc(s));

const iAuto = argv.indexOf('--auto');
if (iAuto >= 0) {
  const me = argv[iAuto + 1]; const mine = cfg.oferte.find(o => o.id === me);
  if (!mine) { console.error('\n--auto: nu există oferta cu id „' + me + '"'); process.exit(2); }
  const baseMod = mine.admisibila === false ? { admite: [me] } : {};
  const b0 = calc(baseMod); const myLoc = (b0.find(o => o.id === me) || {}).loc;
  const above = b0.filter(o => o.loc < myLoc).map(o => o.id);
  console.log(`\nANALIZA PENTRU „${me}"${mine.admisibila === false ? ' (ofertă respinsă: toate variantele presupun readmiterea ei)' : ''} — pe locul ${myLoc} din ${b0.length}`);
  if (above.length > 7) console.log('   (peste 7 oferte clasate înainte: analizez doar primele 7)');
  const A = above.slice(0, 7); const wins = [];
  for (let mask = 0; mask < (1 << A.length); mask++) {
    const S = A.filter((_, i) => mask & (1 << i));
    const rows = calc(Object.assign({}, baseMod, { exclude: S })); const m = rows.find(o => o.id === me);
    const top = rows[0]; let nota;
    if (m.loc === 1) { nota = 'LOCUL 1'; wins.push(S); }
    else nota = PRET ? `locul ${m.loc}; prețul câștigătorului: ${fmt(top.pret)}` : `locul ${m.loc}; lipsesc ${fmt(top.total - m.total)} p față de ${top.id}`;
    console.log(`   excluse: ${(S.join(', ') || '— nimeni —').padEnd(28)} → ${nota}`);
  }
  const minimal = wins.filter(S => !wins.some(T => T.length < S.length && T.every(x => S.includes(x))));
  console.log('\n   CE TREBUIE SĂ SE ÎNTÂMPLE pentru locul 1 (seturi minime): ' + (minimal.length ? minimal.map(S => S.length ? '{' + S.join(' + ') + '}' : '{nimic — ești deja pe locul 1}').join('  sau  ') : 'nicio combinație de excluderi nu ajunge; e nevoie și de puncte tehnice (vezi „lipsesc … p")'));
  console.log('   Fiecare set arată ce critici TREBUIE admise împreună. O critică în afara oricărui set nu schimbă rezultatul pentru client (interes de verificat).');
}
console.log('\nLimite: rotunjirile și regulile de departajare din fișa de date pot diferi; un punctaj tehnic „nou" se obține doar prin reevaluarea comisiei (art. 26 alin. (10^1) și art. 34 alin. (6) din Legea nr. 101/2016), nu se acordă direct de Consiliu sau de instanță.');
