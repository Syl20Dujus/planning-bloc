# Contribuer

1. Créer une branche depuis `main`.
2. Écrire d'abord le test qui décrit le comportement attendu, puis le code.
3. Avant d'envoyer : `pnpm format && pnpm lint && pnpm typecheck && pnpm test`.
4. Ouvrir une pull request : la CI doit être verte avant de fusionner.

## Règles

- Une règle métier va dans `packages/domain` (fonction pure + test), jamais directement dans un écran.
- Porter un module de l'ancienne appli : garder le comportement identique (test de caractérisation), signaler
  les anomalies dans un commentaire `⚠️` et dans le CHANGELOG plutôt que de les corriger en silence.
- Toute décision structurante → un nouvel ADR dans `docs/adr/`.
- Pas de secret dans le dépôt (`.env` est ignoré ; modèle dans `.env.example`).
- Messages de commit en français, à l'impératif : « Ajoute le calcul des fériés ».
