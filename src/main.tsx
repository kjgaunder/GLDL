import { installAutoSort } from './lib/autoSort';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/saira/wdth.css';
import '@fontsource/saira-semi-condensed/latin-600.css';
import '@fontsource/saira-semi-condensed/latin-700.css';
import '@fontsource/saira-semi-condensed/latin-800.css';
import './styles.css';
import App from './App';
import { authInUrl, db } from './lib/backend';
import { startPwa } from './lib/pwa';
import { startFreshness } from './lib/freshness';
import { startAppIcon } from './lib/appIcon';

installAutoSort();
startPwa();
startFreshness();
startAppIcon();
const start = () => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
// An email sign-in link puts its hand-off in the address; let the sign-in library read it before the page router changes it.
if (authInUrl()) db().then((c) => c.auth.getSession()).catch(() => {}).finally(start); else start();
