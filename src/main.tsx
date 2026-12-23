import { installAutoSort } from './lib/autoSort';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/big-shoulders-display/latin-600';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/big-shoulders-display/latin-900';
import '@fontsource/public-sans/latin-400';
import '@fontsource/public-sans/latin-600';
import '@fontsource/public-sans/latin-700';
import '@fontsource/public-sans/latin-800';
import './styles.css';
import App from './App';
import { authInUrl, db } from './lib/backend';
import { startPwa } from './lib/pwa';

installAutoSort();
startPwa();
const start = () => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
// An email sign-in link puts its hand-off in the address; let the sign-in library read it before the page router changes it.
if (authInUrl()) db().then((c) => c.auth.getSession()).catch(() => {}).finally(start); else start();
