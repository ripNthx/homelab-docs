import { defineConfig } from 'vitepress'

export default defineConfig({
  base: '/homelab-docs/',
  title: 'Nthx // Homelab',
  description: 'Architecture réseau, self-hosting et durcissement sécurité',
  lang: 'fr-FR',
  appearance: 'dark',
  themeConfig: {
    nav: [
      { text: 'Accueil', link: '/' },
      { text: 'Réseau & Sécurité', link: '/reseau-securite' },
      { text: 'Matériel & Stockage', link: '/materiel-stockage' },
      { text: 'Services Docker', link: '/services-docker' },
      { text: 'Journal', link: '/journal-deploiement' }
    ],
    sidebar: [
      {
        text: 'Infrastructure',
        items: [
          { text: 'Vue d’ensemble', link: '/' },
          { text: 'Réseau & Sécurité (Zero Trust)', link: '/reseau-securite' },
          { text: 'Matériel & Stockage', link: '/materiel-stockage' },
          { text: 'Services Docker', link: '/services-docker' },
          { text: 'Journal & Troubleshooting', link: '/journal-deploiement' }
        ]
      }
    ],
    search: { provider: 'local' },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/ripNthx/homelab-docs' }
    ]
  }
})
