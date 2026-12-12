/**
 * PROPÓSITO: Tipos del catálogo: Product (mock) y ShopProduct/ProductPage/ShopCatalogRepository (API real);
 *   fromMockProduct adapta uno al otro.
 * CAPA: Puerto
 * SE CONECTA CON: Lo usan App.tsx, http-catalog.repository y ProductPhoto.
 * LIBRERÍAS: ninguna (TypeScript puro).
 */
export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  oldPrice?: number;
  rating: number;
  badge?: string;
  emoji: string;
  tone: string;
  description: string;
}

export interface CatalogRepository {
  list(): Promise<Product[]>;
  getById(id: string): Promise<Product | null>;
}

// ── Entrega 2: contrato REAL de catalog-service (el tipo Product de arriba sigue siendo el del mock) ──
export interface Category { id: string; name: string; description?: string }

export interface ShopProduct {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  imageUrls: string[];
  category: string; // nombre de la categoría, para mostrar
  categoryId: string;
  isActive?: boolean; // false = desactivado (solo lo ve STAFF)
  emoji?: string; // solo productos del mock (recomendados)
}

export interface ProductQuery { page?: number; limit?: number; query?: string; categoryId?: string; sort?: string; includeInactive?: boolean }
export interface ProductPage { items: ShopProduct[]; page: number; limit: number; total: number; totalPages: number }

export interface ShopCatalogRepository {
  list(query: ProductQuery): Promise<ProductPage>;
  getById(id: string): Promise<ShopProduct | null>;
  categories(): Promise<Category[]>;
}

/** Adapta un producto del mock (recomendados) al tipo que usan las vistas. */
export function fromMockProduct(product: Product): ShopProduct {
  return { id: product.id, sku: '', name: product.name, description: product.description, price: product.price, stock: 0, imageUrls: [], category: product.category, categoryId: '', emoji: product.emoji };
}
