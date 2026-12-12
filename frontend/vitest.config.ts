/**
 * PROPÓSITO: configuración de Vitest para las pruebas del frontend: entorno jsdom (DOM simulado en Node),
 *   el plugin de React de Vite y limpieza del DOM entre pruebas (vitest.setup.ts).
 * CAPA: frontend · configuración de pruebas.
 * SE CONECTA CON: los archivos src/**\/*.test.ts(x) y vitest.setup.ts.
 * LIBRERÍAS: vitest, @vitejs/plugin-react, jsdom.
 */
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', setupFiles: ['./vitest.setup.ts'], include: ['src/**/*.test.{ts,tsx}'] },
});
