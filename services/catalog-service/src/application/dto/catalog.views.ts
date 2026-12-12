/**
 * PROPÓSITO: Formas de salida (DTOs de aplicación) que devuelven los casos de uso, y los mappers
 *   entidad → DTO. Así los controladores nunca exponen las entidades directamente.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: casos de uso de productos, categorías e inventario; controladores HTTP (Fase 3).
 * LIBRERÍAS: ninguna.
 */
import { Category } from '../../domain/entities/category.entity';
import { Product } from '../../domain/entities/product.entity';

export interface CategoryView {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

/** Producto tal como lo ve el frontend (contrato de spec.md, sección «Ejemplo de producto»). */
export interface ProductView {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  category: CategoryView | null;
  imageUrls: string[];
  stock: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Producto tal como lo necesita orders-service en GET /internal/products (RF-C07). */
export interface InternalProductView {
  id: string;
  sku: string;
  name: string;
  price: number;
  imageUrl: string | null;
  stock: number;
  isActive: boolean;
}

export interface ReservationView {
  reservationId: string;
  status: 'RESERVED' | 'RELEASED';
}

export function toCategoryView(category: Category): CategoryView {
  const s = category.toSnapshot();
  return { id: s.id, name: s.name, slug: s.slug, ...(s.description ? { description: s.description } : {}) };
}

export function toProductView(product: Product, category: Category | null): ProductView {
  const s = product.toSnapshot();
  return {
    id: s.id,
    sku: s.sku,
    name: s.name,
    description: s.description,
    price: s.price,
    category: category ? toCategoryView(category) : null,
    imageUrls: s.imageUrls,
    stock: s.stock,
    isActive: s.isActive,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

export function toInternalProductView(product: Product): InternalProductView {
  const s = product.toSnapshot();
  return { id: s.id, sku: s.sku, name: s.name, price: s.price, imageUrl: s.imageUrls[0] ?? null, stock: s.stock, isActive: s.isActive };
}
