/**
 * PROPÓSITO: Adaptadores de salida que implementan los repositorios del catálogo sobre MongoDB.
 *   Lo más importante es adjustStock: descuenta o suma inventario en UNA operación atómica
 *   (findOneAndUpdate con condición), lo que evita la sobreventa sin transacciones (CA-C14).
 * CAPA: infrastructure (Interface Adapters) — implementa ProductRepository, CategoryRepository e
 *   InventoryReservationRepository.
 * SE CONECTA CON: catalog-db (colecciones products, categories y reservations); los casos de uso
 *   los usan a través de los puertos, sin saber que es MongoDB.
 * LIBRERÍAS:
 *  - @nestjs/mongoose: @InjectModel para recibir el modelo de cada colección.
 *  - mongoose: consultas, operaciones atómicas e índices.
 */
import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter, SortOrder } from 'mongoose';
import { Category } from '../../domain/entities/category.entity';
import { InventoryReservation } from '../../domain/entities/inventory-reservation.entity';
import { Product } from '../../domain/entities/product.entity';
import { DuplicateCategoryError, DuplicateSkuError } from '../../domain/errors/catalog.errors';
import type {
  CategoryRepository, InventoryReservationRepository, Page, PageRequest, ProductRepository, ProductSearchFilters,
} from '../../application/ports/catalog.ports';
import { CategoryMapper, ProductMapper, ReservationMapper } from './mappers/catalog.mappers';
import { CategoryRecord, ProductRecord, ReservationRecord } from './schemas/catalog.schemas';

const isDuplicateKey = (error: unknown) => (error as { code?: number })?.code === 11000;

@Injectable()
export class MongoProductRepository implements ProductRepository, OnModuleInit {
  constructor(@InjectModel(ProductRecord.name) private readonly model: Model<ProductRecord>) {}

  // [BLOQUE] Espera a que Mongo cree los índices (SKU único, texto) antes de atender peticiones.
  async onModuleInit() {
    await this.model.init();
  }

  async findById(id: string) {
    const doc = await this.model.findById(id).lean<ProductRecord>().exec();
    return doc ? ProductMapper.toDomain(doc) : null;
  }

  async findByIds(ids: string[]) {
    const docs = await this.model.find({ _id: { $in: ids } }).lean<ProductRecord[]>().exec();
    return docs.map(ProductMapper.toDomain);
  }

  async findBySku(sku: string) {
    const doc = await this.model.findOne({ sku }).lean<ProductRecord>().exec();
    return doc ? ProductMapper.toDomain(doc) : null;
  }

  // [BLOQUE] Listado con filtros, búsqueda de texto, orden y paginación (RF-C01).
  async search(filters: ProductSearchFilters, page: PageRequest): Promise<Page<Product>> {
    const query: QueryFilter<ProductRecord> = {};
    if (!filters.includeInactive) query.isActive = true;
    if (filters.categoryId) query.categoryId = filters.categoryId;
    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
      query.price = {
        ...(filters.minPrice !== undefined ? { $gte: filters.minPrice } : {}),
        ...(filters.maxPrice !== undefined ? { $lte: filters.maxPrice } : {}),
      };
    }
    if (filters.query) query.$text = { $search: filters.query };

    const sort: Record<string, SortOrder> =
      filters.sort === 'price_asc' ? { price: 1, _id: 1 } :
      filters.sort === 'price_desc' ? { price: -1, _id: 1 } :
      { createdAt: -1, _id: 1 };

    const [docs, total] = await Promise.all([
      this.model.find(query).sort(sort).skip((page.page - 1) * page.limit).limit(page.limit).lean<ProductRecord[]>().exec(),
      this.model.countDocuments(query).exec(),
    ]);
    return { items: docs.map(ProductMapper.toDomain), page: page.page, limit: page.limit, total, totalPages: Math.ceil(total / page.limit) };
  }

  async save(product: Product) {
    const { _id, ...data } = ProductMapper.toPersistence(product);
    try {
      await this.model.updateOne({ _id }, { $set: data }, { upsert: true }).exec();
    } catch (error) {
      // El índice único cubre la carrera en que dos STAFF crean el mismo SKU a la vez (CA-C04).
      if (isDuplicateKey(error)) throw new DuplicateSkuError();
      throw error;
    }
  }

  // [BLOQUE] Operación atómica: la condición y el cambio ocurren juntos dentro de MongoDB.
  //   stock >= -delta exige unidades suficientes al restar (delta < 0) y siempre se cumple al sumar.
  //   Si dos reservas compiten por la última unidad, solo una encuentra el documento (CA-C14).
  async adjustStock(productId: string, delta: number, opts: { requireActive: boolean }): Promise<boolean> {
    const updated = await this.model
      .findOneAndUpdate(
        { _id: productId, ...(opts.requireActive ? { isActive: true } : {}), stock: { $gte: -delta } },
        { $inc: { stock: delta }, $set: { updatedAt: new Date() } },
      )
      .lean()
      .exec();
    return updated !== null;
  }
}

@Injectable()
export class MongoCategoryRepository implements CategoryRepository, OnModuleInit {
  constructor(@InjectModel(CategoryRecord.name) private readonly model: Model<CategoryRecord>) {}

  async onModuleInit() {
    await this.model.init();
  }

  async findById(id: string) {
    const doc = await this.model.findById(id).lean<CategoryRecord>().exec();
    return doc ? CategoryMapper.toDomain(doc) : null;
  }

  async findBySlug(slug: string) {
    const doc = await this.model.findOne({ slug }).lean<CategoryRecord>().exec();
    return doc ? CategoryMapper.toDomain(doc) : null;
  }

  async list() {
    const docs = await this.model.find().sort({ name: 1 }).lean<CategoryRecord[]>().exec();
    return docs.map(CategoryMapper.toDomain);
  }

  async save(category: Category) {
    const { _id, description, ...base } = CategoryMapper.toPersistence(category);
    // Si la descripción quedó vacía se borra el campo; $set y $unset nunca tocan el mismo campo.
    const update = description ? { $set: { ...base, description } } : { $set: base, $unset: { description: 1 as const } };
    try {
      await this.model.updateOne({ _id }, update, { upsert: true }).exec();
    } catch (error) {
      if (isDuplicateKey(error)) throw new DuplicateCategoryError();
      throw error;
    }
  }
}

@Injectable()
export class MongoReservationRepository implements InventoryReservationRepository {
  constructor(@InjectModel(ReservationRecord.name) private readonly model: Model<ReservationRecord>) {}

  async findById(reservationId: string) {
    const doc = await this.model.findById(reservationId).lean<ReservationRecord>().exec();
    return doc ? ReservationMapper.toDomain(doc) : null;
  }

  async save(reservation: InventoryReservation) {
    const { _id, ...data } = ReservationMapper.toPersistence(reservation);
    await this.model.updateOne({ _id }, { $set: data }, { upsert: true }).exec();
  }
}
