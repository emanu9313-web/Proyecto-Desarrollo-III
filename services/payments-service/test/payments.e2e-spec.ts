/**
 * PROPÓSITO: Pruebas E2E de pagos: levantan la aplicación real (PaymentsCoreModule, controlador, guards,
 *   filtro, logger seguro, pasarela simulada y MongoDB temporal con su índice único parcial) y recorren por
 *   HTTP los criterios CA-P01 a CA-P15 de specs/06-payments-service/spec.md. Pedidos se reemplaza por
 *   FakeOrdersGateway para poder simular sus respuestas y caídas. CA-P15 captura TODA la salida de logs.
 * CAPA: pruebas E2E.
 * SE CONECTA CON: payments-core.module.ts, configure-app.ts y test/fakes/in-memory.ts.
 * LIBRERÍAS:
 *  - @nestjs/testing: arma la aplicación y reemplaza el puerto ORDERS_GATEWAY.
 *  - supertest: peticiones HTTP.
 *  - mongodb-memory-server: MongoDB temporal.
 *  - @nestjs/jwt: firma tokens de prueba.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { DuplicateApprovedPaymentError, ORDERS_GATEWAY } from '../src/application/ports/payments.ports';
import { Payment } from '../src/domain/entities/payment.entity';
import { Money } from '../src/domain/value-objects/money.vo';
import { configureApp } from '../src/configure-app';
import { OrderNotPayableError, OrdersUnavailableError } from '../src/domain/errors/payments.errors';
import { MongoPaymentRepository } from '../src/infrastructure/persistence/mongo-payment.repository';
import { maskSensitive } from '../src/infrastructure/system/safe-logger';
import { FakeOrdersGateway } from './fakes/in-memory';

const JWT_SECRET = 'payments-e2e-secret-con-mas-de-32-caracteres';
const VISA_OK = '4242 4242 4242 4242';

describe('Payments service HTTP API (CA-P01 a CA-P15)', () => {
  let app: INestApplication;
  let mongo: MongoMemoryServer;
  let http: ReturnType<typeof request>;
  const orders = new FakeOrdersGateway();
  const jwt = new JwtService({ secret: JWT_SECRET });
  const ANA = `Bearer ${jwt.sign({ sub: 'user-ana', role: 'STUDENT' })}`;
  const CARLOS = `Bearer ${jwt.sign({ sub: 'user-carlos', role: 'TEACHER' })}`;

  // [BLOQUE] Captura de toda la salida de consola (logs de NestJS y del SafeLogger) para CA-P15.
  let captured = '';
  const originalStdout = process.stdout.write.bind(process.stdout);
  const originalStderr = process.stderr.write.bind(process.stderr);

  // Cada petición sale de una IP distinta (X-Forwarded-For, como lo envía el Gateway) para que el límite
  // de 10/min solo actúe en la prueba de CA-P14.
  let ipCounter = 0;
  const nextIp = () => `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;
  const card = (number: string, over: Record<string, unknown> = {}) => ({
    holderName: 'ANA GOMEZ', number, expMonth: 12, expYear: 2030, cvv: '123', ...over,
  });
  const pay = (body: Record<string, unknown>, auth = ANA, ip = nextIp()) =>
    http.post('/payments').set('Authorization', auth).set('X-Forwarded-For', ip).send(body);
  const payCard = (number = VISA_OK, orderId = 'order-1', over: Record<string, unknown> = {}) =>
    pay({ orderId, method: 'CARD', card: card(number, over) });
  const attempts = async (orderId = 'order-1', auth = ANA) =>
    (await http.get(`/payments/order/${orderId}`).set('Authorization', auth).expect(200)).body as Array<{ status: string }>;

  beforeAll(async () => {
    const capture = (original: typeof process.stdout.write) =>
      ((chunk: unknown, ...rest: unknown[]) => {
        captured += String(chunk);
        return (original as (...a: unknown[]) => boolean)(chunk, ...rest);
      }) as typeof process.stdout.write;
    process.stdout.write = capture(originalStdout);
    process.stderr.write = capture(originalStderr);

    mongo = await MongoMemoryServer.create({ binary: { version: '7.0.24' } });
    Object.assign(process.env, {
      NODE_ENV: 'test',
      MONGO_URI: mongo.getUri('univalle_payments_test'),
      JWT_SECRET,
      INTERNAL_API_KEY: 'payments-e2e-internal-key',
      ORDERS_SERVICE_URL: 'http://pedidos-simulado:3003',
      SIMULATED_LATENCY_MS: '0',
      FRONTEND_ORIGIN: 'http://localhost:3000',
    });
    // Se importa después de definir las variables: ConfigModule las valida al cargar el módulo.
    const { PaymentsCoreModule } = await import('../src/payments-core.module');
    const moduleRef = await Test.createTestingModule({ imports: [PaymentsCoreModule] })
      .overrideProvider(ORDERS_GATEWAY).useValue(orders)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
  }, 120_000);

  afterAll(async () => {
    process.stdout.write = originalStdout;
    process.stderr.write = originalStderr;
    if (app) await app.close();
    if (mongo) await mongo.stop();
  }, 30_000);

  beforeEach(() => {
    orders.down = false;
    orders.markPaidError = undefined;
    orders.orders.clear();
    orders.add({ id: 'order-1', userId: 'user-ana', total: 90000 });
  });

  it('GET /health responde ok sin token', async () => {
    await http.get('/health').expect(200, { status: 'ok' });
  });

  it('CA-P01 tarjeta aprobada: 201 APPROVED, pedido PAID y sin número completo ni CVV en la respuesta', async () => {
    const res = await payCard().expect(201);
    expect(res.body).toMatchObject({
      orderId: 'order-1', amount: 90000, method: 'CARD', status: 'APPROVED', cardBrand: 'VISA', cardLast4: '4242',
      message: 'Pago aprobado (simulado)',
    });
    expect(res.body.reference).toMatch(/^PAY-[A-Z0-9]{8}$/);
    expect(res.body.authorizationCode).toMatch(/^\d{6}$/);
    expect(JSON.stringify(res.body)).not.toMatch(/4242424242424242|4242 4242 4242 4242|"cvv"|expMonth|holderName/);
    expect(orders.orders.get('order-1')?.status).toBe('PAID');
    expect(orders.markPaidCalls.at(-1)).toEqual({ orderId: 'order-1', paymentId: res.body.id, paymentReference: res.body.reference });
  });

  it('CA-P01 también con Mastercard y con PSE aprobado', async () => {
    orders.add({ id: 'order-mc' });
    expect((await payCard('5555 5555 5555 4444', 'order-mc').expect(201)).body.cardBrand).toBe('MASTERCARD');
    orders.add({ id: 'order-pse', total: 45000 });
    const res = await pay({ orderId: 'order-pse', method: 'PSE', pse: { bankCode: 'BANCO_APROBADO' } }).expect(201);
    expect(res.body).toMatchObject({ method: 'PSE', bankCode: 'BANCO_APROBADO', status: 'APPROVED', amount: 45000 });
  });

  it('CA-P02 tarjeta rechazada: 402 con failureCode, intento DECLINED, pedido pendiente y se puede reintentar', async () => {
    orders.add({ id: 'order-2' });
    const res = await payCard('4000 0000 0000 0002', 'order-2').expect(402);
    expect(res.body).toMatchObject({ code: 'PAYMENT_DECLINED', message: 'Tarjeta rechazada (simulado)', details: { failureCode: 'CARD_DECLINED' } });
    expect(res.body.details.paymentId).toEqual(expect.any(String));
    expect(orders.orders.get('order-2')?.status).toBe('PENDING_PAYMENT');
    expect((await attempts('order-2')).map((p) => p.status)).toEqual(['DECLINED']);
    await payCard(VISA_OK, 'order-2').expect(201);
    expect((await attempts('order-2')).map((p) => p.status)).toEqual(['APPROVED', 'DECLINED']);
  });

  it('CA-P03 fondos insuficientes → 402 INSUFFICIENT_FUNDS; PSE rechazado → 402 PSE_REJECTED', async () => {
    const funds = await payCard('4000 0000 0000 9995').expect(402);
    expect(funds.body.details.failureCode).toBe('INSUFFICIENT_FUNDS');
    const pse = await pay({ orderId: 'order-1', method: 'PSE', pse: { bankCode: 'BANCO_RECHAZADO' } }).expect(402);
    expect(pse.body.details.failureCode).toBe('PSE_REJECTED');
  });

  it('CA-P04 error de pasarela: 503 PAYMENT_GATEWAY_ERROR, intento FAILED y el pedido no cambia', async () => {
    orders.add({ id: 'order-4' });
    const res = await payCard('4000 0000 0000 0119', 'order-4').expect(503);
    expect(res.body).toMatchObject({ code: 'PAYMENT_GATEWAY_ERROR', details: { failureCode: 'PROCESSING_ERROR' } });
    expect((await attempts('order-4')).map((p) => p.status)).toEqual(['FAILED']);
    expect(orders.orders.get('order-4')?.status).toBe('PENDING_PAYMENT');
    await pay({ orderId: 'order-4', method: 'PSE', pse: { bankCode: 'BANCO_ERROR' } }).expect(503);
  });

  it('CA-P05 datos inválidos → 400 con detalle, sin llamar a la pasarela ni guardar el intento', async () => {
    orders.add({ id: 'order-5' });
    const bad = await payCard('4242 4242 4242 4241', 'order-5', { expMonth: 1, expYear: 2020, cvv: '12' }).expect(400);
    expect(bad.body.code).toBe('VALIDATION_ERROR');
    expect(bad.body.details.map((d: { code: string }) => d.code)).toEqual(['INVALID_CARD_NUMBER', 'CARD_EXPIRED', 'INVALID_CVV']);
    expect(JSON.stringify(bad.body)).not.toContain('4241');

    const invalid: Array<Record<string, unknown>> = [
      { orderId: 'order-5', method: 'NEQUI' },
      { orderId: 'order-5', method: 'CARD' },
      { orderId: 'order-5', method: 'PSE' },
      { orderId: 'order-5', method: 'PSE', pse: { bankCode: 'BANCO_DE_VERDAD' } },
      { orderId: 'order-5', method: 'CARD', card: card(VISA_OK, { expMonth: '12' }) }, // tipo incorrecto
      { orderId: 'order-5', method: 'CARD', card: { number: VISA_OK } }, // faltan campos
      { method: 'CARD', card: card(VISA_OK) }, // falta orderId
    ];
    for (const body of invalid) {
      const res = await pay(body).expect(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }
    expect(await attempts('order-5')).toEqual([]);
    expect(orders.markPaidCalls.filter((c) => c.orderId === 'order-5')).toEqual([]);
  });

  it('CA-P06 pedido inexistente o de otro usuario → 404 ORDER_NOT_FOUND', async () => {
    expect((await payCard(VISA_OK, 'no-existe').expect(404)).body.code).toBe('ORDER_NOT_FOUND');
    const res = await pay({ orderId: 'order-1', method: 'CARD', card: card(VISA_OK) }, CARLOS).expect(404);
    expect(res.body.code).toBe('ORDER_NOT_FOUND');
    expect(orders.orders.get('order-1')?.status).toBe('PENDING_PAYMENT');
  });

  it('CA-P07 pedido pagado → 409 ORDER_ALREADY_PAID; cancelado → 409 ORDER_NOT_PAYABLE', async () => {
    orders.add({ id: 'order-paid', status: 'PAID' });
    orders.add({ id: 'order-cancelled', status: 'CANCELLED' });
    expect((await payCard(VISA_OK, 'order-paid').expect(409)).body.code).toBe('ORDER_ALREADY_PAID');
    expect((await payCard(VISA_OK, 'order-cancelled').expect(409)).body.code).toBe('ORDER_NOT_PAYABLE');
    expect(await attempts('order-paid')).toEqual([]);
  });

  it('CA-P08 un body con amount u otro campo no permitido → 400; el monto sale de Pedidos', async () => {
    orders.add({ id: 'order-8', total: 64000 });
    const res = await pay({ orderId: 'order-8', method: 'CARD', card: card(VISA_OK), amount: 1 }).expect(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    await pay({ orderId: 'order-8', method: 'CARD', card: { ...card(VISA_OK), saveCard: true } }).expect(400);
    expect((await payCard(VISA_OK, 'order-8').expect(201)).body.amount).toBe(64000);
  });

  it('CA-P09 dos pagos concurrentes del mismo pedido: nunca quedan dos APPROVED (índice único parcial)', async () => {
    orders.add({ id: 'order-9', total: 70000 });
    const results = await Promise.all([payCard(VISA_OK, 'order-9'), payCard('5555 5555 5555 4444', 'order-9')]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    const loser = results.find((r) => r.status === 409)!;
    expect(loser.body.code).toBe('ORDER_ALREADY_PAID');
    const list = await attempts('order-9');
    expect(list.filter((p) => p.status === 'APPROVED')).toHaveLength(1);
    // El perdedor, si alcanzó a cobrar, quedó reembolsado; nunca APPROVED.
    expect(list.every((p) => ['APPROVED', 'REFUNDED'].includes(p.status))).toBe(true);
  });

  it('CA-P09 el índice único parcial de MongoDB rechaza un segundo APPROVED del mismo pedido', async () => {
    const repo = app.get(MongoPaymentRepository);
    const approved = (id: string, reference: string) => Payment.record({
      id, reference, orderId: 'order-idx', userId: 'user-ana', amount: Money.of(1000), method: 'PSE',
      bankCode: 'BANCO_APROBADO', outcome: 'APPROVED', authorizationCode: '111111',
    }, new Date());
    await repo.save(approved('idx-1', 'PAY-IDX00001'));
    await expect(repo.save(approved('idx-2', 'PAY-IDX00002'))).rejects.toBeInstanceOf(DuplicateApprovedPaymentError);
    // Un intento rechazado del mismo pedido sí se guarda: el índice solo aplica a APPROVED.
    await repo.save(Payment.record({
      id: 'idx-3', reference: 'PAY-IDX00003', orderId: 'order-idx', userId: 'user-ana', amount: Money.of(1000), method: 'PSE',
      bankCode: 'BANCO_RECHAZADO', outcome: 'DECLINED', failureCode: 'PSE_REJECTED',
    }, new Date()));
    expect((await repo.findByOrder('order-idx')).map((p) => p.status).sort()).toEqual(['APPROVED', 'DECLINED']);
  });

  it('CA-P10 si mark-paid falla por red tras aprobar: reembolso automático, REFUNDED, 503 y pedido pendiente', async () => {
    orders.add({ id: 'order-10' });
    orders.markPaidError = new OrdersUnavailableError();
    const res = await payCard(VISA_OK, 'order-10').expect(503);
    expect(res.body.code).toBe('ORDERS_UNAVAILABLE');
    const list = await http.get('/payments/order/order-10').set('Authorization', ANA).expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ status: 'REFUNDED', message: 'Pago reembolsado automáticamente (simulado)' });
    expect(list.body[0].refundedAt).toEqual(expect.any(String));
    expect(orders.orders.get('order-10')?.status).toBe('PENDING_PAYMENT');
  });

  it('CA-P11 pedido cancelado entre medias: reembolso automático y 409 ORDER_NOT_PAYABLE', async () => {
    orders.add({ id: 'order-11' });
    orders.markPaidError = new OrderNotPayableError();
    expect((await payCard(VISA_OK, 'order-11').expect(409)).body.code).toBe('ORDER_NOT_PAYABLE');
    expect((await attempts('order-11')).map((p) => p.status)).toEqual(['REFUNDED']);
  });

  it('CA-P12 pago propio → 200; ajeno o inexistente → 404; la lista por pedido solo trae los del usuario', async () => {
    orders.add({ id: 'order-12' });
    const paid = await payCard(VISA_OK, 'order-12').expect(201);
    const mine = await http.get(`/payments/${paid.body.id}`).set('Authorization', ANA).expect(200);
    expect(mine.body).toMatchObject({ id: paid.body.id, reference: paid.body.reference, status: 'APPROVED' });
    expect((await http.get(`/payments/${paid.body.id}`).set('Authorization', CARLOS).expect(404)).body.code).toBe('PAYMENT_NOT_FOUND');
    await http.get('/payments/no-existe').set('Authorization', ANA).expect(404);
    expect(await attempts('order-12', CARLOS)).toEqual([]);
    expect(await attempts('order-12', ANA)).toHaveLength(1);
  });

  it('CA-P13 GET /payments/methods devuelve métodos, bancos de prueba y el aviso de simulación', async () => {
    const res = await http.get('/payments/methods').set('Authorization', ANA).expect(200);
    expect(res.body.notice).toBe('Pasarela simulada — proyecto académico. No ingreses datos reales.');
    expect(res.body.methods.map((m: { code: string }) => m.code)).toEqual(['CARD', 'PSE']);
    expect(res.body.banks.map((b: { code: string }) => b.code)).toEqual(['BANCO_APROBADO', 'BANCO_RECHAZADO', 'BANCO_ERROR']);
  });

  it('CA-P14 sin token → 401; más de 10 POST /payments por minuto desde la misma IP → 429', async () => {
    await http.post('/payments').send({ orderId: 'order-1', method: 'PSE', pse: { bankCode: 'BANCO_RECHAZADO' } }).expect(401);
    await http.get('/payments/methods').expect(401);
    await http.get('/payments/methods').set('Authorization', 'Bearer basura').expect(401);

    const ip = '203.0.113.7';
    const body = { orderId: 'order-1', method: 'PSE', pse: { bankCode: 'BANCO_RECHAZADO' } };
    for (let i = 0; i < 10; i += 1) await pay(body, ANA, ip).expect(402);
    const blocked = await pay(body, ANA, ip).expect(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
    await pay(body, ANA, '203.0.113.8').expect(402); // otra IP no está bloqueada
  });

  it('CA-P15 ningún log ni respuesta de error contiene el número completo ni el CVV', async () => {
    // Un error inesperado cuyo mensaje trae el número (por ejemplo, de una librería) también se enmascara.
    orders.add({ id: 'order-15' });
    const repo = app.get(MongoPaymentRepository);
    const original = repo.save.bind(repo);
    repo.save = async () => { throw new Error('Fallo simulado con 4242 4242 4242 4242 y {"cvv":"987"}'); };
    try {
      const res = await payCard(VISA_OK, 'order-15', { cvv: '987' }).expect(500);
      expect(JSON.stringify(res.body)).not.toMatch(/4242|987/);
    } finally {
      repo.save = original;
    }
    await new Promise((resolve) => setTimeout(resolve, 50)); // deja salir los logs pendientes

    expect(captured).toContain('[TARJETA OCULTA]'); // el error sí se registró, pero enmascarado
    const allCards = ['4242424242424242', '4242 4242 4242 4242', '5555555555554444', '5555 5555 5555 4444',
      '4000000000000002', '4000 0000 0000 0002', '4000000000009995', '4000000000000119', '4242424242424241'];
    for (const number of allCards) expect(captured).not.toContain(number);
    expect(captured).not.toMatch(/"?cvv"?\s*[:=]\s*"?\d{3}/i);
  });

  it('maskSensitive oculta números de 13 a 19 dígitos y campos sensibles', () => {
    expect(maskSensitive('tarjeta 4242-4242-4242-4242 ok')).toBe('tarjeta [TARJETA OCULTA] ok');
    expect(maskSensitive('{"number":"5555555555554444","cvv":"123","expMonth":12}')).toBe('{"number":"[OCULTO]","cvv":"[OCULTO]","expMonth":[OCULTO]}');
    expect(maskSensitive("cvv=123 cvc: '456'")).toBe("cvv=[OCULTO] cvc: '[OCULTO]'");
    expect(maskSensitive('pedido UV-ABC12345 por 90000')).toBe('pedido UV-ABC12345 por 90000');
  });
});
