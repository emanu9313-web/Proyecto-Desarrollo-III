/**
 * PROPÓSITO: ÚNICO mecanismo de proxy del Gateway (GW-07). Reenvía la petición al microservicio conservando
 *   método, ruta, query, cabeceras y cuerpo, y devuelve tal cual el código, el tipo de contenido y el cuerpo.
 *   - JSON (ya leído por NestJS): se reenvía serializado, igual que en la Entrega 1 (GW-13).
 *   - multipart/form-data u otros: se reenvían los bytes ORIGINALES sin tocarlos (GW-10, imágenes).
 *   - Si el servicio no responde en 5 s → 503 (GW-11); la caída de uno no afecta a los demás.
 *   - Nunca registra el cuerpo (contraseñas, datos de tarjeta) en logs (GW-12).
 * CAPA: Frameworks & Drivers (adaptador HTTP del Gateway).
 * SE CONECTA CON: routes.config.ts y los controladores AuthProxyController y ServicesProxyController.
 * LIBRERÍAS:
 *  - fetch (nativo de Node 18+): llamada al microservicio; AbortController pone el límite de 5 s.
 *  - express (tipos): Request y Response.
 */
import { HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { GatewayRoute, targetOf } from './routes.config';

const TIMEOUT_MS = 5_000;
const MAX_RAW_BODY_BYTES = 10 * 1024 * 1024; // las imágenes del catálogo pesan máximo 2 MB
// Cabeceras que no se copian: las calcula fetch o son propias de cada conexión.
const SKIPPED_REQUEST_HEADERS = ['host', 'content-length', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade'];
// Cabeceras de la respuesta del servicio que sí se devuelven al navegador.
const FORWARDED_RESPONSE_HEADERS = ['content-type', 'cache-control', 'etag', 'last-modified', 'retry-after', 'cross-origin-resource-policy'];

/** Lee el cuerpo en bytes cuando NestJS no lo interpretó (multipart). null si supera el máximo. */
async function readRawBody(request: Request): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_RAW_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

export async function forwardRequest(route: GatewayRoute, request: Request, response: Response): Promise<void> {
  // [BLOQUE] URL de destino: /api/catalog/products?x → {CATALOG_SERVICE_URL}/catalog/products?x
  const service = route.prefix.replace(/^\/api/, '');
  const upstreamUrl = new URL(`${targetOf(route)}${request.originalUrl.replace(/^\/api/, '')}`);
  // Defensa contra /api/catalog/../internal/...: la URL ya normalizada debe seguir dentro del servicio (GW-09).
  if (upstreamUrl.pathname !== service && !upstreamUrl.pathname.startsWith(`${service}/`)) {
    response.status(HttpStatus.NOT_FOUND).json({ statusCode: 404, code: 'NOT_FOUND', message: 'Ruta no encontrada' });
    return;
  }

  // [BLOQUE] Cabeceras: se copian todas menos las de conexión; la IP real viaja en X-Forwarded-For
  // (la sobrescribe el Gateway, así el cliente no puede falsificarla para saltarse límites por IP).
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (!value || SKIPPED_REQUEST_HEADERS.includes(name.toLowerCase())) continue;
    headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  if (request.ip) headers.set('x-forwarded-for', request.ip);

  // [BLOQUE] Cuerpo: JSON ya interpretado por NestJS → se serializa (comportamiento de la Entrega 1);
  // cualquier otro (multipart) → bytes originales; fetch calcula el Content-Length exacto (GW-10).
  let body: string | Uint8Array<ArrayBuffer> | undefined;
  if (!['GET', 'HEAD'].includes(request.method)) {
    const parsedByNest = (request as Request & { _body?: boolean })._body === true;
    if (parsedByNest) {
      body = JSON.stringify(request.body ?? {});
    } else {
      const raw = await readRawBody(request);
      if (raw === null) {
        response.status(HttpStatus.PAYLOAD_TOO_LARGE).json({ statusCode: 413, code: 'PAYLOAD_TOO_LARGE', message: 'El archivo es demasiado grande' });
        return;
      }
      body = raw.length ? Uint8Array.from(raw) : JSON.stringify(request.body ?? {});
    }
  }

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const upstream = await fetch(upstreamUrl.toString(), { method: request.method, headers, body, signal: abort.signal });
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) response.setHeader(name, value);
    }
    response.status(upstream.status).send(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
      statusCode: 503,
      code: route.unavailableCode,
      message: route.unavailableMessage,
    });
  } finally {
    clearTimeout(timer);
  }
}
