import '@fontsource-variable/tektur/standard.css';
import '../styles/app.css';
import './admin.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import grain50 from '../assets/dither/grain-w-50.png';
import tile192 from '../../public/icons/favicon-192.png';
import tile32 from '../../public/icons/favicon-32.png';
import mac192 from '../../public/icons/favicon-mac-192.png';
import mac32 from '../../public/icons/favicon-mac-32.png';
import { Admin } from './Admin';

// The app's tab icon. The admin serves only its bundle, so the icons come in through it rather
// than from admin.html; Safari on the Mac gets the solid kettlebell, as in public/theme-boot.js.
const ua = navigator.userAgent;
const macSafari = /Macintosh/.test(ua) && /Version\/[\d.]+.*Safari/.test(ua) && !(navigator.maxTouchPoints > 0);
for (const [size, href] of [
  [32, macSafari ? mac32 : tile32],
  [192, macSafari ? mac192 : tile192],
] as const) {
  const link = document.createElement('link');
  link.rel = 'icon';
  link.type = 'image/png';
  link.setAttribute('sizes', `${size}x${size}`);
  link.href = href;
  document.head.append(link);
}

// The device's light or dark, with the app's blood: the admin has no settings of its own.
const html = document.documentElement;
const light = matchMedia('(prefers-color-scheme: light)');
const paint = () => {
  html.dataset.theme = light.matches ? 'light' : 'dark';
  html.dataset.accent = 'blood';
};
paint();
light.addEventListener('change', paint);
html.style.setProperty('--grain-50', `url(${grain50})`);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Admin />
  </StrictMode>,
);
