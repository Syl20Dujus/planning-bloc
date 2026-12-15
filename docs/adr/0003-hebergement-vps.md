# ADR 0003 — Hébergement sur un petit VPS dans l'UE (OVHcloud, Varsovie)

- Statut : accepté
- Date : 2026-12-15

## Contexte

L'appli doit être joignable par toute l'équipe, au bloc comme depuis chez soi, et l'abonnement agenda doit être lu
par Google ou Apple Agenda : elle doit donc être publique sur Internet, derrière une connexion. La base contient des
coordonnées personnelles et des absences (dont des arrêts maladie) : hébergement dans l'UE exigé (RGPD), de préférence
chez un hébergeur français. Ce ne sont pas des données de santé de patients : l'hébergement certifié HDS n'est pas
requis. La base est un fichier SQLite à une seule instance (ADR 0002).

Options étudiées : VPS en France (OVHcloud, Scaleway), plateforme gérée (Fly.io, région Paris, société américaine),
poste au cabinet derrière un tunnel (appli hors ligne avec le poste ou la connexion du cabinet).

## Décision

- **VPS OVHcloud VPS-1** (2 vCore, 4 Go, 40 Go NVMe), **Debian 13**, engagement 12 mois, centre de données de
  **Varsovie (Pologne)**. Les centres français (Roubaix, Gravelines, Strasbourg) n'étaient pas disponibles à la commande
  (décembre 2026) ; Varsovie reste dans l'UE (RGPD) chez un hébergeur français, ce qui suffit pour ces données.
  Scaleway à Paris était l'option de repli si les données devaient rester en France.
- **Un seul service** : l'API Fastify sert aussi l'appli web construite (`WEB_DIR`), lancée par systemd sous un
  utilisateur système `planning`, avec durcissement (seul `apps/api/data` est modifiable).
- **Caddy** devant l'API : HTTPS automatique (Let's Encrypt), HSTS.
- **Sauvegardes** : copie `VACUUM INTO` chaque nuit (minuteur systemd, 30 gardées), recopiée hors du serveur.
- **Mise à jour** : `deploy/mettre-a-jour.sh` (sauvegarde, avance rapide sur `main`, build, redémarrage, contrôle).
- Fichiers dans `deploy/`, procédure dans [docs/mise-en-ligne.md](../mise-en-ligne.md).

## Conséquences

- Coût : 54,86 € TTC par an (sauvegarde automatique OVH offerte), plus le nom de domaine.
- Le système est à entretenir : mises à jour de sécurité automatiques (`unattended-upgrades`), SSH par clé seulement,
  pare-feu limité à SSH, HTTP et HTTPS.
- Un redémarrage de l'API remet à zéro la limite des tentatives de connexion (en mémoire).
- Passer à plusieurs instances demanderait PostgreSQL (voir ADR 0002).
