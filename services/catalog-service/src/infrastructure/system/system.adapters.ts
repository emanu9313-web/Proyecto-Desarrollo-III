/**
 * PROPÓSITO: Adaptadores de los puertos IdGenerator y Clock. Existen como puertos para que las pruebas
 *   usen ids y fechas predecibles; aquí están las versiones reales.
 * CAPA: infrastructure (Interface Adapters).
 * SE CONECTA CON: los casos de uso que crean productos, categorías y reservas (a través de los puertos).
 * LIBRERÍAS:
 *  - crypto (Node): randomUUID genera ids UUID v4 sin librerías extra.
 */
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Clock, IdGenerator } from '../../application/ports/catalog.ports';

@Injectable()
export class UuidIdGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}

@Injectable()
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
