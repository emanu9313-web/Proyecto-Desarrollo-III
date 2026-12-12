/**
 * PROPÓSITO: Pruebas E2E de pedidos: levantan la aplicación real (OrdersCoreModule, controladores, guards,
 *   filtro y MongoDB temporal) y recorren por HTTP los criterios CA-O01 a CA-O18 de
 *   specs/05-orders-service/spec.md. Catálogo se reemplaza por FakeCatalogGateway: así las pruebas no
 *   dependen de otro servicio y pueden simular sus caídas.
 * CAPA: pruebas E2E.
 * SE CONECTA CON: orders-core.module.ts, configure-app.ts y test/fakes/in-memory.ts.
 * LIBRERÍAS:
 *  - @nestjs/testing: arma la aplicación y reemplaza el puerto CATALOG_GATEWAY.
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
import { CATALOG_GATEWAY } from '../src/application/ports/orders.ports';
import { configureApp } from '../src/configure-app';
import { MongoOrderRepository } from '../src/infrastructure/persistence/mongo-orders.repositories';
import { FakeCatalogGateway } from './fakes/in-memory';

const JWT_SECRET = 'orders-e2e-secret-con-mas-de-32-caracteres';
const INTERNAL_KEY = 'orders-e2e-internal-key';

describe('Orders service HTTP API (CA-O01 a CA-O18)', () => {
  let app: INestApplication;
  let mongo: MongoMemoryServer;
  let http: ReturnType<typeof request>;
  const catalog = new FakeCatalogGateway();
  const jwt = new JwtService({ secret: JWT_SECRET });
  const ANA = `Bearer ${jwt.sign({ sub: 'user-ana', role: 'STUDENT' })}`;
  const CARLOS = `Bearer ${jwt.sign({ sub: 'user-carlos', role: 'TEACHER' })}`;
  const internal = { 'X-Internal-Key': INTERNAL_KEY };
  const PICKUP = { deliveryMethod: 'PICKUP_ON_CAMPUS' };

  const addItem = (auth: string, productId: string, quantity: number) =>
    http.post('/orders/cart/items').set('Authorization', auth).send({ productId, quantity });
  const checkout = (auth: string, body: object = PICKUP) => http.post('/orders/checkout').set('Authorization', auth).send(body);

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create({ binary: { version: '7.0.24' } });
    Object.assign(process.env, {
      NODE_ENV: 'test',
      MONGO_URI: mongo.getUri('univalle_orders_test'),
      JWT_SECRET,
      INTERNAL_API_KEY: INTERNAL_KEY,
      CATALOG_SERVICE_URL: 'http://catalogo-simulado:3002',
      FRONTEND_ORIGIN: 'http://localhost:3000',
    });
    // Se importa después de definir las variables: ConfigModule las valida al cargar el módulo.
    const { OrdersCoreModule } = await import('../src/orders-core.module');
    const moduleRef = await Test.createTestingModule({ imports: [OrdersCoreModule] })
      .overrideProvider(CATALOG_GATEWAY).useValue(catalog)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
  }, 120_000);

  afterAll(async () => {
    if (app) await app.close();
    if (mongo) await mongo.stop();
  }, 30_000);

  beforeEach(async () => {
    catalog.down = false;
    catalog.failRelease = false;
    catalog.products.clear();
    catalog.add({ id: 'cam', name: 'Camiseta Univalle', price: 45000, stock: 5, imageUrl: '/api/catalog/uploads/cam.png' });
    catalog.add({ id: 'gor', name: 'Gorra Univalle', price: 38000, stock: 2 });
    catalog.add({ id: 'off', name: 'Producto retirado', isActive: false });
    await http.delete('/orders/cart').set('Authorization', ANA);
    await http.delete('/orders/cart').set('Authorization', CARLOS);
  });

  it('GET /health responde ok sin token', async () => {
    await http.get('/health').expect(200, { status: 'ok' });
  });

  it('CA-O01 sin carrito previo devuelve un carrito vacío', async () => {
    const res = await http.get('/orders/cart').set('Authorization', ANA).expect(200);
    expect(res.body).toEqual({ items: [], itemCount: 0, total: 0, updatedAt: null });
  });

  it('CA-O02 agregar un producto válido y sumar cantidades con tope 10', async () => {
    catalog.products.get('cam')!.stock = 50;
    const first = await addItem(ANA, 'cam', 2).expect(200);
    expect(first.body.items[0]).toMatchObject({ productId: 'cam', name: 'Camiseta Univalle', unitPrice: 45000, quantity: 2, subtotal: 90000 });
    await addItem(ANA, 'cam', 5).expect(200);
    const capped = await addItem(ANA, 'cam', 9).expect(200);
    expect(capped.body.items[0].quantity).toBe(10);
    expect(capped.body.itemCount).toBe(10);
  });

  it('CA-O03 producto inactivo → 409 PRODUCT_UNAVAILABLE; inexistente → 404 PRODUCT_NOT_FOUND', async () => {
    expect((await addItem(ANA, 'off', 1).expect(409)).body.code).toBe('PRODUCT_UNAVAILABLE');
    expect((await addItem(ANA, 'no-existe', 1).expect(404)).body.code).toBe('PRODUCT_NOT_FOUND');
  });

  it('CA-O04 cantidad mayor al stock → 409 INSUFFICIENT_STOCK (al agregar y al actualizar)', async () => {
    expect((await addItem(ANA, 'gor', 3).expect(409)).body.code).toBe('INSUFFICIENT_STOCK');
    await addItem(ANA, 'gor', 1).expect(200);
    const res = await http.patch('/orders/cart/items/gor').set('Authorization', ANA).send({ quantity: 3 }).expect(409);
    expect(res.body.code).toBe('INSUFFICIENT_STOCK');
    expect((await http.patch('/orders/cart/items/gor').set('Authorization', ANA).send({ quantity: 2 }).expect(200)).body.items[0].quantity).toBe(2);
  });

  it('CA-O05 cantidad 0, negativa o no entera → 400', async () => {
    for (const quantity of [0, -1, 1.5, 11, '2']) {
      const res = await addItem(ANA, 'cam', quantity as number).expect(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }
    await http.patch('/orders/cart/items/cam').set('Authorization', ANA).send({ quantity: 0 }).expect(400);
  });

  it('CA-O06 un usuario nunca ve ni modifica el carrito o pedidos de otro (siempre se usa el sub del token)', async () => {
    await addItem(ANA, 'cam', 1).expect(200);
    // Un userId en el body se rechaza: el usuario solo sale del token.
    await http.post('/orders/cart/items').set('Authorization', CARLOS).send({ productId: 'gor', quantity: 1, userId: 'user-ana' }).expect(400);
    expect((await http.get('/orders/cart').set('Authorization', CARLOS).expect(200)).body.items).toEqual([]);
    await http.delete('/orders/cart/items/cam').set('Authorization', CARLOS).expect(200);
    expect((await http.get('/orders/cart').set('Authorization', ANA).expect(200)).body.items).toHaveLength(1);
    const order = await checkout(ANA).expect(201);
    expect((await http.get(`/orders/${order.body.id}`).set('Authorization', CARLOS).expect(404)).body.code).toBe('ORDER_NOT_FOUND');
    await http.post(`/orders/${order.body.id}/cancel`).set('Authorization', CARLOS).expect(404);
  });

  it('CA-O07 checkout con carrito vacío → 409 EMPTY_CART', async () => {
    expect((await checkout(ANA).expect(409)).body.code).toBe('EMPTY_CART');
  });

  it('CA-O08 checkout exitoso: 201, PENDING_PAYMENT, precios actuales, stock descontado y carrito vacío', async () => {
    await addItem(ANA, 'cam', 2).expect(200);
    await addItem(ANA, 'gor', 1).expect(200);
    catalog.products.get('cam')!.price = 50000; // el precio cambió después de agregarlo
    const res = await checkout(ANA, { ...PICKUP, notes: 'Recojo en la tarde' }).expect(201);
    expect(res.body).toMatchObject({ status: 'PENDING_PAYMENT', total: 2 * 50000 + 38000, deliveryMethod: 'PICKUP_ON_CAMPUS', notes: 'Recojo en la tarde' });
    expect(res.body.orderNumber).toMatch(/^UV-[A-Z0-9]{8}$/);
    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(catalog.stockOf('cam')).toBe(3);
    expect(catalog.stockOf('gor')).toBe(1);
    expect((await http.get('/orders/cart').set('Authorization', ANA).expect(200)).body.items).toEqual([]);
  });

  it('CA-O09 checkout con stock insuficiente: 409, sin pedido, stock y carrito intactos', async () => {
    await addItem(ANA, 'gor', 2).expect(200);
    catalog.products.get('gor')!.stock = 1;
    const before = (await http.get('/orders').set('Authorization', ANA)).body.total;
    const res = await checkout(ANA).expect(409);
    expect(res.body).toMatchObject({ code: 'INSUFFICIENT_STOCK', details: { productIds: ['gor'] } });
    expect((await http.get('/orders').set('Authorization', ANA)).body.total).toBe(before);
    expect(catalog.stockOf('gor')).toBe(1);
    expect((await http.get('/orders/cart').set('Authorization', ANA)).body.items).toHaveLength(1);
  });

  it('CA-O10 Catálogo caído: 503 CATALOG_UNAVAILABLE, sin pedido, y ver el carrito sigue funcionando', async () => {
    await addItem(ANA, 'cam', 1).expect(200);
    catalog.down = true;
    expect((await checkout(ANA).expect(503)).body.code).toBe('CATALOG_UNAVAILABLE');
    expect((await addItem(ANA, 'cam', 1).expect(503)).body.code).toBe('CATALOG_UNAVAILABLE');
    const cart = await http.get('/orders/cart').set('Authorization', ANA).expect(200);
    expect(cart.body.items[0].quantity).toBe(1);
  });

  it('CA-O11 si falla al guardar el pedido tras reservar, se libera la reserva y responde 500', async () => {
    await addItem(ANA, 'cam', 2).expect(200);
    const repo = app.get(MongoOrderRepository);
    const original = repo.save.bind(repo);
    repo.save = async () => { throw new Error('Fallo simulado de MongoDB'); };
    try {
      const res = await checkout(ANA).expect(500);
      expect(res.body.code).toBe('INTERNAL_SERVER_ERROR');
    } finally {
      repo.save = original;
    }
    expect(catalog.calls.at(-1)).toMatch(/^release:/);
    expect(catalog.stockOf('cam')).toBe(5);
    expect((await http.get('/orders/cart').set('Authorization', ANA)).body.items).toHaveLength(1);
  });

  it('CA-O12 historial propio paginado, del más nuevo al más antiguo', async () => {
    await addItem(CARLOS, 'cam', 1).expect(200);
    const first = await checkout(CARLOS).expect(201);
    await addItem(CARLOS, 'gor', 1).expect(200);
    const second = await checkout(CARLOS).expect(201);
    const page1 = await http.get('/orders?limit=1').set('Authorization', CARLOS).expect(200);
    expect(page1.body).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });
    expect(page1.body.items[0].id).toBe(second.body.id);
    const page2 = await http.get('/orders?limit=1&page=2').set('Authorization', CARLOS).expect(200);
    expect(page2.body.items[0].id).toBe(first.body.id);
    expect((await http.get(`/orders/${first.body.id}`).set('Authorization', CARLOS).expect(200)).body.id).toBe(first.body.id);
    await http.get('/orders?limit=100').set('Authorization', CARLOS).expect(400);
  });

  it('CA-O13 cancelar un pedido pendiente repone el stock y es idempotente; uno pagado → 409', async () => {
    await addItem(ANA, 'cam', 2).expect(200);
    const order = await checkout(ANA).expect(201);
    expect(catalog.stockOf('cam')).toBe(3);
    const cancelled = await http.post(`/orders/${order.body.id}/cancel`).set('Authorization', ANA).expect(200);
    expect(cancelled.body.status).toBe('CANCELLED');
    expect(catalog.stockOf('cam')).toBe(5);
    await http.post(`/orders/${order.body.id}/cancel`).set('Authorization', ANA).expect(200);
    expect(catalog.stockOf('cam')).toBe(5);

    await addItem(ANA, 'cam', 1).expect(200);
    const paid = await checkout(ANA).expect(201);
    await http.post(`/internal/orders/${paid.body.id}/mark-paid`).set(internal).send({ paymentId: 'pay-1', paymentReference: 'PAY-AAAA1111' }).expect(200);
    expect((await http.post(`/orders/${paid.body.id}/cancel`).set('Authorization', ANA).expect(409)).body.code).toBe('INVALID_ORDER_STATE');
  });

  it('CA-O14 si Catálogo no puede liberar al cancelar, el pedido sigue pendiente y responde 503', async () => {
    await addItem(ANA, 'cam', 1).expect(200);
    const order = await checkout(ANA).expect(201);
    catalog.failRelease = true;
    expect((await http.post(`/orders/${order.body.id}/cancel`).set('Authorization', ANA).expect(503)).body.code).toBe('CATALOG_UNAVAILABLE');
    expect((await http.get(`/orders/${order.body.id}`).set('Authorization', ANA)).body.status).toBe('PENDING_PAYMENT');
  });

  it('CA-O15 sin token o con token inválido → 401 en todas las rutas públicas', async () => {
    await http.get('/orders/cart').expect(401);
    await http.post('/orders/cart/items').send({ productId: 'cam', quantity: 1 }).expect(401);
    await http.post('/orders/checkout').send(PICKUP).expect(401);
    await http.get('/orders').expect(401);
    const res = await http.get('/orders').set('Authorization', 'Bearer basura').expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('CA-O16 GET /internal/orders/:id con clave → { id, userId, total, status }; sin clave → 403', async () => {
    await addItem(ANA, 'cam', 1).expect(200);
    const order = await checkout(ANA).expect(201);
    const res = await http.get(`/internal/orders/${order.body.id}`).set(internal).expect(200);
    expect(res.body).toEqual({ id: order.body.id, userId: 'user-ana', total: 45000, status: 'PENDING_PAYMENT' });
    expect((await http.get(`/internal/orders/${order.body.id}`).expect(403)).body.code).toBe('FORBIDDEN');
    await http.get(`/internal/orders/${order.body.id}`).set('X-Internal-Key', 'otra').expect(403);
    await http.get(`/internal/orders/${order.body.id}`).set('Authorization', ANA).expect(403);
  });

  it('CA-O17 mark-paid sobre un pedido pendiente → PAID con datos del pago; repetir es idempotente', async () => {
    await addItem(ANA, 'cam', 1).expect(200);
    const order = await checkout(ANA).expect(201);
    const body = { paymentId: 'pay-9', paymentReference: 'PAY-ZZZZ9999' };
    expect((await http.post(`/internal/orders/${order.body.id}/mark-paid`).set(internal).send(body).expect(200)).body).toEqual({ id: order.body.id, status: 'PAID' });
    await http.post(`/internal/orders/${order.body.id}/mark-paid`).set(internal).send(body).expect(200);
    const detail = await http.get(`/orders/${order.body.id}`).set('Authorization', ANA).expect(200);
    expect(detail.body).toMatchObject({ status: 'PAID', paymentId: 'pay-9', paymentReference: 'PAY-ZZZZ9999' });
    expect(detail.body.paidAt).toEqual(expect.any(String));
  });

  it('CA-O18 mark-paid: cancelado → 409 ORDER_NOT_PAYABLE; pagado con otro pago → 409 ORDER_ALREADY_PAID; inexistente → 404', async () => {
    await addItem(ANA, 'cam', 1).expect(200);
    const cancelled = await checkout(ANA).expect(201);
    await http.post(`/orders/${cancelled.body.id}/cancel`).set('Authorization', ANA).expect(200);
    const notPayable = await http.post(`/internal/orders/${cancelled.body.id}/mark-paid`).set(internal).send({ paymentId: 'p1', paymentReference: 'PAY-A' }).expect(409);
    expect(notPayable.body.code).toBe('ORDER_NOT_PAYABLE');

    await addItem(ANA, 'cam', 1).expect(200);
    const paid = await checkout(ANA).expect(201);
    await http.post(`/internal/orders/${paid.body.id}/mark-paid`).set(internal).send({ paymentId: 'p2', paymentReference: 'PAY-B' }).expect(200);
    const already = await http.post(`/internal/orders/${paid.body.id}/mark-paid`).set(internal).send({ paymentId: 'p3', paymentReference: 'PAY-C' }).expect(409);
    expect(already.body.code).toBe('ORDER_ALREADY_PAID');

    expect((await http.post('/internal/orders/no-existe/mark-paid').set(internal).send({ paymentId: 'p4', paymentReference: 'PAY-D' }).expect(404)).body.code).toBe('ORDER_NOT_FOUND');
  });

  it('valida el cuerpo del checkout y no hay endpoint público para marcar como pagado', async () => {
    await addItem(ANA, 'cam', 1).expect(200);
    await checkout(ANA, { deliveryMethod: 'DOMICILIO' }).expect(400);
    await checkout(ANA, { ...PICKUP, total: 1 }).expect(400); // el cliente no puede mandar precios ni total
    await http.post('/orders/x/mark-paid').set('Authorization', ANA).send({ paymentId: 'p', paymentReference: 'r' }).expect(404);
  });
});
