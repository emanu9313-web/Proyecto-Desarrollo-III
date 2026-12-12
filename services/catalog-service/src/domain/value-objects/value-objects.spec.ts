/**
 * PROPÓSITO: Pruebas de los value objects del catálogo (Money, Sku y Stock).
 * CAPA: domain (pruebas). No usan base de datos ni red.
 * SE CONECTA CON: money.vo.ts, sku.vo.ts, stock.vo.ts y catalog.errors.ts.
 * LIBRERÍAS: @jest/globals (describe, it, expect).
 */
import { describe, expect, it } from '@jest/globals';
import { InsufficientStockError, ValidationError } from '../errors/catalog.errors';
import { Money } from './money.vo';
import { Sku } from './sku.vo';
import { Stock } from './stock.vo';

describe('Money', () => {
  it('acepta enteros positivos en pesos colombianos', () => {
    const price = Money.of(45000);
    expect(price.amount).toBe(45000);
    expect(price.currency).toBe('COP');
  });

  it.each([0, -1, 10.5, Number.NaN])('rechaza el valor %p', (value) => {
    expect(() => Money.of(value)).toThrow(ValidationError);
  });

  it('multiplica por una cantidad entera positiva', () => {
    expect(Money.of(45000).multiply(2).amount).toBe(90000);
    expect(() => Money.of(1000).multiply(0)).toThrow(ValidationError);
  });

  it('suma dos montos', () => {
    expect(Money.of(1000).add(Money.of(500)).amount).toBe(1500);
  });

  it('compara por valor', () => {
    expect(Money.of(1000).equals(Money.of(1000))).toBe(true);
    expect(Money.of(1000).equals(Money.of(999))).toBe(false);
  });
});

describe('Sku', () => {
  it('normaliza espacios y minúsculas', () => {
    expect(Sku.create('  cam-uv-001 ').value).toBe('CAM-UV-001');
  });

  it.each(['AB', 'A'.repeat(31), 'CAM UV 001', 'CAM_UV', 'CAM/001', ''])('rechaza %p', (value) => {
    expect(() => Sku.create(value)).toThrow(ValidationError);
  });

  it('compara por valor', () => {
    expect(Sku.create('cam-1').equals(Sku.create('CAM-1'))).toBe(true);
  });
});

describe('Stock', () => {
  it('acepta cero y enteros positivos', () => {
    expect(Stock.of(0).quantity).toBe(0);
    expect(Stock.of(25).quantity).toBe(25);
  });

  it.each([-1, 2.5, Number.NaN])('rechaza el valor %p', (value) => {
    expect(() => Stock.of(value)).toThrow(ValidationError);
  });

  it('aumenta y disminuye sin modificar el original', () => {
    const stock = Stock.of(5);
    expect(stock.increase(3).quantity).toBe(8);
    expect(stock.decrease(5).quantity).toBe(0);
    expect(stock.quantity).toBe(5);
  });

  it('lanza InsufficientStockError si se resta más de lo disponible', () => {
    expect(() => Stock.of(2).decrease(3)).toThrow(InsufficientStockError);
  });

  it('solo acepta cantidades enteras positivas al aumentar o disminuir', () => {
    expect(() => Stock.of(2).increase(0)).toThrow(ValidationError);
    expect(() => Stock.of(2).decrease(-1)).toThrow(ValidationError);
  });
});
