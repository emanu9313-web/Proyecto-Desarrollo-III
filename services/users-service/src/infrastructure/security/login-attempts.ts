/**
 * INFRAESTRUCTURA — Bloqueo de intentos fallidos de login por IP.
 *
 * Guarda en memoria la hora de cada fallo por IP. Si una IP acumula 5 fallos
 * en el último minuto, el siguiente intento recibe HTTP 429 hasta que pase
 * la ventana. Protege contra ataques de adivinación de contraseñas.
 *
 * Nota: al estar en memoria, se reinicia si el servicio se reinicia y no se
 * comparte entre varias réplicas del servicio.
 */
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

const WINDOW_MS = 60_000; // ventana de tiempo: 1 minuto
const MAX_FAILURES = 5;    // fallos permitidos dentro de la ventana

@Injectable()
export class LoginAttempts {
  private readonly failures = new Map<string, number[]>();

  assertAllowed(ip: string) {
    const recent = this.getRecent(ip);
    if (recent.length >= MAX_FAILURES) {
      throw new HttpException({
        statusCode: 429,
        code: 'LOGIN_RATE_LIMITED',
        message: 'Demasiados intentos fallidos. Espera un minuto e inténtalo de nuevo.',
      }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  recordFailure(ip: string) {
    this.failures.set(ip, [...this.getRecent(ip), Date.now()]);
  }

  /** Devuelve los fallos de la IP dentro de la ventana y limpia los antiguos. */
  private getRecent(ip: string): number[] {
    const cutoff = Date.now() - WINDOW_MS;
    const recent = (this.failures.get(ip) ?? []).filter((timestamp) => timestamp > cutoff);
    if (recent.length) this.failures.set(ip, recent);
    else this.failures.delete(ip);
    return recent;
  }
}
