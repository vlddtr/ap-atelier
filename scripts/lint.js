#!/usr/bin/env node
/*
 * lint.js — poarta MECANICA de stil pentru actele produse.
 *
 * Regula in proza nu se respecta singura (dovedit de fiecare data: regula exista in
 * stil-corectii, iar actul livrat o incalca). Acest scanner flagheaza, inainte de livrare,
 * incalcarile de stil greppabile. NU modifica textul; produce un raport.
 *
 * Folosire:  node lint.js <act.txt|md> [--json] [--plangere]
 *            (pentru .docx/.pdf, extrage intai cu extract.js)
 *
 * DOUA CLASE de semnalari:
 *   H (HARD)      — reguli absolute ale utilizatorului, calibrate pe actele-model ale casei
 *                   (frecventa ~0 in exemplare). Se inchid NUMAI prin rescrierea frazei.
 *                   „Fals pozitiv" NU e verdict admis; singura iesire e ca textul sa fie intr-un
 *                   citat — iar citatele sunt deja mascate automat.
 *   V (VERIFICA)  — euristici. Fiecare se inchide prin rescriere SAU printr-un motiv de o linie.
 *
 * Citatele („…", «…», "…") sunt MASCATE inainte de verificare: ce e in ghilimele nu e textul tau,
 * deci nu produce semnalari. Asta taie fals-pozitivele care faceau raportul usor de ignorat.
 */
const fs = require('fs');
const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const JSON_OUT = args.includes('--json');
if (!file) { console.error('Folosire: node lint.js <act.txt|md> [--json] [--plangere]'); process.exit(1); }
const original = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

// ---------- 0) mascarea citatelor ----------
function maskQuotes(t) {
  return t
    .replace(/„(?:(?!\n\s*\n)[^„”“"])*?[”“"]/g, '„…”')
    .replace(/«(?:(?!\n\s*\n)[^«»])*?»/g, '„…”')
    .replace(/[”“](?:(?!\n)[^”“„"]){3,800}?[”“"]/g, '„…”')
    .replace(/"(?:(?!\n)[^"]){3,600}?"/g, '„…”');
}
const raw = maskQuotes(original);

// segmentare in fraze (pastram continutul), normalizand spatiile
// abrevierile uzuale („art. 12", „Art. 5", „nr. 456", „Str. X", „jud. Y") NU inchid fraza;
// fiecare litera e acceptata si mare, si mica (clasa [A-Z…] de dupa spatiu ramane sensibila la caz)
const ABREV = 'art|alin|nr|pct|lit|pag|cap|cf|op|vol|dl|dna|sec|str|bd|jud|mun|sect|bl|sc|et|ap|tel|crt';
const RE_FRAZA = new RegExp('(?<=[\\.;:?!”"])(?<!(?<![A-Za-zĂÂÎȘȚăâîșț])(?:' +
  ABREV.split('|').map(a => [...a].map(c => '[' + c + c.toUpperCase() + ']').join('')).join('|') +
  ')\\.)\\s+(?=[A-ZĂÂÎȘȚ0-9„])');
function sentences(t) {
  return t.replace(/[ \t]+/g, ' ').replace(/\n+/g, ' ').split(RE_FRAZA);
}
const words = s => s.split(/\s+/).filter(Boolean);
// \b din JavaScript e ASCII: nu vede granita langa ă/â/î/ș/ț. fixB o inlocuieste cu una corecta.
const LET = 'A-Za-zĂÂÎȘȚăâîșțŞŢşţ0-9_';
const fixB = re => new RegExp(re.source.replace(/\\b/g, '(?:(?<![' + LET + '])(?=[' + LET + '])|(?<=[' + LET + '])(?![' + LET + ']))').replace(/\\w/g, '[' + LET + ']'), re.flags);

// ---------- 1) reguli lexicale pe fraza ----------
// §15 — actul/documentul ca subiect al unui verb de actiune. Calibrare pe cele 73 de acte-model:
// „Contestatia/Decizia/Adresa + verb de actiune" = 0 aparitii; persoana/organul + acelasi verb = 217.
const cap = w => '[' + w[0].toUpperCase() + w[0].toLowerCase() + ']' + w.slice(1);
const ACT_N = ['Contestația', 'Contestatia', 'Plângerea', 'Întâmpinarea', 'Decizia', 'Hotărârea', 'Sentința', 'Încheierea',
  'Raportul procedurii', 'Raportul', 'Procesul-verbal', 'Procesul verbal', 'PV-ul', 'Adresa', 'Comunicarea', 'Răspunsul',
  'Solicitarea de clarificări', 'Solicitarea', 'Clarificarea', 'Caietul de sarcini', 'Caietul', 'Fișa de date',
  'Documentația de atribuire', 'Documentația', 'Minuta', 'Formularul', 'Anunțul de participare', 'Anunțul', 'Notificarea',
  'Memoriul', 'Punctul de vedere', 'Concluziile scrise', 'Cererea de intervenție', 'Erata'].map(cap).join('|');
const ACT_FILL = '(?:\\s+(?:nr\\.\\s*[A-Za-z0-9ĂÂÎȘȚăâîșț_\\/.\\-]+|din\\s+(?:data\\s+de\\s+)?[\\d.]+|CNSC|Consiliului|Curții|comisiei|autorității|atacat[ăe]?|contestat[ăe]?|menționat[ăe]?|recurat[ăe]?|intermediar[ăe]?|final[ăe]?|civil[ăe]?|[A-ZĂÂÎȘȚ][A-Za-z0-9ĂÂÎȘȚăâîșț_.\\-]+)){0,6}';
const PERS_V = '(?:invocă|susține|susțin|cere|cer|solicită|respinge|resping|admite|admit|reține|rețin|spune|spun|zice|zic|afirmă|pornește|pornesc|critică|contestă|recunoaște|recunosc|explică|vrea|urmărește|urmăresc|ignoră|omite|omit|încearcă|pretinde|pretind|reproșează|atacă|constată|analizează|verifică|acceptă|declară|acordă|sancționează|obligă|dispune|dispun|răspunde|răspund|arată|consideră|apreciază|concluzionează|conchide|decide|hotărăște|tranșează|lămurește|clarifică|justifică|motivează|argumentează|demonstrează|combate|neagă|confirmă|infirmă|impune|impun|interzice|interzic|permite|permit|prevede|prevăd|stabilește|stabilesc|menționează|precizează)';
const PERS_PF = '(?:a|au)\\s+(?:invocat|susținut|cerut|solicitat|respins|admis|reținut|spus|zis|afirmat|pornit|criticat|contestat|recunoscut|explicat|vrut|urmărit|ignorat|omis|încercat|pretins|reproșat|atacat|constatat|analizat|verificat|acceptat|declarat|acordat|sancționat|obligat|dispus|răspuns|arătat|considerat|apreciat|concluzionat|conchis|decis|hotărât|tranșat|lămurit|clarificat|justificat|motivat|argumentat|demonstrat|combătut|negat|confirmat|infirmat|impus|interzis|permis|prevăzut|stabilit|menționat|precizat)';
const RE_ACT_SUBJ = new RegExp('(?:^|[.;:,]\\s+|\\b(?:că|iar|dar|însă|deși|întrucât|deoarece|fiindcă|or|și|când|dacă)\\s+)(' + ACT_N + ')' + ACT_FILL + '\\s+(?:nu\\s+|își\\s+|îi\\s+|le\\s+|o\\s+|se\\s+)?(' + PERS_V + '|' + PERS_PF + ')(?![a-zăâîșț])');

const LEX = [
  { cls: 'V', tip: 'opozitie „ci"', re: /(?:^|[^a-zăâîșț])ci(?:[^a-zăâîșț]|$)/i, nota: 'opozitie artificiala „nu X, ci Y" — reformuleaza afirmativ, pastreaza doar Y (§20). (Poate fi fals-pozitiv; verifica fraza.)' },
  // „iar nu": 101 aparitii in 45 din cele 73 de acte-model → nu poate fi HARD (HARD = ~0 in exemplare)
  { cls: 'V', tip: 'opozitie „iar nu"', re: /\biar nu\b/i, nota: 'varianta a opozitiei „nu X, ci Y" — de regula ajunge X singur (§20). Apare insa si in actele-model; pastreaz-o doar unde contrastul e chiar argumentul.' },
  { cls: 'V', tip: 'intensificator gol / ton prea sigur', re: /\b(în mod evident|vădit|flagrant|pe deplin|cu desăvârșire|este clar că|fără îndoială|fără dubiu|de netăgăduit|incontestabil|în mod cert|cu siguranță|desigur|neîndoielnic|categoric|fără echivoc|fără putință de tăgadă|este evident|nu există nicio îndoială|în mod clar)\b/i, nota: 'forta din idee, nu din intensificator (§8); la analiza = certitudine nemarcata — calibreaza (VERIFICAT/INFERAT/IPOTEZA) si da alternativa (judecata-si-predictie.md)' },
  { cls: 'V', tip: 'sinteza conversationala', re: /\b(pe scurt|bref|în esență)\b/i, nota: 'intrare directa in argument, fara eticheta (§b)' },
  { cls: 'H', tip: 'meta-eticheta', re: /(^|\s)(comentariu|observație|notă|notă de acoperire|notă de verificare)\s*:/i, nota: 'meta-text — nu se pune in act (§5/§6)' },
  { cls: 'V', tip: 'semnalizare', re: /\b(planuri distincte|distincția este următoarea|există două (aspecte|planuri)|trebuie făcută o (distincție|precizare)|în cele ce urmează vom|sunt două (probleme|chestiuni)|două aspecte se ridică)\b/i, nota: 'anti-semnalizare (§7) — aplica, nu anunta' },
  { cls: 'V', tip: 'semnalizare (teaser)', re: /\b(tratează|reglementează|abordează|definește|descrie)\s+[^.;:]{0,60}?diferit în (două|trei|patru|cinci|șase|\d+) locuri\b|\b(diferența|distincția|nuanța) (contează|este importantă|e importantă|este esențială|e esențială|nu e(ste)? (doar )?teoretică)\b|\biar (diferența|distincția|nuanța) contează\b|\bexistă o (diferență|distincție|nuanță|neconcordanță|tensiune) (importantă|esențială|semnificativă|subtilă|care contează)\b|\b(vom (vedea|arăta|demonstra|analiza)|după cum vom (vedea|arăta)|detaliem mai jos|revenim mai jos|asupra căreia revenim)\b|\b(întrebarea|problema|miza) (reală|adevărată|de fond) (este|e|rămâne)\b/i, nota: 'anti-semnalizare (§7) — anunți că există o diferență/distincție/problemă fără s-o livrezi. Spune direct CE diferă (cu locatoarele celor N locuri) și CE efect are.' },
  // §17 — propozitia-anunt: prezinta ce urmeaza in loc sa spuna („Curtea a solutionat cauza in doua
  // etape.", „Argumentele au urmatoarea structura", „Doua probleme. Prima:" — respinse 04.11–08.12.2026)
  { cls: 'V', tip: '§17 propoziție-anunț', re: /\b(au|are) următoarea (structură|ordine|succesiune)\b|\bîn (două|trei|patru) etape\b|\b(două|trei|patru|câteva) (probleme|observații|precizări|lucruri|aspecte|chestiuni)[.:]|\bprima (modificare|problemă|observație|precizare)( de substanță)?\b[^.]{0,12}[:.]|\bîn ordinea în care\b|\b(rezultă|decurge) și din cadrul\b|\bpropriul cadru procesual\b|\bpentru completul (învestit|investit)\b/i, nota: 'propoziție care doar anunță ce urmează sau leagă în gol — taie-o și intră direct pe fapt/normă (stil-corectii §17)' },
  { cls: 'V', tip: 'persoana I singular', re: /\b(consider că|apreciez că|în opinia mea|sunt de părere|cred că)\b/i, nota: 'in acte: „rezulta/se impune/Subscrisa/rugam Consiliul" (§c)' },
  { cls: 'V', tip: 'enumerare robotică', re: /în al (doilea|treilea|patrulea|cincilea) rând/i, nota: 'conector enumerativ robotic — leaga ideile firesc, fara „in al N-lea rand" (§8 ext.)' },
  { cls: 'V', tip: 'umplutură/AI bullshit', re: /\b(este important de (menționat|notat)|merită (subliniat|menționat) (faptul )?că|trebuie avut în vedere (faptul )?că|în acest sens, este (esențial|important)|se cuvine a (menționa|preciza)|nu în ultimul rând|al cărei număr și a cărei dată|este de (menționat|precizat|subliniat) că|se impune (precizarea|mențiunea) că)\b/i, nota: 'umplutura — taie, intra direct in idee (§17)' },
  { cls: 'V', tip: 'metaforă inventată', re: /\b(mașinări[ae] de|angrenaj(ul)? de|arhitectur[ăa] (juridică|a (cauzei|deciziei|argumentului))|țesătur[ăa] de|edificiul (juridic|argumentului)|pârghi[ea] (juridică|de)|busol[ăa]|coloana vertebral[ăa] a)\b/i, nota: 'metafora/imagine inventata — exprima juridic si plat; juristul nu decodeaza figuri de stil. Inlocuieste cu mecanismul descris literal.' },
  { cls: 'H', tip: '§14 cuvânt respins', re: /\bverbatim\b/i, nota: 'nu se foloseste „verbatim" — spune „exact", „textual", „integral", „cuvant cu cuvant" (stil-corectii §14)' },
  { cls: 'V', tip: '§14 pereche de adjective sinonime', re: /\b(clar[ăeiî]?|solid[ăeiî]?|temeinic[ăeiî]?|complet[ăeiî]?|exhaustiv[ăeiî]?)\s+[șs]i\s+(clar[ăeiî]?|solid[ăeiî]?|temeinic[ăeiî]?|complet[ăeiî]?|exhaustiv[ăeiî]?|verificabil[ăeiî]?|defensabil[ăeiî]?)\b/i, nota: 'un singur adjectiv, cel exact — nu perechi sinonime (stil-corectii §14)' },
  // §14/§20 — forma META: trimitere la o verificare posibila in loc de fapt afirmat cu adresa lui
  { cls: 'V', tip: '§14 adjectiv în „-bil" fără sens juridic propriu', re: /\b(verificabil|contestabil|defensabil|criticabil|sustenabil)\w*/i, nota: 'familia „-bil" se folosește doar cu sens juridic propriu (admisibil, aplicabil, anulabil); „verificabil/contestabil/defensabil" sunt umplutură — spune faptul (stil-corectii §14)' },
  { cls: 'H', tip: '§14 formă meta („verificabil pe…")', re: /\bverificabil\w*\s+(pe|în|din|prin)\b|\bse po(ate|t) verifica (pe|în|din|prin)\b|\bpo(ate|t) fi verificat[ăei]? (pe|în|din|prin)\b|\bușor de verificat\b/i, nota: 'argument meta: nu afirmă nimic și lasă organul să facă munca. Forma documentară: „Astfel cum rezultă din chiar [actul nr./dată], în care se reține că […]" (stil-corectii §14, §20)' },
  { cls: 'H', tip: '§10 sursă după citat', re: /["""”][\s]*\((?:Raport|Solicit|Adres[ăa]|Fi[șs]a de date|Caiet|Proces|R[ăa]spuns|BO\d{4}|[Aa]rt\.)/, nota: 'sursa citatului vine ÎNAINTEA lui (în capul paragrafului de citat) sau în nota de subsol a documentului Word — nu în paranteză după citat (stil-corectii §10)' },
  { cls: 'H', tip: '§15 act personificat', re: RE_ACT_SUBJ, nota: 'documentul nu acționează — subiectul e persoana sau organul care a făcut actul: „Contestatoarea a invocat prin contestație", „Consiliul a reținut prin decizie", „Prin caietul de sarcini, autoritatea contractantă a impus…" (stil-corectii §15). În actele-model ale casei forma personificată apare de 0 ori.' },
  // §21 — termeni improprii si calcuri (respinse explicit, fiecare o data sau de mai multe ori)
  { cls: 'H', tip: '§21 termen impropriu', re: /\bcomitet(ul|ului)? de evaluare\b/i, nota: '„comisia de evaluare" (art. 126-128 HG 395/2016) — nu „comitetul" (retraducere din engleză)' },
  { cls: 'V', tip: '§21 calc / termen impropriu', re: /\bfabricant\w*|\b(adresează|a adresat|au adresat|să adreseze|adresând) (o |această |aceste |acest )?(problem|chestiun|risc|critic|îngrijor|aspect)\w*|\brobust\w*|\bholistic\w*|\bla finalul zilei\b|\bde ultimă instanță\b|\b(deschide|a deschis|deschid) calea\b|\b(pune|a pus|pun) în mișcare\b|\brund(ă|a|ei|e) de\b|\b(a mutat|mută|au mutat) (termenul|începutul|data)\b|\bcontractul (expiră|a expirat)\b|\betalon\w*|\bperimetru\w* de\b|\bsmoking gun\b|\bconfruntat\w*\b|\b(se|s-a) deschi(de|s) faza\b/i, nota: 'termen impropriu sau calc din engleză — vezi tabelul de înlocuiri din stil-corectii §21 („producător", „tratează/răspunde la", „termenul se prelungește", „rând de observații", „începe")' },
  { cls: 'V', tip: '§21 „S.C." înaintea denumirii', re: /\bS\.\s?C\.\s+(?=[A-ZĂÂÎȘȚ])|\bSC\s+(?=[A-ZĂÂÎȘȚ]{2})/, nota: 'denumirea societății se scrie fără „SC/S.C." în față (formă abandonată): „ALFA S.R.L.", nu „SC ALFA SRL" — excepție: citat exact dintr-un act' },
  // §20 — registru: actul e rece si tehnic („farmacie, nu magazin de jucarii")
  { cls: 'V', tip: '§20 registru colocvial', re: /\b(motiv|critic|argument|susținer|apărăr)\w* (au căzut|a căzut|cad|cade|pică|a picat)\b|\bpur și simplu\b|\bpână la urmă\b|\bla urma urmei\b|\bdin păcate\b|\bdin fericire\b|\bbineînțeles\b|\be drept că\b|\bbate la ochi\b|\btras[ăe]? de păr\b|\bdin start\b|\bnici măcar\b|\bstă în picioare\b|\bpe bune\b/i, nota: 'registru oral — un act/o informare se scrie tehnic și impersonal: „Curtea a înlăturat motivele", nu „motivele au căzut" (stil-corectii §20)' },
  { cls: 'V', tip: '§20 accent dramatic / absolut', re: /\bîn cele [\d.]+ (de )?pagini\b|\bextrem de\b|\babsolut (nimic|niciun|nicio)\b|\bsub nicio formă\b|\bîn niciun caz\b|\bnicidecum\b|\bde neînțeles\b|\bde neconceput\b|\binexplicabil\w*|\bsurprinzător\w*|\bîn mod curios\b|\bparadoxal\w*|\bîn mod ironic\b|\bnu întâmplător\b/i, nota: 'accent dramatic sau afirmație absolută — spune faptul sec, cu documentul („din documente nu rezultă un angajament al furnizorului"), fără numărători de efect și fără „niciodată/sub nicio formă" (stil-corectii §20)' },
  { cls: 'V', tip: '§19 critică pasată organului', re: /\bîn măsura în care (ofertantul|ofertanta|ofertanții|comisia|autoritatea|entitatea|asocierea|contestatoarea|intimata|acesta|aceasta|oferta)\b/i, nota: 'formulare condițională care lasă Consiliul/instanța să caute faptul. Afirmă faptul cu documentul și pagina sau scoate critica — o critică speculativă costă credibilitatea celorlalte (analiza-ansamblu.md, „testul greutății")' },
  { cls: 'V', tip: '§20 „oferta noastră"', re: /\b(oferta|ofertei|propunerea tehnică|propunerea financiară) noastr[ăe]\b/i, nota: 'în acte: „oferta subscrisei"; în corespondența către client: „oferta Asocierii X" / „oferta dumneavoastră" — firma reprezintă partea, nu este parte' },
  { cls: 'V', tip: 'livrare: cheltuieli de judecată', re: /\bcheltuieli(lor)? de judecată\b|\bonorariu(l|lui)? (de )?avocat/i, nota: 'implicit NU se cer cheltuieli de judecată/onorariu (scoase de utilizator din fiecare act în care au fost puse) — păstrează capătul doar la cererea lui expresă' },
];

// §9 — referinta generica CREDITATA cu un continut specific, dar fara locator in fraza
const GENERIC_0 = /\b(documentația|documentaţia|oferta|propunerea tehnică|caietul de sarcini|normativul|graficul|clarificarea|cerința|cerinţa|comunicarea|răspunsul|adresa|raportul|decizia|fișa de date)\b/i;
const ATTR_0 = /\b(prevede|prevăd|stabilește|stabilesc|impune|impun|interzice|interzic|arată|menționează|dispune|dispun|solicită|reține|rețin|cuprinde|cuprind|conține|conțin|precizează|definește|consacră)\b/i;
const LOCATOR_0 = /\b(nr\.|art\.|alin\.|pct\.|cap\.|pag\.|p\.\s?\d|secțiun|secţiun|lit\.|subclauz|tabel|anexa|anexă|formular)\b|\d{1,2}[.\/]\d{2}[.\/]\d{4}/i;
const NEG_0 = /\bnu (cuprinde|cuprind|există|rezultă|prevede|prevăd|impune|impun|conține|conțin|stabilește|stabilesc|interzice|interzic|menționează|precizează)\b/i;

for (const L of LEX) L.re = fixB(L.re);
const GENERIC = fixB(GENERIC_0), ATTR = fixB(ATTR_0), LOCATOR = fixB(LOCATOR_0), NEG = fixB(NEG_0);
const sents = sentences(raw);
const hits = [];
const push = (cls, tip, fraza, nota) => hits.push({ cls, tip, fraza: String(fraza).trim().slice(0, 190), nota });
sents.forEach((s) => {
  for (const L of LEX) if (L.re.test(s)) push(L.cls, L.tip, s, L.nota);
  if (GENERIC.test(s) && ATTR.test(s) && !LOCATOR.test(s) && !NEG.test(s)) {
    const g = s.match(GENERIC)[0];
    push('V', '§9 referinta generica fara locator', s, `„${g}" creditat cu un continut, fara nr./data/pag./art. IN ACEEASI FRAZA — identifica exact („La pag. 10 a Caietului de sarcini nr. …, pct. 1.a, autoritatea contractantă a impus…") sau marcheaza [...]. Locatorul din titlu sau din fraza vecina nu ajunge.`);
  }
});

// (d) DENSITATEA CRATIMEI LUNGI (—)
const dashCount = sents.filter(s => /\s—\s/.test(s)).length;
if (sents.length >= 8 && dashCount > Math.ceil(sents.length / 8)) {
  push('V', 'densitate cratimă lungă (registru eseistic)', `${dashCount} fraze cu apoziții „—" din ${sents.length} fraze`,
    'actele-model aproape NU folosesc „—" în frază — desfă apozițiile în propoziții cu virgulă/relative (stil-corectii §12, amprenta frazei)');
}

// ---------- 2) reguli pe LINII (titluri, etichete, doua puncte) ----------
const lines = raw.split('\n');
// act de procedura = titlul cu majuscule in primele ~4000 de caractere (memo/opinie/e-mail nu il au)
const ACT_PROCEDURA = fixB(/\b(CONTESTAȚIE|CONTESTATIE|ÎNTÂMPINARE|INTAMPINARE|PLÂNGERE|PLANGERE|CERERE DE INTERVENȚIE|CERERE DE INTERVENTIE|CONCLUZII SCRISE|NOTE SCRISE|PUNCT DE VEDERE)\b/).test(original.slice(0, 4000));
const stripNum = l => l.replace(/^\s*(#{1,6}\s*)?(\*\*)?\s*((?:[IVXLC]+|[A-Z]|\d+(?:\.\d+)*)[.)]\s+|\d+(?:\.\d+)+\s+)?/, '').replace(/\*\*\s*$/, '').trim();
const HEADER_LABEL = fixB(/^(către|spre știință|referitor la|ref|re|dosar(ul)?( nr)?|complet(ul)?|termen|subiect|obiect|de la|data|anex[ăe]|tel|telefon|e-?mail|fax|sediul?|în drept|în probațiune|în fapt|cu stimă|cu considerație|cu deosebită considerație|skill|componente|porți pre-livrare|mod|stimat[ăe]?|bună ziua|bună|domnule|doamnă|onorat[ăe]?|destinatar|expeditor|conținut|cc|n\.b|ps|p\.s|sursa|sursă|documente anexate|în atenția|probe|în subsidiar|în principal|răspuns|în concluzie|notă|exemplu|de exemplu|spre exemplu|astfel|prin urmare|așadar|totodată|în consecință|respectiv)\b/i);
const VERBISH = /^(este|sunt|e|era|erau|a|au|am|ați|se|s-a|s-au|nu|va|vor|ar|fi|fost|poate|pot|trebuie|are|avea|rezultă|reiese|există|rămâne|urmează|revenim|transmitem|solicităm|rugăm|vă|ne|își|îi|îl|o|le)$/i;
const ABBR = /^(nr|art|alin|pct|lit|pag|cap|dl|dna|d-na|dlui|dnei|etc|ex|str|bl|sc|ap|jud|vol|urm|s\.r\.l|s\.a|srl|sa|p|pp|cf|vs|prof|dr|av|ing|ec)$/i;

for (const line of lines) {
  const l = stripNum(line);
  if (!l) continue;
  // (e) §16 TITLU-INTREBARE
  if (l.length <= 120 && !/[.;:,]$/.test(l)) {
    if (/\?$/.test(l) || /^(ce|cum|de ce|care|cine|când|cand|unde|cât|cat|câte|cate|câți|cati)\b/i.test(l)) {
      push('H', '§16 titlu-întrebare', line, 'titlul de secțiune nu e întrebarea la care răspunde secțiunea — rescrie nominal (obiectul sau concluzia): „Dispozitivul deciziilor", „Limitele reevaluării" (stil-corectii §16)');
    }
    // (f) capitole pe care actele casei NU le au
    if (ACT_PROCEDURA && (/^concluzii$/i.test(l) || /^competen[țt]a (consiliului|instan[țt]ei|cnsc)\b/i.test(l))) {
      push('H', '§16 capitol străin de modelele casei', line, 'actele casei nu au capitol „Concluzii" și nici secțiune „Competența Consiliului": după ultimul motiv urmează „***" și petitul reluat; termenul = o frază la finalul istoricului (structuri-acte.md)');
    }
    // (g) titlu supraincarcat (titlul spune concluzia scurt; nu e rezumatul sectiunii)
    const letters = l.replace(/[^A-Za-zĂÂÎȘȚăâîșț]/g, '');
    const upper = l.replace(/[^A-ZĂÂÎȘȚ]/g, '');
    if (letters.length > 20 && upper.length / letters.length > 0.7 && words(l).length > 22) {
      push('V', '§16 titlu supraîncărcat', line, `titlu de ${words(l).length} cuvinte — titlul numește concluzia sau obiectul, scurt; detaliul intră în primul paragraf (stil-corectii §16)`);
    }
  }
  // (h) §18 ETICHETA-PROPOZITIE: „Experiența similară. Secțiunea III.1.3…" / „Conformare solicitată: …"
  const m = l.match(/^(?:[-•*]\s*|\(?[a-z0-9]{1,3}[.)]\s+)?([A-ZĂÂÎȘȚ][^.:;!?„”"()]{2,60})([.:])\s+(?=[A-ZĂÂÎȘȚa-zăâîșț(])/);
  if (m) {
    const lab = m[1].trim(); const lw = words(lab);
    const last = lw[lw.length - 1].replace(/[,]$/, '');
    const verbEnd = w => /(ește|ează|esc|ăm|eau|ind|ând)$/i.test(w);
    const maxW = m[2] === '.' ? 4 : 5;
    const isEtich = lw.length <= maxW && !lw.some(w => VERBISH.test(w) || verbEnd(w)) && !ABBR.test(last) && !/^[A-ZĂÂÎȘȚ]$/.test(last)
      && !HEADER_LABEL.test(lab) && !/[\d,]/.test(lab) && !/^[A-ZĂÂÎȘȚ\s]+$/.test(lab) && l.length > lab.length + 25;
    if (isEtich) {
      push(m[2] === '.' ? 'H' : 'V', '§18 etichetă în loc de frază', line, `„${lab}${m[2]}" e o etichetă, nu o propoziție — textul curge fără etichete: începe direct cu fraza („Potrivit secțiunii III.1.3.a) din Fișa de date, …"). Fără „Cerința:", „Întrebare:", „Confirmare solicitată:", „Prima modificare:" (stil-corectii §18)`);
    }
  }
  // (i) §18 DOUA PUNCTE IN FRAZA — „:" doar inaintea unei enumerari sau a unui citat, nu in paragraf
  if (!HEADER_LABEL.test(l)) {
    const re = /([^:]{12,}?):\s+(\S[^:]{0,40})/g; let mm;
    while ((mm = re.exec(l))) {
      const before = mm[1], after = mm[2];
      if (/^[„"«”“(]/.test(after)) continue;                           // urmeaza citat / paranteza
      if (/^(\(?[a-z0-9]{1,3}\)|[-–•]|\d+\.)/i.test(after)) continue;     // urmeaza enumerare marcata
      if (/următo(a)?r\S*(\s+\S+){0,5}\s*$/i.test(before)) continue;        // „următoarele condiții cumulative: …"
      if (/\b(tel|fax|e-?mail|cod poștal|cui|nr|iban|lot(ul)?|obiect)\.?\s*$/i.test(before)) continue; // etichete de date
      if (/\[DE (COMPLETAT|CONFIRMAT|VERIFICAT)[^\]]*$/i.test(before)) continue;  // marcajul [DE COMPLETAT: ...]
      if (/\d$/.test(before) && /^\d/.test(after)) continue;            // ora / raport
      if (words(before).length <= 4) continue;                          // eticheta scurta — prinsa la (h)
      if (/\b(următoarele|următorii|astfel|după cum urmează|respectiv|anume|următoarea)\s*$/i.test(before) && /[,;]/.test(l.slice(mm.index + mm[0].length - after.length))) continue; // enumerare in linie
      push('V', '§18 două puncte în frază', '…' + before.slice(-70) + ': ' + after, '„:" se pune doar înaintea unei liste sau a unui citat — în paragraf leagă cu „respectiv", „întrucât", „astfel încât" sau fă două propoziții (stil-corectii §18)');
      break;
    }
  }
}

// (b) forma SCURTA cu titluri de sectiune
const wordCount = words(raw).length;
if (/^#{1,6}\s/m.test(raw) && wordCount < 400) {
  push('V', 'formă scurtă cu titluri', `(${wordCount} cuvinte, cu titluri markdown)`, 'un e-mail/adresă/notă scurtă NU poartă titluri de secțiune — consolidează în paragrafe (granularitate)');
}

// ---------- 3) reguli pe PARAGRAFE ----------
function normOpen(s) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[„"«»…”]/g, '').trim().split(/\s+/).slice(0, 4).join(' ');
}
const blocks = (/\n\s*\n/.test(raw) ? raw.split(/\n\s*\n/) : raw.split('\n')).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
const paras = blocks.filter(p => p.length > 60 && !/^\[DE COMPLETAT/i.test(p) && !/^#{1,6}\s/.test(p) && !/^\d+\.\s*$/.test(p));
const openings = {};
paras.forEach((p, i) => {
  if (p.length < 220) return; // doar paragrafe de argument, nu randuri de tabel/antet
  const firstSentence = p.split(/(?<=[.;:?!])\s/)[0];
  const sig = normOpen(firstSentence);
  if (sig.split(' ').length < 3) return;
  (openings[sig] = openings[sig] || []).push({ i, snippet: firstSentence.slice(0, 100) });
});
for (const [sig, occ] of Object.entries(openings)) {
  // deschizatorii documentari si de trimitere sunt chiar amprenta casei (§12) — nu se numara
  const BANAL = /^(potrivit|conform|in conformitate|in temeiul|in drept|in fapt|prin adresa|prin decizia|prin raportul|prin solicitarea|prin raspunsul|prin contestatia|prin cererea|prin procesul|in ceea ce|cu privire la|referitor la|de asemenea|in acest sens|prin urmare|avand in vedere|astfel|or |art |\d|in data de|la data de|in cadrul|in consecinta|pentru aceste|fata de|in sustinerea|in aceste conditii|mai mult|totodata|subscrisa|in speta|din analiza|asa cum|dupa cum|in cazul|in situatia|din cele|in raport|sub acest|in continuare|pe de alta|in masura in)/;
  if (occ.length > 1 && sig.split(' ').length >= 4 && !BANAL.test(sig)) {
    push('V', 'deschideri repetitive între secțiuni', occ.map(o => `«${o.snippet}»`).join('  ·  '),
      `${occ.length} secțiuni încep cu formula „${sig}..." — variază deschiderea (citat-document-întâi, distincție, pivot „Or,", comparație A-vs-B — vezi stil-argumentativ.md „Varietatea deschiderilor"). EXCEPȚIE legitimă: combaterea în serie a unor elemente omoloage (fișe tehnice, echipamente) folosește deliberat structură paralelă (stil-corectii §12) — confirmă care e cazul.`);
  }
}
// §17 TEZA-DUBLURA — fraza-eticheta scurta urmata, IN ACELASI PARAGRAF, de fraza care spune
// acelasi lucru, cu temei („Penalitatile sunt datorate. In conformitate cu art. X, penalitatile
// sunt datorate pentru...", respins 21.10.2026). Euristica: fraza A scurta (<=14 cuvinte), iar
// >=70% din cuvintele ei pline (>=4 litere, fara diacritice, pe prefix de 6) reapar in fraza B
// imediat urmatoare. NU se semnaleaza: perechi peste granita de paragraf/titlu si enumerarile
// paralele deliberate (fraze surori cu aceeasi deschidere si lungime apropiata — stil-corectii §12).
// Calibrare pe cele 73 de acte-model (11.12.2026): fara conditia de predicat regula dadea 11
// semnalari, toate false (etichete fara verb, blocuri de adresa, titluri, text citat); teza e o
// PROPOZITIE, deci A trebuie sa aiba predicat si sa se incheie cu punct. Eticheta fara verb ramane
// in sarcina regulii §18.
const LIT_DUB = 'A-Za-zĂÂÎȘȚăâîșț';
const RE_PRED_DUB = new RegExp('(?<![' + LIT_DUB + '])(?:este|sunt|era|erau|fi|fost|va|vor|ar|poate|pot|trebuie|trebuia|are|avea|rămâne|rămân|revine|revin|rezultă|există|lipsește|lipsesc|devine|constituie|reprezintă|respectă|încalcă|impune|prevede|permite|interzice|privește|vizează|conține|cuprinde|dovedește|confirmă|arată|reține|susține|invocă|nu|se|s-a|s-au|(?:a|au|am|ați)\\s+[' + LIT_DUB + ']+(?:at|ut|it|ât|s|t))(?![' + LIT_DUB + '-])', 'i');
function cuvintePline(s) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .match(/[a-z]{4,}/g) || [];
}
const STOP_DUB = new Set(['care', 'pentru', 'este', 'sunt', 'fost', 'acest', 'aceasta', 'acestei', 'astfel', 'potrivit', 'conform', 'conformitate', 'temeiul', 'articol', 'alineat', 'prevederilor', 'dispozitiilor']);
for (const p of paras) {
  const ps = sentences(p);
  for (let i = 0; i + 1 < ps.length; i++) {
    const A = ps[i].trim(), B = ps[i + 1].trim();
    const wA = A.split(/\s+/).length, wB = B.split(/\s+/).length;
    if (wA > 14) continue;
    if (!/\.$/.test(A)) continue;                                 // teza se incheie cu punct („X:" e eticheta, „X;" enumerare)
    if (/^[”„"“«']/.test(A)) continue;                             // text citat, nu teza proprie
    if (!RE_PRED_DUB.test(A)) continue;                           // fara predicat nu e teza (eticheta, adresa, titlu)
    const a = cuvintePline(A).filter(w => !STOP_DUB.has(w)).map(w => w.slice(0, 6));
    if (a.length < 2 || a.length > 14) continue;
    const openA = cuvintePline(A).slice(0, 2).join(' '), openB = cuvintePline(B).slice(0, 2).join(' ');
    if (openA && openA === openB && wB <= wA + 6) continue;       // serie paralela (§12): fraze surori; dublura lunga cu aceeasi deschidere NU scapa
    const b = new Set(cuvintePline(B).map(w => w.slice(0, 6)));
    const comune = a.filter(w => b.has(w)).length;
    if (comune / a.length >= 0.7 && comune >= 2) {
      push('V', '§17 teză-dublură', A.slice(0, 90) + '  +  ' + B.slice(0, 90),
        'fraza-eticheta repeta ce spune fraza urmatoare — uneste-le (teza + temeiul intr-o fraza) sau fa ca fraza 2 sa aduca pasul NOU (norma/faptul), nu reformularea tezei (stil-corectii §17, testul de fuziune)');
    }
  }
}

// (j) §17 PARAGRAF LUNG — textul propriu (citatele sunt mascate, deci nu se numara)
for (const p of paras) {
  const n = words(p).length;
  if (n > 150) push('V', '§17 paragraf lung', `(${n} cuvinte) ${p.slice(0, 110)}…`, 'paragraf de peste 150 de cuvinte de text propriu — o idee pe paragraf; desparte unde se schimbă pasul raționamentului (stil-corectii §17)');
}
// (k) §17 SACADAT — patru sau mai multe propozitii scurte la rand („ti-e frica de virgula")
for (const p of paras) {
  const ss = p.split(/(?<=[.!?])\s+(?=[A-ZĂÂÎȘȚ„])/).filter(s => words(s).length > 1);
  let run = 0, start = 0;
  for (let i = 0; i < ss.length; i++) {
    if (words(ss[i]).length <= 7) { if (!run) start = i; run++; } else run = 0;
    if (run === 4) { push('V', '§17 text sacadat / telegrafic', ss.slice(start, start + 4).join(' '), 'patru propoziții scurte la rând — leagă-le (virgulă, relativă, „iar", „astfel încât"); informațiile care merg împreună stau în aceeași frază (stil-corectii §17)'); break; }
  }
}
// (l) §20 OPOZITIA FARA CONECTOR si intrebarea retorica
for (const p of paras) {
  const ss = p.split(/(?<=[.!?])\s+(?=[A-ZĂÂÎȘȚ„])/);
  for (let i = 0; i < ss.length; i++) {
    const s = ss[i].trim();
    if (/^(Nu|Nici)\s/.test(s) && words(s).length <= 14 && i + 1 < ss.length && !fixB(/^(Or|Dar|Însă|Cu toate acestea|Totuși|În schimb)\b/).test(ss[i + 1])) {
      push('V', '§20 afirmație negativă urmată de corecție', s + ' ' + ss[i + 1].slice(0, 70), 'posibil „Nu X. Y." — propoziția pozitivă e suficientă; negativul rămâne doar când negația e însăși concluzia (stil-corectii §20)');
    }
    if (/\?$/.test(s) && words(s).length > 3) {
      push('V', '§20 întrebare retorică', s, 'în acte nu se pun întrebări retorice — afirmă concluzia (stil-corectii §20)');
    }
    if (/,\s+nu\s+[a-zăâîșț-]+(\s+[a-zăâîșț-]+){0,3}[.;]$/.test(s)) {
      push('V', '§20 „X, nu Y"', s, 'opoziție „X, nu Y" la final de frază — păstrează doar X (stil-corectii §20)');
    }
  }
}
// (m) marcaje ramase
const nGol = (original.match(/\[DE (COMPLETAT|CONFIRMAT|VERIFICAT)|\[\.\.\.\]|\[…\]/gi) || []).length;
if (nGol) push('V', 'livrare: marcaje de completat', `${nGol} marcaje [...] / [DE COMPLETAT] rămase`, 'un act declarat final nu poartă marcaje decât dacă utilizatorul le știe pe fiecare; în documentul Word marcajul e doar „[...]" evidențiat cu galben, fără text explicativ');

// (5b) altitudinea PLANGERII — doar cu flag --plangere (heuristic, neblocant)
if (args.includes('--plangere')) {
  sents.forEach(s => {
    if (/^\s*(Subscrisa|Prin contestați[ae]|Contestatoarea) (a|am) (criticat|învederat|arătat|susținut|invocat)/i.test(s))
      push('V', 'altitudine plângere (verifică)', s, 'pare restatement de contestație — la plângere ataci DECIZIA CNSC, nu relua critica ofertei (structuri-acte.md, cei 4 timpi)');
  });
}

const nH = hits.filter(h => h.cls === 'H').length, nV = hits.length - nH;
if (JSON_OUT) { console.log(JSON.stringify({ file, fraze: sents.length, cuvinte: wordCount, hard: nH, verifica: nV, hits })); process.exit(0); }

const byType = {};
for (const h of hits) (byType[h.tip] = byType[h.tip] || []).push(h);
console.log(`LINT STIL — ${hits.length} semnalari (${nH} HARD · ${nV} de verificat) in ${sents.length} fraze | ${file}\n`);
const ord = Object.entries(byType).sort((a, b) => (a[1][0].cls === b[1][0].cls ? b[1].length - a[1].length : a[1][0].cls === 'H' ? -1 : 1));
for (const [tip, arr] of ord) {
  console.log(`### [${arr[0].cls === 'H' ? 'HARD' : 'verifică'}] ${tip} (${arr.length})`);
  console.log('  -> ' + arr[0].nota);
  arr.slice(0, 8).forEach(h => console.log(`  • ${h.fraza}`));
  if (arr.length > 8) console.log(`  ... si inca ${arr.length - 8}`);
  console.log('');
}
if (!hits.length) console.log('Nicio semnalare lexicala.');
console.log('CUM SE INCHIDE O SEMNALARE: [HARD] = numai prin rescrierea frazei („fals pozitiv" nu e verdict admis; citatele sunt deja mascate). [verifică] = rescriere sau un motiv de o linie.\n');
console.log('--- RE-CITIRE SEMANTICA (nu se prinde prin grep) — FISA FRAZEI din SKILL.md, intrebare cu intrebare ---');
console.log('• Cine e subiectul fiecarui verb de actiune? (persoana/organul, nu actul si nu actiunea: „Anularea priveste" → „Curtea a anulat")');
console.log('• Un cititor care NU stie dosarul intelege paragraful fara sa caute in alta parte? (parti, acte, dosar identificate la prima mentiune)');
console.log('• Dupa fiecare citat exista fraza care spune ce rezulta din el? Sectiunile se leaga intre ele?');
console.log('• Fiecare propozitie spune ceva sau doar anunta/repeta? Se poate spune cu mai putine cuvinte fara sa devina telegrafic?');
