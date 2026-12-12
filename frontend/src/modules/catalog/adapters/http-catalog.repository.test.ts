// PROPÓSITO: pruebas del adaptador HTTP del catálogo con fetch simulado (mapeo de la respuesta y 404 → null).
import { describe, expect, it, vi } from 'vitest';
import { httpCatalogAdmin, httpCatalogRepository } from './http-catalog.repository';

const product = { id: 'p1', sku: 'CAM-UV-001', name: 'Camiseta', description: 'd', price: 45000, stock: 3, imageUrls: ['/api/catalog/uploads/x.svg'], category: { id: 'c1', name: 'Ropa' }, isActive: true };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('httpCatalogRepository', () => {
  it('lista con filtros en la query y mapea la categoría a texto', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { items: [product], page: 1, limit: 12, total: 1, totalPages: 1 }));
    vi.stubGlobal('fetch', fetchMock);
    const page = await httpCatalogRepository.list({ page: 2, categoryId: 'c1', query: '' });
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/catalog/products?page=2&categoryId=c1');
    expect(page.items[0]).toMatchObject({ id: 'p1', category: 'Ropa', categoryId: 'c1', stock: 3, isActive: true });
  });

  it('getById devuelve null si el producto no existe', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(404, { code: 'PRODUCT_NOT_FOUND', message: 'x' })));
    await expect(httpCatalogRepository.getById('nope')).resolves.toBeNull();
  });

  it('la subida de imagen va como multipart con el campo "file"', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, product));
    vi.stubGlobal('fetch', fetchMock);
    await httpCatalogAdmin.uploadImage('p1', new File(['png'], 'a.png', { type: 'image/png' }));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:8080/api/catalog/products/p1/images');
    expect((init.body as FormData).get('file')).toBeInstanceOf(File);
  });
});
