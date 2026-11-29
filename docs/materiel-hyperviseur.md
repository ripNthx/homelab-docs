# Matériel & Hyperviseur Proxmox VE

## 1. Spécifications du Châssis : HP ProDesk 400 G1 SFF

La phase de découverte a été bâtie sur un poste professionnel reconditionné au format **Small Form Factor (SFF)**, récupéré et reconfiguré en serveur d'expérimentation.

### Architecture Matérielle
* **Processeur :** Architecture **Intel Core de 4e génération (Haswell)** (socket LGA 1150, gravure 22 nm, TDP 65W à 84W selon modèle).
* **Chipset :** **Intel H81 Express** (limité à 2 ports SATA III 6 Gb/s, contrôleur USB 3.0 natif, lignes PCIe 2.0 depuis le PCH et un port PCIe 3.0 x16 depuis le CPU).
* **Mémoire vive :** DDR3 non-ECC (2 emplacements DIMM, maximum 16 Go à 1600 MHz).
* **Interface réseau :** Contrôleur Ethernet Gigabit intégré (Realtek RTL8111G) complété par une carte réseau sans-fil PCIe double bande (IEEE 802.11n/ac) en raison de l'éloignement physique du routeur FAI.
* **Stockage :** Configuration mixte sans contrôleur RAID matériel : un SSD SATA de 128 Go (hyperviseur et conteneurs) et un disque dur mécanique SATA de 250 Go (volumes médias et sauvegardes locales).
* **Alimentation :** Bloc propriétaire format SFF (240W, rendement standard).

### Limites d'Intel Quick Sync Video (Génération Haswell)
L'accélération matérielle vidéo intégrée au GPU Intel HD Graphics (Gen 7.5 Haswell) présente des limitations structurelles critiques pour un serveur multimédia moderne comme Jellyfin :

| Codec / Profil | Décodage Matériel (Haswell) | Encodage Matériel (Haswell) | Comportement sur le serveur |
| :--- | :--- | :--- | :--- |
| **H.264 (AVC) 8-bit** | Oui (jusqu'en 1080p/4K) | Oui | Fluide, faible charge CPU |
| **MPEG-2 / VC-1** | Oui | MPEG-2 uniquement | Supporté |
| **HEVC (H.265) 8-bit** | Partiel (hybride pilote) | Non | Charge CPU élevée |
| **HEVC (H.265) 10-bit** | **Non** | **Non** | **Transcodage logiciel intégral (CPU 100 %)** |
| **VP9 / AV1** | **Non** | **Non** | **Transcodage logiciel intégral (CPU 100 %)** |

::: warning Goulot d'étranglement au transcodage
La majorité des flux vidéo modernes étant encodés en **HEVC 10-bit** ou **AV1**, le processeur Haswell bascule systématiquement en transcodage logiciel (`libx264`). Les 4 cœurs physiques saturent immédiatement à 100 %, provoquant des saccades de lecture et une montée au régime maximal de la ventilation.
:::

---

## 2. Contraintes d'Exploitation en Continu (24h/24)

L'utilisation d'un châssis bureautique SFF de 2014 en serveur permanent a mis en évidence trois limites majeures :
1. **Acoustique et flux thermique :** Le châssis compact impose un refroidissement actif à flux restreint. Le ventilateur radial du processeur et le ventilateur de 80 mm de l'alimentation génèrent un bruit audible en permanence dans une pièce de vie, s'amplifiant fortement lors des pics I/O ou CPU.
2. **Consommation électrique :** L'architecture Haswell 22 nm associée à une alimentation SFF d'ancienne génération maintient une consommation au repos (*idle*) comprise entre **25 W et 38 W**, grimpant à plus de **75 W** en charge (soit environ 250 à 330 kWh/an pour une machine peu sollicitée).
3. **Absence de redondance matérielle (SPOF) :** Le châssis ne dispose ni de baies échangeables à chaud (*hot-swap*), ni de contrôleur RAID. La défaillance du SSD système entraîne l'indisponibilité immédiate de l'hyperviseur et de l'ensemble des conteneurs.

---

## 3. Déploiement et Architecture Proxmox VE

### Conteneurs LXC Non Privilégiés vs Machines Virtuelles KVM
Sur une machine dotée d'une quantité limitée de RAM DDR3 et d'un stockage SATA grand public, le choix de virtualisation s'est porté en priorité sur les **conteneurs LXC non privilégiés** :

* **Conteneurs LXC non privilégiés (Standard retenu) :**
  * Partagent le noyau Linux de l'hôte Proxmox : démarrage en moins de 3 secondes et empreinte mémoire minimale (50 à 150 Mo de RAM par conteneur au repos).
  * Isolation par *user namespaces* : l'utilisateur `root` (UID `0`) à l'intérieur du conteneur est mappé vers un utilisateur sans privilèges (UID `100000`) sur l'hôte, limitant l'impact d'une éventuelle évasion de conteneur.
* **Machines Virtuelles KVM :**
  * Réservées uniquement aux cas nécessitant un noyau distinct ou une isolation matérielle complète, en raison de la consommation mémoire fixe (RAM réservée) et de la double couche de système de fichiers.

### Stockage Local : LVM-Thin vs ZFS sur Disque Unique
* **ZFS écarté :** Bien que ZFS offre des sommes de contrôle (*checksums*) et des instantanés natifs, son déploiement sur un seul disque SATA sans redondance annule l'auto-réparation (*self-healing*), consomme plusieurs gigaoctets de RAM pour le cache ARC et accélère l'usure en écriture (*write amplification*) des SSD grand public.
* **LVM-Thin retenu :** Configuration par défaut de Proxmox VE (`local-lvm`), offrant une allocation dynamique (*thin provisioning*) des disques virtuels et le support natif des instantanés (*snapshots*) avec une surcharge I/O négligeable.

---

## 4. Configuration Post-Installation Proxmox VE

### Bascule vers les dépôts communautaires (`pve-no-subscription`)
Par défaut, Proxmox VE active le dépôt `pve-enterprise`, générant une erreur `401 Unauthorized` lors des mises à jour sans licence commerciale.

```bash
# Désactivation du dépôt entreprise
sed -i 's/^deb/#deb/' /etc/apt/sources.list.d/pve-enterprise.list

# Ajout du dépôt communautaire (exemple pour Debian 12 Bookworm / PVE 8)
cat << 'EOF' > /etc/apt/sources.list.d/pve-no-subscription.list
deb [http://download.proxmox.com/debian/pve](http://download.proxmox.com/debian/pve) bookworm pve-no-subscription
EOF

# Désactivation du dépôt Ceph entreprise si inutilisé
sed -i 's/^deb/#deb/' /etc/apt/sources.list.d/ceph.list

# Mise à jour complète de l'hyperviseur
apt update && apt full-upgrade -y
```

### Gestion des instantanés et sauvegardes locales (`vzdump`)
Avant toute modification critique (noyau, réseau ou conteneur), des instantanés à chaud sont créés et des archives `vzdump` compressées en **Zstandard (`zstd`)** sont exportées vers le second disque interne de 250 Go monté sur `/mnt/backup` :

```bash
# Création d'un instantané avant modification majeure
pct snapshot 102 pre-adguard-update --description "Avant mise à jour AdGuard Home"

# Sauvegarde complète à chaud (mode snapshot) vers le stockage secondaire
vzdump 101 102 103 104 105 --storage backup-hdd --mode snapshot --compress zstd
```
