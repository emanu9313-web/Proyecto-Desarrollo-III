/**
 * PROPÓSITO: Puertos (interfaces) que necesitan los casos de uso del catálogo, junto con sus
 *   tokens de inyección. Los casos de uso dependen SOLO de estas interfaces; las implementaciones
 *   reales (Mongo, disco, UUID) se conectan en catalog.module.ts (Fase 3), y las de prueba en test/fakes.
 * CAPA: application (Use Cases).
 * SE CONECTA CON:
 *  - Casos de uso de application/use-cases (los consumen).
 *  - Adaptadores de infrastructure/persistence, storage y system (los implementan en la Fase 3).
 * LIBRERÍAS: ninguna.
 */
import { Category } from '../../domain/entities/category.entity';
import { InventoryReservation } from '../../domain/entities/inventory-reservation.entity';
import { Product } from '../../domain/entities/product.entity';

// Tokens de inyección: las interfaces de TypeScript desaparecen al compilar, NestJS necesita una llave real.
export const PRODUCT_REPOSITORY = Symbol('PRODUCT_REPOSITORY');
export const CATEGORY_REPOSITORY = Symbol('CATEGORY_REPOSITORY');
export const RESERVATION_REPOSITORY = Symbol('RESERVATION_REPOSITORY');
export const IMAGE_STORAGE = Symbol('IMAGE_STORAGE');
export const ID_GENERATOR = Symbol('ID_GENERATOR');
export const CLOCK = Symbol('CLOCK');

export type ProductSort = 'price_asc' | 'price_desc' | 'newest';

/** Filtros del listado de productos (RF-C01). */
export interface ProductSearchFilters {
  query?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: ProductSort;
  includeInactive: boolean;
}

export interface PageRequest {
  page: number;
  limit: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ProductRepository {
  findById(id: string): Promise<Product | null>;
  findByIds(ids: string[]): Promise<Product[]>;
  findBySku(sku: string): Promise<Product | null>;
  search(filters: ProductSearchFilters, page: PageRequest): Promise<Page<Product>>;
  save(product: Product): Promise<void>;
  /**
   * Suma o resta inventario en UNA operación atómica de la base de datos.
   * Devuelve false si no se pudo: no hay stock suficiente, el producto no existe
   * o (con requireActive) está desactivado. Es lo que evita la sobreventa (CA-C14).
   */
  adjustStock(productId: string, delta: number, opts: { requireActive: boolean }): Promise<boolean>;
}

export interface CategoryRepository {
  findById(id: string): Promise<Category | null>;
  findBySlug(slug: string): Promise<Category | null>;
  list(): Promise<Category[]>;
  save(category: Category): Promise<void>;
}

export interface InventoryReservationRepository {
  findById(reservationId: string): Promise<InventoryReservation | null>;
  save(reservation: InventoryReservation): Promise<void>;
}

/** Archivo de imagen ya validado (tipo y tamaño) por la infraestructura. */
export interface ImageFile {
  buffer: Uint8Array;
  extension: 'png' | 'jpg' | 'webp';
}

export interface ImageStorage {
  /** Guarda la imagen y devuelve la URL pública con la que el navegador la pedirá. */
  save(file: ImageFile): Promise<string>;
}

export interface IdGenerator {
  next(): string;
}

export interface Clock {
  now(): Date;
}

/** Quién hace la petición. Se obtiene del JWT en infraestructura; aquí solo importa el rol. */
export interface Requester {
  role: string;
}

export const STAFF_ROLE = 'STAFF';
