# Instalare pe un PC nou — checklist complet (3 pași, ~2 minute)

Skill-ul e **auto-conținut în git** (~11 MB): SKILL.md + toate referințele (legislația consolidată,
jurisprudența CNSC/CA/ÎCCJ/CJUE, actele-model anonimizate, blocurile argumentative, toate regulile)
+ toate uneltele (gate, lint, check-citations, check-facts, extract, suggest-jurisprudenta etc.).
După pașii de mai jos, skill-ul funcționează LA ACEEAȘI VALOARE pe orice PC.

## Pasul 1 — clonează în locul unde Claude Code caută skill-urile

```
git clone https://github.com/vlddtr/ap-atelier.git %USERPROFILE%\.claude\skills\redactare-acte-achizitii
```

(Alternativ, clonează oriunde și leagă cu junction spre
`~/.claude/skills/` — vezi `link-global-claude.ps1` pentru modelul de legare. Oricare variantă e ok;
git rămâne canalul de actualizare: `git pull` aduce tot.)

## Pasul 2 — dependențele scripturilor (o singură dată)

`scripts/node_modules/` NU e în git (.gitignore). Fără el, extract.js/check-facts nu citesc.docx/.pdf:

```
cd scripts && npm install
```

## Pasul 3 — hook-ul de auto-invocare (o singură dată)

`~/.claude/settings.json` e local per mașină — hook-ul trebuie ÎNREGISTRAT pe fiecare PC:

```
node setup/install-hook.js
```

Idempotent (nu duplică, face backup, calea e calculată dinamic). Fără acest pas skill-ul rămâne
accesibil, dar invocarea redevine probabilistică — exact defectul „nu se invocă mai deloc".

Opțional, pentru regula globală din CLAUDE.md (invocarea pe orice subiect de achiziții și în afara
hook-ului): rulează `setup/link-global-claude.ps1` (leagă `~/.claude/CLAUDE.md` de cel din repo).

## Verificare

Sesiune nouă Claude Code + un prompt despre achiziții publice → trebuie să apară în context:

```
SUBIECT ACHIZIȚII PUBLICE detectat (hook determinist) → invocă skill-ul redactare-acte-achizitii...
```

Apoi `node scripts/check-skill.js` → „✓ skill integru".

## Regenerarea resurselor derivate (opțional)

Exemplarele din `references/acte-model/` și distilările din `references/blocuri-argumentative.md`
sunt în repo — redactarea funcționează identic pe orice PC, fără nimic suplimentar. Regenerarea lor
(adăugarea de exemplare noi) se face acolo unde există materialul-sursă:
```
node scripts/build-acte-model.js <folder-sursă>
CORPUS_LOCAL=<folder> node scripts/mine-blocuri.js <temă>
```
Scrubul folosește `setup/tokens-clienti.txt` (un token pe linie). Materialul-sursă nu se comite
niciodată: în repo intră doar derivatul anonimizat, după scanarea de scurgeri.

**La publicarea unui snapshot deschis se exclud:** `setup/tokens-clienti.txt` (o listă de nume de
protejat nu se publică) și notele interne de lucru. Restul — reguli, referințe, corpus, unelte,
eval, teste — merge integral, ca skill-ul să funcționeze la fel de oriunde.

## ATENȚIE — deriva între suprafețe (copia claude.ai)

Pe lângă instalarea locală (git, de mai sus), poate exista o **copie a skill-ului încărcată pe
claude.ai** (apare ca `anthropic-skills:redactare-acte-achizitii` în lista de skill-uri). Acea copie
NU se actualizează din git — e un upload separat, înghețat la data încărcării. Sesiunile care o
folosesc (ex. tab-ul Code pe web/desktop, dacă rezolvă skill-ul din cloud, nu din `~/.claude/skills`)
pot produce acte după o versiune VECHE a regulilor, chiar dacă git-ul local e la zi.

**Ritual după orice modificare semnificativă a skill-ului:**
1. `git push` (canalul principal);
2. dacă există copia pe claude.ai: re-încarcă/împrospătează skill-ul acolo din versiunea curentă,
   SAU șterge copia cloud ca să rămână o singură sursă de adevăr (git);
3. verificare rapidă pe dispozitivul/suprafața țintă: cere „linia porților" pe un act mic — versiunea
   veche nu cunoaște porțile noi.

## Publicare către colegi — repo-ul PUBLIC (snapshot, fără istoric)

Colegii folosesc: `https://github.com/vlddtr/ap-atelier` (creat 12.07.2026,
un singur commit curat). Repo-ul privat NU se face public NICIODATĂ — istoricul lui conține
versiunile de dinaintea reparațiilor de anonimizare + mesaje de commit cu nume interne.

**Ritual de republicare** (după modificări semnificative, DUPĂ git push pe privat):
1. `git archive HEAD` → folder temporar; șterge `_business/`, `setup/tokens-clienti.txt` și `references/practica-portabila/` (pachetul de practică rămâne DOAR în repo-ul privat — decizia titularului bazei din 11.12.2026; `.gitattributes` îl scoate oricum din `git archive`, împreună cu celelalte două); corectează URL-ul din setup/README.
2. Scanare de scurgeri pe export (tokeni din setup/tokens-clienti.txt, cu graniță de cuvânt, + nume în majuscule după „Asocierea/intimata/contestatoarea" + identificatori) — 0 obligatoriu.
3. `git init` + un commit + push cu `--force` către `ap-atelier` (snapshot nou,
   tot un singur commit — publicul nu are nevoie de istoric).
