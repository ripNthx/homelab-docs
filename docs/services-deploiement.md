# Services Auto-Hébergés & Dépannage

## 1. Choix d'Architecture Applicative

Trois approches d'hébergement ont été comparées lors de la mise en place de la pile logicielle sur le ProDesk 400 G1 SFF :

| Architecture | Isolation | Empreinte RAM/CPU | Cas d'usage retenu en Phase 1 |
| :--- | :--- | :--- | :--- |
| **LXC Natif (Paquet / Binaire)** | Élevée (User Namespaces) | Minimale | Tailscale, AdGuard Home, Jellyfin |
| **Docker dans LXC** | Moyenne (couches imbriquées) | Faible | Nextcloud, CouchDB (LiveSync), Homarr |
| **Docker dans VM KVM** | Maximale (noyau dédié) | Élevée (+1 à 2 Go RAM) | Écarté en Phase 1 (contrainte RAM DDR3) |

### Prérequis pour exécuter Docker dans un conteneur LXC non privilégié
L'exécution de conteneurs OCI (Docker) à l'intérieur d'un conteneur LXC nécessite l'activation des fonctionnalités `nesting` (montage de `/proc` et `/sys` imbriqués) et `keyctl` (gestion des trousseaux de clés noyau pour les conteneurs modernes) dans `/etc/pve/lxc/<CTID>.conf` :

```ini
features: nesting=1,keyctl=1
```

---

## 2. AdGuard Home (Filtrage DNS Réseau)

Déployé dans un conteneur LXC dédié (`10.10.10.102`) pour filtrer les requêtes publicitaires, les traceurs et les domaines malveillants au niveau DNS.

### Résolution du Conflit sur le Port `53` (`systemd-resolved`)
Sous Debian/Ubuntu, le service `systemd-resolved` écoute par défaut sur `127.0.0.53:53`, empêchant AdGuard Home de démarrer (`listen udp 0.0.0.0:53: bind: address already in use`).

**Procédure de correction :**
```bash
# Désactivation du stub listener DNS local
mkdir -p /etc/systemd/resolved.conf.d
cat << 'EOF' > /etc/systemd/resolved.conf.d/adguardhome.conf
[Resolve]
DNS=1.1.1.1
DNSStubListener=no
EOF

# Redirection de resolv.conf vers la configuration sans stub
ln -sf /run/systemd/resolve/resolv.conf /etc/resolv.conf
systemctl restart systemd-resolved
```

### Configuration des Résolveurs Amont Chiffrés (DoH / DoT)
Pour éviter l'inspection ou l'altération des requêtes DNS en clair par le FAI, AdGuard Home est configuré en **DNS-over-HTTPS (DoH)** et **DNS-over-TLS (DoT)** en mode requêtes parallèles :
* `https://dns.quad9.net/dns-query` (Quad9 — filtrage menaces + respect vie privée)
* `https://cloudflare-dns.com/dns-query` (Cloudflare)
* `tls://dns.adguard-dns.com`

---

## 3. Jellyfin (Serveur Multimédia)

Déployé dans le conteneur `10.10.10.103` avec montage d'un répertoire partagé depuis le disque secondaire de 250 Go (`/mnt/media`).

### Mapping des Permissions UID/GID en LXC Non Privilégié
Dans un conteneur LXC non privilégié, l'utilisateur `jellyfin` (ex. UID `108`, GID `114`) correspond sur l'hôte Proxmox à l'UID `100108` et au GID `100114` (`100000 + ID_CONTENEUR`). Sans ajustement sur l'hôte, Jellyfin reçoit une erreur `Permission denied` lors de la lecture de la bibliothèque.

```bash
# Sur l'hôte Proxmox : attribution des droits de lecture/parcours au GID mappé
chown -R 100000:100114 /mnt/media
chmod -R 750 /mnt/media
```

### Gestion des Limites Haswell
Pour contourner l'absence de décodage matériel HEVC 10-bit sur le processeur Haswell :
* Désactivation du transcodage vidéo automatique pour les profils non supportés au profit de la **lecture directe (*Direct Play*)** via des clients natifs (Jellyfin Media Player sur desktop, Swiftfin/Infuse sur iOS).
* Limitation du débit maximal de streaming en mobilité sur le réseau Tailscale pour éviter le réencodage logiciel lourd à la volée.

---

## 4. Nextcloud (Cloud Personnel & Stockage Fichiers)

Déployé via **Docker Compose** dans un conteneur LXC dédié (`10.10.10.104`) avec base de données **MariaDB** et cache mémoire **Redis** pour accélérer le verrouillage transactionnel des fichiers (*Transactional File Locking*).

### Extrait `docker-compose.yml` (Anonymisé)
```yaml
services:
  db:
    image: mariadb:10.11
    restart: unless-stopped
    command: --transaction-isolation=READ-COMMITTED --log-bin=binlog --binlog-format=ROW
    volumes:
      - ./db_data:/var/lib/mysql
    environment:
      - MYSQL_ROOT_PASSWORD=${MYSQL_ROOT_PASSWORD}
      - MYSQL_PASSWORD=${MYSQL_PASSWORD}
      - MYSQL_DATABASE=nextcloud
      - MYSQL_USER=nextcloud

  redis:
    image: redis:7-alpine
    restart: unless-stopped

  app:
    image: nextcloud:stable
    restart: unless-stopped
    ports:
      - "8080:80"
    depends_on:
      - db
      - redis
    volumes:
      - ./nextcloud_data:/var/www/html
    environment:
      - MYSQL_PASSWORD=${MYSQL_PASSWORD}
      - MYSQL_DATABASE=nextcloud
      - MYSQL_USER=nextcloud
      - MYSQL_HOST=db
      - REDIS_HOST=redis
```

### Configuration des Domaines de Confiance (`trusted_domains`)
Par défaut, Nextcloud bloque toute requête HTTP dont l'en-tête `Host` ne correspond pas au domaine d'installation initial. L'accès via l'IP interne LXC et le réseau Tailscale impose l'ajout explicite dans `config/config.php` :

```bash
docker exec -u www-data nextcloud-app-1 php occ config:system:set trusted_domains 1 --value="10.10.10.104"
docker exec -u www-data nextcloud-app-1 php occ config:system:set trusted_domains 2 --value="100.x.y.z"
docker exec -u www-data nextcloud-app-1 php occ config:system:set trusted_domains 3 --value="nextcloud.<tailnet>.ts.net"
```

---

## 5. Obsidian LiveSync (CouchDB) & Homarr

### Configuration CouchDB (`local.ini`) pour Obsidian LiveSync
Le plugin **Self-hosted LiveSync** d'Obsidian requiert une instance **Apache CouchDB** configurée pour accepter les requêtes CORS provenant de l'application desktop (`app://obsidian.md`) et mobile (`capacitor://localhost`), ainsi qu'une limite de taille de document relevée pour les pièces jointes.

```ini
[couchdb]
single_node = true
max_document_size = 50000000

[chttpd]
require_valid_user = true
max_http_request_size = 4294967296
bind_address = 0.0.0.0

[httpd]
enable_cors = true

[cors]
origins = app://obsidian.md,capacitor://localhost,http://localhost
credentials = true
methods = GET, PUT, POST, HEAD, DELETE
headers = accept, authorization, content-type, origin, referer
```

### Intégration Sécurisée de Homarr
Homarr centralise les raccourcis et indicateurs d'état des services hébergés.
* **Principe de sécurité appliqué :** Le socket Docker de l'hôte (`/var/run/docker.sock`) n'est **pas monté** dans le conteneur Homarr. Le montage direct du socket Docker confère en effet des privilèges équivalents à un accès `root` complet sur le système hôte en cas de faille applicative dans le tableau de bord.
* La supervision de disponibilité s'effectue uniquement par requêtes HTTP/Ping standard vers les endpoints internes (`10.10.10.x`).
