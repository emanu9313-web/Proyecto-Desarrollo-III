/**
 * PROPÓSITO: Guarda las imágenes de productos en disco y reconoce su tipo real.
 *   - detectImageExtension: mira los primeros bytes del archivo ("firma" o magic bytes) para saber si
 *     de verdad es PNG, JPEG o WebP, sin confiar en la extensión ni en el Content-Type (CA-C09).
 *   - DiskImageStorage: escribe el archivo con un nombre aleatorio (UUID) en UPLOADS_DIR y devuelve
 *     la URL pública con la que el navegador lo pedirá a través del Gateway.
 * CAPA: infrastructure (Interface Adapters) — implementa el puerto ImageStorage.
 * SE CONECTA CON: UploadProductImageUseCase (por el puerto) y el volumen Docker catalog-uploads.
 *   Para pasar a S3 bastaría otro adaptador de ImageStorage, sin tocar el caso de uso.
 * LIBRERÍAS:
 *  - fs/promises y path (Node): crear la carpeta y escribir el archivo.
 *  - crypto (Node): nombre aleatorio para que nadie pueda adivinar ni pisar archivos.
 */
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import type { ImageFile, ImageStorage } from '../../application/ports/catalog.ports';

/** Devuelve la extensión real según la firma del archivo, o null si no es PNG, JPEG ni WebP. */
export function detectImageExtension(buffer: Uint8Array): ImageFile['extension'] | null {
  const starts = (bytes: number[], offset = 0) => bytes.every((b, i) => buffer[offset + i] === b);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (starts([0xff, 0xd8, 0xff])) return 'jpg';
  // WebP: "RIFF" + 4 bytes de tamaño + "WEBP".
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return 'webp';
  return null;
}

@Injectable()
export class DiskImageStorage implements ImageStorage {
  private readonly dir: string;
  private readonly publicPath: string;

  constructor(config: ConfigService) {
    this.dir = resolve(config.getOrThrow<string>('UPLOADS_DIR'));
    this.publicPath = config.getOrThrow<string>('UPLOADS_PUBLIC_PATH');
  }

  async save(file: ImageFile): Promise<string> {
    await mkdir(this.dir, { recursive: true });
    const name = `${randomUUID()}.${file.extension}`;
    await writeFile(join(this.dir, name), file.buffer);
    return `${this.publicPath}/${name}`;
  }
}
