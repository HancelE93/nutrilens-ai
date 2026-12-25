import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#060a11',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'NutriLens AI — Escáner Fit de Etiquetas y Recetas con Gemini Vision',
  description:
    'Escanea etiquetas nutricionales del supermercado o los alimentos de tu nevera con cámara e IA para recibir veredictos Fit, macros y recetas saludables.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NutriLens AI',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  openGraph: {
    title: 'NutriLens AI — SmartPantry & Label Scanner',
    description:
      'Tu coach nutricional de bolsillo con Gemini Vision: semáforo de ingredientes, macros y recetas Fit al instante.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&family=Space+Grotesk:wght@600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
