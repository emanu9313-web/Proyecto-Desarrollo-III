/**
 * PROPÓSITO: Páginas de pedidos:
 *   - OrdersPage (/pedidos, FE-14): historial paginado con número, fecha, total y estado.
 *   - OrderDetailPage (/pedidos/:id, FE-15): detalle; si está pendiente, «Pagar ahora» y «Cancelar pedido»
 *     (con confirmación); si está pagado, la referencia del pago.
 * CAPA: frontend · módulo orders · páginas.
 * SE CONECTA CON: http-orders.repository.ts, shared/ui.tsx y la página de pago (/pago/:orderId).
 * LIBRERÍAS:
 *  - react y react-router-dom: estado, navegación y enlaces.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ProductPhoto } from '../../catalog/ProductPhoto';
import { ApiError } from '../../../shared/api-client';
import { ConfirmDialog, money, Pager, StatusBadge } from '../../../shared/ui';
import { httpOrdersRepository, Order, OrderPage } from '../adapters/http-orders.repository';

const date = (iso: string) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('pagina') ?? 1));
  const [data, setData] = useState<OrderPage | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setError('');
    httpOrdersRepository.list(page).then((result) => active && setData(result))
      .catch((reason: ApiError) => active && setError(reason.message));
    return () => { active = false; };
  }, [page]);

  if (error) return <main className="listing-page wrap"><h1>Mis pedidos</h1><p role="alert" className="form-error">{error}</p></main>;
  if (!data) return <main className="listing-page wrap" role="status">Cargando tus pedidos…</main>;
  if (!data.items.length) return <main className="empty-state wrap"><span>📦</span><div className="eyebrow">TODO EN UN MISMO LUGAR</div><h1>Tus pedidos, <em>sin perderles la pista.</em></h1><p>Aún no tienes pedidos. Cuando hagas tu primera compra, la encontrarás aquí.</p><Link className="button button-red" to="/">Encuentra tu favorito <span>↗</span></Link></main>;
  return (
    <main className="listing-page wrap">
      <div className="breadcrumbs"><Link to="/">Inicio</Link><span>/</span><span>Pedidos</span></div>
      <div className="listing-head"><div><div className="eyebrow">TU HISTORIAL</div><h1>Mis pedidos</h1></div><span className="listing-count">{data.total} pedidos</span></div>
      <ul className="order-list">
        {data.items.map((order) => (
          <li key={order.id}>
            <Link to={`/pedidos/${order.id}`} className="order-row">
              <b>{order.orderNumber}</b><span>{date(order.createdAt)}</span><span>{money(order.total)}</span><StatusBadge status={order.status} />
            </Link>
          </li>
        ))}
      </ul>
      <Pager page={data.page} totalPages={data.totalPages} onChange={(next) => setParams({ pagina: String(next) })} />
    </main>
  );
}

export function OrderDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => httpOrdersRepository.get(id).then(setOrder).catch((reason: ApiError) => setError(reason.status === 404 ? 'No encontramos este pedido.' : reason.message)), [id]);
  useEffect(() => { void load(); }, [load]);

  async function cancel() {
    setBusy(true);
    try {
      setOrder(await httpOrdersRepository.cancel(id));
      setConfirming(false);
    } catch (reason) {
      setError((reason as ApiError).message);
      setConfirming(false);
    } finally { setBusy(false); }
  }

  if (!order) return <main className="listing-page wrap">{error ? <><p role="alert" className="form-error">{error}</p><Link to="/pedidos">Volver a mis pedidos</Link></> : <p role="status">Cargando pedido…</p>}</main>;
  return (
    <main className="listing-page wrap">
      <div className="breadcrumbs"><Link to="/">Inicio</Link><span>/</span><Link to="/pedidos">Pedidos</Link><span>/</span><span>{order.orderNumber}</span></div>
      <div className="listing-head"><div><div className="eyebrow">PEDIDO · {date(order.createdAt)}</div><h1>{order.orderNumber}</h1></div><StatusBadge status={order.status} /></div>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="cart-layout">
        <div className="cart-lines">
          {order.items.map((line) => (
            <article className="cart-line" key={line.productId}>
              <div className="cart-thumb"><ProductPhoto product={{ id: line.productId, name: line.name, imageUrls: [] }} src={line.imageUrl} /></div>
              <div className="cart-product"><b>{line.name}</b><small>{line.quantity} × {money(line.unitPrice)}</small></div>
              <b className="cart-line-price">{money(line.subtotal)}</b>
            </article>
          ))}
        </div>
        <aside className="cart-summary">
          <div className="eyebrow">RESUMEN</div>
          <p><span>Entrega</span><b>Recoger en el campus</b></p>
          {order.notes && <p><span>Notas</span><b>{order.notes}</b></p>}
          <hr /><p className="checkout-total"><span>Total</span><b>{money(order.total)}</b></p>
          {order.status === 'PENDING_PAYMENT' && <>
            <button type="button" className="button button-red" onClick={() => navigate(`/pago/${order.id}`)}>Pagar ahora <span>↗</span></button>
            <button type="button" className="button button-outline" onClick={() => setConfirming(true)}>Cancelar pedido</button>
          </>}
          {order.status === 'PAID' && <p className="paid-note"><span>Referencia de pago</span><b>{order.paymentReference}</b></p>}
          <Link className="continue-shopping" to="/pedidos">Volver a mis pedidos</Link>
        </aside>
      </div>
      <ConfirmDialog open={confirming} title="¿Cancelar este pedido?" confirmLabel="Sí, cancelar" busy={busy} onConfirm={cancel} onCancel={() => setConfirming(false)}>
        Las unidades vuelven al inventario y no podrás pagar este pedido después.
      </ConfirmDialog>
    </main>
  );
}
