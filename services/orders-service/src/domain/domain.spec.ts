/**
 * PROPÓSITO: Pruebas del dominio de pedidos: Money, OrderNumber, Cart (límites, suma de cantidades,
 *   total) y Order (transiciones de estado e idempotencia de markPaid y cancel).
 * CAPA: domain (pruebas). Sin base de datos ni red.
 * SE CONECTA CON: value-objects/, entities/ y errors/orders.errors.ts.
 * LIBRERÍAS: @jest/globals.
 */
import { describe, expect, it } from '@jest/globals';
import { Cart } from './entities/cart.entity';
import { Order } from './entities/order.entity';
import {
  CartItemNotFoundError, CartLimitExceededError, InvalidOrderStateError, OrderAlreadyPaidError, OrderNotPayableError, ValidationError,
} from './errors/orders.errors';
import { Money } from './value-objects/money.vo';
import { OrderNumber } from './value-objects/order-number.vo';

const now = new Date('2026-12-11T15:00:00.000Z');
const later = new Date('2026-12-11T15:30:00.000Z');
const snapshot = (productId: string, price = 10000) => ({ productId, sku: `SKU-${productId}`, name: `Producto ${productId}`, unitPrice: price, imageUrl: null });

describe('Money', () => {
  it('acepta enteros positivos y opera sin decimales', () => {
    expect(Money.of(45000).multiply(2).amount).toBe(90000);
    expect(Money.of(1000).add(Money.of(500)).amount).toBe(1500);
    expect(Money.of(1).currency).toBe('COP');
  });

  it.each([0, -5, 1.5, Number.NaN])('rechaza %p', (v) => {
    expect(() => Money.of(v)).toThrow(ValidationError);
  });

  it('rechaza multiplicar por cantidades no enteras o no positivas', () => {
    expect(() => Money.of(1000).multiply(0)).toThrow(ValidationError);
  });
});

describe('OrderNumber', () => {
  it('acepta UV- seguido de 8 caracteres alfanuméricos en mayúscula', () => {
    expect(OrderNumber.create('uv-7k3q9xza').value).toBe('UV-7K3Q9XZA');
  });

  it.each(['UV-123', 'XX-12345678', 'UV-1234567$', ''])('rechaza %p', (v) => {
    expect(() => OrderNumber.create(v)).toThrow(ValidationError);
  });
});

describe('Cart', () => {
  it('empieza vacío con total 0', () => {
    const cart = Cart.empty('u1', now);
    expect(cart.items).toEqual([]);
    expect(cart.total()).toBe(0);
    expect(cart.isEmpty).toBe(true);
  });

  it('agrega líneas, suma cantidades del mismo producto con tope 10 y calcula el total (CA-O02)', () => {
    const cart = Cart.empty('u1', now);
    cart.addItem(snapshot('a', 45000), 2, now);
    cart.addItem(snapshot('b', 1000), 1, now);
    cart.addItem(snapshot('a', 45000), 3, later);
    expect(cart.quantityOf('a')).toBe(5);
    expect(cart.total()).toBe(45000 * 5 + 1000);
    cart.addItem(snapshot('a', 45000), 9, later);
    expect(cart.quantityOf('a')).toBe(10);
    expect(cart.updatedAt).toEqual(later);
  });

  it('actualiza el precio guardado cuando se vuelve a agregar el producto', () => {
    const cart = Cart.empty('u1', now);
    cart.addItem(snapshot('a', 1000), 1, now);
    cart.addItem(snapshot('a', 1500), 1, now);
    expect(cart.items[0].unitPrice.amount).toBe(1500);
  });

  it.each([0, -1, 2.5, 11])('rechaza la cantidad %p (CA-O05)', (q) => {
    expect(() => Cart.empty('u1', now).addItem(snapshot('a'), q, now)).toThrow(ValidationError);
  });

  it('admite máximo 20 líneas', () => {
    const cart = Cart.empty('u1', now);
    for (let i = 0; i < 20; i += 1) cart.addItem(snapshot(`p${i}`), 1, now);
    expect(() => cart.addItem(snapshot('p20'), 1, now)).toThrow(CartLimitExceededError);
    cart.addItem(snapshot('p0'), 1, now); // sumar a una línea existente sí se permite
    expect(cart.quantityOf('p0')).toBe(2);
  });

  it('cambia la cantidad, quita líneas de forma idempotente y se vacía', () => {
    const cart = Cart.empty('u1', now);
    cart.addItem(snapshot('a'), 1, now);
    cart.addItem(snapshot('b'), 1, now);
    cart.setQuantity('a', 7, later);
    expect(cart.quantityOf('a')).toBe(7);
    expect(() => cart.setQuantity('a', 0, later)).toThrow(ValidationError);
    expect(() => cart.setQuantity('zzz', 1, later)).toThrow(CartItemNotFoundError);
    cart.removeItem('b', later);
    cart.removeItem('b', later);
    expect(cart.items.map((i) => i.productId)).toEqual(['a']);
    cart.clear(later);
    expect(cart.isEmpty).toBe(true);
  });

  it('se reconstruye desde persistencia', () => {
    const cart = Cart.empty('u1', now);
    cart.addItem(snapshot('a', 2000), 3, now);
    expect(Cart.restore(cart.toSnapshot()).toSnapshot()).toEqual(cart.toSnapshot());
  });
});

describe('Order', () => {
  const place = () =>
    Order.place({
      id: 'o1', orderNumber: 'UV-ABCD1234', userId: 'u1', deliveryMethod: 'PICKUP_ON_CAMPUS', notes: '  Recojo en la tarde ',
      lines: [{ ...snapshot('a', 45000), quantity: 2 }, { ...snapshot('b', 1000), quantity: 1 }],
    }, now);

  it('se crea PENDING_PAYMENT con subtotales y total calculados', () => {
    const o = place();
    expect(o.status).toBe('PENDING_PAYMENT');
    expect(o.total.amount).toBe(91000);
    expect(o.items.map((i) => i.subtotal.amount)).toEqual([90000, 1000]);
    expect(o.notes).toBe('Recojo en la tarde');
    expect(o.orderNumber.value).toBe('UV-ABCD1234');
  });

  it('valida líneas, método de entrega y notas', () => {
    const base = { id: 'o1', orderNumber: 'UV-ABCD1234', userId: 'u1', deliveryMethod: 'PICKUP_ON_CAMPUS' as const, lines: [{ ...snapshot('a'), quantity: 1 }] };
    expect(() => Order.place({ ...base, lines: [] }, now)).toThrow(ValidationError);
    expect(() => Order.place({ ...base, deliveryMethod: 'DOMICILIO' as never }, now)).toThrow(ValidationError);
    expect(() => Order.place({ ...base, notes: 'x'.repeat(501) }, now)).toThrow(ValidationError);
  });

  it('markPaid pasa a PAID y es idempotente con el mismo paymentId', () => {
    const o = place();
    expect(o.markPaid('pay-1', 'PAY-AAAA1111', later)).toBe(true);
    expect(o.status).toBe('PAID');
    expect(o.paidAt).toEqual(later);
    expect(o.markPaid('pay-1', 'PAY-AAAA1111', later)).toBe(false);
    expect(() => o.markPaid('pay-2', 'PAY-BBBB2222', later)).toThrow(OrderAlreadyPaidError);
  });

  it('no se puede pagar un pedido cancelado (CA-O18)', () => {
    const o = place();
    o.cancel(later);
    expect(() => o.markPaid('pay-1', 'PAY-AAAA1111', later)).toThrow(OrderNotPayableError);
  });

  it('cancel es idempotente y no aplica a pedidos pagados (CA-O13)', () => {
    const o = place();
    expect(o.cancel(later)).toBe(true);
    expect(o.status).toBe('CANCELLED');
    expect(o.cancel(later)).toBe(false);
    const paid = place();
    paid.markPaid('pay-1', 'PAY-AAAA1111', later);
    expect(() => paid.cancel(later)).toThrow(InvalidOrderStateError);
  });

  it('se reconstruye desde persistencia', () => {
    const o = place();
    o.markPaid('pay-1', 'PAY-AAAA1111', later);
    expect(Order.restore(o.toSnapshot()).toSnapshot()).toEqual(o.toSnapshot());
  });
});
