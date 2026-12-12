/**
 * PROPÓSITO: Adaptadores de los puertos IdGenerator y Clock.
 *   - next(): UUID v4 del pago.
 *   - reference(): referencia visible PAY- + 8 caracteres alfanuméricos en mayúscula, al azar.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: ProcessPayment (a través de los puertos).
 * LIBRERÍAS:
 *  - crypto (Node): randomUUID y randomInt, aleatoriedad segura sin librerías extra.
 */
import { Injectable } from '@nestjs/common';
import { randomInt, randomUUID } from 'crypto';
import type { Clock, IdGenerator } from '../../application/ports/payments.ports';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

@Injectable()
export class UuidIdGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }

  reference(): string {
    let code = '';
    for (let i = 0; i < 8; i += 1) code += ALPHABET[randomInt(ALPHABET.length)];
    return `PAY-${code}`;
  }
}

@Injectable()
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
