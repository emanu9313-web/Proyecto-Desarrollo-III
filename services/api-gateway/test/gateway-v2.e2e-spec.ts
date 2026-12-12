/**
 * PROPÓSITO: Pruebas del Gateway v2 (GW-07 a GW-13 de specs/02-api-gateway/spec.v2.md): cada ruta nueva va
 *   al servicio correcto con método, query, cabeceras y cuerpo; /api/internal/* → 404; sin JWT → 401 sin
 *   llamar al servicio; las imágenes del catálogo son públicas; servicio caído → 503 sin afectar a los
 *   demás; multipart llega intacto; el body de pagos y login no aparece en logs. GW-01 a GW-06 siguen en
 *   test/gateway.e2e-spec.ts.
 * CAPA: pruebas E2E del Gateway (fetch simulado, sin microservicios reales).
 * SE CONECTA CON: app.module.ts (mismos controladores), proxy.ts y routes.config.ts.
 * LIBRERÍAS:
 *  - @nestjs/testing y supertest: levantan el Gateway y le hacen peticiones HTTP.
 *  - @jest/globals: pruebas y espías (jest.spyOn sobre fetch).
 */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { JwtService } from '@nestjs/jwt';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthProxyController } from '../src/auth-proxy.controller';
import { GatewayAuthGuard } from '../src/gateway-auth.guard';
import { HealthController } from '../src/health.controller';
import { InternalRoutesController, ServicesProxyController } from '../src/services-proxy.controller';

const TOKEN = 'Bearer valid-token';
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

describe('API Gateway v2 (GW-07 a GW-13)', () => {
  let app: NestExpressApplication;
  let fetchMock: jest.SpiedFunction<typeof fetch>;
  const jwt = {
    verify: jest.fn((token: string) => {
      if (token !== 'valid-token') throw new Error('Invalid token');
      return { sub: 'user-1', role: 'STUDENT' };
    }),
  };
  const call = (n = 0) => fetchMock.mock.calls[n] as [string, RequestInit];

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      // Mismo orden que app.module.ts.
      controllers: [InternalRoutesController, AuthProxyController, ServicesProxyController, HealthController],
      providers: [GatewayAuthGuard, { provide: JwtService, useValue: jwt }],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>();
    await app.init();
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(async () => {
    if (app) await app.close();
    jest.restoreAllMocks();
  });

  it.each([
    ['GET', '/api/catalog/products?query=termo&page=2', 'http://localhost:3002/catalog/products?query=termo&page=2'],
    ['GET', '/api/orders/cart', 'http://localhost:3003/orders/cart'],
    ['POST', '/api/orders/checkout', 'http://localhost:3003/orders/checkout'],
    ['PATCH', '/api/orders/cart/items/p-1', 'http://localhost:3003/orders/cart/items/p-1'],
    ['DELETE', '/api/orders/cart', 'http://localhost:3003/orders/cart'],
    ['GET', '/api/payments/methods', 'http://localhost:3004/payments/methods'],
  ])('GW-07 %s %s se reenvía a %s', async (method, path, target) => {
    fetchMock.mockResolvedValue(json({ ok: true }));
    const req = request(app.getHttpServer())[method.toLowerCase() as 'get'](path).set('Authorization', TOKEN);
    await req.expect(200, { ok: true });
    const [url, init] = call();
    expect(url).toBe(target);
    expect(init.method).toBe(method);
    expect(new Headers(init.headers).get('authorization')).toBe(TOKEN);
  });

  it('GW-07 conserva el cuerpo JSON y devuelve tal cual código, tipo de contenido y cuerpo del servicio', async () => {
    fetchMock.mockResolvedValue(json({ code: 'PAYMENT_DECLINED', details: { failureCode: 'CARD_DECLINED' } }, 402));
    const body = { orderId: 'o-1', method: 'PSE', pse: { bankCode: 'BANCO_RECHAZADO' } };
    const res = await request(app.getHttpServer()).post('/api/payments').set('Authorization', TOKEN).send(body).expect(402);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body).toEqual({ code: 'PAYMENT_DECLINED', details: { failureCode: 'CARD_DECLINED' } });
    expect(call()[0]).toBe('http://localhost:3004/payments');
    expect(JSON.parse(call()[1].body as string)).toEqual(body);
  });

  it('GW-07 usa la URL de cada servicio desde su variable de entorno', async () => {
    process.env.ORDERS_SERVICE_URL = 'http://orders-service:3003/';
    try {
      fetchMock.mockResolvedValue(json([]));
      await request(app.getHttpServer()).get('/api/orders').set('Authorization', TOKEN).expect(200);
      expect(call()[0]).toBe('http://orders-service:3003/orders');
    } finally {
      delete process.env.ORDERS_SERVICE_URL;
    }
  });

  it('GW-07 envía la IP del cliente en X-Forwarded-For (no la que diga el cliente)', async () => {
    fetchMock.mockResolvedValue(json({}));
    await request(app.getHttpServer()).get('/api/orders').set('Authorization', TOKEN).set('X-Forwarded-For', '1.2.3.4').expect(200);
    expect(new Headers(call()[1].headers).get('x-forwarded-for')).not.toBe('1.2.3.4');
  });

  it('GW-08 sin JWT o con JWT inválido → 401 sin llamar al servicio', async () => {
    for (const path of ['/api/catalog/products', '/api/orders/cart', '/api/payments/methods']) {
      await request(app.getHttpServer()).get(path).expect(401);
      await request(app.getHttpServer()).get(path).set('Authorization', 'Bearer otro').expect(401);
    }
    await request(app.getHttpServer()).post('/api/payments').send({ orderId: 'x' }).expect(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('GW-08 las imágenes del catálogo pasan sin JWT y conservan sus cabeceras', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    fetchMock.mockResolvedValue(new Response(png, {
      status: 200,
      headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400', 'cross-origin-resource-policy': 'cross-origin' },
    }));
    const res = await request(app.getHttpServer()).get('/api/catalog/uploads/termo.png').buffer(true).expect(200);
    expect(call()[0]).toBe('http://localhost:3002/catalog/uploads/termo.png');
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(Buffer.from(res.body as Buffer)).toEqual(png);
    // Solo GET es público: subir o borrar imágenes sigue exigiendo token.
    await request(app.getHttpServer()).post('/api/catalog/uploads/x.png').expect(401);
    await request(app.getHttpServer()).get('/api/catalog/products').expect(401);
  });

  it.each(['/api/internal', '/api/internal/orders/o-1', '/api/internal/inventory/reserve'])(
    'GW-09 %s → 404 NOT_FOUND aun con token, sin llamar a ningún servicio', async (path) => {
      for (const method of ['get', 'post'] as const) {
        const res = await request(app.getHttpServer())[method](path).set('Authorization', TOKEN).expect(404);
        expect(res.body).toEqual({ statusCode: 404, code: 'NOT_FOUND', message: 'Ruta no encontrada' });
      }
      await request(app.getHttpServer()).get(path).expect(404);
      expect(fetchMock).not.toHaveBeenCalled();
    });

  it('GW-09 no se puede llegar a /internal con rutas relativas ni prefijos parecidos', async () => {
    for (const path of ['/api/catalog/../internal/products', '/api/catalog/%2e%2e/internal/products', '/api/orders/%2E%2E/internal/orders/o-1']) {
      await request(app.getHttpServer()).get(path).set('Authorization', TOKEN).expect(404);
    }
    await request(app.getHttpServer()).get('/api/catalogo/products').set('Authorization', TOKEN).expect(404);
    await request(app.getHttpServer()).get('/api/desconocido').set('Authorization', TOKEN).expect(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('GW-10 reenvía multipart/form-data sin alterarlo, con su boundary y Content-Length correcto', async () => {
    fetchMock.mockResolvedValue(json({ imageUrl: '/api/catalog/uploads/x.png' }, 201));
    const boundary = '----univalle123';
    const fileBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0x10, 0x0d, 0x0a]);
    const multipart = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="x.png"\r\nContent-Type: image/png\r\n\r\n`),
      fileBytes,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    await request(app.getHttpServer())
      .post('/api/catalog/products/p-1/images')
      .set('Authorization', TOKEN)
      .set('Content-Type', `multipart/form-data; boundary=${boundary}`)
      .send(multipart)
      .expect(201);
    const [url, init] = call();
    expect(url).toBe('http://localhost:3002/catalog/products/p-1/images');
    expect(new Headers(init.headers).get('content-type')).toBe(`multipart/form-data; boundary=${boundary}`);
    expect(Buffer.from(init.body as Uint8Array)).toEqual(multipart);
  });

  it('GW-11 servicio caído → 503 SERVICE_UNAVAILABLE y los demás servicios siguen respondiendo', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (String(input).startsWith('http://localhost:3004')) throw new Error('ECONNREFUSED');
      return json({ ok: true });
    });
    const res = await request(app.getHttpServer()).get('/api/payments/methods').set('Authorization', TOKEN).expect(503);
    expect(res.body).toEqual({ statusCode: 503, code: 'SERVICE_UNAVAILABLE', message: 'El servicio de pagos no está disponible' });
    await request(app.getHttpServer()).get('/api/orders/cart').set('Authorization', TOKEN).expect(200);
    await request(app.getHttpServer()).get('/api/catalog/products').set('Authorization', TOKEN).expect(200);
  });

  it('GW-11 si el servicio no responde en 5 s → 503', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    try {
      fetchMock.mockImplementation((_input, init) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      }));
      const pending = request(app.getHttpServer()).get('/api/catalog/products').set('Authorization', TOKEN);
      const done = pending.then((res) => res);
      await new Promise((resolve) => setImmediate(resolve));
      while (!fetchMock.mock.calls.length) await new Promise((resolve) => setImmediate(resolve));
      jest.advanceTimersByTime(5_000);
      const res = await done;
      expect(res.status).toBe(503);
      expect(res.body.code).toBe('SERVICE_UNAVAILABLE');
    } finally {
      jest.useRealTimers();
    }
  });

  it('GW-12 el Gateway no registra el body de POST /api/payments ni de POST /api/auth/login', async () => {
    const written: string[] = [];
    const spies = [
      jest.spyOn(process.stdout, 'write').mockImplementation((chunk) => { written.push(String(chunk)); return true; }),
      jest.spyOn(process.stderr, 'write').mockImplementation((chunk) => { written.push(String(chunk)); return true; }),
      jest.spyOn(console, 'log'), jest.spyOn(console, 'error'), jest.spyOn(console, 'warn'),
    ];
    fetchMock.mockRejectedValueOnce(new Error('caído')).mockResolvedValueOnce(json({ accessToken: 't' }));
    await request(app.getHttpServer()).post('/api/payments').set('Authorization', TOKEN)
      .send({ orderId: 'o', method: 'CARD', card: { number: '4242424242424242', cvv: '123' } }).expect(503);
    await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'ana@correounivalle.edu.co', password: 'Secreta123*' }).expect(200);
    const logged = written.join('') + spies.slice(2).flatMap((s) => (s as jest.SpiedFunction<typeof console.log>).mock.calls.flat()).join(' ');
    expect(logged).not.toMatch(/4242424242424242|Secreta123\*|"cvv"/);
  });

  it('GW-13 el login sigue siendo público y conserva su 503 AUTH_SERVICE_UNAVAILABLE', async () => {
    fetchMock.mockRejectedValue(new Error('caído'));
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'a@correounivalle.edu.co', password: 'x' }).expect(503);
    expect(res.body.code).toBe('AUTH_SERVICE_UNAVAILABLE');
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok' });
  });
});
