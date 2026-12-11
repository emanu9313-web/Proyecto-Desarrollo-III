/**
 * PROPÓSITO: Caso de uso GetPaymentMethods (CA-P13): métodos de pago disponibles, bancos de prueba de PSE
 *   y tarjetas de prueba, para que el frontend los muestre con el aviso de pasarela simulada.
 *   PSE_BANKS es también la lista de bancos válidos que usa ProcessPayment.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: ProcessPayment (valida bankCode) y (Fase 7) GET /payments/methods.
 * LIBRERÍAS: ninguna.
 */

export const SIMULATION_NOTICE = 'Pasarela simulada — proyecto académico. No ingreses datos reales.';

export const PSE_BANKS = [
  { code: 'BANCO_APROBADO', name: 'Banco de pruebas — aprobado' },
  { code: 'BANCO_RECHAZADO', name: 'Banco de pruebas — rechazado' },
  { code: 'BANCO_ERROR', name: 'Banco de pruebas — con error' },
] as const;

/** Tarjetas de prueba públicas (las mismas de la spec). No son datos reales de nadie. */
export const TEST_CARDS = [
  { number: '4242 4242 4242 4242', brand: 'VISA', result: 'APPROVED' },
  { number: '5555 5555 5555 4444', brand: 'MASTERCARD', result: 'APPROVED' },
  { number: '4000 0000 0000 0002', brand: 'VISA', result: 'DECLINED', failureCode: 'CARD_DECLINED' },
  { number: '4000 0000 0000 9995', brand: 'VISA', result: 'DECLINED', failureCode: 'INSUFFICIENT_FUNDS' },
  { number: '4000 0000 0000 0119', brand: 'VISA', result: 'FAILED', failureCode: 'PROCESSING_ERROR' },
] as const;

export function isKnownBank(code: unknown): boolean {
  return PSE_BANKS.some((bank) => bank.code === code);
}

export class GetPaymentMethodsUseCase {
  execute() {
    return {
      notice: SIMULATION_NOTICE,
      methods: [
        { code: 'CARD', name: 'Tarjeta débito o crédito', brands: ['VISA', 'MASTERCARD'] },
        { code: 'PSE', name: 'PSE (banco simulado)' },
      ],
      banks: PSE_BANKS.map((bank) => ({ ...bank })),
      testCards: TEST_CARDS.map((card) => ({ ...card })),
    };
  }
}
