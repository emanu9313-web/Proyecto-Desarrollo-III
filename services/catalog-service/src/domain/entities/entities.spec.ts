/**
 * PROPÓSITO: Pruebas de las entidades del catálogo (Product, Category, InventoryReservation).
 * CAPA: domain (pruebas). Sin base de datos ni red.
 * SE CONECTA CON: product.entity.ts, category.entity.ts e inventory-reservation.entity.ts.
 * LIBRERÍAS: @jest/globals.
 */
import { describe, expect, it } from '@jest/globals';
import { InsufficientStockError, TooManyImagesError, ValidationError } from '../errors/catalog.errors';
import { Category } from './category.entity';
import { InventoryReservation } from './inventory-reservation.entity';
import { Product } from './product.entity';

const now = new Date('2026-12-11T15:00:00.000Z');
const later = new Date('2026-12-11T16:00:00.000Z');

const validProduct = () =>
  Product.create(
    { id: 'p1', sku: 'cam-uv-001', name: '  Camiseta Univalle ', description: 'Algodón', price: 45000, categoryId: 'c1', stock: 10 },
    now,
  );

describe('Product', () => {
  it('se crea activo, normaliza SKU y nombre, y sin imágenes', () => {
    const p = validProduct();
    expect(p.sku.value).toBe('CAM-UV-001');
    expect(p.name).toBe('Camiseta Univalle');
    expect(p.isActive).toBe(true);
    expect(p.imageUrls).toEqual([]);
    expect(p.price.amount).toBe(45000);
    expect(p.stock.quantity).toBe(10);
    expect(p.createdAt).toEqual(now);
  });

  it.each([
    ['nombre corto', { name: 'ab' }],
    ['nombre largo', { name: 'a'.repeat(121) }],
    ['descripción larga', { description: 'x'.repeat(2001) }],
    ['precio decimal', { price: 10.5 }],
    ['precio cero', { price: 0 }],
    ['stock negativo', { stock: -1 }],
    ['SKU inválido', { sku: 'a b' }],
  ])('rechaza %s (CA-C05)', (_case, override) => {
    expect(() =>
      Product.create({ id: 'p1', sku: 'CAM-1', name: 'Camiseta', description: '', price: 1000, categoryId: 'c1', stock: 1, ...override }, now),
    ).toThrow(ValidationError);
  });

  it('actualiza solo los campos enviados y la fecha de modificación', () => {
    const p = validProduct();
    p.update({ name: 'Camiseta nueva', price: 50000 }, later);
    expect(p.name).toBe('Camiseta nueva');
    expect(p.price.amount).toBe(50000);
    expect(p.description).toBe('Algodón');
    expect(p.updatedAt).toEqual(later);
  });

  it('valida los cambios igual que al crear', () => {
    expect(() => validProduct().update({ price: -5 }, later)).toThrow(ValidationError);
  });

  it('se desactiva y se reactiva (borrado lógico)', () => {
    const p = validProduct();
    p.deactivate(later);
    expect(p.isActive).toBe(false);
    p.update({ isActive: true }, later);
    expect(p.isActive).toBe(true);
  });

  it('admite hasta 6 imágenes', () => {
    const p = validProduct();
    for (let i = 0; i < 6; i += 1) p.addImage(`/img/${i}.png`, later);
    expect(p.imageUrls).toHaveLength(6);
    expect(() => p.addImage('/img/7.png', later)).toThrow(TooManyImagesError);
  });

  it('ajusta el inventario sin dejarlo negativo', () => {
    const p = validProduct();
    p.adjustStock(-4, later);
    expect(p.stock.quantity).toBe(6);
    p.adjustStock(2, later);
    expect(p.stock.quantity).toBe(8);
    expect(() => p.adjustStock(-9, later)).toThrow(InsufficientStockError);
    expect(() => p.adjustStock(0, later)).toThrow(ValidationError);
  });

  it('se reconstruye desde persistencia sin perder datos', () => {
    const original = validProduct();
    original.addImage('/img/a.png', later);
    const copy = Product.restore(original.toSnapshot());
    expect(copy.toSnapshot()).toEqual(original.toSnapshot());
  });
});

describe('Category', () => {
  it('genera el slug sin tildes ni espacios', () => {
    const c = Category.create({ id: 'c1', name: ' Papelería y Útiles ', description: 'Para clase' });
    expect(c.name).toBe('Papelería y Útiles');
    expect(c.slug).toBe('papeleria-y-utiles');
  });

  it('rechaza nombres vacíos o demasiado largos', () => {
    expect(() => Category.create({ id: 'c1', name: ' a ' })).toThrow(ValidationError);
    expect(() => Category.create({ id: 'c1', name: 'x'.repeat(61) })).toThrow(ValidationError);
  });

  it('al renombrar actualiza el slug', () => {
    const c = Category.create({ id: 'c1', name: 'Ropa' });
    c.update({ name: 'Ropa Deportiva', description: 'Nueva' });
    expect(c.slug).toBe('ropa-deportiva');
    expect(c.description).toBe('Nueva');
  });

  it('se reconstruye desde persistencia', () => {
    const c = Category.create({ id: 'c1', name: 'Ropa' });
    expect(Category.restore(c.toSnapshot()).toSnapshot()).toEqual(c.toSnapshot());
  });
});

describe('InventoryReservation', () => {
  it('nace RESERVED y une las líneas repetidas del mismo producto', () => {
    const r = InventoryReservation.create('r1', [
      { productId: 'a', quantity: 2 },
      { productId: 'a', quantity: 1 },
      { productId: 'b', quantity: 1 },
    ], now);
    expect(r.status).toBe('RESERVED');
    expect(r.items).toEqual([{ productId: 'a', quantity: 3 }, { productId: 'b', quantity: 1 }]);
  });

  it('rechaza reservas vacías o con cantidades inválidas', () => {
    expect(() => InventoryReservation.create('r1', [], now)).toThrow(ValidationError);
    expect(() => InventoryReservation.create('r1', [{ productId: 'a', quantity: 0 }], now)).toThrow(ValidationError);
    expect(() => InventoryReservation.create('', [{ productId: 'a', quantity: 1 }], now)).toThrow(ValidationError);
  });

  it('se libera una sola vez', () => {
    const r = InventoryReservation.create('r1', [{ productId: 'a', quantity: 1 }], now);
    expect(r.release()).toBe(true);
    expect(r.status).toBe('RELEASED');
    expect(r.release()).toBe(false);
  });

  it('se reconstruye desde persistencia', () => {
    const r = InventoryReservation.create('r1', [{ productId: 'a', quantity: 1 }], now);
    expect(InventoryReservation.restore(r.toSnapshot()).toSnapshot()).toEqual(r.toSnapshot());
  });
});
