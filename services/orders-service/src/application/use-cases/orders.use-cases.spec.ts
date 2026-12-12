/**
 * PROPÓSITO: Pruebas del checkout (saga con compensación) y del ciclo de vida del pedido: historial,
 *   detalle, cancelación y los casos internos que usa Pagos. Cubren CA-O06 a CA-O18 a nivel de aplicación,
 *   con un catálogo simulado y repositorios en memoria (sin red ni base de datos).
 * CAPA: application (pruebas).
 * SE CONECTA CON: checkout, list-orders, get-order, cancel-order, get-order-for-payment y mark-order-paid.
 * LIBRERÍAS: @jest/globals.
 */
import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  CatalogUnavailableError, EmptyCartError, InsufficientStockError, InvalidOrderStateError, OrderAlreadyPaidError,
  OrderNotFoundError, OrderNotPayableError, ProductUnavailableError, ValidationError,
} from '../../domain/errors/orders.errors';
import {
  FakeCatalogGateway, FixedClock, InMemoryCartRepository, InMemoryOrderRepository, SequentialIdGenerator,
} from '../../../test/fakes/in-memory';
import { AddItemToCartUseCase } from './add-item-to-cart.use-case';
import { CancelOrderUseCase } from './cancel-order.use-case';
import { CheckoutUseCase } from './checkout.use-case';
import { GetOrderForPaymentUseCase } from './get-order-for-payment.use-case';
import { GetOrderUseCase } from './get-order.use-case';
import { ListOrdersUseCase } from './list-orders.use-case';
import { MarkOrderPaidUseCase } from './mark-order-paid.use-case';

let carts: InMemoryCartRepository;
let orders: InMemoryOrderRepository;
let catalog: FakeCatalogGateway;
let clock: FixedClock;
let checkout: CheckoutUseCase;
const PICKUP = { deliveryMethod: 'PICKUP_ON_CAMPUS' as const };

beforeEach(async () => {
  carts = new InMemoryCartRepository();
  orders = new InMemoryOrderRepository();
  catalog = new FakeCatalogGateway();
  clock = new FixedClock();
  checkout = new CheckoutUseCase(carts, orders, catalog, new SequentialIdGenerator(), clock);
  catalog.add({ id: 'cam', name: 'Camiseta', price: 45000, stock: 5 });
  catalog.add({ id: 'gor', name: 'Gorra', price: 38000, stock: 2 });
  const add = new AddItemToCartUseCase(carts, catalog, clock);
  await add.execute('u1', 'cam', 2);
  await add.execute('u1', 'gor', 1);
});

const cartOf = (userId: string) => carts.rows.get(userId);

describe('CheckoutUseCase (saga)', () => {
  it('crea el pedido con precios vigentes, descuenta stock y vacía el carrito (CA-O08)', async () => {
    catalog.products.get('cam')!.price = 50000; // el precio cambió después de agregar al carrito
    const order = await checkout.execute('u1', { ...PICKUP, notes: ' Recojo en la biblioteca ' });
    expect(order).toMatchObject({ status: 'PENDING_PAYMENT', total: 2 * 50000 + 38000, deliveryMethod: 'PICKUP_ON_CAMPUS', notes: 'Recojo en la biblioteca' });
    expect(order.orderNumber).toMatch(/^UV-[A-Z0-9]{8}$/);
    expect(order.items.find((i) => i.productId === 'cam')).toMatchObject({ unitPrice: 50000, quantity: 2, subtotal: 100000 });
    expect(catalog.stockOf('cam')).toBe(3);
    expect(catalog.stockOf('gor')).toBe(1);
    expect(catalog.calls).toContain(`reserve:${order.id}`); // el id del pedido es el id de la reserva
    expect(cartOf('u1')?.items ?? []).toEqual([]);
    expect(orders.rows.get(order.id)?.userId).toBe('u1');
  });

  it('carrito vacío o inexistente → EMPTY_CART (CA-O07)', async () => {
    await expect(checkout.execute('sin-carrito', PICKUP)).rejects.toBeInstanceOf(EmptyCartError);
  });

  it('stock insuficiente → no crea pedido, no cambia stock y el carrito queda intacto (CA-O09)', async () => {
    catalog.products.get('cam')!.stock = 1;
    const attempt = checkout.execute('u1', PICKUP);
    await expect(attempt).rejects.toBeInstanceOf(InsufficientStockError);
    await expect(attempt).rejects.toMatchObject({ details: { productIds: ['cam'] } });
    expect(orders.rows.size).toBe(0);
    expect(catalog.stockOf('gor')).toBe(2);
    expect(cartOf('u1')?.items).toHaveLength(2);
    expect(catalog.calls.some((c) => c.startsWith('reserve'))).toBe(false);
  });

  it('producto desactivado o borrado del catálogo → PRODUCT_UNAVAILABLE', async () => {
    catalog.products.get('gor')!.isActive = false;
    await expect(checkout.execute('u1', PICKUP)).rejects.toBeInstanceOf(ProductUnavailableError);
    catalog.products.delete('gor');
    await expect(checkout.execute('u1', PICKUP)).rejects.toMatchObject({ code: 'PRODUCT_UNAVAILABLE', details: { productIds: ['gor'] } });
    expect(orders.rows.size).toBe(0);
  });

  it('Catálogo caído → CATALOG_UNAVAILABLE, sin pedido y con el carrito intacto (CA-O10)', async () => {
    catalog.down = true;
    await expect(checkout.execute('u1', PICKUP)).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(orders.rows.size).toBe(0);
    expect(cartOf('u1')?.items).toHaveLength(2);
  });

  it('si otra compra se lleva el stock entre la revisión y la reserva, no crea pedido', async () => {
    catalog.reserve = async () => { throw new InsufficientStockError(['cam']); };
    await expect(checkout.execute('u1', PICKUP)).rejects.toBeInstanceOf(InsufficientStockError);
    expect(orders.rows.size).toBe(0);
    expect(cartOf('u1')?.items).toHaveLength(2);
  });

  it('si falla al guardar el pedido, libera la reserva (compensación) y conserva el carrito (CA-O11)', async () => {
    orders.failSave = true;
    await expect(checkout.execute('u1', PICKUP)).rejects.toThrow('Fallo simulado al guardar el pedido');
    expect(catalog.calls.filter((c) => c.startsWith('release'))).toEqual(['release:order-1']);
    expect(catalog.stockOf('cam')).toBe(5);
    expect(catalog.stockOf('gor')).toBe(2);
    expect(cartOf('u1')?.items).toHaveLength(2);
  });

  it('si la compensación también falla, se informa el error original', async () => {
    orders.failSave = true;
    catalog.failRelease = true;
    await expect(checkout.execute('u1', PICKUP)).rejects.toThrow('Fallo simulado al guardar el pedido');
  });

  it('si el pedido se guardó pero no se pudo vaciar el carrito, el pedido sigue siendo válido', async () => {
    carts.failSave = true;
    const order = await checkout.execute('u1', PICKUP);
    expect(order.status).toBe('PENDING_PAYMENT');
    expect(orders.rows.size).toBe(1);
  });

  it('valida los datos del pedido antes de reservar', async () => {
    await expect(checkout.execute('u1', { ...PICKUP, notes: 'x'.repeat(501) })).rejects.toBeInstanceOf(ValidationError);
    await expect(checkout.execute('u1', { deliveryMethod: 'DOMICILIO' as never })).rejects.toBeInstanceOf(ValidationError);
    expect(catalog.calls.some((c) => c.startsWith('reserve'))).toBe(false);
  });
});

describe('Historial y detalle (CA-O06, CA-O12)', () => {
  it('lista solo los pedidos del usuario, del más nuevo al más antiguo, paginados', async () => {
    const first = await checkout.execute('u1', PICKUP);
    clock.advance(5);
    await new AddItemToCartUseCase(carts, catalog, clock).execute('u1', 'cam', 1);
    const second = await checkout.execute('u1', PICKUP);
    await new AddItemToCartUseCase(carts, catalog, clock).execute('u2', 'cam', 1);
    await checkout.execute('u2', PICKUP);

    const list = new ListOrdersUseCase(orders);
    const page = await list.execute('u1', { page: 1, limit: 1 });
    expect(page).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });
    expect(page.items[0].id).toBe(second.id);
    expect((await list.execute('u1', {})).items.map((o) => o.id)).toEqual([second.id, first.id]);
    await expect(list.execute('u1', { limit: 51 })).rejects.toBeInstanceOf(ValidationError);
    await expect(list.execute('u1', { page: 0 })).rejects.toBeInstanceOf(ValidationError);
  });

  it('el detalle de un pedido ajeno responde ORDER_NOT_FOUND', async () => {
    const order = await checkout.execute('u1', PICKUP);
    const get = new GetOrderUseCase(orders);
    expect((await get.execute('u1', order.id)).id).toBe(order.id);
    await expect(get.execute('u2', order.id)).rejects.toBeInstanceOf(OrderNotFoundError);
  });
});

describe('CancelOrderUseCase (CA-O13, CA-O14)', () => {
  it('cancela un pedido pendiente, repone el stock y es idempotente', async () => {
    const order = await checkout.execute('u1', PICKUP);
    const cancel = new CancelOrderUseCase(orders, catalog, clock);
    expect((await cancel.execute('u1', order.id)).status).toBe('CANCELLED');
    expect(catalog.stockOf('cam')).toBe(5);
    expect((await cancel.execute('u1', order.id)).status).toBe('CANCELLED');
    expect(catalog.stockOf('cam')).toBe(5);
  });

  it('si Catálogo no puede liberar, el pedido sigue pendiente y responde 503', async () => {
    const order = await checkout.execute('u1', PICKUP);
    catalog.failRelease = true;
    await expect(new CancelOrderUseCase(orders, catalog, clock).execute('u1', order.id)).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(orders.rows.get(order.id)?.status).toBe('PENDING_PAYMENT');
  });

  it('un pedido pagado no se cancela y un pedido ajeno no existe para el usuario', async () => {
    const order = await checkout.execute('u1', PICKUP);
    await new MarkOrderPaidUseCase(orders, clock).execute(order.id, 'pay-1', 'PAY-AAAA1111');
    const cancel = new CancelOrderUseCase(orders, catalog, clock);
    await expect(cancel.execute('u1', order.id)).rejects.toBeInstanceOf(InvalidOrderStateError);
    await expect(cancel.execute('u2', order.id)).rejects.toBeInstanceOf(OrderNotFoundError);
  });
});

describe('Casos internos para Pagos (CA-O16 a CA-O18)', () => {
  it('GetOrderForPayment devuelve id, dueño, total y estado', async () => {
    const order = await checkout.execute('u1', PICKUP);
    expect(await new GetOrderForPaymentUseCase(orders).execute(order.id)).toEqual({ id: order.id, userId: 'u1', total: 128000, status: 'PENDING_PAYMENT' });
    await expect(new GetOrderForPaymentUseCase(orders).execute('no-existe')).rejects.toBeInstanceOf(OrderNotFoundError);
  });

  it('MarkOrderPaid marca PAID y es idempotente con el mismo paymentId (CA-O17)', async () => {
    const order = await checkout.execute('u1', PICKUP);
    const markPaid = new MarkOrderPaidUseCase(orders, clock);
    expect(await markPaid.execute(order.id, 'pay-1', 'PAY-AAAA1111')).toEqual({ id: order.id, status: 'PAID' });
    clock.advance(10);
    expect(await markPaid.execute(order.id, 'pay-1', 'PAY-AAAA1111')).toEqual({ id: order.id, status: 'PAID' });
    const saved = orders.rows.get(order.id)!;
    expect(saved).toMatchObject({ status: 'PAID', paymentId: 'pay-1', paymentReference: 'PAY-AAAA1111' });
    expect(saved.paidAt).toEqual(new Date('2026-12-11T15:00:00.000Z'));
  });

  it('MarkOrderPaid rechaza pedidos cancelados, ya pagados con otro pago o inexistentes (CA-O18)', async () => {
    const markPaid = new MarkOrderPaidUseCase(orders, clock);
    const cancelled = await checkout.execute('u1', PICKUP);
    await new CancelOrderUseCase(orders, catalog, clock).execute('u1', cancelled.id);
    await expect(markPaid.execute(cancelled.id, 'pay-1', 'PAY-AAAA1111')).rejects.toBeInstanceOf(OrderNotPayableError);

    await new AddItemToCartUseCase(carts, catalog, clock).execute('u1', 'cam', 1);
    const paid = await checkout.execute('u1', PICKUP);
    await markPaid.execute(paid.id, 'pay-2', 'PAY-BBBB2222');
    await expect(markPaid.execute(paid.id, 'pay-3', 'PAY-CCCC3333')).rejects.toBeInstanceOf(OrderAlreadyPaidError);
    await expect(markPaid.execute('no-existe', 'pay-4', 'PAY-DDDD4444')).rejects.toBeInstanceOf(OrderNotFoundError);
  });
});
