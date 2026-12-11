#!/usr/bin/env node
/*
 * harta-cauzei.js — HARTA CAUZEI: analiza scrisă ca structură, cu legăturile dintre lucruri puse
 * explicit și verificate mecanic acolo unde se poate.
 *
 * De ce: greșelile de fond din practică nu au fost de „necunoaștere a legii", ci de LEGĂTURĂ ratată:
 * o excepție construită fără textul expres; o critică la altă ofertă care lovea și oferta proprie;
 * o teză contrară celei susținute deja în instanță; un petit care nu acoperea toate ofertele; o
 * concluzie trasă din prima verigă (solicitarea de clarificări) fără a citi răspunsul. Harta obligă
 * fiecare critică să-și declare temeiul, lanțul de documente, testul contrar, oglinda, situația
 * procedurală și dependențele; unealta verifică integritatea și regăsește LITERAL citatele în dosar.
 *
 *   node scripts/harta-cauzei.js --sablon                              scheletul de completat
 *   node scripts/harta-cauzei.js <harta.json> [folder-dosar] [--act <act.txt>] [--rezumat]
 *
 * Harta se ține în scratchpad-ul sesiunii, NICIODATĂ în folderul dosarului. Rezumatul (--rezumat)
 * se arată utilizatorului înaintea redactării: e cel mai ieftin loc în care o neînțelegere se prinde.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { fullText, normFlat } = require('./extract-lib.js');
const argv = process.argv.slice(2);

const SABLON = {
  _cum: 'Completează din documente citite, nu din memorie. Unde nu știi, scrie în „goluri". Șterge exemplele.',
  cauza: {
    obiect: 'procedura (obiect, nr. anunț) și dosarul (nr., organ)',
    lege: 'L98 | L99 | L100',
    stadiu: 'unde suntem: documentație / evaluare / contestație CNSC / plângere / reevaluare',
    ce_s_a_cerut: 'ce a cerut utilizatorul, în cuvintele lui — și ce livrabil',
    obiectiv_client: 'ce vrea clientul să se întâmple (câștigă / rămâne în procedură / anulare / timp)',
    teoria_cauzei: 'într-un paragraf: ce cerem, de la cine, pe ce temei, ce trebuie dovedit, care e cel mai bun răspuns al adversarului',
  },
  parti: [{ id: 'C', denumire: 'denumirea completă', calitate: 'contestator / intervenient / ofertant loc 2 …', client: true }],
  acte: [{ id: 'A1', tip: 'raportul procedurii', autor: 'AC', data: '01.02.2026', fisier: 'calea relativă în dosar sau null', citit: 'integral | parțial | lipsă', solutie: '' }],
  critici: [{
    id: 'K1', rol: 'a noastră | a adversarului', enunt: 'critica într-o frază', autor: 'C', tinta: 'P2', in_act: 'A2',
    temei: [{ norma: 'art. 137 alin. (3) lit. a) HG 395/2016', text: 'fragmentul EXACT din alineatul pe care stă critica (min. 40 de caractere) — unealta îl caută în lege' }],
    subsumare: 'pasul de raționament: de ce faptul din lanț intră sub norma citată (1-3 fraze)',
    lant: [{ veriga: 'cerință | ofertă | solicitare | răspuns | constatare | comunicare | decizie', act: 'A1', loc: 'pag. 12, pct. 3', citat: 'fragment EXACT din document (min. 25 de caractere)', stare: 'citit | scan | lipsă din dosar' }],
    test_contrar: '(critică a noastră) ce permite documentația, ce acoperă răspunsul ofertantului, ce alt document ar putea acoperi lipsa',
    oglinda: { oferta_proprie: 'oferta clientului are sau nu aceeași vulnerabilitate, cu locator', pozitii_anterioare: 'ce am susținut pe acest punct în actele anterioare, cu act și pagină; compatibil sau nu' },
    raspuns: '(critică a adversarului) teza noastră de răspuns, într-o frază',
    raspuns_advers: '(critică a noastră) cel mai bun răspuns al adversarului și de ce nu ține',
    practica: {
      interogari: ['node scripts/motor.js --confrunta "<teza>"'],
      favorabile: [{ decizie: 'BO2024_585 sau numărul deciziei', citat: 'pasaj EXACT din considerente (min. 40 de caractere)', de_ce: 'elementul decisiv comun cu teza' }],
      contrare: [{ decizie: '…', citat: 'pasaj EXACT', distinctie: 'de ce nu se aplică aici sau de ce cedează' }],
      contrare_cautate: 'dacă nu ai găsit nimic contrar: ce interogări ai rulat',
      lectura: 'convergentă favorabil | împărțită | convergentă contrar | fără practică pe punct',
    },
    procedural: { termen: 'în termen / tardivă — de ce', motiv_nou: 'nu | da | discutabil — temei', interes: 'cine are interes și de ce', solutionata: 'prin ce act a fost soluționată sau „nesoluționată"' },
    depinde_de: [], incompatibila_cu: [], subsidiar: false,
    remediu: 'ce se cere pe această critică și dacă organul îl poate acorda',
    client: 'ce spune clientul despre ea (notă, mesaj, calcul) sau „N/A — nu s-a pronunțat"',
    greutate: 'tare | medie | slabă', certitudine: 'VERIFICAT | INFERAT | IPOTEZĂ', decizie: 'intră în act | nu intră | de discutat',
  }],
  jurisprudenta: [{ citare: 'organ, nr., dată', pentru: ['K1'], voce: 'considerente | nevăzut', soarta: 'menținută | desființată | necunoscută', ratio: 'elementul decisiv, într-o frază' }],
  petit: [{ capat: 'capătul de cerere', sustinut_de: ['K1'] }],
  rezultate: 'ce se întâmplă cu clasamentul / procedura în fiecare variantă (clasament.js) sau de ce nu se aplică',
  goluri: ['ce nu știm, ce nu am citit, ce trebuie cerut clientului'],
};
if (argv.includes('--sablon')) { console.log(JSON.stringify(SABLON, null, 2)); process.exit(0); }

const iAct = argv.indexOf('--act');
const actFile = iAct >= 0 ? argv[iAct + 1] : null;
const pos = argv.filter((a, i) => !a.startsWith('--') && !(iAct >= 0 && i === iAct + 1));
const [mapFile, dosar] = pos;
if (!mapFile || !fs.existsSync(mapFile)) { console.error('Folosire: node scripts/harta-cauzei.js <harta.json> [folder-dosar] [--act <act.txt>] [--rezumat]   |   --sablon'); process.exit(2); }
let H; try { H = JSON.parse(fs.readFileSync(mapFile, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { console.error('Harta nu e JSON valid: ' + e.message); process.exit(2); }

const blok = [], warn = []; let qOk = 0, qTot = 0, qScan = 0, nOk = 0, nTot = 0, jOk = 0, jTot = 0;
const { articleText } = require('./extract-lib.js');
const ML = require('./motor-lib.js'); const SRC = ML.sursa(); let jNev = 0;
const LEGI = { L98: 'legea-98-2016', L99: 'legea-99-2016', L100: 'legea-100-2016', L101: 'legea-101-2016', HG395: 'hg-395-2016', HG394: 'hg-394-2016', HG867: 'hg-867-2016' };
const LD = path.join(__dirname, '..', 'references', 'legislatie'); const legeCache = {};
const cheie = s => { const a = /art\.\s*(\d+(?:\^\d+)?)/.exec(s); const l = /(?:L\.?|Legea(?: nr\.)?)\s*(98|99|100|101)|HG(?: nr\.)?\s*(394|395|867)/i.exec(s); return a && l ? { art: a[1], lege: l[1] ? 'L' + l[1] : 'HG' + l[2] } : null; };
const textLege = k => { if (legeCache[k] === undefined) { const f = fs.existsSync(LD) && fs.readdirSync(LD).find(x => x.startsWith(LEGI[k])); legeCache[k] = f ? fs.readFileSync(path.join(LD, f), 'utf8') : null; } return legeCache[k]; };
const NORME_OK = new Set(), DECIZII = [];
const segm = s => ML.fold(normFlat(s)).split(/\s*(?:\[\s*(?:…|\.\.\.)\s*\]|\(\s*\.\.\.\s*\)|…|\.\.\.)\s*/).filter(x => x.length >= 20);
const B = m => blok.push(m), W = m => warn.push(m);
const arr = x => (Array.isArray(x) ? x : []);
const txt = x => (typeof x === 'string' ? x.trim() : '');
const gol = (x, min) => { const s = txt(x); return s.length < min || /^(tare \| medie|intră în act \| nu|VERIFICAT \| INFERAT|citit \| scan|\(critică|ce |unde suntem|L98 \| L99|într-un paragraf)/.test(s); };
const eNA = x => /^N\/A\s*[—–-]\s*\S{3,}/.test(txt(x));

if (dosar && path.resolve(mapFile).toLowerCase().startsWith(path.resolve(dosar).toLowerCase() + path.sep)) B('harta e scrisă ÎN folderul dosarului — mut-o în scratchpad (niciun fișier de lucru în folderul clientului)');

// ---- cauza
const c = H.cauza || {};
if (gol(c.ce_s_a_cerut, 20)) B('cauza.ce_s_a_cerut lipsește — scrie ce a cerut utilizatorul, în cuvintele lui (neînțelegerea cererii a costat și patru runde)');
if (gol(c.obiectiv_client, 20)) B('cauza.obiectiv_client lipsește — fără obiectiv nu se poate judeca interesul și ordinea criticilor');
if (gol(c.teoria_cauzei, 150)) B('cauza.teoria_cauzei lipsește sau e sub 150 de caractere — ce cerem, pe ce temei, ce trebuie dovedit, cel mai bun răspuns advers');
if (!/^L(98|99|100)$/.test(txt(c.lege))) B('cauza.lege trebuie să fie L98, L99 sau L100 — articolele diferă între ele');
if (gol(c.stadiu, 8)) B('cauza.stadiu lipsește');

// ---- parti, acte
const P = new Map(arr(H.parti).map(p => [p.id, p])), A = new Map(arr(H.acte).map(a => [a.id, a]));
if (!arr(H.parti).some(p => p.client === true)) B('parti: nicio parte marcată client: true');
for (const p of arr(H.parti)) if (gol(p.denumire, 3) || gol(p.calitate, 3)) B(`parti.${p.id}: denumire/calitate lipsă`);
for (const a of arr(H.acte)) {
  if (a.autor && !P.has(a.autor) && a.autor !== 'AC' && a.autor !== 'CNSC' && a.autor !== 'instanța') W(`acte.${a.id}: autorul „${a.autor}" nu e în lista părților`);
  if (/par[țt]ial/i.test(txt(a.citit))) W(`acte.${a.id} (${a.tip}) citit PARȚIAL — o concluzie pe un act citit parțial e interzisă; citește-l integral sau scoate ce depinde de el`);
  if (dosar && a.fisier && !fs.existsSync(path.join(dosar, a.fisier))) B(`acte.${a.id}: fișierul „${a.fisier}" nu există în dosar`);
}

// ---- citate: regăsire literală
const cache = new Map();
const MEM = dosar ? require('./dosar-lib.js').load(dosar) : null;
async function textOf(rel) {
  if (cache.has(rel)) return cache.get(rel);
  let r = { flat: '', scan: false };
  const mc = MEM && (MEM.get(rel) || MEM.get(rel.replace(/\//g, '\\')));
  if (mc && mc.units) { r.flat = normFlat(mc.units.map(u => u.text).join(' ')); r.scan = mc.units.some(u => u.src === 'ocr' || u.src === 'gol' || u.src === 'ilizibil'); cache.set(rel, r); return r; }
  try { const ft = await fullText(path.join(dosar, rel)); r.flat = normFlat(ft.text || ''); r.scan = ft.pages ? (ft.text || '').length / ft.pages < 200 : (ft.text || '').length < 50; } catch (e) { r.err = e.message; }
  cache.set(rel, r); return r;
}
async function verifCitat(k, i, v) {
  const a = A.get(v.act);
  if (!txt(v.citat) || !a || !a.fisier || !dosar) return;
  qTot++;
  const t = await textOf(a.fisier);
  if (t.err) { W(`${k.id}.lant[${i}]: nu pot citi „${a.fisier}" (${t.err.slice(0, 60)})`); return; }
  const segs = normFlat(v.citat).split(/\s*(?:\[\s*(?:…|\.\.\.)\s*\]|\(\s*\.\.\.\s*\)|…|\.\.\.)\s*/).filter(s => s.length >= 15);
  if (!segs.length) { B(`${k.id}.lant[${i}]: citatul e prea scurt ca să fie verificat (min. 25 de caractere exacte)`); return; }
  const lipsa = segs.filter(s => !t.flat.includes(s));
  if (!lipsa.length) { qOk++; return; }
  if (t.scan || /scan/i.test(txt(v.stare))) { qScan++; W(`${k.id}.lant[${i}]: citatul nu poate fi regăsit mecanic („${a.fisier}" e scan) — confirmă vizual, pagină cu pagină`); return; }
  B(`${k.id}.lant[${i}]: citatul NU se regăsește literal în „${a.fisier}": „${lipsa[0].slice(0, 70)}…" — recitește documentul; un citat reconstituit din memorie nu intră`);
}

// ---- critici
const K = new Map(arr(H.critici).map(k => [k.id, k]));
const intra = k => /^intr[ăa] [îi]n act/i.test(txt(k.decizie));
(async () => {
  if (!K.size) B('critici: lista e goală');
  for (const k of K.values()) {
    const id = k.id || '?';
    const noastra = /noastr/i.test(txt(k.rol)), adversa = /advers/i.test(txt(k.rol));
    if (!noastra && !adversa) B(`${id}: rol trebuie să fie „a noastră" sau „a adversarului"`);
    if (gol(k.enunt, 25)) B(`${id}: enunțul lipsește`);
    for (const f of ['autor', 'tinta']) if (k[f] && !P.has(k[f]) && !A.has(k[f]) && !/^(AC|documenta[țt]ie)$/i.test(k[f])) W(`${id}.${f}: „${k[f]}" nu e nici parte, nici act din hartă`);
    if (k.in_act && !A.has(k.in_act)) B(`${id}.in_act: actul „${k.in_act}" nu există în hartă`);
    // temei
    if (!arr(k.temei).length) B(`${id}: fără temei de lege`);
    for (const t of arr(k.temei)) {
      if (!/art\.\s*\d+/.test(txt(t.norma))) { B(`${id}.temei: „${txt(t.norma).slice(0, 50)}" nu indică articolul`); continue; }
      if (!intra(k)) continue;
      const kk = cheie(txt(t.norma)); const lege = kk && textLege(kk.lege);
      if (!kk || !lege) { if (t.citit_integral === true) W(`${id}.temei: ${t.norma} — normă din afara legislației incluse în skill; textul nu a fost verificat mecanic (verifică pe sursa oficială)`); else B(`${id}.temei: ${t.norma} — normă din afara legislației incluse: citește-o pe sursa oficială și marchează citit_integral: true`); continue; }
      nTot++;
      const a = articleText(lege, kk.art);
      if (!a) { B(`${id}.temei: art. ${kk.art} nu există în ${kk.lege} — verifică legea (clasic/sectorial/concesiuni au numerotări diferite)`); continue; }
      const sg = segm(txt(t.text));
      if (!sg.length) { B(`${id}.temei: ${t.norma} — lipsește „text": fragmentul EXACT din alineatul pe care stă critica (node scripts/extract.js <lege> --article ${kk.art})`); continue; }
      const AT = ML.fold(normFlat(a.text)); const lip = sg.filter(x => !AT.includes(x));
      if (lip.length) { B(`${id}.temei: textul atribuit ${t.norma} NU se regăsește în articol: „${lip[0].slice(0, 60)}…" — norma nu spune asta, sau e alt alineat ori altă lege`); continue; }
      nOk++; NORME_OK.add(`art. ${kk.art} ${kk.lege}`);
    }
    // critica ce NU intră în act: ajung enunțul și motivul; restul verificărilor nu se mai cer
    if (!intra(k)) {
      if (adversa && !/nu intr[ăa]\s*[—–-]\s*\S{3,}/i.test(txt(k.decizie)) && !/^de discutat/i.test(txt(k.decizie))) B(`${id}: critică a adversarului fără răspuns în act — se combate sau se justifică („nu intră — motiv")`);
      if (!/^(intr[ăa] [îi]n act|nu intr[ăa]|de discutat)/i.test(txt(k.decizie))) B(`${id}.decizie: intră în act / nu intră — motiv / de discutat`);
      continue;
    }
    // lant
    const L = arr(k.lant);
    if (L.length < 2) B(`${id}.lant: cel puțin două verigi (ex. cerința și constatarea / solicitarea ȘI răspunsul) — o concluzie din prima verigă a fost cauza mai multor critici greșite`);
    if (L.length && !L.some(v => txt(v.citat).length >= 25)) B(`${id}.lant: nicio verigă nu are citat exact — critica nu e ancorată în document`);
    const verigi = L.map(v => txt(v.veriga).toLowerCase());
    if (noastra && verigi.some(v => /solicitare/.test(v)) && !verigi.some(v => /r[ăa]spuns/.test(v))) B(`${id}.lant: are solicitarea de clarificări, dar NU răspunsul — faptul că autoritatea a întrebat nu dovedește neregula`);
    L.forEach((v, i) => {
      if (v.act && !A.has(v.act)) B(`${id}.lant[${i}]: actul „${v.act}" nu există în hartă`);
      if (gol(v.loc, 3)) B(`${id}.lant[${i}]: fără locator (pag./pct.)`);
      if (/lips[ăa]/i.test(txt(v.stare))) W(`${id}.lant[${i}] (${v.veriga}): document LIPSĂ din dosar — cere-l sau marchează critica drept ipoteză`);
    });
    for (let i = 0; i < L.length; i++) await verifCitat(k, i, L[i]);
    // test contrar + oglinda (critica noastră) / răspuns (critica adversă)
    if (noastra) {
      if (gol(k.test_contrar, 60)) B(`${id}.test_contrar lipsește — ce permite documentația, ce acoperă răspunsul, ce alt document ar putea acoperi lipsa`);
      const o = k.oglinda || {};
      if (gol(o.oferta_proprie, 30) && !eNA(o.oferta_proprie)) B(`${id}.oglinda.oferta_proprie lipsește — oferta clientului are aceeași vulnerabilitate? (sau „N/A — motiv")`);
      if (gol(o.pozitii_anterioare, 30) && !eNA(o.pozitii_anterioare)) B(`${id}.oglinda.pozitii_anterioare lipsește — ce am susținut pe acest punct în actele anterioare (cauta-dosar.js) sau „N/A — motiv"`);
      if (/\b(are aceea[sș]i|la fel|risc|vulnerabil)/i.test(txt(o.oferta_proprie)) && !/\bnu are\b/i.test(txt(o.oferta_proprie))) W(`${id}: oglinda arată un RISC pe oferta proprie — critica poate lovi clientul; decide împreună cu utilizatorul`);
      if (/incompatibil|contra(zice|r)/i.test(txt(o.pozitii_anterioare)) && !/\bnu contrazice\b|compatibil[ăa]? cu/i.test(txt(o.pozitii_anterioare))) B(`${id}: teza contrazice o poziție susținută anterior — nu intră în act fără o distincție explicită, discutată cu utilizatorul`);
    }
    if (adversa) {
      if (gol(k.raspuns, 60)) B(`${id}.raspuns lipsește — teza noastră de răspuns la critica adversă`);
      if (!intra(k) && !/nu intr[ăa]\s*[—–-]\s*\S{3,}/i.test(txt(k.decizie))) B(`${id}: critică a adversarului fără răspuns în act — fiecare critică adversă se combate sau se justifică („nu intră — motiv")`);
    }
    // pasul de raționament și cel mai bun răspuns advers
    if (gol(k.subsumare, 80)) B(`${id}.subsumare lipsește — de ce faptul din lanț intră sub norma citată (aici se greșește raționamentul, nu la regulă)`);
    if (noastra && gol(k.raspuns_advers, 60)) B(`${id}.raspuns_advers lipsește — cel mai bun răspuns al adversarului și de ce nu ține`);
    // confruntarea cu practica
    const pz = k.practica;
    if (typeof pz === 'string') { if (eNA(pz)) W(`${id}.practica: ${pz}`); else B(`${id}.practica: completează blocul sau scrie „N/A — motiv"`); }
    else if (!pz) B(`${id}.practica lipsește — confruntă teza cu jurisprudența: node scripts/motor.js --confrunta "<teza>"`);
    else {
      if (!arr(pz.interogari).length) B(`${id}.practica.interogari: notează interogările rulate (cel puțin una)`);
      const lect = txt(pz.lectura);
      if (!/convergent|[îi]mp[ăa]r[țt]it|f[ăa]r[ăa] practic/i.test(lect) || /\|/.test(lect)) B(`${id}.practica.lectura: convergentă favorabil / împărțită / convergentă contrar / fără practică pe punct`);
      const fav = arr(pz.favorabile), con = arr(pz.contrare);
      if (!fav.length && !/f[ăa]r[ăa] practic|contrar/i.test(lect)) B(`${id}.practica: nicio decizie favorabilă, deși lectura nu e „fără practică pe punct"`);
      if (!con.length && gol(pz.contrare_cautate, 30)) B(`${id}.practica: practica CONTRARĂ nu a fost căutată — notează decizia contrară sau interogările rulate fără rezultat`);
      for (const [lista, fel] of [[fav, 'favorabilă'], [con, 'contrară']]) for (const d of lista) {
        const nume = txt(d.decizie).slice(0, 45); DECIZII.push(txt(d.decizie));
        if (gol(d.citat, 40)) { B(`${id}.practica: decizia ${fel} „${nume}" fără pasaj exact`); continue; }
        if (fel === 'favorabilă' && gol(d.de_ce, 25)) B(`${id}.practica: decizia favorabilă „${nume}" fără „de_ce" — elementul decisiv trebuie să fie același cu al tezei`);
        if (fel === 'contrară' && gol(d.distinctie, 35)) B(`${id}.practica: decizia contrară „${nume}" fără distincție — de ce nu se aplică aici`);
        jTot++;
        const dec = SRC.decizie(d.decizie);
        if (!dec) {
          if (SRC.tip === 'baza') B(`${id}.practica: decizia „${nume}" nu se regăsește în bază — verifică numărul; o decizie care nu poate fi regăsită nu se citează`);
          else { jNev++; W(`${id}.practica: decizia „${nume}" nu e în ${SRC.nume} (sursă parțială) — NEVERIFICATĂ aici; verific-o pe sursa oficială ori pe o mașină cu baza completă, înainte de depunere`); }
          continue;
        }
        if (dec.suspect && d.citare_verificata !== true) { B(`${id}.practica: citarea deciziei „${nume}" e ÎNDOIELNICĂ în bază (datele din text nu se potrivesc cu data din citare) — verifică numărul și data pe portalul CNSC, apoi pune citare_verificata: true`); continue; }
        const v = SRC.verifica(dec, d.citat);
        if (!v.gasit) { B(`${id}.practica: pasajul atribuit deciziei „${nume}" — ${v.motiv}`); continue; }
        if (v.sectiune === 'sustineri') { B(`${id}.practica: pasajul din „${nume}" stă ÎNAINTEA considerentelor — e susținerea unei părți, nu reținerea organului`); continue; }
        if (fel === 'favorabilă' && dec.soarta.some(s => /desfiintat|modificat|diferite/.test(s.s))) { B(`${id}.practica: „${nume}" a fost ${dec.soarta.map(s => s.s.replace(/_/g, ' ')).join('/')} la instanță (${dec.soarta[0].h}) — nu se citează ca practică fără hotărârea instanței`); continue; }
        jOk++;
      }
      if (/convergent[ăa] contrar/i.test(lect)) W(`${id}: practica e convergent CONTRARĂ tezei — intră în act numai cu o distincție solidă; spune-i utilizatorului riscul`);
    }
    // procedural
    const pr = k.procedural || {};
    for (const f of ['termen', 'motiv_nou', 'interes', 'solutionata']) if (gol(pr[f], 2)) B(`${id}.procedural.${f} lipsește`);
    if (intra(k) && /^da\b/i.test(txt(pr.motiv_nou))) W(`${id}: marcată MOTIV NOU și totuși intră în act — verifică art. 21 alin. (3) și art. 30 alin. (2) din Legea nr. 101/2016`);
    if (gol(k.remediu, 15)) B(`${id}.remediu lipsește — ce se cere și dacă organul îl poate acorda (art. 26 / art. 34 din Legea nr. 101/2016)`);
    if (gol(k.client, 3)) B(`${id}.client lipsește — ce spune clientul despre critică sau „N/A — nu s-a pronunțat"`);
    if (!/^(tare|medie|slab[ăa])$/i.test(txt(k.greutate))) B(`${id}.greutate: tare / medie / slabă`);
    if (!/^(VERIFICAT|INFERAT|IPOTEZ[ĂA])$/.test(txt(k.certitudine))) B(`${id}.certitudine: VERIFICAT / INFERAT / IPOTEZĂ`);
    if (!/^(intr[ăa] [îi]n act|nu intr[ăa]|de discutat)/i.test(txt(k.decizie))) B(`${id}.decizie: intră în act / nu intră / de discutat`);
    if (intra(k) && noastra && /^IPOTEZ/.test(txt(k.certitudine))) B(`${id}: IPOTEZĂ care intră în act — o ipoteză se verifică sau rămâne în afara actului`);
    if (intra(k) && noastra && /^slab/i.test(txt(k.greutate))) W(`${id}: critică SLABĂ care intră în act — costă credibilitatea celor tari; confirmă cu utilizatorul`);
    // dependente
    for (const d of arr(k.depinde_de)) {
      const t = K.get(d);
      if (!t) B(`${id}.depinde_de: „${d}" nu există`);
      else if (intra(k) && !intra(t) && !/advers/i.test(txt(t.rol))) B(`${id} depinde de ${d}, care NU intră în act — ${id} rămâne fără premisă`);
      else if (intra(k) && /^(slab|IPOTEZ)/i.test(txt(t.greutate) + txt(t.certitudine))) W(`${id} depinde de ${d}, care e slabă/ipoteză — dacă ${d} cade, cade și ${id}`);
    }
    for (const d of arr(k.incompatibila_cu)) {
      const t = K.get(d);
      if (!t) B(`${id}.incompatibila_cu: „${d}" nu există`);
      else if (intra(k) && intra(t) && !k.subsidiar && !t.subsidiar && /noastr/i.test(txt(t.rol)) && noastra) B(`${id} și ${d} sunt incompatibile și intră amândouă ca teze principale — una trebuie declarată subsidiară sau scoasă`);
    }
  }
  // cicluri
  const st = {}; const dfs = (id, tr) => { if (st[id] === 1) { B('dependență circulară: ' + [...tr, id].join(' → ')); return; } if (st[id] === 2) return; st[id] = 1; for (const d of arr((K.get(id) || {}).depinde_de)) if (K.has(d)) dfs(d, [...tr, id]); st[id] = 2; };
  for (const id of K.keys()) dfs(id, []);
  // jurisprudenta
  for (const j of arr(H.jurisprudenta)) {
    if (gol(j.citare, 8)) B('jurisprudenta: citare lipsă');
    const tinte = arr(j.pentru).map(x => K.get(x)).filter(Boolean);
    if (!tinte.length) W(`jurisprudenta „${txt(j.citare).slice(0, 50)}": nu e legată de nicio critică`);
    if (tinte.some(intra)) {
      if (!/^considerente/i.test(txt(j.voce))) B(`jurisprudenta „${txt(j.citare).slice(0, 50)}": vocea neverificată — se citează numai considerentele organului (motor.js --doc … --around)`);
      if (/desfiin[țt]at|modificat/i.test(txt(j.soarta))) B(`jurisprudenta „${txt(j.citare).slice(0, 50)}": decizie ${j.soarta} — nu se citează ca practică`);
      if (gol(j.ratio, 30)) B(`jurisprudenta „${txt(j.citare).slice(0, 50)}": ratio lipsă — elementul decisiv trebuie să fie același cu teza`);
    }
  }
  // petit
  const inPetit = new Set(arr(H.petit).flatMap(p => arr(p.sustinut_de)));
  for (const p of arr(H.petit)) { if (!arr(p.sustinut_de).length) B(`petit „${txt(p.capat).slice(0, 50)}": niciun motiv nu îl susține`); for (const x of arr(p.sustinut_de)) if (!K.has(x)) B(`petit: critica „${x}" nu există`); }
  for (const k of K.values()) if (intra(k) && /noastr/i.test(txt(k.rol)) && arr(H.petit).length && !inPetit.has(k.id)) B(`${k.id} intră în act, dar niciun capăt din petit nu o valorifică`);
  if (arr(H.critici).some(k => intra(k) && /noastr/i.test(txt(k.rol))) && !arr(H.petit).length) B('petit lipsește — fiecare critică proprie trebuie să ducă la un capăt de cerere');
  if (gol(typeof H.rezultate === 'string' ? H.rezultate : JSON.stringify(H.rezultate || ''), 30)) B('rezultate lipsește — ce se întâmplă cu clasamentul/procedura în fiecare variantă (clasament.js) sau de ce nu se aplică');
  if (!Array.isArray(H.goluri)) B('goluri lipsește — lista a ceea ce nu știm (poate fi goală doar dacă chiar nu e nimic)');

  // ---- actul redactat fata de harta
  if (actFile && fs.existsSync(actFile)) {
    let out = ''; try { out = execFileSync('node', [path.join(__dirname, 'check-citations.js'), actFile], { encoding: 'utf8' }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
    const key = s => { const a = /art\.\s*(\d+(?:\^\d+)?)/.exec(s); const l = /(?:L\.?|Legea(?: nr\.)?)\s*(98|99|100|101)|HG(?: nr\.)?\s*(394|395|867)/i.exec(s); return a && l ? `art. ${a[1]} ${l[1] ? 'L' + l[1] : 'HG' + l[2]}` : null; };
    const verif = NORME_OK;
    const inAct = [...new Set([...out.matchAll(/art\. (\S+) (HG\d+|L\d+)/g)].map(m => `art. ${m[1]} ${m[2]}`))];
    const neverif = inAct.filter(x => !verif.has(x));
    if (neverif.length) W(`actul citează ${neverif.length} articole care nu apar în hartă ca citite integral: ${neverif.slice(0, 12).join(', ')}${neverif.length > 12 ? ' …' : ''}`);
    const act = fs.readFileSync(actFile, 'utf8');
    const juri = [...new Set([...act.matchAll(/Decizi[ae](?: CNSC)? nr\.\s*([\d\/A-Z]+)/g)].map(m => m[1]))];
    const inHarta = arr(H.jurisprudenta).map(j => txt(j.citare)).concat(DECIZII);
    const jn = juri.filter(n => !inHarta.some(c => c.includes(n)) && !arr(H.acte).some(a => (txt(a.tip) + ' ' + txt(a.solutie) + ' ' + txt(a.fisier)).includes(n.split('/')[0])));
    if (jn.length) W(`actul citează decizii care nu sunt în hartă (nici ca jurisprudență verificată, nici ca act al dosarului): ${jn.slice(0, 8).join(', ')}`);
  }

  // ---- afisare
  if (argv.includes('--rezumat')) {
    console.log('HARTA CAUZEI — ' + txt(c.obiect) + '\n');
    console.log('Ce s-a cerut: ' + txt(c.ce_s_a_cerut) + '\nStadiu: ' + txt(c.stadiu) + ' | Lege: ' + txt(c.lege) + '\nObiectivul clientului: ' + txt(c.obiectiv_client) + '\nTeoria cauzei: ' + txt(c.teoria_cauzei) + '\n');
    console.log('Părți: ' + arr(H.parti).map(p => `${p.denumire} (${p.calitate}${p.client ? ', client' : ''})`).join('; ') + '\n');
    for (const k of K.values()) console.log(`${k.id} [${txt(k.rol)}] ${txt(k.enunt)}\n     greutate: ${txt(k.greutate)} | ${txt(k.certitudine)} | ${txt(k.decizie)}${arr(k.depinde_de).length ? ' | depinde de: ' + k.depinde_de.join(', ') : ''}${arr(k.incompatibila_cu).length ? ' | incompatibilă cu: ' + k.incompatibila_cu.join(', ') : ''}${k.subsidiar ? ' | subsidiar' : ''}\n     temei: ${arr(k.temei).map(t => t.norma).join('; ')}\n     ${/noastr/i.test(txt(k.rol)) ? 'test contrar: ' + txt(k.test_contrar) + '\n     oglinda: ' + txt((k.oglinda || {}).oferta_proprie) : 'răspuns: ' + txt(k.raspuns)}\n`);
    console.log('Rezultate: ' + (typeof H.rezultate === 'string' ? H.rezultate : JSON.stringify(H.rezultate)) + '\nGoluri: ' + (arr(H.goluri).join(' | ') || '—') + '\n');
  }
  console.log(`HARTA CAUZEI — ${blok.length} blocante · ${warn.length} de lămurit · citate regăsite literal: ${qOk} din ${qTot}${qScan ? ' (' + qScan + ' în scanuri, de confirmat vizual)' : ''}${dosar ? '' : ' (fără folder-dosar: citatele nu au fost verificate)'} · norme regăsite în lege: ${nOk} din ${nTot} · decizii verificate (${SRC.nume}): ${jOk} din ${jTot}${jNev ? ', ' + jNev + ' NEVERIFICATE' : ''}`);
  blok.forEach(m => console.log('  ✗ ' + m));
  warn.forEach(m => console.log('  ⚠ ' + m));
  if (!blok.length) console.log('  ✓ Premisele sunt verificate: norma e în lege, faptul e în document, practica e în bază (pro și contra). Pasul de subsumare și distincțiile rămân judecata ta — de aceea se arată utilizatorului rezumatul înainte de redactare.');
  process.exit(blok.length ? 1 : 0);
})();
