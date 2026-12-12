/**
 * PROPÓSITO: Adaptador HTTP del catálogo (FE-11, FE-12): lista paginada con filtros, detalle y categorías,
 *   mapeando la respuesta de catalog-service al tipo ShopProduct que usan las vistas.
 * CAPA: frontend · módulo catalog · adaptador.
 * SE CONECTA CON: api-gateway → /api/catalog/* (catalog-service) mediante shared/api-client.ts.
 * LIBRERÍAS: ninguna (usa el cliente HTTP compartido).
 */
import { apiRequest, ApiError } from '../../../shared/api-client';
import type { Category, ProductPage, ProductQuery, ShopCatalogRepository, ShopProduct } from '../ports/catalog.repository';

interface ApiProduct { id: string; sku: string; name: string; description: string; price: number; stock: number; imageUrls: string[]; category: Category | null }

const toShop = (p: ApiProduct): ShopProduct => ({
  id: p.id, sku: p.sku, name: p.name, description: p.description, price: p.price, stock: p.stock,
  imageUrls: p.imageUrls ?? [], category: p.category?.name ?? 'General', categoryId: p.category?.id ?? '',
});

export const httpCatalogRepository: ShopCatalogRepository = {
  async list(query: ProductQuery): Promise<ProductPage> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== '') params.set(key, String(value));
    const page = await apiRequest<Omit<ProductPage, 'items'> & { items: ApiProduct[] }>(`/catalog/products?${params}`);
    return { ...page, items: page.items.map(toShop) };
  },
  async getById(id: string) {
    try {
      return toShop(await apiRequest<ApiProduct>(`/catalog/products/${encodeURIComponent(id)}`));
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
      throw error;
    }
  },
  async categories() {
    const result = await apiRequest<Category[] | { items: Category[] }>('/catalog/categories');
    return Array.isArray(result) ? result : result.items;
  },
};
