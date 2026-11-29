import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './styles/app.css';
import './styles/shell.css';
import './styles/mobile.css';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
