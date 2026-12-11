// gate.js — POARTA UNICĂ de pre-livrare (definiția lui „GATA"). Rulează TOATE porțile aplicabile
// într-o singură comandă și scoate un verdict + o linie de raportat utilizatorului. Motiv: porțile
// separate, cerute în proză, se sar („am produs textul = gata"). O comandă + un verdict + raportare
// obligatorie transformă săritura tăcută în N/A onest vizibil.
//   node scripts/gate.js <act.txt|md> [folder-dosar] [--advers <act-advers>] [--scanuri-citite]
//     --advers <fișier>   actul căruia îi răspunzi (contestație/plângere/intervenție): verifică PROPORȚIA
//     --scanuri-citite    declari că paginile fără strat de text din dosar au fost citite vizual
//     --verificate "<id>@<sursa>; …"  citări verificate de tine pe sursa oficială (trec la check-citations; apar în linie)
//     --harta <harta.json>      harta cauzei (harta-cauzei.js) — obligatorie la actele de procedură lungi
//     --fara-harta "<motiv>"    declari de ce actul nu are hartă (apare în linia raportată)
// Un act NU e „final" până nu trece pe aici (sau marchezi explicit ce e N/A).
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ARGS = process.argv.slice(2);
const iAdv = ARGS.indexOf('--advers');
const advers = iAdv >= 0 ? ARGS[iAdv + 1] : null;
const SCANURI_CITITE = ARGS.includes('--scanuri-citite');
const iH = ARGS.indexOf('--harta'), iFH = ARGS.indexOf('--fara-harta');
const harta = iH >= 0 ? ARGS[iH + 1] : null, faraHarta = iFH >= 0 ? ARGS[iFH + 1] : null;
const iVf = ARGS.indexOf('--verificate'); const verificate = iVf >= 0 ? ARGS[iVf + 1] : null;
const [act, dosar] = ARGS.filter((a, i) => !a.startsWith('--') && !(iAdv >= 0 && i === iAdv + 1) && !(iH >= 0 && i === iH + 1) && !(iFH >= 0 && i === iFH + 1) && !(iVf >= 0 && i === iVf + 1));
if (!act || !fs.existsSync(act)) { console.error('Folosire: node scripts/gate.js <act.txt> [folder-dosar] [--advers <act-advers>] [--scanuri-citite]'); process.exit(2); }
const S = __dirname;
function run(script, args) {
  try { return { ok: true, out: execFileSync('node', [path.join(S, script), ...args], { encoding: 'utf8', maxBuffer: 1 << 27 }) }; }
  catch (e) { return { ok: false, out: (e.stdout || '') + (e.stderr || '') }; }
}

const report = [];
let hardFail = false;

// 1) STIL (lint.js — nu are exit code; parsăm nr. de semnalări)
const lint = run('lint.js', [act]);
// Două clase (lint.js): HARD = reguli absolute, calibrate pe actele-model (se închid numai prin
// rescriere, „fals pozitiv" nu e verdict admis) → blochează. „De verificat" = euristici → nu
// blochează, dar fiecare se închide prin rescriere sau printr-un motiv de o linie.
const lm = /LINT STIL — (\d+) semnalari \((\d+) HARD · (\d+) de verificat\)/.exec(lint.out);
const nH = lm ? +lm[2] : -1, nV = lm ? +lm[3] : -1;
const lintOk = nH === 0;
report.push({
  poarta: 'stil (lint)',
  stare: nH < 0 ? '⚠ lint nerulat' : nH > 0 ? `⚠ ${nH} HARD` : nV > 0 ? `✓ (${nV} de verificat)` : '✓',
  detaliu: nH > 0 ? 'rescrie frazele semnalate [HARD] — „fals pozitiv" nu e verdict admis (citatele sunt deja mascate)' : nV > 0 ? 'parcurge semnalările [verifică]: rescrie sau notează motivul' : '',
});
if (!lintOk) hardFail = true;

// 2) ANTI-HALUCINAȚIE (check-citations.js — exit!=0 dacă rămân neconfirmate)
const cit = run('check-citations.js', verificate ? [act, '--verificate', verificate] : [act]);
const citWarn = /· (\d+) de verificat/.exec(cit.out);
const citOk = cit.ok && (!citWarn || citWarn[1] === '0');
const citDecl = /· (\d+) declarate verificate/.exec(cit.out);
report.push({ poarta: 'citări lege/jurisprudență', stare: citOk ? (citDecl ? `✓ (${citDecl[1]} declarate)` : '✓') : `⚠ ${citWarn ? citWarn[1] : '?'} neconfirmate`,
  detaliu: citOk ? (citDecl ? 'declarate verificate pe sursa oficială: ' + verificate : '') : 'verifică în sursa primară (decizii CNSC: portal.cnsc.ro → Istoric dosare), apoi corectează, scoate ori declară cu --verificate "<id>@<sursa>"' });
if (!citOk) hardFail = true;

// 3) FAPTE DIN DOSAR (check-facts.js — necesită folder-dosar cu text extractibil)
if (dosar) {
  const facts = run('check-facts.js', [act, dosar]);
  if (/Niciun document lizibil/.test(facts.out)) {
    report.push({ poarta: 'citate din dosar', stare: 'N/A', detaliu: 'dosar fără text extractibil (scanuri) — transcrie vizual + marchează „de verificat pe SEAP/sursă"' });
  } else {
    const fWarn = /· (\d+) neregăsite/.exec(facts.out);
    const fOk = facts.ok && (!fWarn || fWarn[1] === '0');
    report.push({ poarta: 'citate din dosar', stare: fOk ? '✓' : `⚠ ${fWarn ? fWarn[1] : '?'} neregăsite`, detaliu: fOk ? '' : 'regăsește literal în fișier, scoate sau [DE COMPLETAT]' });
    if (!fOk) hardFail = true;
  }
} else {
  report.push({ poarta: 'citate din dosar', stare: 'N/A', detaliu: 'nu s-a dat folder-dosar (rulează cu <folder> dacă actul citează din dosar)' });
}

// 4) HARTA PROBATORIE (doar cu folder-dosar) — dacă în dosar EXISTĂ un raport al procedurii /
// proces-verbal de evaluare, iar actul nu-l citează nicăieri, actul e probabil redactat doar din
// actul advers (defect real: intervenție scrisă din contestație, fără raport — deși raportul era
// în folder). Condiționat de prezența REALĂ a documentului: intervenientul adesea NU are raportul
// la depunere (îl obține prin art. 19 L101) — atunci nu se flaghează nimic.
if (dosar && fs.existsSync(dosar)) {
  const dosarFiles = [];
  (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else dosarFiles.push(f.name); } })(dosar);
  const raportInDosar = dosarFiles.some(f => /raport(ul)?[ _-]?(de[ _-]?atribuire|proced|interm)|proces[ _-]?verbal|\bPV\b/i.test(f));
  if (raportInDosar) {
    const actTxt = fs.readFileSync(act, 'utf8');
    const citesEval = /raport(?:ul)? (?:de atribuire|procedurii|intermediar)|proces(?:ul)?[- ]verbal/i.test(actTxt);
    report.push({
      poarta: 'harta probatorie',
      stare: citesEval ? '✓' : '⚠ raport necitat',
      detaliu: citesEval ? '' : 'dosarul CONȚINE raportul/PV-ul, dar actul nu-l citează nicăieri — reia harta probatorie per motiv (analiza-ansamblu.md)',
    });
    if (!citesEval) hardFail = true;
  }
}

// 5) JURISPRUDENȚĂ FOLOSITĂ — criteriul măsurat cel mai slab pe trei notări (5/10, 3/10, 3/10):
// un act argumentativ lung cu ZERO citări de jurisprudență înseamnă aproape sigur că
// suggest-jurisprudenta.js nu a fost rulat per motiv. Supapa onestă: dacă actul declară explicit
// golul („nu există în corpusul inclus pe acest punct" — protocolul de fallback), poarta trece.
{
  const actTxt = fs.readFileSync(act, 'utf8');
  const isArgAct = /contestați[ae]|cerere de interven[țt]ie|punct de vedere|întâmpinare|intampinare|plângere|plangere|concluzii/i.test(actTxt.slice(0, 2500));
  if (isArgAct && actTxt.length > 8000) {
    const citesJur = /\bBO\d{4}_\d+\b|\b[CT]-\d{1,4}\/\d{2,4}\b|Decizia (?:nr\.|civilă)|Consiliul a (?:statuat|reținut)|jurispruden[țt]a (?:CNSC|constant)/i.test(actTxt);
    const declaresGap = /nu există în corpusul inclus|nu am identificat (?:o |vreo )?(?:decizie|speț[ăa])|fără jurisprudență pe (?:acest )?punct/i.test(actTxt);
    report.push({
      poarta: 'jurisprudență',
      stare: citesJur ? '✓' : declaresGap ? 'N/A' : '⚠ 0 citări',
      detaliu: citesJur ? '' : declaresGap ? 'gol declarat explicit în act (protocolul de fallback)' : 'act argumentativ lung fără nicio speță — rulează `suggest-jurisprudenta.js "<temă>"` per motiv sau declară explicit golul în act',
    });
    if (!citesJur && !declaresGap) hardFail = true;
  }
}

// 5b) HARTA CAUZEI — analiza ca structură verificată (temei citit integral, lanț de documente cu
// citate regăsite literal, test contrar, oglindă, dependențe, petit). La actele de procedură lungi
// lipsa ei blochează, dacă nu e declarat un motiv.
{
  const actTxt = fs.readFileSync(act, 'utf8');
  const lung = /CONTESTAȚIE|CONTESTATIE|ÎNTÂMPINARE|INTAMPINARE|PLÂNGERE|PLANGERE|CERERE DE INTERVENȚIE|CERERE DE INTERVENTIE|CONCLUZII SCRISE|PUNCT DE VEDERE/.test(actTxt.slice(0, 4000)) && actTxt.length > 8000;
  if (harta && fs.existsSync(harta)) {
    const h = run('harta-cauzei.js', [harta, ...(dosar ? [dosar] : []), '--act', act]);
    const m = /HARTA CAUZEI — (\d+) blocante · (\d+) de lămurit · citate regăsite literal: (\d+) din (\d+)/.exec(h.out);
    const nb = m ? +m[1] : -1;
    const pm = /decizii verificate \(([^)]+)\): (\d+) din (\d+)(?:, (\d+) NEVERIFICATE)?/.exec(h.out);
    const pt = pm ? `, practică din ${pm[1]}: ${pm[2]}/${pm[3]}${pm[4] ? ', ' + pm[4] + ' NEVERIFICATE' : ''}` : '';
    report.push({ poarta: 'harta cauzei', stare: nb === 0 ? `✓ (${m[2]} de lămurit, citate ${m[3]}/${m[4]}${pt})` : `⚠ ${nb < 0 ? 'invalidă' : nb + ' blocante'}`, detaliu: nb === 0 ? '' : 'rulează node scripts/harta-cauzei.js <harta> <dosar> și închide fiecare ✗' });
    if (nb !== 0) hardFail = true;
  } else if (lung) {
    report.push({ poarta: 'harta cauzei', stare: faraHarta ? 'N/A' : '⚠ lipsește', detaliu: faraHarta ? 'declarat: ' + faraHarta : 'act de procedură lung fără harta cauzei — construiește-o (harta-cauzei.js --sablon) sau declară motivul cu --fara-harta "<motiv>"' });
    if (!faraHarta) hardFail = true;
  }
}

// 6) INVENTARUL DE CITIRE (doar cu folder-dosar) — paginile fără strat de text nu se „citesc" prin
// extragere; dacă există și nu ai declarat citirea vizuală, actul stă pe un dosar necitit integral
// (caz real: 229 din 302 pagini ale unui PV de evaluare, necitite două sesiuni la rând).
if (dosar && fs.existsSync(dosar)) {
  const inv = run('inventar-dosar.js', [dosar, '--json']);
  let j = null; try { j = JSON.parse(inv.out.split('\n').filter(l => l.startsWith('{')).pop()); } catch (e) { /* inventar indisponibil */ }
  if (j) {
    const gol = j.tot.paginiFaraText, arh = j.tot.arhive;
    const ok = (!gol && !arh) || SCANURI_CITITE;
    report.push({
      poarta: 'inventar dosar',
      stare: !gol && !arh ? `✓ ${j.tot.documente} doc / ${j.tot.pagini} pag` : SCANURI_CITITE ? `✓ declarat: ${gol} pag citite vizual` : `⚠ ${gol} pag fără text${arh ? ', ' + arh + ' arhive' : ''}`,
      detaliu: ok ? '' : 'citește VIZUAL paginile fără text (node scripts/inventar-dosar.js <folder> le listează), desfă arhivele, apoi re-rulează cu --scanuri-citite',
    });
    if (!ok) hardFail = true;
  }
}

// 7) PROPORȚIA față de actul advers (cu --advers) — reproșul cel mai des repetat pe actele de
// răspuns: „contestația are 70 de pagini, nu poți spune că ai acoperit tot în 13". Nu blochează
// (un răspuns scurt poate fi corect), dar cifra apare în linia raportată utilizatorului.
{
  const actLen = fs.readFileSync(act, 'utf8').length;
  const pag = n => Math.max(1, Math.round(n / 2600));
  if (advers && fs.existsSync(advers)) {
    let advLen = 0;
    try { advLen = fs.readFileSync(advers, 'utf8').length; } catch (e) { /* binar */ }
    if (/\.(docx|pdf|doc)$/i.test(advers)) {
      const ex = run('extract.js', [advers]); advLen = ex.out.length;
    }
    const pr = advLen ? Math.round((actLen / advLen) * 100) : 0;
    report.push({
      poarta: 'proporție',
      stare: pr >= 40 ? `✓ ${pr}%` : `⚠ ${pr}%`,
      detaliu: `actul tău ≈${pag(actLen)} pag, actul advers ≈${pag(advLen)} pag` + (pr >= 40 ? '' : ' — verifică în tabelul de acoperire că FIECARE critică are dezvoltare proprie (documentele citate, pașii explicați); spune utilizatorului cifra'),
    });
  } else {
    report.push({ poarta: 'proporție', stare: 'N/A', detaliu: `act ≈${pag(actLen)} pag; la un act de RĂSPUNS rulează cu --advers <actul advers> ca să vezi proporția` });
  }
}

// 8) REMINDER neverificabil mecanic
console.log('\n===== POARTA DE PRE-LIVRARE =====');
for (const r of report) console.log(`  ${r.stare.padEnd(16)} ${r.poarta}${r.detaliu ? '  — ' + r.detaliu : ''}`);
console.log('\n  [!] NEVERIFICABIL MECANIC (confirmă manual): ai citit `stil-corectii-chatgpt.md` ÎNAINTE de redactare?');
console.log('      opoziția fără conector („Nu X. Y."), altitudinea (la plângere), fondul juridic — cer re-citire semantică.');
console.log('  [!] VERIFICAREA ÎNAINTE DE DEPUNERE (analiza-ansamblu.md): textul expres al legii pe fiecare excepție; ce „reține" decizia e în CONSIDERENTE,');
console.log('      nu în redarea susținerilor; fiecare cârlig al actului advers; premisele de fapt pe fiecare parte; argumentele clientului preluate.');

const line = 'Porți pre-livrare: ' + report.map(r => `${r.poarta.split(' ')[0]} ${r.stare.startsWith('N/A') ? 'N/A' : r.poarta === 'proporție' || /de verificat|pag|de lămurit|declarate/.test(r.stare) ? r.stare : r.stare.startsWith('✓') ? '✓' : '⚠'}`).join(' | ');
console.log('\n→ LINIE DE RAPORTAT UTILIZATORULUI (obligatoriu la livrare):');
console.log('  ' + line);
console.log('\n' + (hardFail ? '✗ NU E FINAL — sunt porți ⚠. Corectează, apoi re-rulează. Nu prezenta actul ca gata.' : '✓ Porțile mecanice trec. Rămâne re-citirea semantică (stil + fond) înainte de livrare.'));
process.exit(hardFail ? 1 : 0);
