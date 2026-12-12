/**
 * PROPÓSITO: Dobles de prueba de los puertos de pedidos. El FakeCatalogGateway simula a catalog-service
 *   (productos, stock, reservas idempotentes y caídas) para probar la saga del checkout sin red.
 * CAPA: pruebas (implementan puertos de application).
 * SE CONECTA CON: application/ports/orders.ports.ts y las pruebas de los casos de uso.
 * LIBRERÍAS: ninguna.
 */
import { Cart } from '../../src/domain/entities/cart.entity';
import { Order } from '../../src/domain/entities/order.entity';
import {
  CatalogUnavailableError, InsufficientStockError, ProductUnavailableError,
} from '../../src/domain/errors/orders.errors';
import type {
  CartRepository, CatalogGateway, CatalogProduct, Clock, IdGenerator, OrderRepository, Page, PageRequest, ReserveItem,
} from '../../src/application/ports/orders.ports';

export class InMemoryCartRepository implements CartRepository {
  readonly rows = new Map<string, ReturnType<Cart['toSnapshot']>>();
  failSave = false;

  async findByUserId(userId: string) {
    const row = this.rows.get(userId);
    return row ? Cart.restore(row) : null;
  }
  async save(cart: Cart) {
    if (this.failSave) throw new Error('Fallo simulado al guardar el carrito');
    this.rows.set(cart.userId, cart.toSnapshot());
  }
  async delete(userId: string) {
    this.rows.delete(userId);
  }
}

export class InMemoryOrderRepository implements OrderRepository {
  readonly rows = new Map<string, ReturnType<Order['toSnapshot']>>();
  failSave = false;

  async save(order: Order) {
    if (this.failSave) throw new Error('Fallo simulado al guardar el pedido');
    this.rows.set(order.id, order.toSnapshot());
  }
  async findById(id: string) {
    const row = this.rows.get(id);
    return row ? Order.restore(row) : null;
  }
  async findByIdAndUser(id: string, userId: string) {
    const row = this.rows.get(id);
    return row && row.userId === userId ? Order.restore(row) : null;
  }
  async listByUser(userId: string, page: PageRequest): Promise<Page<Order>> {
    const rows = [...this.rows.values()].filter((r) => r.userId === userId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const items = rows.slice((page.page - 1) * page.limit, page.page * page.limit).map((r) => Order.restore(r));
    return { items, page: page.page, limit: page.limit, total: rows.length, totalPages: Math.ceil(rows.length / page.limit) };
  }
}

/** Simula a catalog-service con las mismas reglas: todo o nada e idempotencia por reservationId. */
export class FakeCatalogGateway implements CatalogGateway {
  readonly products = new Map<string, CatalogProduct>();
  readonly reservations = new Map<string, { items: ReserveItem[]; status: 'RESERVED' | 'RELEASED' }>();
  readonly calls: string[] = [];
  down = false;
  failRelease = false;

  add(product: Partial<CatalogProduct> & { id: string }) {
    this.products.set(product.id, { sku: `SKU-${product.id}`, name: `Producto ${product.id}`, price: 10000, imageUrl: null, stock: 10, isActive: true, ...product });
  }

  stockOf(id: string) {
    return this.products.get(id)?.stock;
  }

  async getProductsByIds(ids: string[]) {
    this.calls.push(`get:${ids.join(',')}`);
    if (this.down) throw new CatalogUnavailableError();
    return ids.map((id) => this.products.get(id)).filter((p): p is CatalogProduct => !!p).map((p) => ({ ...p }));
  }

  async reserve(reservationId: string, items: ReserveItem[]) {
    this.calls.push(`reserve:${reservationId}`);
    if (this.down) throw new CatalogUnavailableError();
    if (this.reservations.get(reservationId)?.status === 'RESERVED') return;
    const unavailable = items.filter((i) => !this.products.get(i.productId)?.isActive).map((i) => i.productId);
    if (unavailable.length) throw new ProductUnavailableError(unavailable);
    const short = items.filter((i) => this.products.get(i.productId)!.stock < i.quantity).map((i) => i.productId);
    if (short.length) throw new InsufficientStockError(short);
    for (const i of items) this.products.get(i.productId)!.stock -= i.quantity;
    this.reservations.set(reservationId, { items, status: 'RESERVED' });
  }

  async release(reservationId: string) {
    this.calls.push(`release:${reservationId}`);
    if (this.down || this.failRelease) throw new CatalogUnavailableError();
    const r = this.reservations.get(reservationId);
    if (!r || r.status === 'RELEASED') return;
    for (const i of r.items) this.products.get(i.productId)!.stock += i.quantity;
    r.status = 'RELEASED';
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private n = 0;
  next() {
    this.n += 1;
    return `order-${this.n}`;
  }
  orderNumber() {
    return `UV-${String(this.n).padStart(8, '0')}`;
  }
}

export class FixedClock implements Clock {
  constructor(public current = new Date('2026-12-11T15:00:00.000Z')) {}
  now() {
    return this.current;
  }
  advance(minutes: number) {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}
