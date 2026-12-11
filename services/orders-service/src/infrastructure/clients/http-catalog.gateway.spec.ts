/**
 * PROPÓSITO: Pruebas del adaptador HttpCatalogGateway contra un servidor HTTP de prueba que imita a
 *   catalog-service. Verifican: cabecera X-Internal-Key, traducción de errores 409 a errores de dominio,
 *   503 ante caídas o lentitud, y UN reintento solo ante errores de red o timeout.
 * CAPA: infrastructure (pruebas del adaptador).
 * SE CONECTA CON: http-catalog.gateway.ts.
 * LIBRERÍAS:
 *  - @jest/globals: pruebas.
 *  - http (Node): servidor de prueba local, sin dependencias externas.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import type { AddressInfo } from 'net';
import { CatalogUnavailableError, InsufficientStockError, ProductUnavailableError } from '../../domain/errors/orders.errors';
import { HttpCatalogGateway } from './http-catalog.gateway';

type Handler = (req: IncomingMessage, res: ServerResponse, body: string) => void;

let server: Server;
let baseUrl: string;
let handler: Handler;
let requests: Array<{ method?: string; url?: string; key?: string; body: string }>;

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      requests.push({ method: req.method, url: req.url, key: req.headers['x-internal-key'] as string, body });
      handler(req, res, body);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  requests = [];
  handler = (_req, res) => json(res, 200, []);
});

const gateway = (timeoutMs = 300) => new HttpCatalogGateway({ baseUrl, timeoutMs, internalKey: 'clave-interna' });

describe('HttpCatalogGateway', () => {
  it('consulta productos por lote enviando X-Internal-Key', async () => {
    handler = (_req, res) => json(res, 200, [{ id: 'a', sku: 'A-1', name: 'A', price: 1000, imageUrl: null, stock: 3, isActive: true }]);
    const products = await gateway().getProductsByIds(['a', 'b c']);
    expect(products).toHaveLength(1);
    expect(requests[0]).toMatchObject({ method: 'GET', url: '/internal/products?ids=a%2Cb%20c', key: 'clave-interna' });
    expect(await gateway().getProductsByIds([])).toEqual([]);
    expect(requests).toHaveLength(1);
  });

  it('reserva y libera con el cuerpo esperado por Catálogo', async () => {
    handler = (_req, res) => json(res, 200, { status: 'OK' });
    await gateway().reserve('order-1', [{ productId: 'a', quantity: 2 }]);
    await gateway().release('order-1');
    expect(requests.map((r) => [r.method, r.url, JSON.parse(r.body)])).toEqual([
      ['POST', '/internal/inventory/reserve', { reservationId: 'order-1', items: [{ productId: 'a', quantity: 2 }] }],
      ['POST', '/internal/inventory/release', { reservationId: 'order-1' }],
    ]);
  });

  it('traduce los 409 de Catálogo a errores de dominio con los productos afectados', async () => {
    handler = (_req, res) => json(res, 409, { statusCode: 409, code: 'INSUFFICIENT_STOCK', message: 'x', details: { productIds: ['a'] } });
    await expect(gateway().reserve('o', [{ productId: 'a', quantity: 9 }])).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK', details: { productIds: ['a'] } });
    handler = (_req, res) => json(res, 409, { statusCode: 409, code: 'PRODUCT_UNAVAILABLE', message: 'x', details: { productIds: ['b'] } });
    await expect(gateway().reserve('o', [{ productId: 'b', quantity: 1 }])).rejects.toBeInstanceOf(ProductUnavailableError);
    await expect(gateway().reserve('o', [{ productId: 'b', quantity: 1 }])).rejects.not.toBeInstanceOf(InsufficientStockError);
  });

  it('un 5xx o una respuesta inesperada se informa como CATALOG_UNAVAILABLE, sin reintentar', async () => {
    handler = (_req, res) => json(res, 500, { message: 'error' });
    await expect(gateway().getProductsByIds(['a'])).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(requests).toHaveLength(1);
    handler = (_req, res) => json(res, 403, { code: 'FORBIDDEN' }); // clave interna mal configurada
    await expect(gateway().release('o')).rejects.toBeInstanceOf(CatalogUnavailableError);
    handler = (_req, res) => json(res, 409, { code: 'OTRO' });
    await expect(gateway().reserve('o', [{ productId: 'a', quantity: 1 }])).rejects.toBeInstanceOf(CatalogUnavailableError);
  });

  it('reintenta UNA vez si se corta la conexión y luego funciona', async () => {
    let calls = 0;
    handler = (req, res) => {
      calls += 1;
      if (calls === 1) req.socket.destroy(); // simula un corte de red
      else json(res, 200, []);
    };
    await expect(gateway().getProductsByIds(['a'])).resolves.toEqual([]);
    expect(calls).toBe(2);
  });

  it('si Catálogo no responde a tiempo, reintenta una vez y responde CATALOG_UNAVAILABLE', async () => {
    handler = () => undefined; // nunca responde
    await expect(gateway(100).getProductsByIds(['a'])).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(requests).toHaveLength(2);
  });

  it('si Catálogo está apagado responde CATALOG_UNAVAILABLE', async () => {
    const off = new HttpCatalogGateway({ baseUrl: 'http://127.0.0.1:1', timeoutMs: 200, internalKey: 'k' });
    await expect(off.release('o')).rejects.toBeInstanceOf(CatalogUnavailableError);
  });
});
