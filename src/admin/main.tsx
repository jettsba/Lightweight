import '@fontsource-variable/tektur/standard.css';
import '../styles/app.css';
import './admin.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import grain50 from '../assets/dither/grain-w-50.png';
import { Admin } from './Admin';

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
