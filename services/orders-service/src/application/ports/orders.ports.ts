/**
 * PROPÓSITO: Puertos (interfaces) que necesitan los casos de uso de pedidos, con sus tokens de inyección.
 *   El más importante es CatalogGateway: los casos de uso hablan con Catálogo a través de él SIN saber
 *   que por debajo hay HTTP, así que las pruebas usan un FakeCatalogGateway y no necesitan red.
 * CAPA: application (Use Cases).
 * SE CONECTA CON:
 *  - Los casos de uso (los consumen).
 *  - Fase 5: MongoCartRepository, MongoOrderRepository, HttpCatalogGateway, UuidIdGenerator y SystemClock (los implementan).
 * LIBRERÍAS: ninguna.
 */
import { Cart } from '../../domain/entities/cart.entity';
import { Order } from '../../domain/entities/order.entity';

export const CART_REPOSITORY = Symbol('CART_REPOSITORY');
export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');
export const CATALOG_GATEWAY = Symbol('CATALOG_GATEWAY');
export const ID_GENERATOR = Symbol('ID_GENERATOR');
export const CLOCK = Symbol('CLOCK');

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

export interface CartRepository {
  findByUserId(userId: string): Promise<Cart | null>;
  save(cart: Cart): Promise<void>;
  delete(userId: string): Promise<void>;
}

export interface OrderRepository {
  save(order: Order): Promise<void>;
  findById(id: string): Promise<Order | null>;
  /** Solo devuelve el pedido si pertenece a ese usuario (CA-O06, CA-O12). */
  findByIdAndUser(id: string, userId: string): Promise<Order | null>;
  /** Pedidos del usuario, del más nuevo al más antiguo. */
  listByUser(userId: string, page: PageRequest): Promise<Page<Order>>;
}

/** Producto tal como lo entrega Catálogo en GET /internal/products. */
export interface CatalogProduct {
  id: string;
  sku: string;
  name: string;
  price: number;
  imageUrl: string | null;
  stock: number;
  isActive: boolean;
}

export interface ReserveItem {
  productId: string;
  quantity: number;
}

/**
 * Puerto hacia catalog-service. Sus implementaciones deben lanzar errores de dominio:
 *  - InsufficientStockError / ProductUnavailableError si Catálogo responde 409.
 *  - CatalogUnavailableError si Catálogo no responde, se demora o falla (→ 503).
 */
export interface CatalogGateway {
  getProductsByIds(ids: string[]): Promise<CatalogProduct[]>;
  /** Reserva inventario. Idempotente por reservationId (se usa el id del pedido). */
  reserve(reservationId: string, items: ReserveItem[]): Promise<void>;
  /** Libera la reserva. Idempotente: repetirla no repone dos veces. */
  release(reservationId: string): Promise<void>;
}

export interface IdGenerator {
  next(): string;
  /** Número de pedido visible: UV- + 8 caracteres alfanuméricos en mayúscula. */
  orderNumber(): string;
}

export interface Clock {
  now(): Date;
}
