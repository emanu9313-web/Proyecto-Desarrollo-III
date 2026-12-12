/**
 * PROPÓSITO: Adaptadores en memoria de los puertos del catálogo, para probar los casos de uso
 *   sin MongoDB, sin disco y sin red. Son intercambiables con los adaptadores reales (Liskov).
 * CAPA: pruebas (implementan puertos de application).
 * SE CONECTA CON: application/ports/catalog.ports.ts y las pruebas *.spec.ts de los casos de uso.
 * LIBRERÍAS: ninguna.
 */
import { Category } from '../../src/domain/entities/category.entity';
import { InventoryReservation } from '../../src/domain/entities/inventory-reservation.entity';
import { Product } from '../../src/domain/entities/product.entity';
import type {
  CategoryRepository, Clock, IdGenerator, ImageFile, ImageStorage, InventoryReservationRepository,
  Page, PageRequest, ProductRepository, ProductSearchFilters,
} from '../../src/application/ports/catalog.ports';

/** Guarda copias (snapshots) para que la prueba no comparta objetos con el caso de uso, como una BD real. */
export class InMemoryProductRepository implements ProductRepository {
  readonly rows = new Map<string, ReturnType<Product['toSnapshot']>>();
  /** Permite simular un fallo de la base de datos en una llamada concreta a adjustStock. */
  failAdjustOnCall: number | null = null;
  adjustCalls = 0;

  async findById(id: string) {
    const row = this.rows.get(id);
    return row ? Product.restore(row) : null;
  }

  async findByIds(ids: string[]) {
    return ids.map((id) => this.rows.get(id)).filter((r) => r !== undefined).map((r) => Product.restore(r));
  }

  async findBySku(sku: string) {
    const row = [...this.rows.values()].find((r) => r.sku === sku);
    return row ? Product.restore(row) : null;
  }

  async search(filters: ProductSearchFilters, page: PageRequest): Promise<Page<Product>> {
    const q = filters.query?.toLowerCase();
    let rows = [...this.rows.values()].filter((r) =>
      (filters.includeInactive || r.isActive) &&
      (!filters.categoryId || r.categoryId === filters.categoryId) &&
      (filters.minPrice === undefined || r.price >= filters.minPrice) &&
      (filters.maxPrice === undefined || r.price <= filters.maxPrice) &&
      (!q || `${r.name} ${r.description}`.toLowerCase().includes(q)));
    if (filters.sort === 'price_asc') rows = rows.sort((a, b) => a.price - b.price);
    else if (filters.sort === 'price_desc') rows = rows.sort((a, b) => b.price - a.price);
    else rows = rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const total = rows.length;
    const items = rows.slice((page.page - 1) * page.limit, page.page * page.limit).map((r) => Product.restore(r));
    return { items, page: page.page, limit: page.limit, total, totalPages: Math.ceil(total / page.limit) };
  }

  async save(product: Product) {
    this.rows.set(product.id, product.toSnapshot());
  }

  /** Igual que el findOneAndUpdate atómico de Mongo: revisa y modifica en un solo paso. */
  async adjustStock(productId: string, delta: number, opts: { requireActive: boolean }) {
    this.adjustCalls += 1;
    if (this.failAdjustOnCall === this.adjustCalls) throw new Error('Fallo simulado de la base de datos');
    const row = this.rows.get(productId);
    if (!row || (opts.requireActive && !row.isActive) || row.stock + delta < 0) return false;
    this.rows.set(productId, { ...row, stock: row.stock + delta });
    return true;
  }

  stockOf(id: string) {
    return this.rows.get(id)?.stock;
  }
}

export class InMemoryCategoryRepository implements CategoryRepository {
  readonly rows = new Map<string, ReturnType<Category['toSnapshot']>>();

  async findById(id: string) {
    const row = this.rows.get(id);
    return row ? Category.restore(row) : null;
  }

  async findBySlug(slug: string) {
    const row = [...this.rows.values()].find((r) => r.slug === slug);
    return row ? Category.restore(row) : null;
  }

  async list() {
    return [...this.rows.values()].sort((a, b) => a.name.localeCompare(b.name)).map((r) => Category.restore(r));
  }

  async save(category: Category) {
    this.rows.set(category.id, category.toSnapshot());
  }
}

export class InMemoryReservationRepository implements InventoryReservationRepository {
  readonly rows = new Map<string, ReturnType<InventoryReservation['toSnapshot']>>();

  async findById(id: string) {
    const row = this.rows.get(id);
    return row ? InventoryReservation.restore(row) : null;
  }

  async save(reservation: InventoryReservation) {
    this.rows.set(reservation.reservationId, reservation.toSnapshot());
  }
}

export class FakeImageStorage implements ImageStorage {
  readonly saved: ImageFile[] = [];
  async save(file: ImageFile) {
    this.saved.push(file);
    return `/api/catalog/uploads/img-${this.saved.length}.${file.extension}`;
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private n = 0;
  next() {
    this.n += 1;
    return `id-${this.n}`;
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
