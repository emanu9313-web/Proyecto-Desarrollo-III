/**
 * PROPÓSITO: Adaptador HTTP del catálogo (FE-11, FE-12): lista paginada con filtros, detalle y categorías,
 *   y (FE-17) las operaciones de gestión de STAFF: crear, editar, activar/desactivar, inventario e imágenes;
 *   mapeando la respuesta de catalog-service al tipo ShopProduct que usan las vistas.
 * CAPA: frontend · módulo catalog · adaptador.
 * SE CONECTA CON: api-gateway → /api/catalog/* (catalog-service) mediante shared/api-client.ts.
 * LIBRERÍAS: ninguna (usa el cliente HTTP compartido).
 */
import { apiRequest, ApiError } from '../../../shared/api-client';
import type { Category, ProductPage, ProductQuery, ShopCatalogRepository, ShopProduct } from '../ports/catalog.repository';

interface ApiProduct { id: string; sku: string; name: string; description: string; price: number; stock: number; imageUrls: string[]; category: Category | null; isActive: boolean }

const toShop = (p: ApiProduct): ShopProduct => ({
  id: p.id, sku: p.sku, name: p.name, description: p.description, price: p.price, stock: p.stock,
  imageUrls: p.imageUrls ?? [], category: p.category?.name ?? 'General', categoryId: p.category?.id ?? '', isActive: p.isActive,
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

// ── Gestión del catálogo (FE-17, solo STAFF; el backend vuelve a exigir el rol) ──
export interface ProductInput { sku: string; name: string; description?: string; price: number; categoryId: string; stock?: number }

export const httpCatalogAdmin = {
  create: async (input: ProductInput) => toShop(await apiRequest<ApiProduct>('/catalog/products', { method: 'POST', body: JSON.stringify(input) })),
  update: async (id: string, input: Partial<Omit<ProductInput, 'stock'>> & { isActive?: boolean }) =>
    toShop(await apiRequest<ApiProduct>(`/catalog/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) })),
  deactivate: (id: string) => apiRequest<void>(`/catalog/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adjustInventory: async (id: string, delta: number) =>
    toShop(await apiRequest<ApiProduct>(`/catalog/products/${encodeURIComponent(id)}/inventory`, { method: 'PATCH', body: JSON.stringify({ delta }) })),
  uploadImage: async (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file); // el campo debe llamarse "file" (FileInterceptor('file') en catalog-service)
    return toShop(await apiRequest<ApiProduct>(`/catalog/products/${encodeURIComponent(id)}/images`, { method: 'POST', body: form }));
  },
  createCategory: (name: string, description?: string) => apiRequest<Category>('/catalog/categories', { method: 'POST', body: JSON.stringify({ name, ...(description ? { description } : {}) }) }),
  updateCategory: (id: string, name: string, description?: string) =>
    apiRequest<Category>(`/catalog/categories/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ name, description }) }),
};
