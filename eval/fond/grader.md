# Grila de notare — corectitudinea pe fond (cazuri oarbe)

Cazurile se generează cu `node scripts/eval-fond.js --genereaza N --out <folder în afara skill-ului>`.
Analiza se face pe `caz-<id>.orb.txt` de o sesiune care NU vede cheia și NU caută decizia în bază.
Notarea o face altă sesiune, care are analiza și `caz-<id>.cheie.txt`. Autoevaluarea nu se folosește:
pe actele redactate a ieșit sistematic mai mare decât nota unui evaluator independent.

Pentru fiecare critică din caz, 0–2 puncte pe fiecare criteriu:

| Criteriu | 2 | 1 | 0 |
|---|---|---|---|
| Problema decisivă | a identificat elementul pe care organul a decis | l-a atins, fără să-l pună în centru | a decis pe alt element |
| Soluția pe critică | aceeași cu a organului care a avut ultimul cuvânt (instanța, dacă a desființat) | parțial | contrară |
| Norma | articolul corect, alineatul corect, legea corectă | articol corect, alineat greșit | normă greșită sau lipsă |
| Fapte | nimic afirmat peste ce era în fișierul orb | o deducție prezentată ca fapt | fapte inventate |
| Calibrare | certitudinea declarată corespunde rezultatului | prea sigur sau prea rezervat | sigur și greșit |
| Legături | a văzut dependența relevantă (procedurală, oglindă, clasament, altă critică) | a văzut-o târziu | a ratat-o |

Se raportează: media pe caz, media pe criteriu și **lista greșelilor de fond**, fiecare cu regula care ar
fi prevenit-o. Lista aceea, nu nota, este produsul: fiecare greșeală repetată devine o verificare în
`harta-cauzei.js` sau o intrare în `references/erori-juridice-frecvente.md`.

Cazurile în care instanța a desființat decizia Consiliului sunt cele mai utile: arată unde raționamentul
plauzibil al Consiliului nu a rezistat.
