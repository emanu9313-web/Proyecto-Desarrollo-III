/**
 * PROPÓSITO: Pantalla de la pasarela de pagos SIMULADA (FE-16): aviso fijo, resumen del pedido, tarjeta
 *   (Luhn, marca, MM/AA, CVV oculto) o PSE con bancos de prueba, panel de tarjetas de prueba, botón con
 *   spinner que evita el doble clic y resultados aprobado / rechazado / error.
 *   Los datos de la tarjeta viven solo en el estado de esta página: nunca van a localStorage,
 *   sessionStorage ni a la consola, y se borran al terminar o al salir.
 * CAPA: frontend · módulo payments · página.
 * SE CONECTA CON: http-payment.repository.ts, http-orders.repository.ts y utils/card.ts.
 * LIBRERÍAS:
 *  - react y react-router-dom: estado, navegación y enlaces.
 */
import { FormEvent, useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useCart } from '../../../app/CartContext';
import { ApiError } from '../../../shared/api-client';
import { money } from '../../../shared/ui';
import { httpOrdersRepository, Order } from '../../orders/adapters/http-orders.repository';
import { httpPaymentRepository, Payment, PaymentMethods } from '../adapters/http-payment.repository';
import { cardBrand, groupCard, luhn, onlyDigits, parseExpiry } from '../utils/card';

const EMPTY_CARD = { holder: '', number: '', expiry: '', cvv: '' };
type Result = { kind: 'approved'; payment: Payment } | { kind: 'declined' | 'error'; message: string };

export function PaymentPage() {
  const { orderId = '' } = useParams();
  const cart = useCart();
  const [order, setOrder] = useState<Order | null>(null);
  const [methods, setMethods] = useState<PaymentMethods | null>(null);
  const [loadError, setLoadError] = useState('');
  const [method, setMethod] = useState<'CARD' | 'PSE'>('CARD');
  const [card, setCard] = useState(EMPTY_CARD);
  const [bank, setBank] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    Promise.all([httpOrdersRepository.get(orderId), httpPaymentRepository.methods()])
      .then(([o, m]) => { setOrder(o); setMethods(m); setBank(m.banks[0]?.code ?? ''); })
      .catch((reason: ApiError) => setLoadError(reason.status === 404 ? 'No encontramos este pedido.' : reason.message));
    return () => setCard(EMPTY_CARD); // limpia los datos sensibles al salir de la pantalla
  }, [orderId]);

  if (loadError) return <main className="listing-page wrap"><p role="alert" className="form-error">{loadError}</p><Link to="/pedidos">Ir a mis pedidos</Link></main>;
  if (!order || !methods) return <main className="listing-page wrap" role="status">Preparando el pago…</main>;
  if (order.status !== 'PENDING_PAYMENT' && !result) return <Navigate to={`/pedidos/${order.id}`} replace />;

  const digits = onlyDigits(card.number);
  const brand = cardBrand(digits);

  function validate(): Record<string, string> {
    if (method === 'PSE') return bank ? {} : { bank: 'Elige un banco.' };
    const found: Record<string, string> = {};
    if (!card.holder.trim()) found.holder = 'Escribe el nombre del titular.';
    if (!luhn(digits) || !brand) found.number = 'Número inválido. Solo Visa o Mastercard.';
    if (!parseExpiry(card.expiry)) found.expiry = 'Fecha inválida o vencida (MM/AA).';
    if (!/^\d{3}$/.test(card.cvv)) found.cvv = 'El CVV tiene 3 dígitos.';
    return found;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const expiry = parseExpiry(card.expiry)!;
      const payment = await httpPaymentRepository.pay(method === 'CARD'
        ? { orderId: order!.id, method: 'CARD', card: { holderName: card.holder.trim(), number: digits, expMonth: expiry.month, expYear: expiry.year, cvv: card.cvv } }
        : { orderId: order!.id, method: 'PSE', pse: { bankCode: bank } });
      setResult({ kind: 'approved', payment });
      void cart.refresh();
    } catch (reason) {
      const failure = reason as ApiError;
      setResult({ kind: failure.status === 402 ? 'declined' : 'error', message: failure.status === 402 ? failure.message : `${failure.message} Tu pedido sigue pendiente.` });
    } finally {
      setCard(EMPTY_CARD); // nunca se conservan los datos de la tarjeta después de enviarlos
      setBusy(false);
    }
  }

  const notice = <div className="sim-notice" role="note">PASARELA SIMULADA — Proyecto académico. No ingreses datos reales.</div>;

  if (result?.kind === 'approved') return (
    <main className="checkout-page wrap">{notice}
      <section className="pay-result"><div className="eyebrow">PAGO APROBADO (SIMULADO)</div><h1>¡Listo, <em>pedido pagado!</em></h1>
        <p>Referencia <b>{result.payment.reference}</b> · {money(result.payment.amount)}</p>
        <div className="pay-actions"><Link className="button button-red" to={`/pedidos/${order.id}`}>Ver mi pedido <span>↗</span></Link><Link className="button button-outline" to="/">Seguir comprando</Link></div>
      </section>
    </main>
  );

  return (
    <main className="checkout-page wrap">
      {notice}
      <div className="breadcrumbs"><Link to="/pedidos">Pedidos</Link><span>/</span><Link to={`/pedidos/${order.id}`}>{order.orderNumber}</Link><span>/</span><span>Pago</span></div>
      {result && <div className="form-error pay-failure" role="alert"><span>!</span><div><b>{result.kind === 'declined' ? 'Pago rechazado.' : 'No se pudo procesar el pago.'}</b> {result.message}<br /><button type="button" className="remove-item" onClick={() => setResult(null)}>Intentar de nuevo</button></div></div>}
      <form className="checkout-card" onSubmit={submit} autoComplete="off" noValidate>
        <div>
          <h2>Método de pago</h2>
          <div className="method-switch" role="group" aria-label="Método de pago">
            <button type="button" className="button button-outline" aria-pressed={method === 'CARD'} onClick={() => setMethod('CARD')}>Tarjeta</button>
            <button type="button" className="button button-outline" aria-pressed={method === 'PSE'} onClick={() => setMethod('PSE')}>PSE</button>
          </div>
          {method === 'CARD' ? <>
            <label>Titular<input value={card.holder} onChange={(e) => setCard({ ...card, holder: e.target.value })} placeholder="Como aparece en la tarjeta" />{errors.holder && <small className="field-error">{errors.holder}</small>}</label>
            <label>Número de tarjeta {brand && <span className="card-brand">{brand}</span>}<input inputMode="numeric" value={groupCard(card.number)} onChange={(e) => setCard({ ...card, number: e.target.value })} placeholder="4242 4242 4242 4242" />{errors.number && <small className="field-error">{errors.number}</small>}</label>
            <div className="card-row">
              <label>Vencimiento<input inputMode="numeric" maxLength={5} value={card.expiry} onChange={(e) => { const d = onlyDigits(e.target.value).slice(0, 4); setCard({ ...card, expiry: d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }); }} placeholder="MM/AA" />{errors.expiry && <small className="field-error">{errors.expiry}</small>}</label>
              <label>CVV<input type="password" inputMode="numeric" maxLength={3} value={card.cvv} onChange={(e) => setCard({ ...card, cvv: onlyDigits(e.target.value).slice(0, 3) })} placeholder="•••" />{errors.cvv && <small className="field-error">{errors.cvv}</small>}</label>
            </div>
            <details className="test-cards"><summary>Ver tarjetas de prueba</summary>
              <ul>{methods.testCards.map((t) => <li key={t.number}><code>{t.number}</code><span>{t.result === 'APPROVED' ? 'Aprobada' : t.failureCode}</span><button type="button" className="remove-item" onClick={() => { void navigator.clipboard?.writeText(t.number.replace(/ /g, '')); setCard((c) => ({ ...c, number: t.number })); }}>Copiar</button></li>)}</ul>
              <small>Usa cualquier vencimiento futuro y cualquier CVV de 3 dígitos.</small>
            </details>
          </> : (
            <label>Banco (de prueba)<select value={bank} onChange={(e) => setBank(e.target.value)}>{methods.banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select>{errors.bank && <small className="field-error">{errors.bank}</small>}</label>
          )}
        </div>
        <aside>
          <h2>Pedido {order.orderNumber}</h2>
          {order.items.map((line) => <p key={line.productId}><span>{line.quantity} × {line.name}</span><b>{money(line.subtotal)}</b></p>)}
          <hr /><p className="checkout-total"><span>Total</span><b>{money(order.total)}</b></p>
          <button className="button button-red" disabled={busy}>{busy ? <><span className="spinner spinner-white" /> Procesando…</> : <>Pagar {money(order.total)}</>}</button>
          <small>Simulación: no se mueve dinero real.</small>
        </aside>
      </form>
    </main>
  );
}
