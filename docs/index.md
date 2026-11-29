---
layout: home

hero:
  name: "Homelab // Phase 1"
  text: "Prototypage Proxmox VE & Zero Trust"
  tagline: "Documentation complète de la première infrastructure serveur sur matériel de récupération (HP ProDesk 400 G1 SFF) : virtualisation LXC, contournement réseau Wi-Fi NAT, durcissement Livebox 7 et réseau maillé Tailscale."
  actions:
    - theme: brand
      text: "Matériel & Proxmox VE"
      link: /materiel-hyperviseur
    - theme: alt
      text: "Réseau Wi-Fi & Tailscale"
      link: /reseau-securite

features:
  - title: "Serveur de Récupération (Haswell)"
    details: "Analyse de l'architecture HP ProDesk 400 G1 SFF, limites d'Intel Quick Sync Haswell et contraintes de fonctionnement 24h/24 sur disque unique."
  - title: "Contournement Wi-Fi IEEE 802.11"
    details: "Résolution de l'impossibilité du pontage Linux natif sur Wi-Fi via pont interne isolé (vmbr0), routage IP et masquerading iptables."
  - title: "Périmètre Zero Trust & Tailscale"
    details: "Zéro port ouvert sur la Livebox 7, bail DHCP statique, tunnel WireGuard sur sous-réseau CGNAT (100.64.0.0/10) et ACL strictes."
  - title: "Services & Bilan de Phase 1"
    details: "Déploiement et dépannage d'AdGuard Home, Jellyfin, Nextcloud, Obsidian LiveSync et Homarr avant transition matérielle."
---

## Architecture Globale de la Phase 1

Cette première itération a permis de valider l'ensemble de la chaîne logicielle d'administration système, de cloisonnement réseau et d'auto-hébergement à coût matériel nul, avant d'investir dans une plateforme dédiée.

```mermaid
graph TD
    WAN((Internet / WAN)) -->|0 port ouvert / UPnP désactivé| LB7[Livebox 7 - Passerelle FAI]
    LB7 -->|Liaison Wi-Fi 802.11ac<br/>Bail DHCP Statique 192.168.1.x| WIFI[Interface Wi-Fi Hôte<br/>wlpXs0 + wpa_supplicant]
    
    subgraph PROXMOX [Hôte Proxmox VE — HP ProDesk 400 G1 SFF]
        WIFI <-->|Routage IP + MASQUERADE NAT| VMBR0[Pont Interne Isolé vmbr0<br/>10.10.10.1/24]
        VMBR0 --- CT101[LXC 101 : Tailscale Subnet Router / Exit]
        VMBR0 --- CT102[LXC 102 : AdGuard Home DNS]
        VMBR0 --- CT103[LXC 103 : Jellyfin Media Server]
        VMBR0 --- CT104[LXC 104 : Nextcloud + MariaDB + Redis]
        VMBR0 --- CT105[LXC 105 : CouchDB LiveSync + Homarr]
    end

    subgraph TAILNET [Overlay Mesh VPN — Tailscale 100.64.0.0/10]
        ADMIN[Postes Clients Admin<br/>PC Fixe / Laptop / Mobile] -.->|Tunnel WireGuard Chiffré| CT101
        ADMIN -.->|SSH Ed25519 & Web UI 8006| PROXMOX
    end
```
