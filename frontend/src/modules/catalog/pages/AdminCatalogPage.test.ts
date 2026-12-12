// PROPÓSITO: pruebas de la validación del formulario de producto del panel STAFF (mismas reglas del backend).
import { describe, expect, it } from 'vitest';
import { validateProductForm } from './AdminCatalogPage';

const valid = { sku: 'CAM-UV-009', name: 'Camiseta nueva', description: '', price: '45000', stock: '10', categoryId: 'c1' };

describe('validateProductForm', () => {
  it('acepta un producto válido', () => expect(validateProductForm(valid, true)).toEqual({}));
  it('marca SKU, nombre, precio, stock y categoría inválidos', () => {
    const errors = validateProductForm({ sku: 'X', name: 'ab', description: '', price: '0', stock: '-1', categoryId: '' }, true);
    expect(Object.keys(errors).sort()).toEqual(['categoryId', 'name', 'price', 'sku', 'stock']);
  });
  it('al editar no valida el stock (se cambia con «Inventario»)', () => expect(validateProductForm({ ...valid, stock: 'x' }, false)).toEqual({}));
});
