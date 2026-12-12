/**
 * PROPÓSITO: Pruebas de los casos de uso del carrito con un catálogo simulado (sin red) y repositorios
 *   en memoria. Cubren CA-O01 a CA-O06 a nivel de aplicación.
 * CAPA: application (pruebas).
 * SE CONECTA CON: get-cart, add-item-to-cart, update-cart-item, remove-cart-item y clear-cart.
 * LIBRERÍAS: @jest/globals.
 */
import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  CartItemNotFoundError, CatalogUnavailableError, InsufficientStockError, ProductNotFoundError, ProductUnavailableError, ValidationError,
} from '../../domain/errors/orders.errors';
import { FakeCatalogGateway, FixedClock, InMemoryCartRepository } from '../../../test/fakes/in-memory';
import { AddItemToCartUseCase } from './add-item-to-cart.use-case';
import { ClearCartUseCase } from './clear-cart.use-case';
import { GetCartUseCase } from './get-cart.use-case';
import { RemoveCartItemUseCase } from './remove-cart-item.use-case';
import { UpdateCartItemUseCase } from './update-cart-item.use-case';

let carts: InMemoryCartRepository;
let catalog: FakeCatalogGateway;
let clock: FixedClock;
let add: AddItemToCartUseCase;

beforeEach(() => {
  carts = new InMemoryCartRepository();
  catalog = new FakeCatalogGateway();
  clock = new FixedClock();
  add = new AddItemToCartUseCase(carts, catalog, clock);
  catalog.add({ id: 'cam', name: 'Camiseta', price: 45000, stock: 12, imageUrl: '/api/catalog/uploads/cam.png' });
  catalog.add({ id: 'gor', name: 'Gorra', price: 38000, stock: 3 });
  catalog.add({ id: 'off', name: 'Retirado', isActive: false });
});

describe('GetCartUseCase', () => {
  it('sin carrito previo devuelve un carrito vacío (CA-O01)', async () => {
    expect(await new GetCartUseCase(carts).execute('u1')).toEqual({ items: [], itemCount: 0, total: 0, updatedAt: null });
  });
});

describe('AddItemToCartUseCase', () => {
  it('agrega con la foto del producto y suma cantidades con tope 10 (CA-O02)', async () => {
    const first = await add.execute('u1', 'cam', 2);
    expect(first.items).toEqual([{ productId: 'cam', sku: 'SKU-cam', name: 'Camiseta', unitPrice: 45000, quantity: 2, subtotal: 90000, imageUrl: '/api/catalog/uploads/cam.png' }]);
    expect(first.total).toBe(90000);
    await add.execute('u1', 'cam', 3);
    const capped = await add.execute('u1', 'cam', 8);
    expect(capped.items[0].quantity).toBe(10);
    expect(capped.itemCount).toBe(10);
  });

  it('responde PRODUCT_NOT_FOUND o PRODUCT_UNAVAILABLE según el caso (CA-O03)', async () => {
    await expect(add.execute('u1', 'no-existe', 1)).rejects.toBeInstanceOf(ProductNotFoundError);
    await expect(add.execute('u1', 'off', 1)).rejects.toBeInstanceOf(ProductUnavailableError);
  });

  it('no deja pedir más de lo que hay en stock, contando lo que ya está en el carrito (CA-O04)', async () => {
    await expect(add.execute('u1', 'gor', 4)).rejects.toBeInstanceOf(InsufficientStockError);
    await add.execute('u1', 'gor', 2);
    await expect(add.execute('u1', 'gor', 2)).rejects.toBeInstanceOf(InsufficientStockError);
    expect(carts.rows.get('u1')?.items[0].quantity).toBe(2);
  });

  it('rechaza cantidades inválidas sin llamar a Catálogo (CA-O05)', async () => {
    for (const q of [0, -1, 1.5, 11]) await expect(add.execute('u1', 'cam', q)).rejects.toBeInstanceOf(ValidationError);
    expect(catalog.calls).toHaveLength(0);
  });

  it('si Catálogo está caído responde CATALOG_UNAVAILABLE y el carrito no cambia', async () => {
    await add.execute('u1', 'cam', 1);
    catalog.down = true;
    await expect(add.execute('u1', 'cam', 1)).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(carts.rows.get('u1')?.items[0].quantity).toBe(1);
  });

  it('cada usuario tiene su propio carrito (CA-O06)', async () => {
    await add.execute('u1', 'cam', 1);
    await add.execute('u2', 'gor', 1);
    const get = new GetCartUseCase(carts);
    expect((await get.execute('u1')).items.map((i) => i.productId)).toEqual(['cam']);
    expect((await get.execute('u2')).items.map((i) => i.productId)).toEqual(['gor']);
  });
});

describe('UpdateCartItemUseCase', () => {
  it('cambia la cantidad revisando el stock vigente (CA-O04)', async () => {
    await add.execute('u1', 'gor', 1);
    const update = new UpdateCartItemUseCase(carts, catalog, clock);
    expect((await update.execute('u1', 'gor', 3)).items[0].quantity).toBe(3);
    await expect(update.execute('u1', 'gor', 4)).rejects.toBeInstanceOf(InsufficientStockError);
  });

  it('valida cantidad, que el producto esté en el carrito y que siga activo', async () => {
    await add.execute('u1', 'cam', 1);
    const update = new UpdateCartItemUseCase(carts, catalog, clock);
    await expect(update.execute('u1', 'cam', 0)).rejects.toBeInstanceOf(ValidationError);
    await expect(update.execute('u1', 'gor', 1)).rejects.toBeInstanceOf(CartItemNotFoundError);
    await expect(update.execute('u2', 'cam', 1)).rejects.toBeInstanceOf(CartItemNotFoundError);
    catalog.products.get('cam')!.isActive = false;
    await expect(update.execute('u1', 'cam', 2)).rejects.toBeInstanceOf(ProductUnavailableError);
    catalog.products.delete('cam');
    await expect(update.execute('u1', 'cam', 2)).rejects.toBeInstanceOf(ProductUnavailableError);
  });
});

describe('RemoveCartItemUseCase y ClearCartUseCase', () => {
  it('quitan productos y vacían el carrito de forma idempotente', async () => {
    await add.execute('u1', 'cam', 1);
    await add.execute('u1', 'gor', 1);
    const remove = new RemoveCartItemUseCase(carts, clock);
    expect((await remove.execute('u1', 'cam')).items.map((i) => i.productId)).toEqual(['gor']);
    expect((await remove.execute('u1', 'cam')).items).toHaveLength(1);
    expect((await remove.execute('sin-carrito', 'cam')).items).toEqual([]);
    const clear = new ClearCartUseCase(carts);
    await clear.execute('u1');
    await clear.execute('u1');
    expect((await new GetCartUseCase(carts).execute('u1')).items).toEqual([]);
  });
});
