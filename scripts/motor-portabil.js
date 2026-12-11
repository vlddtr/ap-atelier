// motor-portabil.js — aceleași comenzi ca motor.js, pe treptele de rezervă (pachetul portabil ori
// corpusul din skill), pentru orice mașină care NU are baza completă. Pornit automat de motor.js.
const P = require('./practica-portabila.js');
const fold = P.fold;
function around(text, ws, span = 230) {
  const ft = fold(text); let pos = 0, best = -1;
  const occ = ws.map(w => { const o = []; let i = ft.indexOf(w); while (i >= 0 && o.length < 40) { o.push(i); i = ft.indexOf(w, i + 1); } return o; });
  const anc = occ.filter(o => o.length).sort((a, b) => a.length - b.length)[0] || [];
  for (const p0 of anc) { const sc = occ.filter(o => o.some(x => Math.abs(x - p0) < 400)).length; if (sc > best) { best = sc; pos = p0; } }
  const a = Math.max(0, pos - span), b = Math.min(text.length, pos + span);
  return (a ? '…' : '') + text.slice(a, b).replace(/\s+/g, ' ').trim() + (b < text.length ? '…' : '');
}
const soarta = u => (u.cs ? '\n    ⚠ CITARE DE VERIFICAT: datele din textul deciziei nu se potrivesc cu data din citare (în bază, numărul/data pot aparține altei decizii cu același număr de buletin); ia numărul și data din hotărârea de pe portalul CNSC înainte de a o cita' : '') + ((u.soarta || []).length ? `\n    ${(u.soarta || []).some(s => /desfiintat|modificat|diferite/.test(s[0])) ? '⚠ ' : ''}SOARTA LA INSTANȚĂ: ${u.soarta.map(s => s[0].replace(/_/g, ' ') + ' — ' + s[1]).join(' ; ')}` : '');
function run(argv) {
  const flag = n => argv.includes('--' + n);
  const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
  const VAL = ['organ', 'din', 'verdict', 'fel', 'max', 'doc', 'around', 'chunk', 'integral', 'norma', 'teze', 'vecini', 'confrunta'];
  const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--') && VAL.includes(argv[i - 1].slice(2))));
  const tr = P.treapta(), man = P.manifest() || {};
  const EXC = new Set((process.env.MOTOR_EXCLUDE || '').split(',').map(s => s.trim()).filter(Boolean));
  console.log(tr === 'pachet'
    ? `SURSA: PACHETUL PORTABIL de practică (${man.considerente || '?'} considerente din ${man.decizii || '?'} decizii: toate curțile de apel + CNSC cu verdict ori cu soartă la instanță; construit ${man.construit || '?'}). Baza completă nu e conectată pe această mașină.`
    : 'SURSA: CORPUSUL DIN SKILL (câteva sute de decizii). Nici baza completă, nici pachetul portabil nu sunt pe această mașină — acoperire MICĂ: lipsa unui rezultat nu înseamnă lipsa practicii. Spune-i utilizatorului.');
  console.log('');
  const STOP = new Set('care pentru prin este sunt fost fiind acest aceasta aceste acestei acestui dintre asupra catre fara doar decat intr intre potrivit conform privind astfel avand fata cand daca numai precum unui unei unor altor orice toate poate trebuie caz cazul mod modul'.split(' '));
  const cuv = s => [...new Set(fold(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length >= 4 && !STOP.has(w)))].slice(0, 14);
  const MAX = +opt('max', 12);
  if (flag('diag')) { console.log(JSON.stringify(man, null, 2)); return process.exit(0); }
  if (opt('doc')) {
    if (EXC.has(opt('doc'))) { console.error('Decizia este exclusă (MOTOR_EXCLUDE).'); return process.exit(1); }
    const d = P.decizie(opt('doc')); if (!d) { console.error('Decizia „' + opt('doc') + '" nu e în această sursă (parțială). Verific-o pe sursa oficială ori pe o mașină cu baza completă.'); return process.exit(1); }
    console.log(`# ${d.citare} | ${d.organ} | DOAR considerentele incluse în această sursă, nu hotărârea integrală${(d.soarta || []).length ? ' | soarta la instanță: ' + d.soarta.map(s => s.s).join(', ') : ''}\n`);
    console.log(opt('around') ? around(d.text, cuv(opt('around')).map(P.stem), 1500) : d.text.slice(0, 14000));
    return process.exit(0);
  }
  if (opt('confrunta')) {
    const ws = cuv(opt('confrunta')); if (ws.length < 2) { console.error('Scrie teza în câteva cuvinte de conținut.'); return process.exit(2); }
    const seen = new Set(); const uniq = P.cauta(ws, { norma: opt('norma'), organ: opt('organ'), din: opt('din'), exclude: EXC, limita: 4000 }).filter(r => !seen.has(r.bo) && seen.add(r.bo));
    const cuV = uniq.filter(r => r.verdict === 'primit' || r.verdict === 'respins').slice(0, 40), ne = uniq.filter(r => !r.verdict).slice(0, 20);
    const top = cuV.concat(ne);
    const pr = cuV.filter(r => r.verdict === 'primit'), re = cuV.filter(r => r.verdict === 'respins');
    const nv = pr.length + re.length, maj = Math.max(pr.length, re.length);
    const lect = nv < 5 ? 'PUȚINE considerente cu verdict marcat — fără concluzie statistică; citește spețele' : maj / nv >= 0.8 ? `CONVERGENTĂ: în ${maj} din ${nv} decizii apropiate, critica formulată ACOLO a fost ${pr.length > re.length ? 'PRIMITĂ' : 'RESPINSĂ'}. Atenție la sens: critica de acolo poate fi a ofertantului respins ori a unui concurent` : `ÎMPĂRȚITĂ (${pr.length} primite, ${re.length} respinse) — soarta depinde de starea de fapt: citește ambele tabere și spune ce le desparte`;
    console.log(`CONFRUNTARE CU PRACTICA — „${opt('confrunta')}"${opt('norma') ? ' | ' + opt('norma') : ''}\n${top.length} decizii apropiate · cu verdict: ${nv}\nPRACTICA: ${lect}\n`);
    const N = +opt('max', 3); const st = ws.map(P.stem);
    const show = (t, arr) => { if (!arr.length) { console.log(t + ': —\n'); return; } console.log(t + ':'); arr.slice(0, N).forEach(r => console.log(`  • ${r.citare} | hotărâre: ${r.bo}${soarta(r)}\n    ${around(r.text, st)}\n`)); };
    show('CRITICA PRIMITĂ', pr); show('CRITICA RESPINSĂ', re); show('FĂRĂ VERDICT MARCAT (de citit pentru sens)', ne.filter(r => r.organ !== 'CNSC').concat(ne.filter(r => r.organ === 'CNSC')));
    console.log('CUM SE FOLOSEȘTE: notează în harta cauzei cel puțin o decizie favorabilă și una contrară, cu pasaj exact; contextul: motor.js --doc <hotărâre> --around "<frază>". Această sursă e PARȚIALĂ: o decizie care lipsește de aici se verifică pe sursa oficială ori pe o mașină cu baza completă.');
    return process.exit(0);
  }
  if (flag('rate')) {
    const ws = cuv(pos.join(' ')); const r = P.cauta(ws, { exclude: EXC, toate: true, limita: 100000 });
    for (const o of ['CNSC', 'instanță']) { const x = r.filter(u => (u.organ === 'CNSC') === (o === 'CNSC') && u.verdict); const p = x.filter(u => u.verdict === 'primit').length; console.log(x.length ? `  ${o}: critica PRIMITĂ în ${p} · RESPINSĂ în ${x.filter(u => u.verdict === 'respins').length} (din ${x.length} cu verdict → primite ${Math.round(p / x.length * 100)}%)` : `  ${o}: niciun considerent cu verdict marcat`); }
    console.log('\nOrientare, nu predicție; sursă parțială.'); return process.exit(0);
  }
  if (flag('teze') || opt('teze') || opt('vecini') || opt('integral')) { console.error('Comanda cere baza completă (teze, vecini, text integral). Pe această mașină sunt disponibile: căutare, --confrunta, --norma, --doc, --rate.'); return process.exit(3); }
  const q = pos.join(' ').trim(); if (!q && !opt('norma')) { console.error('Folosire: node scripts/motor.js "<termeni>" | --confrunta "<teza>" | --norma "art. …" | --doc <id> [--around "frază"] | --rate "<termeni>"'); return process.exit(2); }
  const ws = q ? cuv(q) : []; const rows = (ws.length ? P.cauta(ws, { norma: opt('norma'), organ: opt('organ'), din: opt('din'), exclude: EXC, toate: true }) : P.cauta(['art'], { norma: opt('norma'), organ: opt('organ'), din: opt('din'), exclude: EXC, toate: false })).filter(r => !flag('citabil') || r.citabil).slice(0, MAX);
  console.log(`MOTOR (considerente, sursă parțială) — ${opt('norma') ? 'norma „' + opt('norma') + '" ' : ''}${q ? '„' + q + '"' : ''} → ${rows.length} unități\n`);
  rows.forEach((r, i) => console.log(`${i + 1}. ${r.citare}\n   ${r.verdict ? 'critica: ' + r.verdict + ' | ' : ''}hotărâre: ${r.bo}${soarta(r)}\n   ${around(r.text, ws.map(P.stem), 360)}\n`));
  if (!rows.length) console.log('Niciun rezultat în această sursă parțială. Asta NU înseamnă că nu există practică.');
  return process.exit(0);
}
module.exports = { run };
