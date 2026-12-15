# Mise en ligne

En production, **un seul processus** sert tout : l'API Fastify sert aussi l'appli web construite (`WEB_DIR`). Devant
elle, un proxy (Caddy, ou un tunnel) fournit le HTTPS. La base reste un fichier SQLite (ADR 0002) : une seule instance.

Hébergement retenu (ADR 0003) : un **VPS OVHcloud VPS-1 à Varsovie** (UE, Debian 13), Caddy devant l'API.
Les fichiers prêts à copier sont dans `deploy/` ; la procédure pas à pas est à la fin de ce guide.

## Ce dont le serveur a besoin

- Node (version de `.nvmrc`) et pnpm (`npm install -g pnpm`).
- Le dépôt, puis `pnpm install --frozen-lockfile`.
- Un fichier `.env` à la racine, d'après `.env.example` :

| Variable        | Production         | Rôle                                                              |
| --------------- | ------------------ | ----------------------------------------------------------------- |
| `API_PORT`      | `3000`             | Port local de l'API.                                              |
| `API_HOST`      | `localhost`        | `0.0.0.0` seulement si le proxy est sur une autre machine.        |
| `DATABASE_FILE` | `data/planning.db` | Base SQLite (chemin relatif à `apps/api`).                        |
| `WEB_DIR`       | `../web/dist`      | Appli web construite, servie par l'API.                           |
| `TRUST_PROXY`   | `true`             | Adresse du client lue dans `X-Forwarded-For` (limite des essais). |
| `COOKIE_SECURE` | `true`             | Cookie de session envoyé en HTTPS seulement.                      |

## Démarrer

```sh
pnpm production   # construit apps/web puis lance l'API, qui sert l'appli
```

Premier lancement : la base est créée et migrée automatiquement. Ensuite :

```sh
pnpm --filter @planning/api amorcer          # équipes et comptes de référence
pnpm --filter @planning/api reel:importer <reel2026.json> [reel2027.json]
```

Les mots de passe des comptes se définissent ensuite dans l'onglet « Comptes et droits ».

## Proxy HTTPS (exemple avec Caddy)

Caddy obtient et renouvelle seul le certificat HTTPS. `Caddyfile` :

```
planning.exemple.fr {
	encode gzip
	reverse_proxy localhost:3000
}
```

## Sécurité déjà en place

- Sessions par cookie httpOnly, `SameSite=Strict`, `Secure` avec `COOKIE_SECURE=true` ; mots de passe argon2id.
- **Tentatives de connexion limitées** : après 5 échecs pour un identifiant, ou 50 depuis une même adresse, refus
  pendant 15 minutes (réponse 429). Le seuil par adresse est large parce que tout le bloc peut sortir sur Internet par
  une seule adresse publique. Compteurs en mémoire : un redémarrage de l'API (`systemctl restart planning-api`)
  débloque tout le monde.
- En-têtes : `Content-Security-Policy` (tout depuis le site lui-même), `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`.

## Sauvegardes

```sh
pnpm --filter @planning/api sauvegarder [dossier] [nombre à garder]
```

Copie datée par `VACUUM INTO`, sans arrêter l'API (par défaut `apps/api/data/sauvegardes`, 30 copies). À planifier
chaque nuit (cron, tâche planifiée), puis **recopier le dossier hors du serveur** : une copie sur la même machine ne
protège pas d'une panne de disque ni d'une perte du serveur. Ces fichiers contiennent des coordonnées personnelles et
des absences : jamais dans le dépôt, jamais partagés.

En plus, l'onglet « Historique » exporte une sauvegarde JSON (planning et paie) restaurable depuis l'appli.

## Mettre à jour

```sh
git pull
pnpm install --frozen-lockfile
# redémarrer le service : l'appli est reconstruite par « pnpm production », les migrations s'appliquent seules
```

Faire une sauvegarde juste avant.

## Installation sur le VPS (Debian 13)

Commandes à lancer en SSH sur le serveur, avec un compte d'administration (`sudo`). Remplacer `planning.exemple.fr`
par le nom choisi.

### 1. Louer le serveur et pointer le nom

- VPS OVHcloud VPS-1 (2 vCore, 4 Go), centre de données de Varsovie, image Debian 13. OVH envoie par courriel l'adresse
  du serveur et le mot de passe du compte `debian`.
- Depuis le PC Windows (PowerShell), créer une clé SSH si besoin puis la copier sur le serveur, **avant** de couper
  les mots de passe à l'étape 2 :

  ```powershell
  ssh-keygen -t ed25519
  type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh debian@ADRESSE "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
  ssh debian@ADRESSE   # doit entrer sans demander le mot de passe
  ```

- Chez le registraire du nom de domaine : un enregistrement `A` (et `AAAA` si IPv6) de `planning.exemple.fr` vers
  l'adresse du VPS.

### 2. Sécuriser le système

```sh
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y ufw unattended-upgrades git curl
sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable
sudo dpkg-reconfigure -plow unattended-upgrades       # mises à jour de sécurité automatiques
# Dans /etc/ssh/sshd_config : PasswordAuthentication no, PermitRootLogin no ; puis :
sudo systemctl reload ssh
```

### 3. Node, pnpm et Caddy

```sh
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pnpm
sudo apt install -y debian-keyring debian-archive-keyring gnupg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

### 4. Utilisateur, code et réglages

```sh
sudo adduser --system --group --home /opt/planning-bloc planning
sudo -u planning -H git clone https://github.com/Syl20Dujus/planning-bloc.git /opt/planning-bloc
cd /opt/planning-bloc
sudo -u planning -H pnpm install --frozen-lockfile
sudo -u planning -H pnpm --filter @planning/web build
sudo -u planning cp .env.example .env && sudo chmod 600 .env
sudo -u planning nano .env    # valeurs de la colonne « Production » du tableau ci-dessus
sudo install -d -o planning -g planning -m 750 /var/backups/planning
sudo usermod -aG planning "$USER"   # pour pouvoir récupérer les sauvegardes
```

### 5. Données de départ

Au choix :

- **Reprendre la base du poste** : arrêter l'API en local, copier `apps/api/data/planning.db` vers
  `/opt/planning-bloc/apps/api/data/` (`scp`), puis `sudo chown planning:planning` sur le fichier.
- **Repartir de zéro** : `amorcer`, puis les imports (`reel:importer`, `mar:importer`) lancés avec
  `sudo -u planning -H pnpm --filter @planning/api …` depuis `/opt/planning-bloc`.

### 6. Services

```sh
sudo cp deploy/planning-api.service deploy/planning-sauvegarde.service deploy/planning-sauvegarde.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now planning-api.service planning-sauvegarde.timer
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile && sudo nano /etc/caddy/Caddyfile   # mettre le vrai nom
sudo systemctl reload caddy
curl -fsS http://localhost:3000/health && journalctl -u planning-api -n 20
```

Caddy obtient le certificat au premier accès à `https://planning.exemple.fr`.

### 7. Copie des sauvegardes hors du serveur

Le minuteur fait une copie chaque nuit à 3 h dans `/var/backups/planning` (30 gardées). Pour en avoir une hors du
serveur, depuis le poste Windows (PowerShell), par exemple chaque semaine :

```powershell
scp -r admin@planning.exemple.fr:/var/backups/planning "$HOME\Sauvegardes\planning"
```

Ces fichiers contiennent des coordonnées et des absences : les garder sur un disque chiffré (BitLocker).

### 8. Restaurer une copie

```sh
sudo systemctl stop planning-api
sudo -u planning cp /var/backups/planning/planning-AAAA-MM-JJ-HHMM.db /opt/planning-bloc/apps/api/data/planning.db
sudo systemctl start planning-api
```

### 9. Mettre à jour

Une fois une PR fusionnée dans `main` :

```sh
sudo /opt/planning-bloc/deploy/mettre-a-jour.sh
```

Le script sauvegarde la base, récupère `main` (avance rapide seulement), installe, reconstruit l'appli web,
redémarre l'API puis vérifie `/health`. En cas d'échec : `journalctl -u planning-api -n 50`.
