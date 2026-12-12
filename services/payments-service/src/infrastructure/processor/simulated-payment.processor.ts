/**
 * PROPÓSITO: Pasarela de pagos SIMULADA (proyecto académico): no mueve dinero ni se conecta a bancos.
 *   Decide el resultado de forma determinística con las tablas de tarjetas y bancos de prueba de la spec,
 *   espera SIMULATED_LATENCY_MS para que el frontend muestre «procesando» y genera un código de
 *   autorización de 6 dígitos. El reembolso simulado siempre tiene éxito.
 * CAPA: infrastructure (Interface Adapters) — implementa el puerto PaymentProcessor.
 * SE CONECTA CON: ProcessPayment (a través del puerto). Una pasarela real se cambiaría solo aquí.
 * LIBRERÍAS:
 *  - crypto (Node): randomInt para el código de autorización simulado.
 *  - @nestjs/common: @Injectable e @Inject.
 */
import { Inject, Injectable } from '@nestjs/common';
import { randomInt } from 'crypto';
import type { ChargeRequest, ChargeResult, PaymentProcessor } from '../../application/ports/payments.ports';

export const SIMULATED_LATENCY_MS = Symbol('SIMULATED_LATENCY_MS');

/** Tarjetas de prueba con resultado distinto de APPROVED (número normalizado → resultado). */
const CARD_RULES: Record<string, ChargeResult> = {
  '4000000000000002': { outcome: 'DECLINED', failureCode: 'CARD_DECLINED' },
  '4000000000009995': { outcome: 'DECLINED', failureCode: 'INSUFFICIENT_FUNDS' },
  '4000000000000119': { outcome: 'FAILED', failureCode: 'PROCESSING_ERROR' },
};

/** Bancos de prueba de PSE con resultado distinto de APPROVED. */
const BANK_RULES: Record<string, ChargeResult> = {
  BANCO_RECHAZADO: { outcome: 'DECLINED', failureCode: 'PSE_REJECTED' },
  BANCO_ERROR: { outcome: 'FAILED', failureCode: 'PROCESSING_ERROR' },
};

@Injectable()
export class SimulatedPaymentProcessor implements PaymentProcessor {
  constructor(@Inject(SIMULATED_LATENCY_MS) private readonly latencyMs: number) {}

  async charge(request: ChargeRequest): Promise<ChargeResult> {
    await this.wait();
    // Cualquier otra Visa/Mastercard válida (ya pasó Luhn en el dominio) o BANCO_APROBADO → aprobado.
    const rule = request.method === 'CARD' ? CARD_RULES[request.cardNumber ?? ''] : BANK_RULES[request.bankCode ?? ''];
    if (rule) return { ...rule };
    return { outcome: 'APPROVED', authorizationCode: String(randomInt(0, 1_000_000)).padStart(6, '0') };
  }

  async refund(_authorizationCode: string): Promise<void> {
    await this.wait(); // el reembolso simulado siempre tiene éxito
  }

  private wait(): Promise<void> {
    return this.latencyMs > 0 ? new Promise((resolve) => setTimeout(resolve, this.latencyMs)) : Promise.resolve();
  }
}
