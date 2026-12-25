import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'NutriLens AI — Escáner Fit & SmartPantry',
    short_name: 'NutriLens AI',
    description:
      'Escanea etiquetas nutricionales del supermercado o alimentos de tu nevera con Gemini Vision.',
    start_url: '/',
    display: 'standalone',
    background_color: '#060a11',
    theme_color: '#060a11',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
