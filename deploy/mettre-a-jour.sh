#!/usr/bin/env bash
# Met en ligne la dernière version de main : sauvegarde, récupération, construction, redémarrage, contrôle.
# À lancer sur le serveur, en root : sudo /opt/planning-bloc/deploy/mettre-a-jour.sh
set -euo pipefail

DOSSIER=/opt/planning-bloc
en_planning() { sudo -u planning -H "$@"; }

cd "$DOSSIER"
echo "1/5 Sauvegarde de la base"
systemctl start planning-sauvegarde.service

echo "2/5 Récupération de main"
en_planning git fetch --quiet origin
en_planning git merge --ff-only origin/main

echo "3/5 Dépendances"
en_planning pnpm install --frozen-lockfile --prod=false

echo "4/5 Construction de l'appli web"
en_planning pnpm --filter @planning/web build

echo "5/5 Redémarrage (les migrations de la base s'appliquent au démarrage)"
systemctl restart planning-api.service
for _ in $(seq 1 30); do
  if curl -fsS http://localhost:3000/health >/dev/null 2>&1; then
    echo "En ligne : version $(git rev-parse --short HEAD)"
    exit 0
  fi
  sleep 1
done
echo "L'API ne répond pas : journalctl -u planning-api -n 50" >&2
exit 1
