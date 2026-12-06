import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(import.meta.dirname, '..', 'dist');
const htmlPath = path.join(distDir, 'index.html');
const iconSrc = path.resolve(import.meta.dirname, '..', 'assets', 'icon.png');

if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, path.join(distDir, 'apple-touch-icon.png'));
}

const manifest = {
  name: 'Meow Café',
  short_name: 'Meow Café',
  description: 'Your Parisian café recipe journal & AI cooking agent',
  start_url: '/',
  display: 'standalone',
  background_color: '#F8F4EC',
  theme_color: '#7A1F2B',
  icons: [
    { src: '/apple-touch-icon.png', sizes: '512x512', type: 'image/png' },
    { src: '/favicon.ico', sizes: '48x48', type: 'image/x-icon' },
  ],
};
fs.writeFileSync(path.join(distDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

let html = fs.readFileSync(htmlPath, 'utf8');
const pwaHead = `  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <meta name="apple-mobile-web-app-title" content="Meow Café" />
  <link rel="manifest" href="/manifest.json" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <style>html, body { background-color: #F8F4EC; }</style>
</head>`;

if (!html.includes('apple-mobile-web-app-capable')) {
  html = html.replace('</head>', pwaHead);
}
html = html.replace(
  'width=device-width, initial-scale=1, shrink-to-fit=no',
  'width=device-width, initial-scale=1, viewport-fit=cover, shrink-to-fit=no'
);
fs.writeFileSync(htmlPath, html);
console.log('Patched dist/index.html + manifest.json + apple-touch-icon.png');
