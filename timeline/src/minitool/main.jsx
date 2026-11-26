import './compat.js';
import { createRoot } from 'react-dom/client';
import { App } from '../App.jsx';
import { applyTheme, readStoredTheme } from '../theme.js';
import { initializeStorage, observeContainerWindow } from './platform.js';
import '../motion.css';
import '../layout-polish.css';
import '../stage-cinema.css';
import '../ui-motion.css';
import './style.css';

const loading = document.querySelector('.shixu-loading');
const showStartupError = () => loading?.setAttribute('data-error', '');
window.addEventListener('error', (event) => {
  if (event.target?.tagName === 'SCRIPT' || event.error) showStartupError();
}, true);

observeContainerWindow();
initializeStorage().then(() => {
  applyTheme(readStoredTheme());
  createRoot(document.getElementById('root'), { onUncaughtError: showStartupError }).render(<App />);
}).catch(showStartupError);
