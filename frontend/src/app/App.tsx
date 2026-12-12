/**
 * PROPÓSITO: Router y páginas principales: Header, Footer, ProtectedRoute, catálogo (HomePage), detalle
 *   (ProductPage), carrito (CartPage), login, búsqueda y recomendados. Declara las rutas /pedidos, /pedidos/:id
 *   y /pago/:orderId.
 * CAPA: Router / páginas
 * SE CONECTA CON: Usa useAuth, useCart, http-catalog/http-orders, OrdersPages, PaymentPage, shared/ui.
 * LIBRERÍAS: react: Biblioteca de interfaz: componentes y estado; react-router-dom: Rutas del frontend (/,
 *   /producto/:id, /carrito, /pedidos/:id, /pago/:orderId).
 */
import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { useCart } from './CartContext';
import { httpCatalogRepository } from '../modules/catalog/adapters/http-catalog.repository';
import { fromMockProduct, type Category, type ProductPage, type ShopProduct } from '../modules/catalog/ports/catalog.repository';
import { recommendationsRepository } from '../modules/recommendations/adapters/mock-recommendations.repository';
import { httpOrdersRepository } from '../modules/orders/adapters/http-orders.repository';
import { OrderDetailPage, OrdersPage } from '../modules/orders/pages/OrdersPages';
import { PaymentPage } from '../modules/payments/pages/PaymentPage';
import { AdminCatalogPage } from '../modules/catalog/pages/AdminCatalogPage';
import { StaffRoute } from './StaffRoute';
import type { ApiError } from '../shared/api-client';
import { ConfirmDialog, money, Pager } from '../shared/ui';
import { ProductPhoto } from '../modules/catalog/ProductPhoto';
import './styles.css';
import './campus.css';
import './commerce.css';
import './commerce.css';


function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="screen-loader"><span className="spinner" /> Cargando tu espacio…</div>;
  return user ? children : <Navigate to="/login" replace state={{ from: location }} />;
}

function Header() {
  const { user, signOut } = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const header = useRef<HTMLElement>(null);
  const [search, setSearch] = useState('');
  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty('--shop-header-height', `${element.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--shop-header-height');
    };
  }, []);
  return <>
    <header ref={header} className="site-header">
      <Link to="/" className="brand" aria-label="Univalle Shop, inicio"><span className="brand-mark">u</span><span>univalle<span className="brand-light">shop</span><small>TIENDA UNIVERSITARIA</small></span></Link>
      <nav className="main-nav" aria-label="Navegación principal">
        <Link to="/">Inicio</Link><Link to="/?categoria=Ropa">Ropa</Link><Link to="/?categoria=Accesorios">Accesorios</Link><Link to="/recomendados">Recomendados</Link>
      </nav>
      <form className="header-search" onSubmit={(event) => { event.preventDefault(); navigate(`/buscar?q=${encodeURIComponent(search)}`); }}>
        <span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="¿Qué estás buscando?" aria-label="Buscar productos" /><button aria-label="Enviar búsqueda">↗</button>
      </form>
      <div className="header-actions">
        {user?.role === 'STAFF' && <NavLink className="orders-link" to="/admin/catalogo">Admin</NavLink>}
        <NavLink className="orders-link" to="/pedidos">Pedidos</NavLink>
        <NavLink className="basket-link" to="/carrito" aria-label={`Carrito, ${cart.count} productos`}>
          Carrito <span key={cart.count} className={cart.count ? 'basket-count' : undefined}>{cart.count}</span>
        </NavLink>
        {user && <>
          <div className="user-chip"><span className="avatar">{user.fullName[0]}</span><span className="user-name">{user.fullName.split(' ')[0]}</span></div>
          <button className="logout" onClick={signOut}>Salir</button>
        </>}
      </div>
    </header>
  </>;
}

function Footer() {
  return <footer className="site-footer"><div className="footer-main"><div><Link to="/" className="brand footer-brand"><span className="brand-mark">u</span><span>univalle<span className="brand-light">shop</span><small>TIENDA UNIVERSITARIA</small></span></Link><p>Lo que somos, también se lleva puesto.</p></div><div><strong>Explora</strong><Link to="/">Tienda</Link><Link to="/recomendados">Recomendados</Link><Link to="/pedidos">Mis pedidos</Link></div><div><strong>Comunidad</strong><span>Estudiantes</span><span>Docentes</span><span>Administrativos</span></div><div><strong>¿Necesitas ayuda?</strong><span>Preguntas frecuentes</span><span>Envíos y devoluciones</span><span>Contáctanos</span></div></div><div className="footer-bottom"><span>© 2026 Univalle Shop · Proyecto académico</span><span>Hecho con orgullo universitario <b>♥</b></span></div></footer>;
}

function ProductCard({ product }: { product: ShopProduct }) {
  const cart = useCart();
  const quantity = cart.items.find((line) => line.productId === product.id)?.quantity ?? 0;
  const detailUrl = `/producto/${product.id}`;
  const [additions, setAdditions] = useState(0);
  const [error, setError] = useState('');
  async function addToCart() {
    setError('');
    try {
      await cart.add(product.id);
      setAdditions((count) => count + 1);
    } catch (reason) { setError((reason as ApiError).message); }
  }

  return (
    <article className="shop-card">
      <div className="shop-card-image">
        <Link to={detailUrl} aria-label={`Ver ${product.name}`}>
          <ProductPhoto product={product} />
        </Link>
        {additions > 0 && <span key={additions} aria-hidden="true" className="added-stamp">Al carrito ✓</span>}
        <button className="shop-add" type="button" onClick={addToCart} disabled={product.stock === 0 && !product.emoji}
          aria-label={`Agregar ${product.name} al carrito`}>
          <span aria-hidden="true">+</span>
        </button>
      </div>
      <div className="shop-card-meta">
        <span>{product.category}</span>
        <span role="status">{error || (quantity > 0 ? `${quantity} en carrito` : product.stock === 0 && !product.emoji ? 'Agotado' : '')}</span>
      </div>
      <h3><Link to={detailUrl}>{product.name}</Link></h3>
      <strong>{money(product.price)}</strong>
    </article>
  );
}

function ProductGrid({ items }: { items: ShopProduct[] }) {
  return <div className="product-grid">{items.map((product) => <ProductCard key={product.id} product={product} />)}</div>;
}

function CampusCover({ products }: { products: ShopProduct[] }) {
  const [slide, setSlide] = useState(0);
  const index = products.length ? slide % products.length : 0;
  const product = products[index];
  function move(direction: number) {
    setSlide((current) => (current + direction + products.length) % products.length);
  }

  return (
    <section className="campus-cover" aria-label="Colección del campus">
      <div className="campus-intro">
        <p className="press-label">Tienda universitaria / Cali</p>
        <h1>La U<br /><em>se lleva.</em></h1>
        <p>Ropa, accesorios y papelería para la vida en el campus.</p>
        <a className="press-button" href="#destacados">Explorar el catálogo</a>
      </div>
      {product && (
        <div className="edition" aria-label="Productos destacados">
          <div className="edition-stage"
            onPointerMove={(event) => {
              if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
              const stage = event.currentTarget;
              const bounds = stage.getBoundingClientRect();
              const x = (event.clientX - bounds.left) / bounds.width - 0.5;
              const y = (event.clientY - bounds.top) / bounds.height - 0.5;
              stage.style.setProperty('--tilt-y', `${x * 12}deg`);
              stage.style.setProperty('--tilt-x', `${-y * 10}deg`);
            }}
            onPointerLeave={(event) => {
              event.currentTarget.style.removeProperty('--tilt-x');
              event.currentTarget.style.removeProperty('--tilt-y');
            }}
          >
            <b className="edition-letter" aria-hidden="true">U</b>
            <Link key={product.id} className="edition-print" to={`/producto/${product.id}`} aria-label={`Ver ${product.name}`}>
              <ProductPhoto product={product} eager />
            </Link>
          </div>
          <div className="edition-controls">
            <div className="edition-caption" aria-live="polite" aria-atomic="true">
              <small>{product.category} · {index + 1} de {products.length}</small>
              <Link to={`/producto/${product.id}`}>{product.name}</Link>
              <span>{money(product.price)}</span>
            </div>
            {products.length > 1 && <div className="edition-switch">
              <button type="button" aria-label="Producto destacado anterior" onClick={() => move(-1)}>‹</button>
              <button type="button" aria-label="Producto destacado siguiente" onClick={() => move(1)}>›</button>
            </div>}
          </div>
        </div>
      )}
    </section>
  );
}

function HomePage() {
  const [params, setParams] = useSearchParams();
  const category = params.get('categoria') ?? '';
  const sort = params.get('orden') ?? '';
  const query = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('pagina') ?? 1));
  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<ShopProduct[]>([]);
  const [data, setData] = useState<ProductPage | null>(null);
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [text, setText] = useState(query);
  const catalogue = useRef<HTMLElement>(null);
  useEffect(() => {
    httpCatalogRepository.categories().then(setCategories).catch(() => setCategories([]));
    httpCatalogRepository.list({ limit: 4, sort: 'newest' }).then((result) => setFeatured(result.items)).catch(() => undefined);
  }, []);
  // La categoría se recibe por nombre en la URL (?categoria=Ropa) y se traduce al id del catálogo.
  const categoryId = categories.find((item) => item.name === category)?.id;
  useEffect(() => {
    if (category && !categories.length) return; // espera las categorías para traducir el nombre
    let active = true;
    setCatalogState('loading');
    httpCatalogRepository.list({ page, limit: 12, categoryId, sort: sort || undefined, query: query || undefined })
      .then((result) => { if (active) { setData(result); setCatalogState('ready'); } })
      .catch((reason: ApiError) => { if (active) { setErrorMessage(reason.message); setCatalogState('error'); } });
    return () => { active = false; };
  }, [page, categoryId, sort, query, category, categories.length]);
  useEffect(() => {
    if ((category || query || page > 1) && catalogState === 'ready') catalogue.current?.scrollIntoView({ block: 'start' });
  }, [category, query, page, catalogState]);
  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) { if (value) next.set(key, value); else next.delete(key); }
    if (!('pagina' in changes)) next.delete('pagina');
    setParams(next, { preventScrollReset: true });
  }

  return (
    <main className="campus-home">
      <CampusCover products={featured} />
      <section className="campus-catalog wrap" id="destacados" ref={catalogue} aria-labelledby="catalog-title">
        <header className="campus-catalog-heading">
          <h2 id="catalog-title">Catálogo</h2>
          <span role="status">{catalogState === 'ready' && data && `${data.total} ${data.total === 1 ? 'producto' : 'productos'}`}</span>
        </header>
        <div className="catalog-tools">
          <form className="catalog-search" role="search" onSubmit={(event) => { event.preventDefault(); update({ q: text.trim() }); }}>
            <label htmlFor="catalog-q" className="sr-only">Buscar en el catálogo</label>
            <input id="catalog-q" value={text} onChange={(event) => setText(event.target.value)} placeholder="Buscar en el catálogo" />
            <button className="button button-dark" type="submit">Buscar</button>
          </form>
          <label className="catalog-sort">Ordenar
            <select value={sort} onChange={(event) => update({ orden: event.target.value })}>
              <option value="">Recomendado</option><option value="newest">Más recientes</option>
              <option value="price_asc">Precio: menor a mayor</option><option value="price_desc">Precio: mayor a menor</option>
            </select>
          </label>
        </div>
        <div className="campus-filters" role="group" aria-label="Filtrar por categoría">
          {['', ...categories.map((item) => item.name)].map((value) => (
            <button type="button" key={value} aria-pressed={category === value} onClick={() => update({ categoria: value })}>
              {value || 'Todos'}
            </button>
          ))}
        </div>
        {catalogState === 'loading' && <p role="status">Cargando productos…</p>}
        {catalogState === 'error' && <p role="alert" className="form-error">{errorMessage || 'No pudimos cargar el catálogo.'}</p>}
        {catalogState === 'ready' && data && (data.items.length ? <>
          <ProductGrid items={data.items} />
          <Pager page={data.page} totalPages={data.totalPages} onChange={(next) => update({ pagina: String(next) })} />
        </> : <p>No encontramos productos{query ? ` para “${query}”` : category ? ' en esta categoría' : ''}.</p>)}
      </section>
    </main>
  );
}

function LoginPage() {
  const { signIn, user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');
  if (!loading && user) return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setFieldError('');
    const normalized = email.trim().toLowerCase();
    if (!/^[a-z0-9._%+-]+@correounivalle\.edu\.co$/.test(normalized)) {
      setFieldError('Usa tu correo institucional @correounivalle.edu.co'); return;
    }
    if (!password.trim()) { setFieldError('Escribe tu contraseña para continuar.'); return; }
    setBusy(true);
    try {
      await signIn(normalized, password);
      const destination = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/';
      navigate(destination, { replace: true });
    } catch (reason) {
      const failure = reason as Error & { status?: number; code?: string };
      if (failure.status === 401) setError('El correo o la contraseña no coinciden. Inténtalo de nuevo.');
      else if (failure.status === 400 || failure.code === 'INVALID_EMAIL_DOMAIN') setError('Solo puedes ingresar con tu correo @correounivalle.edu.co.');
      else setError('No pudimos conectar con la tienda. Inténtalo de nuevo en un momento.');
    } finally { setBusy(false); }
  }

  return <main className="login-page"><div className="login-art"><Link to="/" className="brand login-brand"><span className="brand-mark">u</span><span>univalle<span className="brand-light">shop</span><small>TIENDA UNIVERSITARIA</small></span></Link><div className="login-art-copy"><div className="eyebrow">QUÉ BUENO TENERTE DE VUELTA</div><h1>Tu espacio.<br /><em>Tu comunidad.</em></h1><p>Lo que buscas para vivir la U, está a un paso.</p></div><div className="campus-login-print" aria-hidden="true"><img src="/campus/sudadera.jpg" alt="" /></div><div className="login-art-bottom"><span>UNIVERSIDAD DEL VALLE · CALI, COLOMBIA</span><span>DESDE EL CAMPUS, PARA EL CAMPUS</span></div></div><div className="login-panel"><div className="login-panel-inner"><Link className="back-link" to="/">← <span>Volver a la tienda</span></Link><div className="login-heading"><div className="eyebrow">INGRESO A LA COMUNIDAD</div><h2>Hola de nuevo<span>.</span></h2><p>Ingresa con tu correo institucional para continuar.</p></div><form className="login-form" onSubmit={submit} noValidate>
    <label htmlFor="email">Correo institucional</label><div className="input-wrap"><span>✉</span><input autoComplete="username" id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nombre@correounivalle.edu.co" /></div>
    <label htmlFor="password">Contraseña</label><div className="input-wrap"><span>⌑</span><input autoComplete="current-password" id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Tu contraseña" /></div>
    {fieldError && <p className="field-error" role="alert">{fieldError}</p>}{error && <p className="form-error" role="alert"><span>!</span>{error}</p>}
    <button className="button button-red login-submit" disabled={busy}>{busy ? <><span className="spinner spinner-white" /> Entrando a la tienda…</> : <>Iniciar sesión <span>↗</span></>}</button>
    <p className="login-help">¿Problemas para ingresar? <a href="mailto:soporte@correounivalle.edu.co">Pide ayuda aquí</a></p>
    <div className="login-note"><span>✳</span><p>Univalle Shop es un espacio exclusivo para estudiantes, docentes y personal administrativo.</p></div>
  </form></div></div></main>;
}

function ListingPage({ title, kicker, items }: { title: string; kicker: string; items: ShopProduct[] }) {
  return <main className="listing-page wrap"><div className="breadcrumbs"><Link to="/">Inicio</Link><span>/</span><span>{title}</span></div><div className="listing-head"><div><div className="eyebrow">{kicker}</div><h1>{title}</h1><p>Encuentra algo que te acompañe durante el semestre.</p></div><span className="listing-count">{items.length} productos</span></div><ProductGrid items={items} /></main>;
}

// La búsqueda de texto usa el catálogo real (FE-11); /buscar?q= lleva al catálogo filtrado.
function SearchPage() {
  const [params] = useSearchParams();
  const term = params.get('q')?.trim() ?? '';
  return <Navigate to={term ? `/?q=${encodeURIComponent(term)}#destacados` : '/'} replace />;
}

function RecommendedPage() {
  const [items, setItems] = useState<ShopProduct[]>([]);
  useEffect(() => { void recommendationsRepository.list().then((products) => setItems(products.map(fromMockProduct))); }, []);
  return <ListingPage title="Favoritos de la comunidad" kicker="RECOMENDADOS PARA TI" items={items} />;
}

function ProductPage() {
  const { id = '' } = useParams();
  const cart = useCart();
  const [product, setProduct] = useState<ShopProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true); setSelected(0); setQuantity(1); setError(''); setLoadError('');
    httpCatalogRepository.getById(id).then((result) => { if (active) setProduct(result); })
      .catch((reason: ApiError) => { if (active) { setProduct(null); setLoadError(reason.message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  if (loading) return <main className="wrap listing-page" role="status">Cargando producto…</main>;
  if (!product) return <main className="wrap listing-page"><h1>Producto no disponible</h1>{loadError && <p role="alert">{loadError}</p>}<Link to="/">Volver al catálogo</Link></main>;
  const inCart = cart.items.find((line) => line.productId === product.id)?.quantity ?? 0;
  const max = Math.min(10, product.stock);
  async function add() {
    setBusy(true); setError('');
    try { await cart.add(product!.id, quantity); } catch (reason) { setError((reason as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <main className="wrap campus-detail">
      <nav className="detail-crumb" aria-label="Ruta del producto"><Link to="/">Catálogo</Link> / {product.category}</nav>
      <div className="detail-layout">
        <div>
          <div className="detail-plate"><ProductPhoto product={product} src={product.imageUrls[selected]} eager /></div>
          {product.imageUrls.length > 1 && <div className="gallery-thumbs" role="group" aria-label="Imágenes del producto">
            {product.imageUrls.map((url, index) => <button type="button" key={url} aria-pressed={index === selected} aria-label={`Imagen ${index + 1}`} onClick={() => setSelected(index)}><ProductPhoto product={product} src={url} /></button>)}
          </div>}
        </div>
        <section className="press-detail-info">
          <p className="press-label">{product.category}</p>
          <h1>{product.name}</h1>
          <p className="press-price">{money(product.price)}</p>
          <p>{product.description}</p>
          <p className="stock-line">{product.stock > 0 ? `${product.stock} disponibles` : 'Agotado'}</p>
          {product.stock > 0 && <div className="qty-row">
            <span id="qty-label">Cantidad</span>
            <div className="stepper" role="group" aria-labelledby="qty-label">
              <button type="button" aria-label="Menos" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}>−</button>
              <output aria-live="polite">{quantity}</output>
              <button type="button" aria-label="Más" disabled={quantity >= max} onClick={() => setQuantity(quantity + 1)}>+</button>
            </div>
          </div>}
          <button type="button" className="press-button" onClick={add} disabled={busy || product.stock === 0}>{busy ? 'Agregando…' : 'Agregar al carrito'}</button>
          <div className="bag-feedback" role="status">{error ? <p className="field-error">{error}</p> : inCart > 0 && <><p>¡Listo! Tienes {inCart} {inCart === 1 ? 'unidad' : 'unidades'} en el carrito.</p><Link to="/carrito">Revisar mi carrito</Link></>}</div>
        </section>
      </div>
    </main>
  );
}

function CartPage() {
  const cart = useCart();
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key); setError('');
    try { await action(); } catch (reason) { setError((reason as ApiError).message); } finally { setBusy(''); }
  }
  async function checkout() {
    await run('checkout', async () => {
      const order = await httpOrdersRepository.checkout();
      await cart.refresh();
      navigate(`/pago/${order.id}`);
    });
  }
  if (!cart.items.length) return <main className="empty-state wrap"><span>🛍️</span><div className="eyebrow">TU SELECCIÓN</div><h1>Tu carrito está <em>empezando.</em></h1><p>Cuando encuentres algo para ti, aquí lo tendrás listo.</p><Link className="button button-red" to="/">Explorar la tienda <span>↗</span></Link></main>;
  return <main className="listing-page wrap"><div className="breadcrumbs"><Link to="/">Inicio</Link><span>/</span><span>Carrito</span></div><div className="listing-head"><div><div className="eyebrow">TU SELECCIÓN</div><h1>Tu carrito</h1></div><span className="listing-count">{cart.count} productos</span></div>
    {error && <p className="form-error" role="alert"><span>!</span>{error}</p>}
    <div className="cart-layout"><div className="cart-lines">{cart.items.map((line) => <article className="cart-line" key={line.productId}>
      <div className="cart-thumb"><ProductPhoto product={{ id: line.productId, name: line.name, imageUrls: [] }} src={line.imageUrl} /></div>
      <div className="cart-product"><b>{line.name}</b><small>{money(line.unitPrice)} c/u</small>
        <div className="stepper" role="group" aria-label={`Cantidad de ${line.name}`}>
          <button type="button" aria-label="Menos" disabled={!!busy || line.quantity <= 1} onClick={() => run(line.productId, () => cart.setQuantity(line.productId, line.quantity - 1))}>−</button>
          <output aria-live="polite">{line.quantity}</output>
          <button type="button" aria-label="Más" disabled={!!busy || line.quantity >= 10} onClick={() => run(line.productId, () => cart.setQuantity(line.productId, line.quantity + 1))}>+</button>
        </div>
      </div>
      <b className="cart-line-price">{money(line.subtotal)}</b>
      <button className="remove-item" disabled={!!busy} onClick={() => run(line.productId, () => cart.remove(line.productId))}>Quitar</button>
    </article>)}
      <button type="button" className="remove-item clear-cart" onClick={() => setConfirmClear(true)}>Vaciar carrito</button>
    </div><aside className="cart-summary"><div className="eyebrow">RESUMEN DEL PEDIDO</div><p><span>Subtotal</span><b>{money(cart.subtotal)}</b></p><p><span>Entrega</span><b>Recoger en el campus</b></p><hr /><p className="checkout-total"><span>Total</span><b>{money(cart.subtotal)}</b></p>
      <button type="button" className="button button-red" disabled={!!busy} onClick={checkout}>{busy === 'checkout' ? <><span className="spinner spinner-white" /> Confirmando…</> : <>Confirmar pedido <span>↗</span></>}</button>
      <Link className="continue-shopping" to="/">Seguir explorando</Link></aside></div>
    <ConfirmDialog open={confirmClear} title="¿Vaciar el carrito?" confirmLabel="Sí, vaciar" busy={busy === 'clear'} onCancel={() => setConfirmClear(false)} onConfirm={() => run('clear', async () => { await cart.clear(); setConfirmClear(false); })}>Se quitarán todos los productos de tu carrito.</ConfirmDialog>
  </main>;
}

function Layout() {
  const location = useLocation();
  useEffect(() => {
    if (!location.hash) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);
  return <>{location.pathname.replace(/\/+$/, '') !== '/login' && <Header />}<Routes><Route path="/login" element={<LoginPage />} /><Route path="/*" element={<ProtectedRoute><><Routes><Route path="/" element={<HomePage />} /><Route path="/buscar" element={<SearchPage />} /><Route path="/recomendados" element={<RecommendedPage />} /><Route path="/producto/:id" element={<ProductPage />} /><Route path="/carrito" element={<CartPage />} /><Route path="/pedidos" element={<OrdersPage />} /><Route path="/pedidos/:id" element={<OrderDetailPage />} /><Route path="/pago/:orderId" element={<PaymentPage />} /><Route path="/pago" element={<Navigate to="/pedidos" replace />} /><Route path="/admin/catalogo" element={<StaffRoute><AdminCatalogPage /></StaffRoute>} /><Route path="*" element={<Navigate to="/" replace />} /></Routes><Footer /></></ProtectedRoute>} /></Routes></>;
}

export default function App() { return <Layout />; }
