/**
 * PROPÓSITO: Pruebas de los casos de uso de inventario: ajuste por STAFF, consulta por lote y
 *   reserva/liberación para Pedidos. Cubren CA-C07, CA-C08 y CA-C10 a CA-C14 a nivel de aplicación,
 *   incluida la compensación (reponer lo descontado si algo falla a mitad de camino).
 * CAPA: application (pruebas).
 * SE CONECTA CON: adjust-inventory, get-products-by-ids, reserve-inventory y release-inventory,
 *   con los repositorios en memoria de test/fakes.
 * LIBRERÍAS: @jest/globals.
 */
import { beforeEach, describe, expect, it } from '@jest/globals';
import { Product } from '../../domain/entities/product.entity';
import {
  InsufficientStockError, ProductNotFoundError, ProductUnavailableError, ReservationReleasedError, ValidationError,
} from '../../domain/errors/catalog.errors';
import {
  FixedClock, InMemoryCategoryRepository, InMemoryProductRepository, InMemoryReservationRepository,
} from '../../../test/fakes/in-memory';
import { AdjustInventoryUseCase } from './adjust-inventory.use-case';
import { GetProductsByIdsUseCase } from './get-products-by-ids.use-case';
import { ReleaseInventoryUseCase } from './release-inventory.use-case';
import { ReserveInventoryUseCase } from './reserve-inventory.use-case';

let products: InMemoryProductRepository;
let reservations: InMemoryReservationRepository;
let clock: FixedClock;
let reserve: ReserveInventoryUseCase;
let release: ReleaseInventoryUseCase;

async function addProduct(id: string, stock: number, opts: { active?: boolean; price?: number } = {}) {
  const p = Product.create({ id, sku: `SKU-${id}`, name: `Producto ${id}`, price: opts.price ?? 10000, categoryId: 'c1', stock }, clock.now());
  if (opts.active === false) p.deactivate(clock.now());
  await products.save(p);
}

beforeEach(async () => {
  products = new InMemoryProductRepository();
  reservations = new InMemoryReservationRepository();
  clock = new FixedClock();
  reserve = new ReserveInventoryUseCase(products, reservations, clock);
  release = new ReleaseInventoryUseCase(products, reservations);
  await addProduct('a', 5);
  await addProduct('b', 2);
  await addProduct('off', 9, { active: false });
});

describe('AdjustInventoryUseCase (RF-C05)', () => {
  it('suma y resta unidades, también en productos desactivados', async () => {
    const adjust = new AdjustInventoryUseCase(products, new InMemoryCategoryRepository());
    expect((await adjust.execute('a', 3)).stock).toBe(8);
    expect((await adjust.execute('a', -8)).stock).toBe(0);
    expect((await adjust.execute('off', 1)).stock).toBe(10);
  });

  it('no deja el stock negativo y no lo modifica (CA-C07)', async () => {
    const adjust = new AdjustInventoryUseCase(products, new InMemoryCategoryRepository());
    await expect(adjust.execute('b', -3)).rejects.toBeInstanceOf(InsufficientStockError);
    expect(products.stockOf('b')).toBe(2);
  });

  it('rechaza ajustes en cero o decimales y productos inexistentes', async () => {
    const adjust = new AdjustInventoryUseCase(products, new InMemoryCategoryRepository());
    await expect(adjust.execute('a', 0)).rejects.toBeInstanceOf(ValidationError);
    await expect(adjust.execute('a', 1.5)).rejects.toBeInstanceOf(ValidationError);
    await expect(adjust.execute('x', 1)).rejects.toBeInstanceOf(ProductNotFoundError);
  });
});

describe('GetProductsByIdsUseCase (RF-C07)', () => {
  it('devuelve la vista interna de los productos que existen, sin repetir', async () => {
    const result = await new GetProductsByIdsUseCase(products).execute(['a', 'a', 'off', 'no-existe']);
    expect(result).toEqual([
      { id: 'a', sku: 'SKU-A', name: 'Producto a', price: 10000, imageUrl: null, stock: 5, isActive: true },
      { id: 'off', sku: 'SKU-OFF', name: 'Producto off', price: 10000, imageUrl: null, stock: 9, isActive: false },
    ]);
    expect(await new GetProductsByIdsUseCase(products).execute([])).toEqual([]);
  });
});

describe('ReserveInventoryUseCase', () => {
  it('descuenta todos los ítems y guarda la reserva RESERVED', async () => {
    const result = await reserve.execute('order-1', [{ productId: 'a', quantity: 2 }, { productId: 'b', quantity: 2 }]);
    expect(result).toEqual({ reservationId: 'order-1', status: 'RESERVED' });
    expect(products.stockOf('a')).toBe(3);
    expect(products.stockOf('b')).toBe(0);
    expect(reservations.rows.get('order-1')?.status).toBe('RESERVED');
  });

  it('es todo o nada: si un ítem no alcanza no cambia ningún stock e informa los afectados (CA-C10)', async () => {
    const attempt = reserve.execute('order-1', [{ productId: 'a', quantity: 2 }, { productId: 'b', quantity: 3 }]);
    await expect(attempt).rejects.toBeInstanceOf(InsufficientStockError);
    await expect(attempt).rejects.toMatchObject({ details: { productIds: ['b'] } });
    expect(products.stockOf('a')).toBe(5);
    expect(products.stockOf('b')).toBe(2);
    expect(reservations.rows.size).toBe(0);
  });

  it('rechaza productos desactivados o inexistentes (CA-C08)', async () => {
    const attempt = reserve.execute('order-1', [{ productId: 'a', quantity: 1 }, { productId: 'off', quantity: 1 }, { productId: 'x', quantity: 1 }]);
    await expect(attempt).rejects.toBeInstanceOf(ProductUnavailableError);
    await expect(attempt).rejects.toMatchObject({ details: { productIds: ['off', 'x'] } });
    expect(products.stockOf('a')).toBe(5);
  });

  it('es idempotente: repetir el mismo reservationId no descuenta dos veces (CA-C11)', async () => {
    await reserve.execute('order-1', [{ productId: 'a', quantity: 2 }]);
    await expect(reserve.execute('order-1', [{ productId: 'a', quantity: 2 }])).resolves.toEqual({ reservationId: 'order-1', status: 'RESERVED' });
    expect(products.stockOf('a')).toBe(3);
  });

  it('no reutiliza una reserva ya liberada', async () => {
    await reserve.execute('order-1', [{ productId: 'a', quantity: 1 }]);
    await release.execute('order-1');
    await expect(reserve.execute('order-1', [{ productId: 'a', quantity: 1 }])).rejects.toBeInstanceOf(ReservationReleasedError);
  });

  it('dos reservas concurrentes sobre la última unidad: solo una gana (CA-C14)', async () => {
    const results = await Promise.allSettled([
      reserve.execute('order-1', [{ productId: 'b', quantity: 2 }]),
      reserve.execute('order-2', [{ productId: 'b', quantity: 2 }]),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(InsufficientStockError);
    expect(products.stockOf('b')).toBe(0);
  });

  it('compensa lo descontado si la base de datos falla a mitad de la reserva', async () => {
    products.failAdjustOnCall = 2;
    await expect(reserve.execute('order-1', [{ productId: 'a', quantity: 2 }, { productId: 'b', quantity: 1 }])).rejects.toThrow('Fallo simulado');
    expect(products.stockOf('a')).toBe(5);
    expect(products.stockOf('b')).toBe(2);
    expect(reservations.rows.size).toBe(0);
  });

  it('compensa si falla al guardar la reserva', async () => {
    reservations.save = async () => { throw new Error('No se pudo guardar'); };
    await expect(reserve.execute('order-1', [{ productId: 'a', quantity: 2 }])).rejects.toThrow('No se pudo guardar');
    expect(products.stockOf('a')).toBe(5);
  });

  it('valida los ítems antes de tocar el inventario', async () => {
    await expect(reserve.execute('order-1', [])).rejects.toBeInstanceOf(ValidationError);
    await expect(reserve.execute('order-1', [{ productId: 'a', quantity: -1 }])).rejects.toBeInstanceOf(ValidationError);
    await expect(reserve.execute(' ', [{ productId: 'a', quantity: 1 }])).rejects.toBeInstanceOf(ValidationError);
    expect(products.adjustCalls).toBe(0);
  });
});

describe('ReleaseInventoryUseCase', () => {
  it('repone el stock y marca la reserva RELEASED (CA-C12)', async () => {
    await reserve.execute('order-1', [{ productId: 'a', quantity: 2 }, { productId: 'b', quantity: 1 }]);
    await expect(release.execute('order-1')).resolves.toEqual({ reservationId: 'order-1', status: 'RELEASED' });
    expect(products.stockOf('a')).toBe(5);
    expect(products.stockOf('b')).toBe(2);
  });

  it('es idempotente: liberar otra vez no repone dos veces (CA-C12)', async () => {
    await reserve.execute('order-1', [{ productId: 'a', quantity: 2 }]);
    await release.execute('order-1');
    await release.execute('order-1');
    expect(products.stockOf('a')).toBe(5);
  });

  it('repone aunque el producto se haya desactivado después de reservar', async () => {
    await reserve.execute('order-1', [{ productId: 'a', quantity: 2 }]);
    const p = (await products.findById('a'))!;
    p.deactivate(clock.now());
    await products.save(p);
    await release.execute('order-1');
    expect(products.stockOf('a')).toBe(5);
  });

  it('liberar una reserva que nunca se creó no hace nada y responde RELEASED', async () => {
    await expect(release.execute('no-existe')).resolves.toEqual({ reservationId: 'no-existe', status: 'RELEASED' });
    expect(products.adjustCalls).toBe(0);
  });
});
