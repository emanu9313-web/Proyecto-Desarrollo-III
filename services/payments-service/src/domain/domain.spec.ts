/**
 * PROPÓSITO: Pruebas unitarias del dominio de pagos: Money, CardNumber (Luhn y marcas), CardExpiry, Cvv,
 *   PaymentStatus y la entidad Payment con su única transición APPROVED → REFUNDED.
 * CAPA: domain (pruebas).
 * SE CONECTA CON: los value objects y la entidad de esta carpeta.
 * LIBRERÍAS:
 *  - @jest/globals: describe/it/expect.
 */
import { describe, expect, it } from '@jest/globals';
import { Payment, RecordPaymentInput } from './entities/payment.entity';
import { InvalidPaymentStateError, ValidationError } from './errors/payments.errors';
import { CardExpiry } from './value-objects/card-expiry.vo';
import { CardNumber } from './value-objects/card-number.vo';
import { Cvv } from './value-objects/cvv.vo';
import { Money } from './value-objects/money.vo';
import { canTransition, isPaymentMethod } from './value-objects/payment-status.vo';

const NOW = new Date('2026-12-11T15:00:00.000Z');

describe('Money', () => {
  it('acepta enteros positivos y rechaza cero, negativos y decimales', () => {
    expect(Money.of(90000)).toMatchObject({ amount: 90000, currency: 'COP' });
    for (const bad of [0, -1, 1.5, Number.NaN]) expect(() => Money.of(bad)).toThrow(ValidationError);
  });
});

describe('CardNumber', () => {
  it.each([
    ['4242 4242 4242 4242', 'VISA', '4242'],
    ['5555-5555-5555-4444', 'MASTERCARD', '4444'],
    ['2221000000000009', 'MASTERCARD', '0009'],
    ['4000000000000002', 'VISA', '0002'],
    ['4000000000009995', 'VISA', '9995'],
    ['4000000000000119', 'VISA', '0119'],
    ['4222222222222', 'VISA', '2222'], // 13 dígitos
  ])('%s es una tarjeta %s válida', (raw, brand, last4) => {
    const card = CardNumber.tryParse(raw)!;
    expect(card.brand).toBe(brand);
    expect(card.last4).toBe(last4);
    expect(card.reveal()).toBe(raw.replace(/[\s-]/g, ''));
  });

  it.each([
    ['4242 4242 4242 4241', 'Luhn incorrecto'],
    ['378282246310005', 'American Express (marca no aceptada)'],
    ['6011111111111117', 'Discover (marca no aceptada)'],
    ['424242424242', 'menos de 13 dígitos'],
    ['42424242424242424242', 'más de 19 dígitos'],
    ['4242 4242 4242 424a', 'con letras'],
    ['', 'vacío'],
  ])('%s es inválida (%s)', (raw) => {
    expect(CardNumber.tryParse(raw)).toBeNull();
  });

  it('rechaza valores que no son texto', () => {
    expect(CardNumber.tryParse(4242424242424242)).toBeNull();
    expect(CardNumber.tryParse(undefined)).toBeNull();
  });

  it('nunca muestra el número completo al imprimirse o serializarse', () => {
    const card = CardNumber.tryParse('4242424242424242')!;
    expect(String(card)).toBe('VISA •••• 4242');
    expect(JSON.stringify({ card })).not.toContain('4242424242424242');
  });
});

describe('CardExpiry', () => {
  it('acepta años de 2 y 4 dígitos', () => {
    expect(CardExpiry.tryParse(12, 30)).toMatchObject({ month: 12, year: 2030 });
    expect(CardExpiry.tryParse(1, 2031)).toMatchObject({ month: 1, year: 2031 });
  });

  it('rechaza meses fuera de 1–12, años mal formados y valores no enteros', () => {
    for (const [m, y] of [[0, 2030], [13, 2030], [12, 123], [12, 10000], ['12', 2030], [12, 2030.5]]) {
      expect(CardExpiry.tryParse(m, y)).toBeNull();
    }
  });

  it('vale hasta el último instante del mes de vencimiento', () => {
    const dec2026 = CardExpiry.tryParse(12, 2026)!;
    expect(dec2026.isExpiredAt(NOW)).toBe(false);
    expect(dec2026.isExpiredAt(new Date('2026-12-31T23:59:59.999Z'))).toBe(false);
    expect(dec2026.isExpiredAt(new Date('2027-01-01T00:00:00.000Z'))).toBe(true);
    expect(CardExpiry.tryParse(11, 26)!.isExpiredAt(NOW)).toBe(true);
  });
});

describe('Cvv', () => {
  it('exige exactamente 3 dígitos en texto', () => {
    expect(Cvv.isValid('123')).toBe(true);
    for (const bad of ['12', '1234', 'abc', 123, '', undefined]) expect(Cvv.isValid(bad)).toBe(false);
  });
});

describe('PaymentStatus', () => {
  it('solo permite APPROVED → REFUNDED', () => {
    expect(canTransition('APPROVED', 'REFUNDED')).toBe(true);
    expect(canTransition('DECLINED', 'REFUNDED')).toBe(false);
    expect(canTransition('FAILED', 'APPROVED')).toBe(false);
    expect(canTransition('REFUNDED', 'APPROVED')).toBe(false);
  });

  it('reconoce los métodos CARD y PSE', () => {
    expect(isPaymentMethod('CARD')).toBe(true);
    expect(isPaymentMethod('PSE')).toBe(true);
    expect(isPaymentMethod('NEQUI')).toBe(false);
    expect(isPaymentMethod(undefined)).toBe(false);
  });
});

describe('Payment', () => {
  const base = (over: Partial<RecordPaymentInput> = {}): RecordPaymentInput => ({
    id: 'pay-1',
    reference: 'PAY-ABCD1234',
    orderId: 'order-1',
    userId: 'user-ana',
    amount: Money.of(90000),
    method: 'CARD',
    cardBrand: 'VISA',
    cardLast4: '4242',
    outcome: 'APPROVED',
    authorizationCode: '123456',
    ...over,
  });

  it('registra un pago aprobado con datos seguros de la tarjeta', () => {
    const snap = Payment.record(base(), NOW).toSnapshot();
    expect(snap).toEqual({
      id: 'pay-1', reference: 'PAY-ABCD1234', orderId: 'order-1', userId: 'user-ana', amount: 90000,
      method: 'CARD', status: 'APPROVED', cardBrand: 'VISA', cardLast4: '4242', authorizationCode: '123456',
      createdAt: NOW, processedAt: NOW,
    });
  });

  it('registra intentos rechazados o fallidos con su failureCode y sin código de autorización', () => {
    const declined = Payment.record(base({ outcome: 'DECLINED', failureCode: 'INSUFFICIENT_FUNDS' }), NOW);
    expect(declined.toSnapshot()).toMatchObject({ status: 'DECLINED', failureCode: 'INSUFFICIENT_FUNDS' });
    expect(declined.authorizationCode).toBeUndefined();
    const pse = Payment.record(base({ method: 'PSE', cardBrand: undefined, cardLast4: undefined, bankCode: 'BANCO_ERROR', outcome: 'FAILED', failureCode: 'PROCESSING_ERROR' }), NOW);
    expect(pse.toSnapshot()).toMatchObject({ method: 'PSE', status: 'FAILED', bankCode: 'BANCO_ERROR' });
    expect(pse.toSnapshot().cardBrand).toBeUndefined();
  });

  it('valida referencia, últimos 4 dígitos y la coherencia del resultado', () => {
    expect(() => Payment.record(base({ reference: 'PAY-abc' }), NOW)).toThrow(ValidationError);
    expect(() => Payment.record(base({ cardLast4: '4242424242424242' }), NOW)).toThrow(ValidationError);
    expect(() => Payment.record(base({ authorizationCode: undefined }), NOW)).toThrow(ValidationError);
    expect(() => Payment.record(base({ outcome: 'DECLINED' }), NOW)).toThrow(ValidationError);
  });

  it('APPROVED → REFUNDED es la única transición; las demás fallan', () => {
    const payment = Payment.record(base(), NOW);
    const later = new Date('2026-12-11T15:01:00.000Z');
    payment.refund(later);
    expect(payment.toSnapshot()).toMatchObject({ status: 'REFUNDED', refundedAt: later });
    expect(() => payment.refund(later)).toThrow(InvalidPaymentStateError);
    const declined = Payment.record(base({ outcome: 'DECLINED', failureCode: 'CARD_DECLINED' }), NOW);
    expect(() => declined.refund(later)).toThrow(InvalidPaymentStateError);
  });

  it('restore reconstruye el pago y belongsTo compara el dueño', () => {
    const restored = Payment.restore(Payment.record(base(), NOW).toSnapshot());
    expect(restored.id).toBe('pay-1');
    expect(restored.reference).toBe('PAY-ABCD1234');
    expect(restored.orderId).toBe('order-1');
    expect(restored.userId).toBe('user-ana');
    expect(restored.status).toBe('APPROVED');
    expect(restored.failureCode).toBeUndefined();
    expect(restored.belongsTo('user-ana')).toBe(true);
    expect(restored.belongsTo('user-carlos')).toBe(false);
  });
});
