# scripts/ — unealta anti-trunchiere

Există un singur scop: **să facă imposibilă citirea trunchiată** a surselor (cap+coadă,
sinteză, dispozitiv, primul alineat / denumire marginală) — cauza sistematică a erorilor
juridice ale modelului. NU produce rezumate; scoate textul INTEGRAL.

## Instalare (o singură dată)
Dependențele sunt deja instalate în acest folder (`node_modules/`). Dacă lipsesc (alt
calculator, sync incomplet):
```
cd scripts
npm install pdf-parse@1.1.1 mammoth
```
Pe alt sistem unde `node_modules` nu e portabil, rulează `npm install` din nou aici.

## Folosire
```
# MANIFEST dosar (întâi) — lista tuturor documentelor de citit integral, niciunul sărit
node extract.js --scan <folder-dosar>

# HARTA DE ANSAMBLU (după citire, înainte de sinteză) — scoate cross-document numerele-cu-unitate,
# datele, termenii definiți și trimiterile interne, ca să prinzi nuanțele/nepotrivirile (analiza-ansamblu.md)
node extract.js --map <folder-dosar>

# DIFF între versiuni (REV0/REV1) — ce s-a MODIFICAT/ADĂUGAT (redeschide termenul) vs neschimbat (tardiv)
node extract.js --diff <versiune_initiala> <versiune_rev>

# POARTA UNICĂ — DEFINIȚIA lui „GATA" (rulează asta la pre-livrare). Orchestrează stil + citări + fapte
# într-o comandă, scoate un verdict + o linie de raportat utilizatorului. Un act nu e final până nu trece aici.
node gate.js <act.txt> [folder-dosar]

# POARTA DE STIL (înainte de livrare) — flaghează opoziția „nu X, ci Y"/„iar nu", intensificatorii
# goi, semnalizarea, meta-textul, §9 locator, enumerarea robotică („în al N-lea rând"), umplutura/
# AI-bullshit, metaforele inventate, forma scurtă cu titluri, deschideri repetitive între secțiuni
# (mai multe motive/capete care încep cu aceeași formulă), densitatea cratimei lungi „—" (registru
# eseistic vs. amprenta liniară a actelor-model, stil-corectii §12). --plangere: altitudinea
node lint.js <act.txt> [--plangere]

# POARTA DE CONFIDENȚIALITATE — scanează corpusul de jurisprudență (CNSC + CA, NU CJUE) de
# scurgeri de identitate (CUI/J/IBAN/email/CNP, firme SRL/SA/GmbH, autorități-parte, persoane).
# Rulează după orice adăugare de decizii noi. anon-lib.js = biblioteca de scrub reutilizabilă.
node audit-anon.js              # raport (exit!=0 dacă rămân identificatori structurați)
node audit-anon.js --fix-ids    # repară doar fișiere cu identificatori structurați
node audit-anon.js --fix-all    # re-aplică scrub complet pe orice fișier cu scurgeri

# INDEX TEMATIC UNIFICAT (CNSC + CA + CJUE) — regenerează references/jurisprudenta-index-teme.md
# după ce adaugi decizii noi (minează pe keyword-uri; CJUE hardcodat din index-teme curat)
node build-index-teme.js

# SUGESTIE JURISPRUDENȚĂ PE TEMĂ — rulează ÎNAINTE de a lăsa „[DE COMPLETAT cu speță]"; găsește
# tema în index, aplică rețeta ei de grep pe corpus, scoate candidați reali cu extras din motivare
node suggest-jurisprudenta.js "<temă/keyword>"
node suggest-jurisprudenta.js --list    # listează cele ~19 teme disponibile

# BIBLIOTECA DE ACTE-MODEL (exemplare de stil) — regenerează references/acte-model/ din colecția
# locală de modele (extrage + ANONIMIZEAZĂ determinist: nume clienți, CUI/RegCom, adrese detaliate,
# avocați). După regenerare, re-rulează scanarea de scurgeri înainte de commit.
node build-acte-model.js [<folder-sursă>]   folderul se dă ca argument sau prin CORPUS_LOCAL

# POARTA ANTI-HALUCINAȚIE (înainte de livrare, dacă actul citează jurisprudență/articole) —
# verifică existența reală a cauzelor CJUE, BO-urilor CNSC și articolelor citate în draft
node check-citations.js <act.txt> [--verificate "<id>@<sursa>; …"]
# din v3.4.2: orice decizie CNSC citată cu număr și dată e confruntată cu baza/pachetul/corpusul
# (citare îndoielnică, altă dată, desființată, negăsită); ce s-a verificat pe sursa oficială se declară

# POARTA FAPTELOR (înainte de livrare, dacă actul citează din dosar) — verifică fiecare citat între
# ghilimele atribuit unui document din dosar e regăsit LITERAL în fișierul-sursă (anti-citat-fabricat)
node check-facts.js <act.txt> <folder-dosar>
# (extract-lib.js = modul comun fullText/norm/walkDocs, folosit de extract.js + check-facts.js)

# DOCTOR de integritate a skill-ului — căile referențiate există, numerele de corpus din docs
# corespund realității, 0 identificatori structurați. Rulează după modificări structurale.
node check-skill.js

# articol de lege INTEGRAL (toate alineatele — nu doar alin. (1) sau denumirea marginală)
node extract.js <lege.docx> --article 154

# harta motivelor adverse (tabel de acoperire) — fiecare paragraf numerotat
node extract.js <plangere.pdf> --paragraphs

# text INTEGRAL segmentat ÎN TERMINAL (zero fișiere pe disc; chemi --chunk 1, 2... până la ultimul)
node extract.js <act.docx> --chunk 1     # PDF: preferă unealta Read direct (pages)

# textul integral ÎN TERMINAL (dacă încape; altfel te trimite la --chunk). Zero fișiere.
node extract.js <fisier.pdf>
```

## Surse-imagine (decizii scanate / poze)
extract.js NU citeste imagini. Decizia adversa vine frecvent ca scan/poze — citeste FIECARE imagine
integral (nu prima+ultima), transcrie considerentele relevante inainte de a concluziona. PDF scanat
fara text → citire vizuala pagina-cu-pagina. Aceeasi rigoare de citire integrala.

## Regula (vezi SKILL.md → „Principiul granularității")
- Articol citat → verifică-l cu `--article N` (toate alineatele). *Capcană dovedită: art. 154
  L98 — alin. (1) e documentația, dar (3) e GBE 10%; cine citește doar alin. (1) greșește.*
- Act advers → `--paragraphs` produce tabelul de acoperire; fiecare motiv = un rând = un răspuns.
- Decizie CNSC → citește MOTIVAREA integral (Read direct pe PDF / --chunk pe.docx), nu doar dispozitivul.
- Document lung → --chunk 1..N în terminal (sau Read pe PDF, în tranșe de pagini). NU cap+coadă. NIMIC scris pe disc.

## Minare blocuri argumentative (corpus mare, LOCAL)
Selecție chirurgicală din corpusul local de acte de referință (folder dat prin argument sau CORPUS_LOCAL).
Scoate candidați pe temă cu fereastră de context; curatoria (ambele fețe + limita, anonimizare
manuală) se face în `references/blocuri-argumentative.md`.
```
node mine-blocuri.js                 # listează temele disponibile
node mine-blocuri.js <temă> [max]    # folderul se dă ca argument sau prin env CORPUS_LOCAL
```

## Unelte adăugate în v3.0 (11.12.2026)
| Unealtă | Ce face | Când |
|---|---|---|
| `inventar-dosar.js <folder> [--json]` | lista fișierelor, paginile fiecăruia, **paginile fără strat de text** (scanuri), arhivele nedesfăcute | primul pas pe orice dosar; raportezi „pagini citite X din Y" |
| `motor.js "<termeni>"` (+ `--norma`, `--teze`, `--vecini`, `--integral`, `--doc`, `--diag`) | interoghează baza mare de jurisprudență a utilizatorului (nu e în repo); afișează soarta deciziei CNSC la instanță și secțiunea în care cade un pasaj | înaintea corpusului din skill; iese cu cod 3 dacă baza nu e conectată |
| `lint.js <act> [--json]` | stil, cu două clase: **HARD** (blochează) și **de verificat**; citatele sunt mascate automat | la fiecare act, prin `gate.js` |
| `gate.js <act> [dosar] [--advers <act>] [--scanuri-citite]` | poarta unică: stil, citări, citate din dosar, hartă probatorie, jurisprudență, **inventar de citire**, **proporție față de actul advers** | definiția lui „gata" |

Calibrarea lint-ului: regulile HARD apar de ~0 ori în `references/acte-model/` (73% dintre exemplare
nu au nicio semnalare HARD). O regulă nouă se calibrează la fel înainte de a fi făcută HARD: se
rulează `lint.js --json` pe toate exemplarele și se numără.

Baza de jurisprudență se caută în `MOTOR_ARGUMENTE` (variabilă de mediu), apoi `X:\Motor-argumente`
pe orice unitate, apoi `C:\Baza de date`. Node ≥ 22.5 (modulul `node:sqlite`).

## Unelte de analiză adăugate în v3.1 (11.12.2026)
| Unealtă | Ce face |
|---|---|
| `extract.js <lege> --article N` | **reparat**: întoarce articolul întreg (înainte se oprea la prima notă de modificare — 278 din 1.142 de articole ieșeau trunchiate), fără notele de modificare, cu lista alineatelor găsite |
| `harta-cauzei.js --sablon` / `<harta.json> [dosar] [--act <act>] [--rezumat]` | harta cauzei: opt legături pe fiecare critică; verifică integritatea, regăsește literal citatele în dosar, compară actul cu harta |
| `cauta-dosar.js <folder> "<termeni>" [--doar "<fișier>"]` | unde scrie și ce am susținut noi despre un punct, în tot dosarul, cu pagină sau paragraf; listează documentele necăutate (scanuri) |
| `clasament.js <date.json> [--auto <client>]` / `--sablon` | clasamentul pe scenarii, cu punctajul financiar recalculat; seturile minime de critici pentru locul 1 |
| `motor.js --rate "<termeni>"` | cum au fost soluționate criticile de acel fel și soarta deciziilor la instanță (orientare) |
| `eval-fond.js --genereaza N --out <folder>` | cazuri oarbe din decizii reale, pentru măsurarea corectitudinii pe fond (`eval/fond/grader.md`) |

## Adăugate în v3.2 (11.12.2026) — raționament verificat pe practică și economie de tokeni
| Unealtă | Ce face |
|---|---|
| `dosar.js deschide <folder>` | deschide dosarul o singură dată: text pe pagini în spațiul de lucru (în afara folderului clientului), OCR local pentru scanuri (`ocr-pagini.ps1`, motorul Windows, limba română), ce e nou/modificat, starea lucrului (`stare.md`), fișele |
| `dosar.js text <folder> "<document>" --pag a-b` | paginile cerute, din memorie |
| `motor.js --confrunta "<teza>"` | confruntarea unei teze cu practica: primite / respinse, convergentă sau împărțită, pasajele cele mai apropiate din fiecare tabără |
| `harta-cauzei.js` | acum verifică și norma (fragmentul exact, căutat în lege) și practica (decizia există în bază, pasajul e în considerente, decizia nu a fost desființată) |
| `cauta-dosar.js` | folosește memoria de text: caută și în paginile trecute prin OCR |

Spațiul de lucru: `~/.claude/dosare/<dosar>-<hash>/` (sau variabila `DOSARE_CLAUDE`). Nu intră în repo și
nu stă în folderul clientului. OCR-ul rulează local; nimic nu pleacă de pe calculator.

## Adăugate în v3.3 (11.12.2026) — practica fără baza completă
| Unealtă | Ce face |
|---|---|
| `build-practica-portabila.js` | construiește pachetul portabil din baza completă (rar; pe mașina cu baza) |
| `practica-portabila.js`, `motor-portabil.js` | aceleași comenzi `motor.js` pe pachetul portabil ori, în lipsa lui, pe corpusul din skill; pornite automat când baza completă lipsește |
| `motor-lib.js → sursa()` | treapta disponibilă; `harta-cauzei.js` verifică deciziile pe ea și marchează NEVERIFICATE pe cele care lipsesc dintr-o sursă parțială |
| `eval-fond.js` | tăietura corectată: cazul orb cuprinde petitul și redarea susținerilor părților, până la începutul analizei proprii a Consiliului |
