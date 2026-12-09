# Import des tableurs

Convertit les classeurs Excel de l'équipe en fichiers JSON au format de l'ancienne appli
(`data/reel2027.json`, `data/mar2027.json`). Port TypeScript des scripts Python de l'artifact
(`tests/outil-tableur/`), même sortie. Ces fichiers seront chargés en base à l'étape 4.

> Ne jamais afficher ni committer les fichiers produits : ils contiennent des noms. L'outil n'imprime que des comptes.

## Planning 2027 (IADE)

Classeur « Planning_2027_Equipe11_vNN.xlsx » (Google Drive, téléchargé tel quel en .xlsx).

```bash
pnpm --filter @planning/import-tableur planning2027 Planning_2027_Equipe11_vNN.xlsx reel2027.json
```

Chaque jour : 4 lignes (chirurgiens / anesthésie, matin puis après-midi), colonnes C à T = salles dans l'ordre
de l'application ; renfort (U), repos (W), férié posé (X), CP (Z), HS / récup (AB à AD), date en AF ;
onglet « Congés » lignes 20 à 34 (arrêts, CP, récupération de férié) ; onglet « Roulement Équipe 11 » pour
l'heure de fin d'un « renfort » sans horaire.

## Vacations MAR 2027

Google Sheets « Planning MAR 2027 » (onglets « Janvier 2027 »…, export .xlsx).

```bash
pnpm --filter @planning/import-tableur mar2027 "Planning MAR 2027.xlsx" mar2027.json "Planning MAR 2027 (JJ/MM/AAAA)"
```

astreinte → Astreinte op, astreinte II → Astreinte 2, coro-cs → Coro / CS, cs-coro → CS / Coro,
endo-cs → CS après-midi, cs-J → CS journée, OFF → OFF. Noms entre parenthèses retirés, fautes de frappe
rapprochées de la liste MAR (`MAR_NAMES_BASE` de `@planning/domain`, même algorithme que `difflib` de Python).
Changer le 3ᵉ argument (source) pour reprendre une nouvelle version.

## Archive Python (`archive-python/`)

Scripts d'origine, gardés comme référence du port. La chaîne 2026 (`xparse.py`, `conv.py`, `conv2.py`,
`convertir.py`) n'est **pas portée** : l'année 2026 est close et `data/reel2026.json` est figé. Elle demande
Python 3 + openpyxl et l'ancien `reel2026.json` (voir `archive-python/LISEZMOI.txt`).

## Écarts connus avec Python

- Les dates sont lues en UTC (exceljs) ; openpyxl donne des dates « naïves » : même résultat.
- Une cellule fusionnée n'a de valeur que dans sa cellule maîtresse, comme avec openpyxl.
- Une date invalide dans le classeur MAR (ex. 30 février) arrête l'import avec un message clair, au lieu d'une
  exception Python.
- Onglet « Congés » : le nom passe par la table des IADE (« Cyndie » → CINDY), alors que Python gardait CYNDIE.
