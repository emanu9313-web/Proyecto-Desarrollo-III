// PROPÓSITO: pruebas de las utilidades de tarjeta (Luhn, marca, formato y vencimiento) que usa PaymentPage.
import { describe, expect, it } from 'vitest';
import { cardBrand, groupCard, luhn, onlyDigits, parseExpiry } from './card';

describe('luhn', () => {
  it.each(['4242424242424242', '5555555555554444', '4000000000000002', '4000000000009995'])('acepta la tarjeta de prueba %s', (n) => expect(luhn(n)).toBe(true));
  it('rechaza un número con el dígito de control alterado', () => expect(luhn('4242424242424241')).toBe(false));
  it('rechaza longitudes fuera de 13–19 y caracteres no numéricos', () => {
    expect(luhn('424242424242')).toBe(false);
    expect(luhn('42424242424242424242')).toBe(false);
    expect(luhn('4242 4242 4242 4242')).toBe(false);
  });
});

describe('cardBrand', () => {
  it('detecta Visa y Mastercard (51–55 y 2221–2720)', () => {
    expect(cardBrand('4242')).toBe('VISA');
    expect(cardBrand('5555')).toBe('MASTERCARD');
    expect(cardBrand('2221')).toBe('MASTERCARD');
  });
  it('no reconoce otras marcas', () => expect(cardBrand('3782822463')).toBeNull());
});

describe('formato y vencimiento', () => {
  it('agrupa de a 4 y descarta lo que no es dígito', () => {
    expect(groupCard('4242-4242 4242x4242')).toBe('4242 4242 4242 4242');
    expect(onlyDigits('12/30')).toBe('1230');
  });
  it('interpreta MM/AA y rechaza meses inválidos o fechas vencidas', () => {
    const now = new Date(2026, 11, 11);
    expect(parseExpiry('12/30', now)).toEqual({ month: 12, year: 2030 });
    expect(parseExpiry('13/30', now)).toBeNull();
    expect(parseExpiry('11/26', now)).toBeNull();
    expect(parseExpiry('12/26', now)).toEqual({ month: 12, year: 2026 }); // vence al terminar el mes
  });
});
