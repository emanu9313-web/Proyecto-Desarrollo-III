// PROPÓSITO: después de cada prueba desmonta lo renderizado y restaura los mocks (pruebas independientes).
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); sessionStorage.clear(); localStorage.clear(); });
