/**
 * PROPÓSITO: Datos de ejemplo del catálogo para desarrollo (RF-C08): 3 categorías y 12 productos de
 *   merchandising universitario con stock entre 5 y 40. Cada producto usa el SVG de seed-assets/
 *   cuyo nombre es su SKU en minúsculas.
 * CAPA: infrastructure (seed).
 * SE CONECTA CON: seed-catalog.ts (los inserta) y la carpeta seed-assets/ (imágenes).
 * LIBRERÍAS: ninguna.
 */
export const SEED_CATEGORIES = [
  { name: 'Ropa', description: 'Prendas con identidad Univalle' },
  { name: 'Papelería', description: 'Todo para tomar apuntes y organizar el semestre' },
  { name: 'Accesorios', description: 'Para acompañarte por el campus' },
] as const;

export const SEED_PRODUCTS = [
  { sku: 'CAM-UV-001', name: 'Camiseta Univalle', description: 'Camiseta de algodón, cuello redondo, con el escudo de la universidad.', price: 45000, stock: 25, category: 'Ropa' },
  { sku: 'SUD-UV-001', name: 'Sudadera Univalle', description: 'Sudadera con capota y bolsillo canguro, ideal para las mañanas en el campus.', price: 89000, stock: 12, category: 'Ropa' },
  { sku: 'GOR-UV-001', name: 'Gorra Univalle', description: 'Gorra ajustable bordada en rojo.', price: 38000, stock: 18, category: 'Ropa' },
  { sku: 'CHA-UV-001', name: 'Chaqueta deportiva', description: 'Chaqueta liviana para entrenar o salir a clase.', price: 120000, stock: 6, category: 'Ropa' },
  { sku: 'CUA-UV-001', name: 'Cuaderno argollado', description: 'Cuaderno de 100 hojas cuadriculadas con pasta dura.', price: 15000, stock: 40, category: 'Papelería' },
  { sku: 'AGE-UV-001', name: 'Agenda académica', description: 'Agenda con el calendario del semestre y espacio para horarios.', price: 28000, stock: 20, category: 'Papelería' },
  { sku: 'LAP-UV-001', name: 'Kit de lapiceros', description: 'Tres lapiceros de tinta negra, roja y azul.', price: 12000, stock: 35, category: 'Papelería' },
  { sku: 'LIB-UV-001', name: 'Libreta de bolsillo', description: 'Libreta pequeña para ideas rápidas entre clases.', price: 9000, stock: 30, category: 'Papelería' },
  { sku: 'TER-UV-001', name: 'Termo de acero', description: 'Mantiene tu café caliente durante toda la jornada.', price: 52000, stock: 15, category: 'Accesorios' },
  { sku: 'TOT-UV-001', name: 'Tote bag Univalle', description: 'Bolsa de tela resistente para libros y portátil.', price: 35000, stock: 22, category: 'Accesorios' },
  { sku: 'LLA-UV-001', name: 'Llavero metálico', description: 'Llavero con el logo de la universidad.', price: 10000, stock: 40, category: 'Accesorios' },
  { sku: 'BOT-UV-001', name: 'Botella deportiva', description: 'Botella de 750 ml libre de BPA.', price: 29000, stock: 5, category: 'Accesorios' },
] as const;
