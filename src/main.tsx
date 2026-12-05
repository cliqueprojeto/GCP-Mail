import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './styles/app.css';
import './styles/shell.css';
import './styles/mobile.css';

// Linux (desktop): marca o sistema para ajustes de tipografia (a suavização do WebKitGTK deixa o texto fino)
if (/linux/i.test(navigator.userAgent) && !/android/i.test(navigator.userAgent)) document.documentElement.classList.add('os-linux');

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
