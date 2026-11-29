import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'

export default withMermaid(
  defineConfig({
    base: '/homelab-docs/',
    title: 'Nthx // Homelab',
    description: 'Documentation technique — Phase 1 : Prototypage Proxmox VE & Zero Trust',
    lang: 'fr-FR',
    appearance: 'dark',
    cleanUrls: true,
    themeConfig: {
      nav: [
        { text: 'Accueil', link: '/' },
        { text: 'Matériel & Proxmox', link: '/materiel-hyperviseur' },
        { text: 'Réseau & Zero Trust', link: '/reseau-securite' },
        { text: 'Services & Stacks', link: '/services-deploiement' },
        { text: 'Exploitation & Bilan', link: '/exploitation-bilan' }
      ],
      sidebar: [
        {
          text: 'Chapitre 1 — Découverte & Prototypage',
          items: [
            { text: '1. Vue d’ensemble', link: '/' },
            { text: '2. Matériel & Hyperviseur Proxmox VE', link: '/materiel-hyperviseur' },
            { text: '3. Contournement Wi-Fi & Zero Trust', link: '/reseau-securite' },
            { text: '4. Services Auto-Hébergés', link: '/services-deploiement' },
            { text: '5. Diagnostic, Sauvegardes & Bilan', link: '/exploitation-bilan' }
          ]
        }
      ],
      outline: {
        level: [2, 3],
        label: 'Sur cette page'
      },
      search: {
        provider: 'local'
      },
      socialLinks: [
        { icon: 'github', link: 'https://github.com/ripNthx/homelab-docs' }
      ],
      footer: {
        message: 'Documentation d’infrastructure rédigée et anonymisée par Nthx.',
        copyright: 'Chapitre 1 — Phase de prototypage sur HP ProDesk 400 G1 SFF'
      }
    },
    mermaid: {
      theme: 'dark'
    }
  })
)
