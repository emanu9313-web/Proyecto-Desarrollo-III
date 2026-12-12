/**
 * PROPÓSITO: Cliente HTTP ÚNICO del frontend (FE-09). Usa VITE_API_URL (el Gateway), agrega el token
 *   Bearer, traduce los errores { code, message } a ApiError con mensajes en español (FE-10) y, ante un
 *   401 con sesión abierta, limpia la sesión y vuelve a /login.
 * CAPA: frontend · shared (adaptador HTTP común a todos los módulos).
 * SE CONECTA CON: api-gateway (/api/*) y los adaptadores http-*.repository.ts de cada módulo.
 * LIBRERÍAS: fetch (nativo del navegador).
 */
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080/api';
const TOKEN_KEY = 'univalle.accessToken';

/** Mensajes para el usuario por código de error del backend (sin códigos técnicos en pantalla). */
const FRIENDLY: Record<string, string> = {
  INSUFFICIENT_STOCK: 'No hay unidades suficientes de uno de los productos.',
  PRODUCT_UNAVAILABLE: 'Uno de los productos ya no está disponible.',
  PRODUCT_NOT_FOUND: 'Este producto ya no existe en el catálogo.',
  EMPTY_CART: 'Tu carrito está vacío.',
  CART_LIMIT_EXCEEDED: 'Tu carrito llegó al máximo de productos distintos.',
  ORDER_ALREADY_PAID: 'Este pedido ya fue pagado.',
  ORDER_NOT_PAYABLE: 'Este pedido ya no se puede pagar.',
  INVALID_ORDER_STATE: 'Este pedido ya no se puede cancelar.',
  TOO_MANY_REQUESTS: 'Demasiados intentos. Espera un minuto e intenta de nuevo.',
};

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly details?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

export function friendlyMessage(status: number, code?: string, fallback?: string): string {
  if (code && FRIENDLY[code]) return FRIENDLY[code];
  if (status === 503 || status === 0) return 'Servicio no disponible, intenta de nuevo.';
  if (status >= 500) return 'Algo salió mal. Intenta de nuevo en un momento.';
  return fallback ?? 'No fue posible completar la solicitud.';
}

/** URL absoluta de un recurso del backend (por ejemplo /api/catalog/uploads/x.png) para <img>. */
export function assetUrl(path: string): string {
  return /^https?:/.test(path) ? path : new URL(path, API_URL).toString();
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(friendlyMessage(0), 0, 'NETWORK_ERROR');
  }
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Sesión vencida o inválida: se limpia y se vuelve al login (FE-09).
    if (response.status === 401 && token) {
      sessionStorage.removeItem(TOKEN_KEY);
      if (!window.location.pathname.startsWith('/login')) window.location.assign('/login');
    }
    const message = response.status >= 500 || FRIENDLY[payload.code] ? friendlyMessage(response.status, payload.code) : payload.message;
    throw new ApiError(message ?? friendlyMessage(response.status), response.status, payload.code, payload.details);
  }
  return payload as T;
}
