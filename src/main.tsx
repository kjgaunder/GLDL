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

installAutoSort();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
