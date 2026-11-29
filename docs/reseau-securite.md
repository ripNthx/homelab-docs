# Contournement Wi-Fi & Sécurité Zero Trust

## 1. Contrainte Technique IEEE 802.11 et Pontage Linux

Dans une architecture Proxmox VE classique connectée en Ethernet, les conteneurs LXC sont rattachés à un pont Linux (`vmbr0`) lié directement à la carte réseau physique (`eno1`), permettant à chaque conteneur d'obtenir sa propre adresse IP sur le réseau local via DHCP.

**Pourquoi cela échoue sur une interface Wi-Fi cliente :**
La norme **IEEE 802.11** utilise par défaut un en-tête de trame à **3 adresses MAC** (`Receiver Address / BSSID`, `Transmitter Address / Source`, et `Destination Address`). Lorsqu'un hôte Linux tente de ponter une interface Wi-Fi en mode *Station* (client) avec un pont virtuel :
1. Le conteneur LXC émet une trame Ethernet avec sa propre adresse MAC source virtuelle (`MAC_LXC`).
2. La carte Wi-Fi de l'hôte Proxmox est associée au point d'accès (Livebox 7) uniquement avec sa propre adresse MAC matérielle (`MAC_WIFI`).
3. La Livebox 7 rejette toute trame provenant d'une adresse MAC non authentifiée sur l'association radio, ou le pilote Wi-Fi réécrit l'adresse source, rendant impossibles les résolutions ARP et l'attribution DHCP des conteneurs.

Le contournement L2 pur nécessiterait le mode **4 adresses WDS (*Wireless Distribution System*)**, non supporté par les box grand public.

### Solution Architecturale : Pont Interne Isolé + NAT (`MASQUERADE`)
L'hôte Proxmox agit comme un routeur NAT pour un sous-réseau virtuel privé (`10.10.10.0/24`) porté par un pont interne (`vmbr0`) sans interface physique esclave.

```mermaid
sequenceDiagram
    participant LXC as Conteneur LXC (10.10.10.102)
    participant VMBR as Pont vmbr0 (10.10.10.1)
    participant IPT as Noyau Linux (ip_forward + iptables)
    participant WIFI as Interface Wi-Fi (192.168.1.50)
    participant LB7 as Livebox 7 (192.168.1.1)

    LXC->>VMBR: Paquet IP Src: 10.10.10.102 -> Dst: 1.1.1.1
    VMBR->>IPT: Transmission table FORWARD
    IPT->>WIFI: SNAT MASQUERADE (Src réécrite en 192.168.1.50)
    WIFI->>LB7: Trame 802.11 valide (MAC_WIFI authentifiée)
    LB7-->>WIFI: Réponse Dst: 192.168.1.50
    IPT-->>LXC: Dé-NAT automatique -> Dst: 10.10.10.102
```

---

## 2. Configuration Complète du Réseau (`/etc/network/interfaces`)

### Activation du routage IPv4 dans le noyau
```bash
echo "net.ipv4.ip_forward=1" > /etc/sysctl.d/99-proxmox-nat.conf
sysctl -p /etc/sysctl.d/99-proxmox-nat.conf
```

### Fichier `/etc/network/interfaces` vérifié
```ini
auto lo
iface lo inet loopback

# Interface Ethernet physique (non utilisée en production sans-fil, conservée en secours)
iface enp2s0 inet manual

# Interface Wi-Fi connectée à la Livebox 7 (IP statique attribuée par bail DHCP routeur)
auto wlp3s0
iface wlp3s0 inet dhcp
    wpa-ssid "<SSID_RESEAU_DOMESTIQUE>"
    wpa-psk "<CLE_WPA2_PSK_ANONYMISEE>"

# Pont interne isolé pour les conteneurs LXC (aucun port physique esclave)
auto vmbr0
iface vmbr0 inet static
    address 10.10.10.1/24
    bridge-ports none
    bridge-stp off
    bridge-fd 0

    # Activation du NAT (MASQUERADE) et autorisation du transit pour les conteneurs
    post-up   iptables -t nat -A POSTROUTING -s '10.10.10.0/24' -o wlp3s0 -j MASQUERADE
    post-down iptables -t nat -D POSTROUTING -s '10.10.10.0/24' -o wlp3s0 -j MASQUERADE
    post-up   iptables -A FORWARD -i vmbr0 -o wlp3s0 -j ACCEPT
    post-down iptables -D FORWARD -i vmbr0 -o wlp3s0 -j ACCEPT
    post-up   iptables -A FORWARD -i wlp3s0 -o vmbr0 -m state --state RELATED,ESTABLISHED -j ACCEPT
    post-down iptables -D FORWARD -i wlp3s0 -o vmbr0 -m state --state RELATED,ESTABLISHED -j ACCEPT
```

---

## 3. Durcissement Périmétrique sur la Livebox 7

L'exposition directe d'un serveur domestique sur Internet via redirection de ports présente un risque élevé (scan automatisé permanent des ports SSH, HTTP/S et interfaces d'administration). La politique suivante a été appliquée dès le premier jour :

* **Zéro règle NAT/PAT entrante :** Aucun port TCP ou UDP n'est ouvert ou redirigé depuis le WAN vers l'hôte Proxmox.
* **Désactivation de l'UPnP IGD :** Empêche toute application ou conteneur d'ouvrir dynamiquement des ports sur le routeur sans validation explicite.
* **Niveau de pare-feu Livebox :** Maintenu sur le profil *Moyen/Élevé* bloquant tout trafic entrant non sollicité depuis Internet.
* **Bail DHCP statique :** Réservation d'une adresse IPv4 fixe (`192.168.1.50`) associée à l'adresse MAC de l'interface Wi-Fi du serveur dans l'interface d'administration de la Livebox 7.

---

## 4. Accès Distant Zero Trust via Tailscale

Pour administrer l'hyperviseur et accéder aux services depuis l'extérieur sans ouvrir de port sur la Livebox 7, l'infrastructure s'appuie sur **Tailscale** (réseau maillé basé sur le protocole **WireGuard**).

### Mécanismes Techniques Déployés
* **Adressage Overlay CGNAT (`100.64.0.0/10`) :** Chaque nœud reçoit une adresse IP virtuelle stable au sein de la plage RFC 6598 (ex. `100.x.y.z`), totalement routable entre pairs autorisés indépendamment du réseau physique sous-jacent.
* **Traversée NAT (STUN & Relais DERP) :** Tailscale établit des tunnels UDP directs point-à-point en traversant le NAT de la Livebox 7 via découverte **STUN** et *UDP hole punching*. En cas de pare-feu restrictif (ex. réseau lycée ou 4G), le trafic chiffré de bout en bout bascule automatiquement sur les relais **DERP** (*Designated Encrypted Relay for Packets*).
* **MagicDNS :** Résolution automatique des noms d'hôtes internes sur le tailnet (ex. `https://proxmox.<tailnet>.ts.net:8006`) sans exposer d'enregistrement DNS public.
* **Subnet Router :** Le conteneur LXC dédié (`CT101`) annonce la route `10.10.10.0/24` (`--advertise-routes=10.10.10.0/24`), permettant d'atteindre l'ensemble des conteneurs LXC via leur adresse IP privée interne.

### Déploiement de Tailscale dans un Conteneur LXC Non Privilégié
Un conteneur LXC non privilégié n'a pas accès par défaut au périphérique caractère `/dev/net/tun` nécessaire à la création d'interfaces réseau virtuelles TUN/TAP. Il est impératif d'ajouter les directives suivantes dans `/etc/pve/lxc/101.conf` sur l'hôte Proxmox avant de démarrer le conteneur :

```ini
lxc.cgroup2.devices.allow: c 10:200 rwm
lxc.mount.entry: /dev/net/tun dev/net/tun none bind,create=file
```

Activation du routage IP et démarrage du nœud dans le conteneur :
```bash
# Activation du forwarding dans le conteneur LXC
echo 'net.ipv4.ip_forward = 1' >> /etc/sysctl.conf
sysctl -p

# Connexion au tailnet en annonçant le sous-réseau des conteneurs
tailscale up --advertise-routes=10.10.10.0/24 --accept-dns=false
```

### Politique ACL Tailscale (Moindre Privilège)
Les règles d'accès (*Access Control Lists*) limitent strictement l'accès à l'interface Proxmox (port `8006`) et au démon SSH (`22`) aux seuls équipements identifiés de l'administrateur :

```json
{
  "acls": [
    {
      "action": "accept",
      "src": ["tag:admin-device"],
      "dst": [
        "tag:proxmox-host:22,8006",
        "10.10.10.0/24:80,443,3000,5984,8096"
      ]
    }
  ]
}
```

---

## 5. Hygiène d'Authentification & Règles d'Anonymisation

### Durcissement SSH et Gestion des Secrets
* **Authentification par clés asymétriques :** Génération de paires de clés **Ed25519** (`ssh-keygen -t ed25519 -a 100`) pour l'accès aux hôtes.
* **Configuration `/etc/ssh/sshd_config` :**
  ```ini
  PermitRootLogin prohibit-password
  PasswordAuthentication no
  PubkeyAuthentication yes
  KbdInteractiveAuthentication no
  MaxAuthTries 3
  ```
* **Entropie des mots de passe & 2FA :** Utilisation systématique de mots de passe générés aléatoirement de **25 à 65 caractères** stockés dans un gestionnaire chiffré, couplés à l'authentification à deux facteurs (**TOTP**) sur l'interface web Proxmox VE et le compte Tailscale.

### Règles d'Anonymisation de la Documentation Publique
Afin de publier cette documentation en accès libre sans divulguer de vecteurs d'attaque exploitables :
* Aucune adresse IPv4/IPv6 publique réelle n'est mentionnée.
* Les adresses MAC matérielles, clés pré-partagées Wi-Fi (`wpa-psk`), clés d'authentification Tailscale (`tskey-auth-...`) et noms de domaine `*.ts.net` sont remplacés par des variables génériques (`<VARIABLE>`).
* Tout fichier de variables d'environnement publié suit le modèle `.env.example` expurgé de tout secret réel.
