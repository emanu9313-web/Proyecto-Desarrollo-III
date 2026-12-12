/**
 * PROPÓSITO: Logger seguro de pagos (RF-P07, CA-P15). Antes de escribir CUALQUIER log reemplaza:
 *   - toda secuencia de 13 a 19 dígitos (aunque tenga espacios o guiones) → "[TARJETA OCULTA]";
 *   - cualquier campo cvv / expMonth / expYear / number en texto tipo JSON → "[OCULTO]".
 *   Se instala como logger de toda la aplicación, así también protege los logs de NestJS y de librerías.
 * CAPA: infrastructure (system).
 * SE CONECTA CON: main.ts (app.useLogger) y el filtro de errores, que registra fallos inesperados.
 * LIBRERÍAS:
 *  - @nestjs/common: ConsoleLogger, el logger de consola de NestJS que se extiende.
 */
import { ConsoleLogger } from '@nestjs/common';

// 13 a 19 dígitos, permitiendo un espacio o guion entre ellos (4242 4242 4242 4242).
const CARD_SEQUENCE = /\d(?:[ -]?\d){12,18}/g;
// "cvv": "123" · cvv=123 · 'cvv': '123' (también expMonth, expYear y number)
const SENSITIVE_FIELD = /(["']?(?:cvv|cvc|expMonth|expYear|number)["']?\s*[:=]\s*)(["']?)[^"',}\s]*\2/gi;

export function maskSensitive(text: string): string {
  return text.replace(SENSITIVE_FIELD, '$1$2[OCULTO]$2').replace(CARD_SEQUENCE, '[TARJETA OCULTA]');
}

function maskAny(value: unknown): unknown {
  if (typeof value === 'string') return maskSensitive(value);
  if (value instanceof Error) {
    const copy = new Error(maskSensitive(value.message));
    copy.name = value.name;
    copy.stack = value.stack ? maskSensitive(value.stack) : undefined;
    return copy;
  }
  if (value && typeof value === 'object') {
    try {
      return maskSensitive(JSON.stringify(value));
    } catch {
      return '[objeto no serializable]';
    }
  }
  return value;
}

export class SafeLogger extends ConsoleLogger {
  log(message: unknown, ...rest: unknown[]) { super.log(maskAny(message), ...rest.map(maskAny)); }
  error(message: unknown, ...rest: unknown[]) { super.error(maskAny(message), ...rest.map(maskAny)); }
  warn(message: unknown, ...rest: unknown[]) { super.warn(maskAny(message), ...rest.map(maskAny)); }
  debug(message: unknown, ...rest: unknown[]) { super.debug(maskAny(message), ...rest.map(maskAny)); }
  verbose(message: unknown, ...rest: unknown[]) { super.verbose(maskAny(message), ...rest.map(maskAny)); }
  fatal(message: unknown, ...rest: unknown[]) { super.fatal(maskAny(message), ...rest.map(maskAny)); }
}
