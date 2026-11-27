/**
 * CLIENTE HTTP compartido del frontend.
 *
 * Todas las llamadas al backend pasan por aquí y van SIEMPRE al API Gateway
 * (VITE_API_URL, por defecto http://localhost:8080/api).
 * Agrega automáticamente el token de sesión guardado en sessionStorage y,
 * si la respuesta es un error, lanza un Error con status y code del backend.
 */
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080/api';

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  // sessionStorage: el token se borra al cerrar la pestaña del navegador.
  const token = sessionStorage.getItem('univalle.accessToken');
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message ?? 'No fue posible completar la solicitud') as Error & { status: number; code?: string };
    error.status = response.status;
    error.code = payload.code;
    throw error;
  }
  return payload as T;
}
