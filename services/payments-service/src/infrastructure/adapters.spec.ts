/**
 * PROPÓSITO: Pruebas de los adaptadores de salida de pagos:
 *   - SimulatedPaymentProcessor: tablas de tarjetas y bancos de prueba, código de 6 dígitos, latencia.
 *   - HttpOrdersGateway contra un servidor HTTP de prueba que imita a orders-service: X-Internal-Key,
 *     traducción de 404/409, un reintento ante corte o timeout y 503 si Pedidos no responde.
 * CAPA: infrastructure (pruebas de adaptadores).
 * SE CONECTA CON: simulated-payment.processor.ts y http-orders.gateway.ts.
 * LIBRERÍAS:
 *  - @jest/globals: pruebas.
 *  - http (Node): servidor de prueba local.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import type { AddressInfo } from 'net';
import {
  OrderAlreadyPaidError, OrderNotFoundError, OrderNotPayableError, OrdersUnavailableError,
} from '../domain/errors/payments.errors';
import { HttpOrdersGateway } from './clients/http-orders.gateway';
import { SimulatedPaymentProcessor } from './processor/simulated-payment.processor';

describe('SimulatedPaymentProcessor', () => {
  const processor = new SimulatedPaymentProcessor(0);
  const charge = (cardNumber: string) => processor.charge({ paymentId: 'p', method: 'CARD', amount: 1000, cardNumber });

  it.each([
    ['4242424242424242', 'APPROVED', undefined],
    ['5555555555554444', 'APPROVED', undefined],
    ['4111111111111111', 'APPROVED', undefined], // cualquier otra válida
    ['4000000000000002', 'DECLINED', 'CARD_DECLINED'],
    ['4000000000009995', 'DECLINED', 'INSUFFICIENT_FUNDS'],
    ['4000000000000119', 'FAILED', 'PROCESSING_ERROR'],
  ])('tarjeta %s → %s', async (number, outcome, failureCode) => {
    const result = await charge(number);
    expect(result.outcome).toBe(outcome);
    expect(result.failureCode).toBe(failureCode);
    if (outcome === 'APPROVED') expect(result.authorizationCode).toMatch(/^\d{6}$/);
  });

  it.each([
    ['BANCO_APROBADO', 'APPROVED', undefined],
    ['BANCO_RECHAZADO', 'DECLINED', 'PSE_REJECTED'],
    ['BANCO_ERROR', 'FAILED', 'PROCESSING_ERROR'],
  ])('PSE %s → %s', async (bankCode, outcome, failureCode) => {
    const result = await processor.charge({ paymentId: 'p', method: 'PSE', amount: 1000, bankCode });
    expect([result.outcome, result.failureCode]).toEqual([outcome, failureCode]);
  });

  it('es determinística: el mismo dato da siempre el mismo resultado', async () => {
    const results = await Promise.all([1, 2, 3].map(() => charge('4000000000000002')));
    expect(new Set(results.map((r) => r.failureCode))).toEqual(new Set(['CARD_DECLINED']));
  });

  it('respeta la latencia simulada y el reembolso siempre funciona', async () => {
    const slow = new SimulatedPaymentProcessor(60);
    const start = Date.now();
    await slow.charge({ paymentId: 'p', method: 'PSE', amount: 1, bankCode: 'BANCO_APROBADO' });
    expect(Date.now() - start).toBeGreaterThanOrEqual(50);
    await expect(slow.refund('123456')).resolves.toBeUndefined();
  });
});

describe('HttpOrdersGateway', () => {
  type Handler = (req: IncomingMessage, res: ServerResponse) => void;
  let server: Server;
  let baseUrl: string;
  let handler: Handler;
  let requests: Array<{ method?: string; url?: string; key?: string; body: string }>;

  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const gateway = (timeoutMs = 300) => new HttpOrdersGateway({ baseUrl: `${baseUrl}/`, timeoutMs, internalKey: 'clave-interna' });
  const ORDER = { id: 'o-1', userId: 'user-ana', total: 90000, status: 'PENDING_PAYMENT' };

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        requests.push({ method: req.method, url: req.url, key: req.headers['x-internal-key'] as string, body });
        handler(req, res);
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
    handler = (_req, res) => json(res, 200, ORDER);
  });

  it('consulta el pedido con X-Internal-Key y valida la forma de la respuesta', async () => {
    await expect(gateway().getOrder('o 1')).resolves.toEqual(ORDER);
    expect(requests[0]).toMatchObject({ method: 'GET', url: '/internal/orders/o%201', key: 'clave-interna' });
    handler = (_req, res) => json(res, 200, { id: 'o-1' }); // respuesta incompleta
    await expect(gateway().getOrder('o-1')).rejects.toBeInstanceOf(OrdersUnavailableError);
  });

  it('marca pagado enviando paymentId y paymentReference', async () => {
    handler = (_req, res) => json(res, 200, { id: 'o-1', status: 'PAID' });
    await gateway().markPaid('o-1', 'pay-1', 'PAY-ABCD1234');
    expect(requests[0]).toMatchObject({ method: 'POST', url: '/internal/orders/o-1/mark-paid' });
    expect(JSON.parse(requests[0].body)).toEqual({ paymentId: 'pay-1', paymentReference: 'PAY-ABCD1234' });
  });

  it('traduce 404 y 409 a errores de dominio', async () => {
    handler = (_req, res) => json(res, 404, { code: 'ORDER_NOT_FOUND' });
    await expect(gateway().getOrder('x')).rejects.toBeInstanceOf(OrderNotFoundError);
    handler = (_req, res) => json(res, 409, { code: 'ORDER_ALREADY_PAID' });
    await expect(gateway().markPaid('o', 'p', 'r')).rejects.toBeInstanceOf(OrderAlreadyPaidError);
    handler = (_req, res) => json(res, 409, { code: 'ORDER_NOT_PAYABLE' });
    await expect(gateway().markPaid('o', 'p', 'r')).rejects.toBeInstanceOf(OrderNotPayableError);
  });

  it('un 5xx o 403 se informa como ORDERS_UNAVAILABLE sin reintentar', async () => {
    handler = (_req, res) => json(res, 500, {});
    await expect(gateway().markPaid('o', 'p', 'r')).rejects.toBeInstanceOf(OrdersUnavailableError);
    expect(requests).toHaveLength(1);
    handler = (_req, res) => { res.writeHead(403); res.end('no-json'); };
    await expect(gateway().getOrder('o')).rejects.toBeInstanceOf(OrdersUnavailableError);
  });

  it('reintenta UNA vez si se corta la conexión y luego funciona', async () => {
    let calls = 0;
    handler = (req, res) => {
      calls += 1;
      if (calls === 1) req.socket.destroy();
      else json(res, 200, { id: 'o-1', status: 'PAID' });
    };
    await expect(gateway().markPaid('o-1', 'p', 'r')).resolves.toBeUndefined();
    expect(calls).toBe(2);
  });

  it('si Pedidos no responde a tiempo, reintenta una vez y responde ORDERS_UNAVAILABLE (CA-P10)', async () => {
    handler = () => undefined;
    await expect(gateway(100).markPaid('o', 'p', 'r')).rejects.toBeInstanceOf(OrdersUnavailableError);
    expect(requests).toHaveLength(2);
  });

  it('si Pedidos está apagado responde ORDERS_UNAVAILABLE', async () => {
    const off = new HttpOrdersGateway({ baseUrl: 'http://127.0.0.1:1', timeoutMs: 200, internalKey: 'k' });
    await expect(off.getOrder('o')).rejects.toBeInstanceOf(OrdersUnavailableError);
  });
});
