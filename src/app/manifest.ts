import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Sistem Informasi Gereja Terintegrasi',
    short_name: 'Sistem Gereja',
    description:
      'Portal multi-tenant untuk pengelolaan jemaat, surat, warta, persembahan, dan pelayanan gereja.',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f4f7fb',
    theme_color: '#102a54',
    lang: 'id',
    orientation: 'any',
    categories: ['business', 'productivity'],
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Data Jemaat',
        short_name: 'Jemaat',
        url: '/members',
      },
      {
        name: 'Administrasi Surat',
        short_name: 'Surat',
        url: '/letters',
      },
      {
        name: 'Live Chat',
        short_name: 'Chat',
        url: '/chat',
      },
    ],
  };
}
