/**
 * PROPÓSITO: Pruebas de los casos de uso de productos y categorías con repositorios en memoria.
 *   Cubren a nivel de aplicación CA-C01 a CA-C05, CA-C08 y la subida de imágenes.
 * CAPA: application (pruebas).
 * SE CONECTA CON: los casos de uso de productos/categorías y test/fakes/in-memory.ts.
 * LIBRERÍAS: @jest/globals.
 */
import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  CategoryNotFoundError, DuplicateCategoryError, DuplicateSkuError, ProductNotFoundError, TooManyImagesError, ValidationError,
} from '../../domain/errors/catalog.errors';
import {
  FakeImageStorage, FixedClock, InMemoryCategoryRepository, InMemoryProductRepository, SequentialIdGenerator,
} from '../../../test/fakes/in-memory';
import { CreateCategoryUseCase } from './create-category.use-case';
import { ListCategoriesUseCase } from './list-categories.use-case';
import { UpdateCategoryUseCase } from './update-category.use-case';
import { CreateProductUseCase } from './create-product.use-case';
import { DeactivateProductUseCase } from './deactivate-product.use-case';
import { GetProductUseCase } from './get-product.use-case';
import { ListProductsUseCase } from './list-products.use-case';
import { UpdateProductUseCase } from './update-product.use-case';
import { UploadProductImageUseCase } from './upload-product-image.use-case';

const STUDENT = { role: 'STUDENT' };
const STAFF = { role: 'STAFF' };

let products: InMemoryProductRepository;
let categories: InMemoryCategoryRepository;
let ids: SequentialIdGenerator;
let clock: FixedClock;
let createCategory: CreateCategoryUseCase;
let createProduct: CreateProductUseCase;

beforeEach(async () => {
  products = new InMemoryProductRepository();
  categories = new InMemoryCategoryRepository();
  ids = new SequentialIdGenerator();
  clock = new FixedClock();
  createCategory = new CreateCategoryUseCase(categories, ids);
  createProduct = new CreateProductUseCase(products, categories, ids, clock);
});

async function seed() {
  const ropa = await createCategory.execute({ name: 'Ropa' });
  const papeleria = await createCategory.execute({ name: 'Papelería' });
  const camiseta = await createProduct.execute({ sku: 'CAM-1', name: 'Camiseta Univalle', description: 'Algodón blanco', price: 45000, categoryId: ropa.id, stock: 10 });
  clock.advance(1);
  const cuaderno = await createProduct.execute({ sku: 'CUA-1', name: 'Cuaderno', description: 'Rayado', price: 12000, categoryId: papeleria.id, stock: 5 });
  clock.advance(1);
  const gorra = await createProduct.execute({ sku: 'GOR-1', name: 'Gorra roja', description: 'Ajustable', price: 30000, categoryId: ropa.id, stock: 3 });
  return { ropa, papeleria, camiseta, cuaderno, gorra };
}

describe('CreateProductUseCase', () => {
  it('crea el producto activo con su categoría (CA-C03)', async () => {
    const { ropa } = await seed();
    const view = await createProduct.execute({ sku: 'buz-1', name: 'Buzo', price: 90000, categoryId: ropa.id, stock: 2 });
    expect(view).toMatchObject({ sku: 'BUZ-1', name: 'Buzo', price: 90000, stock: 2, isActive: true, imageUrls: [] });
    expect(view.category).toEqual({ id: ropa.id, name: 'Ropa', slug: 'ropa' });
    expect(view.createdAt).toBe('2026-12-11T15:02:00.000Z');
  });

  it('rechaza un SKU repetido (CA-C04)', async () => {
    const { ropa } = await seed();
    await expect(createProduct.execute({ sku: 'cam-1', name: 'Otra camiseta', price: 1000, categoryId: ropa.id })).rejects.toBeInstanceOf(DuplicateSkuError);
  });

  it('rechaza datos inválidos antes de consultar nada (CA-C05)', async () => {
    await expect(createProduct.execute({ sku: 'X-1', name: 'Producto', price: 0, categoryId: 'c' })).rejects.toBeInstanceOf(ValidationError);
    expect(products.rows.size).toBe(0);
  });

  it('rechaza una categoría inexistente (CA-C05)', async () => {
    await expect(createProduct.execute({ sku: 'X-1', name: 'Producto', price: 1000, categoryId: 'no-existe' })).rejects.toBeInstanceOf(CategoryNotFoundError);
  });
});

describe('ListProductsUseCase', () => {
  it('pagina y solo muestra productos activos para no-STAFF (CA-C01, CA-C08)', async () => {
    const { gorra } = await seed();
    await new DeactivateProductUseCase(products, clock).execute(gorra.id);
    const list = new ListProductsUseCase(products, categories);
    const page = await list.execute({ page: 1, limit: 1 }, STUDENT);
    expect(page).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });
    expect(page.items).toHaveLength(1);
    const all = await list.execute({ includeInactive: true }, STUDENT);
    expect(all.total).toBe(2);
  });

  it('STAFF puede pedir también los inactivos', async () => {
    const { gorra } = await seed();
    await new DeactivateProductUseCase(products, clock).execute(gorra.id);
    const page = await new ListProductsUseCase(products, categories).execute({ includeInactive: true }, STAFF);
    expect(page.total).toBe(3);
  });

  it('filtra por texto, categoría y rango de precio, y ordena', async () => {
    const { ropa } = await seed();
    const list = new ListProductsUseCase(products, categories);
    expect((await list.execute({ query: 'algodón' }, STUDENT)).items.map((p) => p.sku)).toEqual(['CAM-1']);
    expect((await list.execute({ categoryId: ropa.id, sort: 'price_asc' }, STUDENT)).items.map((p) => p.sku)).toEqual(['GOR-1', 'CAM-1']);
    expect((await list.execute({ minPrice: 20000, maxPrice: 40000 }, STUDENT)).items.map((p) => p.sku)).toEqual(['GOR-1']);
    expect((await list.execute({ sort: 'price_desc' }, STUDENT)).items[0].sku).toBe('CAM-1');
    expect((await list.execute({}, STUDENT)).items[0].sku).toBe('GOR-1');
  });

  it('usa 12 por página por defecto y rechaza límites o rangos inválidos', async () => {
    await seed();
    const list = new ListProductsUseCase(products, categories);
    expect((await list.execute({}, STUDENT)).limit).toBe(12);
    await expect(list.execute({ limit: 51 }, STUDENT)).rejects.toBeInstanceOf(ValidationError);
    await expect(list.execute({ page: 0 }, STUDENT)).rejects.toBeInstanceOf(ValidationError);
    await expect(list.execute({ minPrice: 50, maxPrice: 10 }, STUDENT)).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('GetProductUseCase', () => {
  it('devuelve el detalle con su categoría (CA-C02)', async () => {
    const { camiseta } = await seed();
    const view = await new GetProductUseCase(products, categories).execute(camiseta.id, STUDENT);
    expect(view.category?.name).toBe('Ropa');
  });

  it('responde PRODUCT_NOT_FOUND si no existe o si está inactivo para no-STAFF (CA-C02)', async () => {
    const { gorra } = await seed();
    await new DeactivateProductUseCase(products, clock).execute(gorra.id);
    const get = new GetProductUseCase(products, categories);
    await expect(get.execute('no-existe', STUDENT)).rejects.toBeInstanceOf(ProductNotFoundError);
    await expect(get.execute(gorra.id, STUDENT)).rejects.toBeInstanceOf(ProductNotFoundError);
    expect((await get.execute(gorra.id, STAFF)).isActive).toBe(false);
  });
});

describe('UpdateProductUseCase y DeactivateProductUseCase', () => {
  it('edita los campos enviados y permite reactivar', async () => {
    const { camiseta, papeleria } = await seed();
    const update = new UpdateProductUseCase(products, categories, clock);
    clock.advance(10);
    const view = await update.execute(camiseta.id, { name: 'Camiseta edición campus', categoryId: papeleria.id, isActive: false });
    expect(view).toMatchObject({ name: 'Camiseta edición campus', isActive: false, stock: 10 });
    expect(view.category?.slug).toBe('papeleria');
    expect(view.updatedAt).toBe('2026-12-11T15:12:00.000Z');
  });

  it('rechaza un SKU que ya usa otro producto, pero acepta el propio', async () => {
    const { camiseta } = await seed();
    const update = new UpdateProductUseCase(products, categories, clock);
    await expect(update.execute(camiseta.id, { sku: 'CUA-1' })).rejects.toBeInstanceOf(DuplicateSkuError);
    await expect(update.execute(camiseta.id, { sku: 'cam-1' })).resolves.toMatchObject({ sku: 'CAM-1' });
  });

  it('valida la categoría y la existencia del producto', async () => {
    const { camiseta } = await seed();
    const update = new UpdateProductUseCase(products, categories, clock);
    await expect(update.execute(camiseta.id, { categoryId: 'no-existe' })).rejects.toBeInstanceOf(CategoryNotFoundError);
    await expect(update.execute('no-existe', { name: 'Nombre' })).rejects.toBeInstanceOf(ProductNotFoundError);
    await expect(new DeactivateProductUseCase(products, clock).execute('no-existe')).rejects.toBeInstanceOf(ProductNotFoundError);
  });
});

describe('UploadProductImageUseCase', () => {
  it('guarda la imagen y agrega su URL al producto, hasta 6 (RF-C06)', async () => {
    const { camiseta } = await seed();
    const storage = new FakeImageStorage();
    const upload = new UploadProductImageUseCase(products, categories, storage, clock);
    const file = { buffer: new Uint8Array([1, 2, 3]), extension: 'png' as const };
    for (let i = 0; i < 6; i += 1) await upload.execute(camiseta.id, file);
    const view = await new GetProductUseCase(products, categories).execute(camiseta.id, STUDENT);
    expect(view.imageUrls).toHaveLength(6);
    await expect(upload.execute(camiseta.id, file)).rejects.toBeInstanceOf(TooManyImagesError);
    expect(storage.saved).toHaveLength(6);
  });

  it('no guarda nada si el producto no existe', async () => {
    const storage = new FakeImageStorage();
    const upload = new UploadProductImageUseCase(products, categories, storage, clock);
    await expect(upload.execute('no-existe', { buffer: new Uint8Array(), extension: 'png' })).rejects.toBeInstanceOf(ProductNotFoundError);
    expect(storage.saved).toHaveLength(0);
  });
});

describe('Casos de uso de categorías (RF-C04)', () => {
  it('crea, lista ordenado y edita categorías', async () => {
    await createCategory.execute({ name: 'Ropa', description: 'Prendas' });
    const acc = await createCategory.execute({ name: 'Accesorios' });
    expect((await new ListCategoriesUseCase(categories).execute()).map((c) => c.name)).toEqual(['Accesorios', 'Ropa']);
    const edited = await new UpdateCategoryUseCase(categories).execute(acc.id, { name: 'Accesorios de campus' });
    expect(edited.slug).toBe('accesorios-de-campus');
  });

  it('no permite dos categorías con el mismo nombre, aunque cambien tildes o mayúsculas', async () => {
    await createCategory.execute({ name: 'Papelería' });
    await expect(createCategory.execute({ name: 'PAPELERIA' })).rejects.toBeInstanceOf(DuplicateCategoryError);
    const ropa = await createCategory.execute({ name: 'Ropa' });
    const update = new UpdateCategoryUseCase(categories);
    await expect(update.execute(ropa.id, { name: 'papeleria' })).rejects.toBeInstanceOf(DuplicateCategoryError);
    await expect(update.execute(ropa.id, { name: 'ROPA' })).resolves.toMatchObject({ name: 'ROPA' });
    await expect(update.execute('no-existe', { name: 'X1' })).rejects.toBeInstanceOf(CategoryNotFoundError);
  });
});
