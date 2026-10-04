import '@fontsource-variable/tektur/standard.css';
import './styles/app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { pinAppHeight, viewportProbe } from './lib/viewport';
import grain18 from './assets/dither/grain-w-18.png';
import grain50 from './assets/dither/grain-w-50.png';
import grain86 from './assets/dither/grain-w-86.png';

// Grain tiles as CSS variables: the stylesheet masks with them, Vite owns the URLs.
const root = document.documentElement.style;
root.setProperty('--grain-18', `url(${grain18})`);
root.setProperty('--grain-50', `url(${grain50})`);
root.setProperty('--grain-86', `url(${grain86})`);

pinAppHeight();
viewportProbe();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
