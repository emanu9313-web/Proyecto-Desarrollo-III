// PROPÓSITO: pruebas del cliente HTTP con fetch simulado: token Bearer, mensajes en español, 503 y 401 → /login.
import { describe, expect, it, vi } from 'vitest';
import { apiRequest, ApiError, assetUrl } from './api-client';

const reply = (status: number, body: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

describe('apiRequest', () => {
  it('envía el token como Bearer y devuelve el JSON', async () => {
    sessionStorage.setItem('univalle.accessToken', 'tok-123');
    const fetchMock = reply(200, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiRequest('/orders/cart')).resolves.toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:8080/api/orders/cart');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer tok-123');
  });

  it('traduce un código conocido a un mensaje en español', async () => {
    vi.stubGlobal('fetch', reply(409, { statusCode: 409, code: 'INSUFFICIENT_STOCK', message: 'Insufficient stock' }));
    await expect(apiRequest('/orders/checkout', { method: 'POST' })).rejects.toMatchObject({ status: 409, code: 'INSUFFICIENT_STOCK', message: 'No hay unidades suficientes de uno de los productos.' });
  });

  it('muestra «Servicio no disponible» ante un 503 o un fallo de red', async () => {
    vi.stubGlobal('fetch', reply(503, { code: 'CATALOG_UNAVAILABLE', message: 'x' }));
    await expect(apiRequest('/catalog/products')).rejects.toThrow('Servicio no disponible, intenta de nuevo.');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(apiRequest('/catalog/products')).rejects.toBeInstanceOf(ApiError);
  });

  it('ante un 401 con sesión abierta borra el token y redirige a /login', async () => {
    sessionStorage.setItem('univalle.accessToken', 'vencido');
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, pathname: '/carrito', assign });
    vi.stubGlobal('fetch', reply(401, { code: 'UNAUTHORIZED', message: 'Sesión inválida o expirada' }));
    await expect(apiRequest('/orders/cart')).rejects.toMatchObject({ status: 401 });
    expect(sessionStorage.getItem('univalle.accessToken')).toBeNull();
    expect(assign).toHaveBeenCalledWith('/login');
  });

  it('no fija Content-Type cuando el cuerpo es FormData (multipart)', async () => {
    const fetchMock = reply(201, {});
    vi.stubGlobal('fetch', fetchMock);
    await apiRequest('/catalog/products/1/images', { method: 'POST', body: new FormData() });
    expect(new Headers(fetchMock.mock.calls[0][1].headers).has('Content-Type')).toBe(false);
  });

  it('assetUrl arma la URL absoluta de una imagen del Gateway', () => {
    expect(assetUrl('/api/catalog/uploads/a.png')).toBe('http://localhost:8080/api/catalog/uploads/a.png');
  });
});
