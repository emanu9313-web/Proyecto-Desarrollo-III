/**
 * PUNTO DE ENTRADA del frontend (React + Vite).
 *
 * Monta la aplicación en el <div id="root"> de index.html, envuelta en:
 *   BrowserRouter → navegación por URL (react-router).
 *   AuthProvider  → sesión del usuario (quién está conectado).
 *   CartProvider  → carrito compartido por todas las pantallas.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './app/AuthContext';
import { CartProvider } from './app/CartContext';
import App from './app/App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter><AuthProvider><CartProvider><App /></CartProvider></AuthProvider></BrowserRouter>
  </React.StrictMode>,
);
