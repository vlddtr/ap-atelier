# Bancul de probă pe fond — prima măsurătoare (11.12.2026, skill v3.2–3.3)

**Ce s-a măsurat.** Zece decizii CNSC (2021–2026) pentru care baza cunoaște și soarta la curtea de apel au
fost tăiate la începutul analizei proprii a Consiliului. Zece sesiuni independente au analizat fiecare
câte un caz, văzând doar petitul și redarea susținerilor părților, cu decizia cazului exclusă din
căutări. Trei sesiuni independente au notat analizele față de considerentele Consiliului și, unde a fost
cazul, față de hotărârea curții. Opt cazuri au fost notate; două au rămas nenotate (limita de utilizare;
erau și cele semnalate de analiști ca parțial contaminate).

**Rezultat (8 cazuri, 36 de critici, 216 note, scara 0–2).** Media generală 1,64.

| Criteriu | Medie |
|---|---|
| Fapte (nimic afirmat peste ce era în caz) | 1,89 |
| Norma (articol, alineat, lege) | 1,81 |
| Calibrare | 1,64 |
| Legături | 1,61 |
| Problema decisivă | 1,50 |
| Soluția pe critică | 1,39 |

Soluția de ansamblu: potrivită în 4 cazuri, parțial în 2, nepotrivită în 2. Soarta la instanță: prezisă
în 1 caz, parțial în 3, greșit în 2; un caz contaminat și unul neverificabil.

| Caz | Medie | Ansamblu | Consiliu → instanță |
|---|---|---|---|
| BO2024_3017 | 1,97 | da | admite în parte → legătura cu instanța greșită în bază |
| BO2021_1884 | 1,83 | da | admite → desființată, rejudecată |
| BO2021_231 | 1,67 | parțial | respinge → desființată |
| BO2023_756 | 1,67 | da | admite în parte → desființată, rejudecată |
| BO2025_3539 | 1,63 | parțial | admite în parte → modificată |
| BO2026_871 | 1,61 | nu | respinge → menținută |
| BO2021_2335 | 1,38 | da | admite în parte → menținută |
| BO2021_1341 | 1,33 | nu | admite → menținută |

**Cum se citește.** Verificarea mecanică a normei și a faptului își face treaba. Greșelile rămase sunt de
judecată: ce element decide speța și ce soluție primește fiecare critică. Cele 29 de greșeli găsite sunt
trecute, ca reguli, în `references/erori-juridice-frecvente.md` („Lecții din bancul de probă pe fond").

**Limite.** Eșantion mic. Nu există măsurătoare „fără skill", deci aceasta e o linie de bază, nu o dovadă
de îmbunătățire. Evaluatorii sunt sesiuni independente ale aceluiași model. Redarea susținerilor părților
e scrisă de Consiliu și poate trăda direcția soluției. La trei cazuri unealta de căutare a afișat o altă
hotărâre din aceeași cauză (protecția a fost întărită după). La un caz, legătura din bază dintre decizie
și hotărârea curții era greșită; verificarea ulterioară a arătat că ~10% din deciziile CNSC cu dată în
citare au o citare care nu se potrivește cu textul lor (unealta le semnalează acum).

**Prima rulare a fost nulă**: cazurile fuseseră tăiate imediat după petit și conțineau doar petitul.
Generatorul a fost corectat (`scripts/eval-fond.js`).
