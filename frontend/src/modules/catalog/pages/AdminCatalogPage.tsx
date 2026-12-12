/**
 * PROPÓSITO: Panel de administración del catálogo (FE-17, /admin/catalogo), solo para STAFF:
 *   tabla de productos (incluidos los desactivados), crear y editar, ajustar inventario (+/- unidades),
 *   subir imágenes, activar y desactivar (con confirmación) y crear o renombrar categorías.
 *   La UI oculta el panel a otros roles, pero la seguridad real la impone catalog-service (@Roles('STAFF')).
 * CAPA: frontend · módulo catalog · página.
 * SE CONECTA CON: http-catalog.repository.ts (httpCatalogRepository para leer, httpCatalogAdmin para escribir),
 *   shared/ui.tsx (money, ConfirmDialog, Pager) y ProductPhoto.
 * LIBRERÍAS:
 *  - react: estado de la tabla, el formulario y los avisos.
 */
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../../shared/api-client';
import { ConfirmDialog, money, Pager } from '../../../shared/ui';
import { httpCatalogAdmin, httpCatalogRepository, type ProductInput } from '../adapters/http-catalog.repository';
import type { Category, ProductPage, ShopProduct } from '../ports/catalog.repository';
import { ProductPhoto } from '../ProductPhoto';

const EMPTY_FORM = { sku: '', name: '', description: '', price: '', stock: '0', categoryId: '' };
type Form = typeof EMPTY_FORM;

/** Valida el formulario en el cliente con las mismas reglas del backend (CreateProductDto). */
export function validateProductForm(form: Form, creating: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  if (form.sku.trim().length < 3 || form.sku.trim().length > 30) errors.sku = 'El SKU tiene entre 3 y 30 caracteres.';
  if (form.name.trim().length < 3 || form.name.trim().length > 120) errors.name = 'El nombre tiene entre 3 y 120 caracteres.';
  if (!/^\d+$/.test(form.price) || Number(form.price) < 1) errors.price = 'El precio es un entero en COP mayor que 0.';
  if (creating && (!/^\d+$/.test(form.stock))) errors.stock = 'El stock inicial es un entero de 0 en adelante.';
  if (!form.categoryId) errors.categoryId = 'Elige una categoría.';
  return errors;
}

export function AdminCatalogPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ProductPage | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [editing, setEditing] = useState<ShopProduct | 'new' | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [toDeactivate, setToDeactivate] = useState<ShopProduct | null>(null);
  const [newCategory, setNewCategory] = useState('');

  const load = useCallback(async () => {
    const [products, cats] = await Promise.all([
      httpCatalogRepository.list({ page, limit: 20, includeInactive: true, sort: 'newest' }),
      httpCatalogRepository.categories(),
    ]);
    setData(products); setCategories(cats);
  }, [page]);
  useEffect(() => { load().catch((reason: ApiError) => setNotice({ kind: 'error', text: reason.message })); }, [load]);

  /** Ejecuta una acción, muestra el resultado y recarga la tabla. */
  async function run(key: string, action: () => Promise<unknown>, success: string) {
    setBusy(key); setNotice(null);
    try { await action(); setNotice({ kind: 'ok', text: success }); await load(); return true; }
    catch (reason) { setNotice({ kind: 'error', text: (reason as ApiError).message }); return false; }
    finally { setBusy(''); }
  }

  function openForm(product: ShopProduct | 'new') {
    setEditing(product); setErrors({});
    setForm(product === 'new'
      ? { ...EMPTY_FORM, categoryId: categories[0]?.id ?? '' }
      : { sku: product.sku, name: product.name, description: product.description, price: String(product.price), stock: String(product.stock), categoryId: product.categoryId });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const creating = editing === 'new';
    const found = validateProductForm(form, creating);
    setErrors(found);
    if (Object.keys(found).length) return;
    const input: ProductInput = { sku: form.sku.trim(), name: form.name.trim(), description: form.description.trim(), price: Number(form.price), categoryId: form.categoryId };
    const ok = await run('save', () => creating
      ? httpCatalogAdmin.create({ ...input, stock: Number(form.stock) })
      : httpCatalogAdmin.update((editing as ShopProduct).id, input), creating ? 'Producto creado.' : 'Cambios guardados.');
    if (ok) setEditing(null);
  }

  function adjust(product: ShopProduct) {
    const raw = window.prompt(`Unidades a sumar (positivo) o restar (negativo) a «${product.name}». Stock actual: ${product.stock}`);
    if (raw === null) return;
    const delta = Number(raw);
    if (!Number.isInteger(delta) || delta === 0) { setNotice({ kind: 'error', text: 'Escribe un número entero distinto de 0.' }); return; }
    void run(`stock-${product.id}`, () => httpCatalogAdmin.adjustInventory(product.id, delta), `Inventario de «${product.name}» actualizado.`);
  }

  function upload(product: ShopProduct, file: File | undefined) {
    if (file) void run(`img-${product.id}`, () => httpCatalogAdmin.uploadImage(product.id, file), `Imagen agregada a «${product.name}».`);
  }

  return (
    <main className="listing-page wrap admin-page">
      <div className="listing-head">
        <div><div className="eyebrow">PANEL STAFF</div><h1>Catálogo</h1><p>Crea y edita productos, ajusta el inventario y sube imágenes.</p></div>
        <button type="button" className="button button-red" onClick={() => openForm('new')}>Nuevo producto <span>+</span></button>
      </div>
      {notice && <p role={notice.kind === 'error' ? 'alert' : 'status'} className={notice.kind === 'error' ? 'form-error' : 'admin-ok'}>{notice.text}</p>}

      {editing && (
        <form className="checkout-card admin-form" onSubmit={save} noValidate aria-label={editing === 'new' ? 'Nuevo producto' : 'Editar producto'}>
          <div>
            <h2>{editing === 'new' ? 'Nuevo producto' : `Editar «${editing.name}»`}</h2>
            <div className="card-row">
              <label>SKU<input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />{errors.sku && <small className="field-error">{errors.sku}</small>}</label>
              <label>Nombre<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />{errors.name && <small className="field-error">{errors.name}</small>}</label>
            </div>
            <label>Descripción<textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
            <div className="card-row">
              <label>Precio (COP)<input inputMode="numeric" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value.replace(/\D/g, '') })} />{errors.price && <small className="field-error">{errors.price}</small>}</label>
              {editing === 'new'
                ? <label>Stock inicial<input inputMode="numeric" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value.replace(/\D/g, '') })} />{errors.stock && <small className="field-error">{errors.stock}</small>}</label>
                : <label>Stock<input value={form.stock} disabled aria-describedby="stock-help" /><small id="stock-help">Usa «Inventario» en la tabla para cambiarlo.</small></label>}
            </div>
            <label>Categoría<select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">Elige una…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>{errors.categoryId && <small className="field-error">{errors.categoryId}</small>}</label>
          </div>
          <aside>
            <button className="button button-red" disabled={busy === 'save'}>{busy === 'save' ? <span className="spinner spinner-white" /> : 'Guardar'}</button>
            <button type="button" className="button button-outline" onClick={() => setEditing(null)}>Cancelar</button>
          </aside>
        </form>
      )}

      {!data ? <p role="status">Cargando productos…</p> : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th scope="col">Producto</th><th scope="col">Categoría</th><th scope="col">Precio</th><th scope="col">Stock</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
            <tbody>
              {data.items.map((product) => (
                <tr key={product.id} className={product.isActive === false ? 'is-inactive' : undefined}>
                  <td><div className="admin-product"><span className="admin-thumb"><ProductPhoto product={product} /></span><span><b>{product.name}</b><small>{product.sku}</small></span></div></td>
                  <td>{product.category}</td>
                  <td>{money(product.price)}</td>
                  <td>{product.stock}</td>
                  <td><span className={`status-badge ${product.isActive === false ? 'status-cancelled' : 'status-paid'}`}>{product.isActive === false ? 'Inactivo' : 'Activo'}</span></td>
                  <td className="admin-actions">
                    <button type="button" className="remove-item" onClick={() => openForm(product)}>Editar</button>
                    <button type="button" className="remove-item" disabled={!!busy} onClick={() => adjust(product)}>Inventario</button>
                    <label className="remove-item admin-upload">Imagen<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!!busy} onChange={(e) => { upload(product, e.target.files?.[0]); e.target.value = ''; }} /></label>
                    {product.isActive === false
                      ? <button type="button" className="remove-item" disabled={!!busy} onClick={() => run(`on-${product.id}`, () => httpCatalogAdmin.update(product.id, { isActive: true }), `«${product.name}» activado.`)}>Activar</button>
                      : <button type="button" className="remove-item" disabled={!!busy} onClick={() => setToDeactivate(product)}>Desactivar</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </div>
      )}

      <section className="admin-categories" aria-labelledby="cat-title">
        <h2 id="cat-title">Categorías</h2>
        <ul>{categories.map((c) => (
          <li key={c.id}><span>{c.name}</span>
            <button type="button" className="remove-item" onClick={() => {
              const name = window.prompt('Nuevo nombre de la categoría', c.name)?.trim();
              if (name && name !== c.name) void run(`cat-${c.id}`, () => httpCatalogAdmin.updateCategory(c.id, name, c.description), 'Categoría renombrada.');
            }}>Renombrar</button>
          </li>
        ))}</ul>
        <form className="catalog-search" onSubmit={(e) => { e.preventDefault(); const name = newCategory.trim(); if (name.length < 2) return; void run('cat-new', () => httpCatalogAdmin.createCategory(name), 'Categoría creada.').then((ok) => ok && setNewCategory('')); }}>
          <label htmlFor="new-cat" className="sr-only">Nueva categoría</label>
          <input id="new-cat" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="Nueva categoría" maxLength={60} />
          <button className="button button-dark" disabled={busy === 'cat-new'}>Crear</button>
        </form>
      </section>

      <ConfirmDialog open={!!toDeactivate} title="¿Desactivar este producto?" confirmLabel="Sí, desactivar" busy={busy.startsWith('off-')}
        onCancel={() => setToDeactivate(null)}
        onConfirm={() => { const p = toDeactivate!; void run(`off-${p.id}`, () => httpCatalogAdmin.deactivate(p.id), `«${p.name}» desactivado.`).then(() => setToDeactivate(null)); }}>
        «{toDeactivate?.name}» dejará de verse en la tienda y no se podrá agregar al carrito. Puedes activarlo de nuevo cuando quieras.
      </ConfirmDialog>
    </main>
  );
}
