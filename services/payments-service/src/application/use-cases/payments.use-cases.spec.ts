/**
 * PROPÓSITO: Pruebas unitarias de los casos de uso de pagos con fakes (sin base de datos ni red):
 *   aprobado, rechazado, fondos insuficientes, error de pasarela, validación, pedido ajeno, pagado y
 *   cancelado, markPaid fallando con reembolso, pedido cancelado entre medias y doble pago; además
 *   GetPayment, ListPaymentsByOrder y GetPaymentMethods.
 * CAPA: application (pruebas).
 * SE CONECTA CON: los casos de uso y test/fakes/in-memory.ts.
 * LIBRERÍAS:
 *  - @jest/globals: describe/it/expect.
 */
import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  OrderAlreadyPaidError, OrderNotFoundError, OrderNotPayableError, OrdersUnavailableError, PaymentDeclinedError,
  PaymentGatewayError, PaymentNotFoundError, ValidationError,
} from '../../domain/errors/payments.errors';
import {
  FakeOrdersGateway, FakePaymentProcessor, FixedClock, InMemoryPaymentRepository, SequentialIdGenerator,
} from '../../../test/fakes/in-memory';
import { GetPaymentMethodsUseCase, PSE_BANKS, SIMULATION_NOTICE } from './get-payment-methods.use-case';
import { GetPaymentUseCase } from './get-payment.use-case';
import { ListPaymentsByOrderUseCase } from './list-payments-by-order.use-case';
import { ProcessPaymentInput, ProcessPaymentUseCase } from './process-payment.use-case';

const VISA_OK = '4242 4242 4242 4242';
const card = (number: string, over: Record<string, unknown> = {}) => ({
  holderName: 'ANA GOMEZ', number, expMonth: 12, expYear: 2030, cvv: '123', ...over,
});

describe('Casos de uso de pagos', () => {
  let repo: InMemoryPaymentRepository;
  let processor: FakePaymentProcessor;
  let orders: FakeOrdersGateway;
  let clock: FixedClock;
  let process: ProcessPaymentUseCase;

  const pay = (input: Partial<ProcessPaymentInput> = {}, userId = 'user-ana') =>
    process.execute(userId, { orderId: 'order-1', method: 'CARD', card: card(VISA_OK), ...input });

  beforeEach(() => {
    repo = new InMemoryPaymentRepository();
    processor = new FakePaymentProcessor();
    orders = new FakeOrdersGateway();
    clock = new FixedClock();
    process = new ProcessPaymentUseCase(repo, processor, orders, new SequentialIdGenerator(), clock);
    orders.add({ id: 'order-1', total: 90000 });
  });

  describe('ProcessPayment', () => {
    it('aprobado: guarda APPROVED, marca el pedido PAID y nunca devuelve el número ni el CVV', async () => {
      const view = await pay();
      expect(view).toMatchObject({
        id: 'pay-1', reference: 'PAY-00000001', orderId: 'order-1', amount: 90000, method: 'CARD', status: 'APPROVED',
        cardBrand: 'VISA', cardLast4: '4242', authorizationCode: '100001', message: 'Pago aprobado (simulado)',
      });
      expect(JSON.stringify(view)).not.toMatch(/4242424242424242|"123"/);
      expect(repo.records.get('pay-1')?.status).toBe('APPROVED');
      expect(JSON.stringify([...repo.records.values()])).not.toContain('4242424242424242');
      expect(orders.markPaidCalls).toEqual([{ orderId: 'order-1', paymentId: 'pay-1', paymentReference: 'PAY-00000001' }]);
      expect(orders.orders.get('order-1')?.status).toBe('PAID');
    });

    it('el monto sale del pedido, no del cliente (RF-P02)', async () => {
      orders.add({ id: 'order-1', total: 123000 });
      const input = { orderId: 'order-1', method: 'CARD', card: card(VISA_OK), amount: 1 } as ProcessPaymentInput;
      expect((await process.execute('user-ana', input)).amount).toBe(123000);
      expect(processor.charges[0]).toMatchObject({ amount: 123000, cardBrand: 'VISA', cardLast4: '4242' });
    });

    it('Mastercard y PSE aprobado también funcionan', async () => {
      expect((await pay({ card: card('5555 5555 5555 4444') })).cardBrand).toBe('MASTERCARD');
      orders.add({ id: 'order-2' });
      const pse = await pay({ orderId: 'order-2', method: 'PSE', card: undefined, pse: { bankCode: 'BANCO_APROBADO' } });
      expect(pse).toMatchObject({ method: 'PSE', bankCode: 'BANCO_APROBADO', status: 'APPROVED' });
      expect(pse.cardLast4).toBeUndefined();
    });

    it('rechazado (CA-P02): 402 con failureCode, intento DECLINED guardado, pedido pendiente y se puede reintentar', async () => {
      const error = await pay({ card: card('4000 0000 0000 0002') }).catch((e) => e);
      expect(error).toBeInstanceOf(PaymentDeclinedError);
      expect(error.details).toEqual({ paymentId: 'pay-1', failureCode: 'CARD_DECLINED' });
      expect(repo.records.get('pay-1')?.status).toBe('DECLINED');
      expect(orders.orders.get('order-1')?.status).toBe('PENDING_PAYMENT');
      expect(orders.markPaidCalls).toHaveLength(0);
      expect((await pay()).status).toBe('APPROVED'); // reintento
    });

    it('fondos insuficientes (CA-P03) y PSE rechazado', async () => {
      const funds = await pay({ card: card('4000 0000 0000 9995') }).catch((e) => e);
      expect(funds).toMatchObject({ code: 'PAYMENT_DECLINED', message: 'Fondos insuficientes (simulado)', details: { failureCode: 'INSUFFICIENT_FUNDS' } });
      const pse = await pay({ method: 'PSE', pse: { bankCode: 'BANCO_RECHAZADO' } }).catch((e) => e);
      expect(pse.details.failureCode).toBe('PSE_REJECTED');
    });

    it('error de pasarela (CA-P04): 503, intento FAILED y el pedido no cambia', async () => {
      const error = await pay({ card: card('4000 0000 0000 0119') }).catch((e) => e);
      expect(error).toBeInstanceOf(PaymentGatewayError);
      expect(error.details).toEqual({ paymentId: 'pay-1', failureCode: 'PROCESSING_ERROR' });
      expect(repo.records.get('pay-1')?.status).toBe('FAILED');
      expect(orders.orders.get('order-1')?.status).toBe('PENDING_PAYMENT');
      await expect(pay({ method: 'PSE', pse: { bankCode: 'BANCO_ERROR' } })).rejects.toBeInstanceOf(PaymentGatewayError);
    });

    it('si la pasarela lanza una excepción, responde PAYMENT_GATEWAY_ERROR sin guardar nada', async () => {
      processor.throwOnCharge = true;
      await expect(pay()).rejects.toBeInstanceOf(PaymentGatewayError);
      expect(repo.records.size).toBe(0);
    });

    it('datos inválidos (CA-P05): 400 con todos los detalles, sin llamar a Pedidos ni a la pasarela', async () => {
      orders.down = true; // si se llamara a Pedidos, el error sería otro
      const error = await pay({ card: card('4242 4242 4242 4241', { expMonth: 11, expYear: 2026, cvv: '12' }) }).catch((e) => e);
      expect(error).toBeInstanceOf(ValidationError);
      expect(error.details.map((i: { code: string }) => i.code)).toEqual(['INVALID_CARD_NUMBER', 'CARD_EXPIRED', 'INVALID_CVV']);
      expect(JSON.stringify(error.details)).not.toContain('4242');

      const cases: Array<[Partial<ProcessPaymentInput>, string]> = [
        [{ method: 'NEQUI' }, 'INVALID_METHOD'],
        [{ card: undefined }, 'REQUIRED'],
        [{ method: 'PSE', card: undefined }, 'REQUIRED'],
        [{ method: 'PSE', pse: { bankCode: 'BANCO_REAL' } }, 'INVALID_BANK'],
        [{ card: card(VISA_OK, { expMonth: 13 }) }, 'INVALID_EXPIRY'],
        [{ orderId: ' ' }, 'REQUIRED'],
      ];
      for (const [input, code] of cases) {
        const e = await pay(input).catch((x) => x);
        expect(e).toBeInstanceOf(ValidationError);
        expect(e.details[0].code).toBe(code);
      }
      expect(processor.charges).toHaveLength(0);
      expect(repo.records.size).toBe(0);
    });

    it('pedido inexistente o de otro usuario (CA-P06) → ORDER_NOT_FOUND', async () => {
      await expect(pay({ orderId: 'no-existe' })).rejects.toBeInstanceOf(OrderNotFoundError);
      await expect(pay({}, 'user-carlos')).rejects.toBeInstanceOf(OrderNotFoundError);
      expect(processor.charges).toHaveLength(0);
    });

    it('pedido pagado → ORDER_ALREADY_PAID; cancelado → ORDER_NOT_PAYABLE (CA-P07)', async () => {
      orders.add({ id: 'order-1', status: 'PAID' });
      await expect(pay()).rejects.toBeInstanceOf(OrderAlreadyPaidError);
      orders.add({ id: 'order-1', status: 'CANCELLED' });
      await expect(pay()).rejects.toBeInstanceOf(OrderNotPayableError);
      expect(processor.charges).toHaveLength(0);
    });

    it('Pedidos caído al consultar → ORDERS_UNAVAILABLE sin cobrar', async () => {
      orders.down = true;
      await expect(pay()).rejects.toBeInstanceOf(OrdersUnavailableError);
      expect(processor.charges).toHaveLength(0);
    });

    it('markPaid falla por red (CA-P10): reembolso automático, pago REFUNDED y 503', async () => {
      orders.markPaidError = new OrdersUnavailableError();
      clock.advance(0);
      await expect(pay()).rejects.toBeInstanceOf(OrdersUnavailableError);
      expect(processor.refunds).toEqual(['100001']);
      expect(repo.records.get('pay-1')).toMatchObject({ status: 'REFUNDED', refundedAt: clock.now() });
      expect(orders.orders.get('order-1')?.status).toBe('PENDING_PAYMENT');
    });

    it('pedido cancelado entre medias (CA-P11): reembolso automático y 409 ORDER_NOT_PAYABLE', async () => {
      orders.markPaidError = new OrderNotPayableError();
      await expect(pay()).rejects.toBeInstanceOf(OrderNotPayableError);
      expect(processor.refunds).toHaveLength(1);
      expect(repo.records.get('pay-1')?.status).toBe('REFUNDED');
    });

    it('doble pago (CA-P09): si ya hay un APPROVED, el segundo cobro se reembolsa y responde 409', async () => {
      await pay();
      orders.add({ id: 'order-1', status: 'PENDING_PAYMENT' }); // Pedidos aún no reflejaba el primer pago
      const error = await pay().catch((e) => e);
      expect(error).toBeInstanceOf(OrderAlreadyPaidError);
      expect(error.details).toEqual({ paymentId: 'pay-2' });
      expect(repo.records.get('pay-2')?.status).toBe('REFUNDED');
      expect([...repo.records.values()].filter((r) => r.status === 'APPROVED')).toHaveLength(1);
      expect(processor.refunds).toEqual(['100002']);
      expect(orders.markPaidCalls).toHaveLength(1);
    });

    it('dos pagos concurrentes del mismo pedido: nunca quedan dos APPROVED', async () => {
      const results = await Promise.allSettled([pay(), pay()]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect([...repo.records.values()].filter((r) => r.status === 'APPROVED')).toHaveLength(1);
    });

    it('si guardar el pago aprobado falla por otra causa, se propaga sin marcar el pedido', async () => {
      repo.failSave = new Error('MongoDB caído');
      await expect(pay()).rejects.toThrow('MongoDB caído');
      expect(orders.markPaidCalls).toHaveLength(0);
    });
  });

  describe('GetPayment y ListPaymentsByOrder (CA-P12)', () => {
    it('devuelve un pago propio y 404 si es de otro usuario o no existe', async () => {
      const paid = await pay();
      const get = new GetPaymentUseCase(repo);
      expect((await get.execute('user-ana', paid.id)).reference).toBe(paid.reference);
      await expect(get.execute('user-carlos', paid.id)).rejects.toBeInstanceOf(PaymentNotFoundError);
      await expect(get.execute('user-ana', 'no-existe')).rejects.toBeInstanceOf(PaymentNotFoundError);
    });

    it('lista solo los intentos del usuario, del más nuevo al más antiguo', async () => {
      await pay({ card: card('4000 0000 0000 0002') }).catch(() => undefined);
      clock.advance(1000);
      await pay();
      const list = new ListPaymentsByOrderUseCase(repo);
      const mine = await list.execute('user-ana', 'order-1');
      expect(mine.map((p) => p.status)).toEqual(['APPROVED', 'DECLINED']);
      expect(mine[1].message).toBe('Tarjeta rechazada (simulado)');
      expect(await list.execute('user-carlos', 'order-1')).toEqual([]);
    });
  });

  describe('GetPaymentMethods (CA-P13)', () => {
    it('devuelve los métodos, los bancos de prueba, las tarjetas de prueba y el aviso', () => {
      const methods = new GetPaymentMethodsUseCase().execute();
      expect(methods.notice).toBe(SIMULATION_NOTICE);
      expect(methods.methods.map((m) => m.code)).toEqual(['CARD', 'PSE']);
      expect(methods.banks.map((b) => b.code)).toEqual(PSE_BANKS.map((b) => b.code));
      expect(methods.testCards).toHaveLength(5);
    });
  });
});
