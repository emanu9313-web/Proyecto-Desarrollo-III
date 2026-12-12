/**
 * PROPÓSITO: Punto de entrada de React: monta <App/> dentro de BrowserRouter, AuthProvider y CartProvider.
 * CAPA: Entrada
 * SE CONECTA CON: Lo carga index.html (Vite). Usa App.tsx, AuthContext y CartContext.
 * LIBRERÍAS: react: Biblioteca de interfaz: componentes y estado; react-dom/client: Pinta React en el
 *   navegador; react-router-dom: Rutas del frontend (/, /producto/:id, /carrito, /pedidos/:id, /pago/:orderId).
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
