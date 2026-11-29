# Documentation Homelab

Bienvenue sur la documentation technique de mon infrastructure auto-hébergée. Ce projet a pour objectif de concevoir, déployer et sécuriser un environnement serveur domestique silencieux, économe en énergie et isolé selon une approche **Zero Trust**.

## Objectifs de l'architecture
* **Sécurité & Isolation :** Zéro port ouvert sur le routeur FAI (WAN), cloisonnement strict entre le réseau domestique familial et les services d'administration.
* **Accès distant chiffré :** Administration et consultation des services via un réseau maillé (Mesh VPN) chiffré de bout en bout.
* **Disponibilité & Résilience :** Stockage redondant (RAID 1), sauvegardes automatisées nocturnes et supervision continue.
* **Optimisation matérielle :** Faible consommation électrique, contrôle thermique et acoustique, intégration physique sur mesure (modélisation CAD et impression 3D).

## Vue d'ensemble des flux

```mermaid
graph TD
    Internet((Internet / WAN)) -->|Aucun port ouvert| Box[Routeur FAI - Livebox 7]
    Box -->|LAN Domestique| Switch[Switch 2.5 GbE]
    Switch --> NAS[UGREEN NASync DXP2800 - UGOS Pro + Docker]
    Switch --> Proxmox[Noeud Proxmox VE - Supervision & Tests]
    Switch --> ClientsLAN[Postes Clients & Famille - SMB / DNS]

    subgraph OverlayVPN[Overlay VPN Zero Trust - Tailscale / NetBird]
        Admin[Poste Admin / Mobile] -.->|Tunnel WireGuard Chiffré| NAS
        Admin -.->|Tunnel WireGuard Chiffré| Proxmox
    end
