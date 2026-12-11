# Analiza de fond și analiza strategică — legăturile dintre lucruri

Greșelile de fond din practică (iul.–dec. 2026) nu au venit din necunoașterea legii. Au venit dintr-o
LEGĂTURĂ ratată: o excepție construită fără textul expres din același capitol; o critică la altă
ofertă trasă din solicitarea de clarificări, fără răspuns; o teză contrară celei susținute deja în
instanță; o critică ce lovea și oferta clientului; un petit care nu acoperea toate ofertele criticate;
o apreciere a șanselor făcută fără clasamentul recalculat. Metoda de mai jos pune fiecare legătură pe
masă și o verifică, mecanic unde se poate.

## 1. Ordinea de lucru
1. **Cererea, în cuvintele utilizatorului.** Ce a cerut și ce livrabil. Dacă cererea are două citiri
   care duc la lucru diferit, o întrebare, înainte de orice.
2. **Inventarul și citirea integrală** (`inventar-dosar.js`).
3. **Părțile și actele**: cine e cine, cine ce a depus, cum a calificat organul fiecare act, ce s-a
   soluționat și ce a rămas.
4. **Fiecare critică prin cele opt legături** (secțiunea 2), scrisă în harta cauzei
   (`harta-cauzei.js --sablon`, apoi validare cu folderul dosarului).
5. **Arborele rezultatelor** (`clasament.js --auto`) și interesul.
6. **Decizia pe fiecare critică** (intră / nu intră / de discutat) și **rezumatul hărții** arătat
   utilizatorului (`--rezumat`) înaintea redactării. Redactarea începe după.

## 2. Cele opt legături ale fiecărei critici
**1. Norma întreagă.** `node scripts/extract.js <lege> --article N` dă articolul cu toate alineatele
și spune câte a găsit și când a fost modificat ultima oară. Se citește tot articolul, apoi se caută
în TOT capitolul un text expres pe aceeași chestiune. Legea corectă: clasic (L98), sectorial (L99),
concesiuni (L100) au numerotări diferite. Forma în vigoare se raportează la data relevantă a
procedurii; la o modificare recentă se citește norma tranzitorie din actul modificator.
> Scăparea prevenită: excepția „motivelor noi" construită din art. 29 și art. 34 din Legea
> nr. 101/2016, deși art. 30 alin. (2) o reglementa expres.

**2. Lanțul documentelor.** Cerința (în forma ei după clarificări, erate, măsuri de remediere) →
ce conține oferta → ce a cerut comisia → ce a răspuns ofertantul → ce a constatat comisia (proces-
verbal, raport) → ce s-a comunicat. Critica trăiește în nepotrivirea dintre două verigi; fiecare
verigă se citește și se citează exact. Pentru fiecare document depus de adversar: în ce scop l-a depus?
> Scăparea prevenită: critica construită pe „capturile de pe site" înainte de a stabili ce cerea
> documentația ca formă de justificare și ce urmărea ofertantul prin ele.

**3. Testul contrar.** Înainte de orice critică la altă ofertă: ce permitea documentația, ce acoperă
răspunsul, ce alt document din ofertă ar putea acoperi lipsa aparentă. Faptul că autoritatea a
întrebat nu dovedește o neregulă.

**4. Oglinda.** (a) Oferta clientului are aceeași vulnerabilitate? (b) Ce am susținut pe același
punct în actele anterioare din aceeași procedură și din procedurile conexe ale clientului
(`cauta-dosar.js <folder> "<termeni>" --doar "<actul>"`)? (c) Critica ajută un concurent mai bine
plasat decât clientul? O teză contrară unei poziții deja susținute nu intră fără o distincție
explicită, discutată cu utilizatorul.
> Scăpările prevenite: argumentul care nega existența unui aviz invocat de noi în instanță; critica
> pe modificarea garanției, când și clientul își corectase fișele.

**5. Lanțul procedural** (texte verificate în Legea nr. 101/2016, forma din `references/legislatie/`):
- termenele se calculează potrivit art. 5; contestația: art. 8 alin. (1), 10 zile sau 7 zile, după
  valoarea estimată, începând cu ziua următoare luării la cunoștință;
- intervenția: art. 17 alin. (3), 10 zile de la publicarea contestației în SEAP, și alin. (4),
  comunicarea către Consiliu, autoritate și contestator în același termen. Textul poartă o notă
  despre o decizie a ÎCCJ (HP nr. 23/2025): se citește înainte de orice susținere despre intervenția
  principală ori accesorie;
- motive noi la Consiliu: art. 21 alin. (3), inadmisibile pe calea concluziilor sau a precizărilor,
  după termenul legal de contestare;
- Consiliul: excepțiile întâi (art. 26 alin. (1)); soluțiile posibile (alin. (2), (6), (7)); nu
  atribuie contractul (alin. (10)); la reevaluare indică limitele ei (alin. (10^1)); cheltuielile
  numai la cerere depusă înainte de pronunțare (alin. (9));
- plângerea: art. 29, 10 zile de la comunicare, pentru nelegalitate și netemeinicie; art. 30
  alin. (2), fără alte motive împotriva actelor autorității decât cele din contestație;
- instanța: art. 34 alin. (1), admițând plângerea, modifică decizia; alin. (2), dacă decizia a
  soluționat contestația pe excepție, o desființează și reține cauza spre judecare pe fond, la termen
  distinct; alin. (4), dacă Consiliul a analizat doar o parte dintre motive, instanța, admițând
  plângerea, reține cauza și analizează motivele rămase, la termen distinct; alin. (6), limitele
  reevaluării; alin. (7), nu atribuie contractul.
Întrebările de control: cum a CALIFICAT organul actul (cerere de intervenție ori contestație)? de
la ce dată curge termenul și când s-a născut interesul? critica a fost formulată în actul inițial sau
e nouă? a fost analizată, respinsă ori lăsată neanalizată? ce s-a judecat deja cu putere de lucru
judecat și ce urmează să se judece numai dacă plângerea e admisă?
> Scăpările prevenite: jurisprudență despre intervenție aplicată unui act calificat drept
> contestație; concluzii pregătite pe critici care se judecau doar după admiterea plângerii;
> „neanalizat de Consiliu" confundat cu „respins prin trimitere la alte considerente".

**6. Dependențele dintre critici.** Care critică e premisa alteia; care două sunt incompatibile;
care e subsidiară și din ce decurge. Două teze incompatibile nu intră amândouă ca principale. O
critică a cărei premisă nu intră în act rămâne fără sprijin.

**7. Remediul și petitul.** Ce poate da organul (art. 26 și art. 34): anulare în tot sau în parte,
obligarea la un act ori la măsuri precis indicate, anularea procedurii când remedierea nu e posibilă.
Nu poate atribui contractul și nu acordă el punctajul; nu obligă autoritatea să introducă cerințele
dorite de un ofertant. Fiecare critică proprie duce la un capăt de cerere; fiecare ofertă criticată
are capătul ei; petitul unui act ulterior este cel al actului de bază.

**8. Rezultatul pentru client.** Ce se întâmplă cu clasamentul și cu procedura dacă se admite
fiecare critică și fiecare combinație (secțiunea 3). O critică ce nu schimbă nimic pentru client
are o problemă de interes și una de oportunitate.

### Întrebările de control adăugate după bancul de probă (dec. 2026)
Înaintea fondului: ce lege se aplică procedurii; critica îl vatămă personal pe autorul ei; ce se întâmplă
cu interesul dacă propria excludere se menține. La fapte: cerința e luată din textul documentației ori din
spusa unei părți; afirmația e dovedită ori doar susținută; cine a făcut modificarea, ofertantul ori comisia.
La soluție: verdictul se dă întâi după ce se impune în drept, apoi după ce va face probabil organul; soarta
la instanță se spune pe ramuri. Lista completă: `erori-juridice-frecvente.md`, „Lecții din bancul de probă".

## 3. Analiza strategică
- **Obiectivul** se scrie primul: câștigă, rămâne în procedură, obține anularea, câștigă timp.
- **Arborele rezultatelor.** `clasament.js` cu datele din raport și formula din fișa de date:
  întâi se verifică dacă formula reproduce punctajele din raport; apoi `--auto <client>` arată, pentru
  fiecare combinație de excluderi, locul clientului și punctele care lipsesc. Punctajul financiar se
  recalculează la fiecare excludere a ofertei cu prețul minim. Rezultă **seturile minime**: ce critici
  trebuie admise împreună.
- **Trierea**: necesare (fac parte dintr-un set minim), utile (întăresc una necesară), fără efect,
  riscante (lovesc oferta proprie ori contrazic o poziție). În act intră primele două; celelalte se
  spun utilizatorului.
- **Ordinea** în act: excludere, apoi neconformitate, apoi punctaj; în cadrul fiecăreia, de la cea
  mai tare.
- **Șansele** se spun cu temei: ce document decide, ce a hotărât practica pe situații apropiate
  (`motor.js --rate "<termeni>"`, cu limitele afișate), ce ar bascula. Fără „nu poate fi recuperat"
  și fără „câștigăm": interval, factor de basculare, ce nu știm.
- **Coerența în timp**: aceeași teză în contestație, concluzii, plângere și la termen. Când poziția
  se schimbă, se spune expres și se explică de ce.
- **Celelalte dosare ale aceluiași client și ale acelorași adversari**: argumentele se pot prelua;
  faptele se re-dovedesc pe documentația procedurii curente.

## 4. Raționamentul corect — trei premise verificate și un pas scris
Un raționament juridic greșește în trei locuri: norma nu spune ce i se atribuie; faptul nu e cel din
document; practica decide altfel. Al patrulea loc, subsumarea, e judecată. Harta le tratează pe rând.
- **Norma.** La `temei` se trece fragmentul exact din alineatul pe care stă critica. Unealta îl caută
  în articolul din legea indicată. Dacă nu îl găsește, norma nu spune asta, e alt alineat ori altă lege.
- **Faptul.** Citatul din fiecare verigă a lanțului e căutat literal în document (și în textul OCR).
- **Practica.** `node scripts/motor.js --confrunta "<teza>" [--norma "art. …"]` arată, într-un singur
  apel, deciziile apropiate, câte au primit și câte au respins critica de acolo, și pasajele cele mai
  apropiate din fiecare tabără. În hartă intră cel puțin o decizie favorabilă și una contrară (sau
  interogările rulate fără rezultat contrar), fiecare cu pasaj exact. Unealta verifică în bază că
  decizia există, că pasajul e în considerente (nu în susținerile unei părți) și că decizia favorabilă
  nu a fost desființată ori modificată de instanță. Decizia contrară primește distincția ei, scrisă.
- **Cât valorează practica (măsurat pe bază, dec. 2026):** când considerentele apropiate sunt aproape
  unanime (cel puțin 80%), soarta criticii a fost aceeași în 91% din cazuri. Când sunt împărțite,
  numărătoarea nu prezice nimic (74%, cât regula „respinsă mereu"): acolo decide starea de fapt și
  trebuie spus ce desparte taberele. „Critica primită/respinsă" se referă la critica din acea speță,
  care poate fi a ofertantului respins ori a unui concurent: sensul se stabilește citind speța.
- **Subsumarea și răspunsul advers** se scriu expres în hartă: de ce faptul intră sub normă; care e
  cel mai bun răspuns al adversarului și de ce nu ține. Acesta e pasul pe care îl vede utilizatorul în
  rezumat și pe care îl poate corecta înainte de redactare.

## 5. Ce verifică unealta și ce rămâne judecată
`harta-cauzei.js` verifică integritatea (referințe, câmpuri, dependențe, cicluri, petit), regăsește
literal norma în lege, citatul în dosar și pasajul în decizie, verifică secțiunea și soarta deciziei
și compară articolele și deciziile citate în act cu cele din hartă. Rămân judecată: subsumarea,
potrivirea ratio-ului și distincțiile. Pentru măsurarea lor există bancul de probă
`scripts/eval-fond.js`: cazuri oarbe tăiate din decizii reale, notate independent
(`eval/fond/grader.md`). Fiecare greșeală găsită acolo devine o verificare nouă.
