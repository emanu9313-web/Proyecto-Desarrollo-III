/**
 * PROPÓSITO: Pruebas de punta a punta (E2E) del catálogo: levantan la aplicación real (CatalogModule,
 *   controladores, guards, filtro, Mongo y disco) contra un MongoDB temporal y comprueban por HTTP
 *   los criterios de aceptación CA-C01 a CA-C14 de specs/04-catalog-service/spec.md.
 * CAPA: pruebas E2E.
 * SE CONECTA CON: catalog-core.module.ts y configure-app.ts (la misma configuración de producción).
 * LIBRERÍAS:
 *  - @nestjs/testing: arma la aplicación para la prueba y permite reemplazar el seed.
 *  - supertest: hace las peticiones HTTP.
 *  - mongodb-memory-server: MongoDB temporal, sin depender de la base de desarrollo.
 *  - @nestjs/jwt: firma tokens de prueba con el mismo secreto que usa el servicio.
 */
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { mkdtempSync, rmSync } from 'fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { tmpdir } from 'os';
import { join } from 'path';
import request from 'supertest';
import { configureApp } from '../src/configure-app';
import { SeedCatalog } from '../src/infrastructure/seed/seed-catalog';

const JWT_SECRET = 'catalog-e2e-secret-con-mas-de-32-caracteres';
const INTERNAL_KEY = 'catalog-e2e-internal-key';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);

describe('Catalog service HTTP API (CA-C01 a CA-C14)', () => {
  let app: NestExpressApplication;
  let mongo: MongoMemoryServer;
  let uploadsDir: string;
  let http: ReturnType<typeof request>;
  const jwt = new JwtService({ secret: JWT_SECRET });
  const token = (role: string, sub = `user-${role}`) => `Bearer ${jwt.sign({ sub, role })}`;
  const STAFF = token('STAFF');
  const STUDENT = token('STUDENT');
  const TEACHER = token('TEACHER');
  let ropaId: string;

  const createProduct = (body: Record<string, unknown>, auth = STAFF) =>
    http.post('/catalog/products').set('Authorization', auth).send({ categoryId: ropaId, description: 'Prenda de prueba', ...body });
  const stockOf = async (id: string) => (await http.get(`/catalog/products/${id}`).set('Authorization', STAFF)).body.stock as number;
  const internal = () => ({ 'X-Internal-Key': INTERNAL_KEY });

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create({ binary: { version: '7.0.24' } });
    uploadsDir = mkdtempSync(join(tmpdir(), 'catalog-uploads-'));
    Object.assign(process.env, {
      NODE_ENV: 'test',
      MONGO_URI: mongo.getUri('univalle_catalog_test'),
      JWT_SECRET,
      INTERNAL_API_KEY: INTERNAL_KEY,
      UPLOADS_DIR: uploadsDir,
      UPLOADS_PUBLIC_PATH: '/api/catalog/uploads',
      MAX_IMAGE_MB: '1',
      FRONTEND_ORIGIN: 'http://localhost:3000',
    });
    // Se importa DESPUÉS de definir las variables: ConfigModule las valida en cuanto se carga el módulo.
    const { CatalogCoreModule } = await import('../src/catalog-core.module');
    const moduleRef = await Test.createTestingModule({ imports: [CatalogCoreModule] })
      .overrideProvider(SeedCatalog).useValue({}) // las pruebas crean sus propios datos
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());

    const ropa = await http.post('/catalog/categories').set('Authorization', STAFF).send({ name: 'Ropa' }).expect(201);
    ropaId = ropa.body.id;
  }, 120_000);

  afterAll(async () => {
    if (app) await app.close();
    if (mongo) await mongo.stop();
    if (uploadsDir) rmSync(uploadsDir, { recursive: true, force: true });
  }, 30_000);

  it('GET /health responde ok sin token', async () => {
    await http.get('/health').expect(200, { status: 'ok' });
  });

  it('CA-C01 lista paginada que solo muestra productos activos a STUDENT y TEACHER', async () => {
    await createProduct({ sku: 'LIS-1', name: 'Camiseta listado', price: 30000, stock: 5 }).expect(201);
    const off = await createProduct({ sku: 'LIS-2', name: 'Camiseta retirada', price: 30000, stock: 5 }).expect(201);
    await http.delete(`/catalog/products/${off.body.id}`).set('Authorization', STAFF).expect(204);

    for (const auth of [STUDENT, TEACHER]) {
      const res = await http.get('/catalog/products?limit=50').set('Authorization', auth).expect(200);
      expect(res.body).toMatchObject({ page: 1, limit: 50 });
      expect(res.body.totalPages).toBe(Math.ceil(res.body.total / 50));
      expect(res.body.items.every((p: { isActive: boolean }) => p.isActive)).toBe(true);
      expect(res.body.items.map((p: { sku: string }) => p.sku)).not.toContain('LIS-2');
    }
    const staff = await http.get('/catalog/products?limit=50&includeInactive=true').set('Authorization', STAFF).expect(200);
    expect(staff.body.items.map((p: { sku: string }) => p.sku)).toContain('LIS-2');
  });

  it('CA-C01 filtra por texto, categoría y precio, y ordena', async () => {
    const papeleria = await http.post('/catalog/categories').set('Authorization', STAFF).send({ name: 'Papelería' }).expect(201);
    await createProduct({ sku: 'FIL-1', name: 'Cuaderno argollado', description: 'Hojas cuadriculadas', price: 15000, categoryId: papeleria.body.id }).expect(201);
    await createProduct({ sku: 'FIL-2', name: 'Agenda académica', description: 'Calendario del semestre', price: 28000, categoryId: papeleria.body.id }).expect(201);

    const byText = await http.get('/catalog/products?query=cuaderno').set('Authorization', STUDENT).expect(200);
    expect(byText.body.items.map((p: { sku: string }) => p.sku)).toEqual(['FIL-1']);
    const byCategory = await http.get(`/catalog/products?categoryId=${papeleria.body.id}&sort=price_desc`).set('Authorization', STUDENT).expect(200);
    expect(byCategory.body.items.map((p: { sku: string }) => p.sku)).toEqual(['FIL-2', 'FIL-1']);
    const byPrice = await http.get(`/catalog/products?categoryId=${papeleria.body.id}&minPrice=20000`).set('Authorization', STUDENT).expect(200);
    expect(byPrice.body.items.map((p: { sku: string }) => p.sku)).toEqual(['FIL-2']);
    await http.get('/catalog/products?limit=51').set('Authorization', STUDENT).expect(400);
  });

  it('CA-C02 detalle con categoría; 404 si no existe o está inactivo para no-STAFF', async () => {
    const p = await createProduct({ sku: 'DET-1', name: 'Sudadera detalle', price: 89000, stock: 3 }).expect(201);
    const detail = await http.get(`/catalog/products/${p.body.id}`).set('Authorization', STUDENT).expect(200);
    expect(detail.body).toMatchObject({ sku: 'DET-1', stock: 3, category: { id: ropaId, name: 'Ropa', slug: 'ropa' } });

    const missing = await http.get('/catalog/products/no-existe').set('Authorization', STUDENT).expect(404);
    expect(missing.body.code).toBe('PRODUCT_NOT_FOUND');

    await http.delete(`/catalog/products/${p.body.id}`).set('Authorization', STAFF).expect(204);
    expect((await http.get(`/catalog/products/${p.body.id}`).set('Authorization', STUDENT).expect(404)).body.code).toBe('PRODUCT_NOT_FOUND');
    expect((await http.get(`/catalog/products/${p.body.id}`).set('Authorization', STAFF).expect(200)).body.isActive).toBe(false);
  });

  it('CA-C03 solo STAFF crea productos; STUDENT y TEACHER reciben 403', async () => {
    const created = await createProduct({ sku: 'NEW-1', name: 'Gorra nueva', price: 38000, stock: 10 }).expect(201);
    expect(created.body).toMatchObject({ sku: 'NEW-1', isActive: true, stock: 10, imageUrls: [] });
    for (const auth of [STUDENT, TEACHER]) {
      const res = await createProduct({ sku: 'NEW-2', name: 'Gorra prohibida', price: 1000 }, auth).expect(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }
    await http.post('/catalog/categories').set('Authorization', STUDENT).send({ name: 'Otra' }).expect(403);
  });

  it('CA-C04 SKU duplicado (aunque cambien mayúsculas) → 409 DUPLICATE_SKU', async () => {
    await createProduct({ sku: 'DUP-1', name: 'Original', price: 1000 }).expect(201);
    const res = await createProduct({ sku: 'dup-1', name: 'Copia', price: 1000 }).expect(409);
    expect(res.body.code).toBe('DUPLICATE_SKU');
  });

  it('CA-C05 precio o nombre inválidos → 400 con detalle; categoría inexistente → 404', async () => {
    const decimal = await createProduct({ sku: 'VAL-1', name: 'Producto válido', price: 10.5 }).expect(400);
    expect(decimal.body.code).toBe('VALIDATION_ERROR');
    expect(decimal.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ property: 'price' })]));
    await createProduct({ sku: 'VAL-1', name: 'Producto válido', price: 0 }).expect(400);
    await createProduct({ sku: 'VAL-1', name: 'ab', price: 1000 }).expect(400);
    await createProduct({ sku: 'VAL-1', name: 'Producto válido', price: 1000, extra: true }).expect(400);
    const noCategory = await createProduct({ sku: 'VAL-1', name: 'Producto válido', price: 1000, categoryId: 'no-existe' }).expect(404);
    expect(noCategory.body.code).toBe('CATEGORY_NOT_FOUND');
  });

  it('CA-C06 sin token o con token inválido o vencido → 401', async () => {
    await http.get('/catalog/products').expect(401);
    await http.get('/catalog/products').set('Authorization', 'Bearer basura').expect(401);
    const expired = jwt.sign({ sub: 'u', role: 'STUDENT' }, { expiresIn: -10 });
    const res = await http.get('/catalog/products').set('Authorization', `Bearer ${expired}`).expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
    await http.get('/catalog/categories').expect(401);
  });

  it('CA-C07 un ajuste que dejaría el stock negativo → 409 y el stock no cambia', async () => {
    const p = await createProduct({ sku: 'INV-1', name: 'Termo inventario', price: 52000, stock: 4 }).expect(201);
    const up = await http.patch(`/catalog/products/${p.body.id}/inventory`).set('Authorization', STAFF).send({ delta: 6 }).expect(200);
    expect(up.body.stock).toBe(10);
    const res = await http.patch(`/catalog/products/${p.body.id}/inventory`).set('Authorization', STAFF).send({ delta: -11 }).expect(409);
    expect(res.body.code).toBe('INSUFFICIENT_STOCK');
    expect(await stockOf(p.body.id)).toBe(10);
    await http.patch(`/catalog/products/${p.body.id}/inventory`).set('Authorization', STAFF).send({ delta: 0 }).expect(400);
    await http.patch(`/catalog/products/${p.body.id}/inventory`).set('Authorization', STUDENT).send({ delta: 1 }).expect(403);
  });

  it('CA-C08 un producto desactivado no se lista ni se puede reservar', async () => {
    const p = await createProduct({ sku: 'OFF-1', name: 'Llavero retirado', price: 10000, stock: 5 }).expect(201);
    await http.delete(`/catalog/products/${p.body.id}`).set('Authorization', STAFF).expect(204);
    const list = await http.get('/catalog/products?limit=50').set('Authorization', STUDENT).expect(200);
    expect(list.body.items.map((x: { id: string }) => x.id)).not.toContain(p.body.id);
    const res = await http.post('/internal/inventory/reserve').set(internal())
      .send({ reservationId: 'off-order', items: [{ productId: p.body.id, quantity: 1 }] }).expect(409);
    expect(res.body).toMatchObject({ code: 'PRODUCT_UNAVAILABLE', details: { productIds: [p.body.id] } });
  });

  it('CA-C09 imágenes: PNG/JPG/WebP reales hasta MAX_IMAGE_MB; otro tipo → 415; más grande → 413', async () => {
    const p = await createProduct({ sku: 'IMG-1', name: 'Botella con foto', price: 29000 }).expect(201);
    const ok = await http.post(`/catalog/products/${p.body.id}/images`).set('Authorization', STAFF)
      .attach('file', PNG, { filename: 'foto.png', contentType: 'image/png' }).expect(201);
    const url: string = ok.body.imageUrls[0];
    expect(url).toMatch(/^\/api\/catalog\/uploads\/[0-9a-f-]{36}\.png$/);
    // El navegador la pide sin token (vía Gateway); aquí se pide directo al servicio.
    const file = await http.get(url.replace('/api', '')).expect(200);
    expect(file.headers['content-type']).toContain('image/png');

    const fake = await http.post(`/catalog/products/${p.body.id}/images`).set('Authorization', STAFF)
      .attach('file', Buffer.from('esto no es una imagen'), { filename: 'falsa.png', contentType: 'image/png' }).expect(415);
    expect(fake.body.code).toBe('UNSUPPORTED_IMAGE_TYPE');
    const big = Buffer.concat([PNG, Buffer.alloc(1024 * 1024 + 10)]);
    const tooBig = await http.post(`/catalog/products/${p.body.id}/images`).set('Authorization', STAFF)
      .attach('file', big, { filename: 'grande.png', contentType: 'image/png' }).expect(413);
    expect(tooBig.body.code).toBe('IMAGE_TOO_LARGE');
    await http.post(`/catalog/products/${p.body.id}/images`).set('Authorization', STUDENT)
      .attach('file', PNG, { filename: 'foto.png', contentType: 'image/png' }).expect(403);
  });

  it('CA-C10 reserve es todo o nada e indica los productos afectados', async () => {
    const a = await createProduct({ sku: 'RES-A', name: 'Producto A reserva', price: 1000, stock: 5 }).expect(201);
    const b = await createProduct({ sku: 'RES-B', name: 'Producto B reserva', price: 1000, stock: 1 }).expect(201);
    const res = await http.post('/internal/inventory/reserve').set(internal())
      .send({ reservationId: 'order-all-or-nothing', items: [{ productId: a.body.id, quantity: 2 }, { productId: b.body.id, quantity: 2 }] }).expect(409);
    expect(res.body).toMatchObject({ code: 'INSUFFICIENT_STOCK', details: { productIds: [b.body.id] } });
    expect(await stockOf(a.body.id)).toBe(5);
    expect(await stockOf(b.body.id)).toBe(1);
  });

  it('CA-C11 reserve con el mismo reservationId es idempotente', async () => {
    const p = await createProduct({ sku: 'IDE-1', name: 'Producto idempotente', price: 1000, stock: 5 }).expect(201);
    const body = { reservationId: 'order-idem', items: [{ productId: p.body.id, quantity: 2 }] };
    expect((await http.post('/internal/inventory/reserve').set(internal()).send(body).expect(200)).body).toEqual({ reservationId: 'order-idem', status: 'RESERVED' });
    await http.post('/internal/inventory/reserve').set(internal()).send(body).expect(200);
    expect(await stockOf(p.body.id)).toBe(3);

    const batch = await http.get(`/internal/products?ids=${p.body.id},no-existe`).set(internal()).expect(200);
    expect(batch.body).toEqual([{ id: p.body.id, sku: 'IDE-1', name: 'Producto idempotente', price: 1000, imageUrl: null, stock: 3, isActive: true }]);
  });

  it('CA-C12 release repone una sola vez', async () => {
    const p = await createProduct({ sku: 'REL-1', name: 'Producto liberado', price: 1000, stock: 5 }).expect(201);
    await http.post('/internal/inventory/reserve').set(internal()).send({ reservationId: 'order-rel', items: [{ productId: p.body.id, quantity: 3 }] }).expect(200);
    expect(await stockOf(p.body.id)).toBe(2);
    expect((await http.post('/internal/inventory/release').set(internal()).send({ reservationId: 'order-rel' }).expect(200)).body)
      .toEqual({ reservationId: 'order-rel', status: 'RELEASED' });
    await http.post('/internal/inventory/release').set(internal()).send({ reservationId: 'order-rel' }).expect(200);
    expect(await stockOf(p.body.id)).toBe(5);
  });

  it('CA-C13 /internal/* sin X-Internal-Key válida → 403', async () => {
    const noKey = await http.post('/internal/inventory/reserve').send({ reservationId: 'x', items: [{ productId: 'a', quantity: 1 }] }).expect(403);
    expect(noKey.body.code).toBe('FORBIDDEN');
    await http.get('/internal/products?ids=a').set('X-Internal-Key', 'clave-equivocada').expect(403);
    // Un token de STAFF tampoco sirve: lo interno es solo entre servicios.
    await http.post('/internal/inventory/release').set('Authorization', STAFF).send({ reservationId: 'x' }).expect(403);
  });

  it('CA-C14 dos reservas concurrentes sobre la última unidad: solo una tiene éxito', async () => {
    const p = await createProduct({ sku: 'LAST-1', name: 'Última unidad', price: 1000, stock: 1 }).expect(201);
    const reserveFor = (orderId: string) => http.post('/internal/inventory/reserve').set(internal())
      .send({ reservationId: orderId, items: [{ productId: p.body.id, quantity: 1 }] });
    const results = await Promise.all([reserveFor('race-1'), reserveFor('race-2'), reserveFor('race-3')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(await stockOf(p.body.id)).toBe(0);
  });

  it('gestiona categorías: lista ordenada, edición y nombre duplicado → 409', async () => {
    const acc = await http.post('/catalog/categories').set('Authorization', STAFF).send({ name: 'Accesorios', description: 'Varios' }).expect(201);
    await http.post('/catalog/categories').set('Authorization', STAFF).send({ name: 'ROPA' }).expect(409);
    const edited = await http.put(`/catalog/categories/${acc.body.id}`).set('Authorization', STAFF).send({ name: 'Accesorios de campus' }).expect(200);
    expect(edited.body.slug).toBe('accesorios-de-campus');
    const list = await http.get('/catalog/categories').set('Authorization', STUDENT).expect(200);
    const names = list.body.map((c: { name: string }) => c.name);
    expect(names).toEqual([...names].sort((x: string, y: string) => x.localeCompare(y)));
  });
});
