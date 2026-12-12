/**
 * PROPÓSITO: Piezas de interfaz compartidas por las páginas de la Entrega 2: formato de precios en COP,
 *   insignia de estado del pedido (sin colores nuevos), modal de confirmación propio y paginador.
 * CAPA: frontend · shared (componentes de presentación).
 * SE CONECTA CON: App.tsx, páginas de pedidos y de pago.
 * LIBRERÍAS:
 *  - react: componentes.
 */
import { ReactNode, useEffect, useRef } from 'react';

export const money = (value: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(value);

const STATUS_LABEL: Record<string, string> = { PENDING_PAYMENT: 'Pendiente de pago', PAID: 'Pagado', CANCELLED: 'Cancelado' };

/** PENDING_PAYMENT: borde negro; PAID: fondo negro; CANCELLED: borde y texto rojo. */
export function StatusBadge({ status }: { status: string }) {
  return <span className={`status-badge status-${status.toLowerCase()}`}>{STATUS_LABEL[status] ?? status}</span>;
}

export function ConfirmDialog({ open, title, children, confirmLabel, onConfirm, onCancel, busy }: {
  open: boolean; title: string; children: ReactNode; confirmLabel: string; onConfirm(): void; onCancel(): void; busy?: boolean;
}) {
  const cancelButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    cancelButton.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="modal-title">{title}</h2>
        <div className="modal-body">{children}</div>
        <div className="modal-actions">
          <button ref={cancelButton} type="button" className="button button-outline" onClick={onCancel}>Volver</button>
          <button type="button" className="button button-red" onClick={onConfirm} disabled={busy}>{busy ? <span className="spinner spinner-white" /> : confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function Pager({ page, totalPages, onChange }: { page: number; totalPages: number; onChange(page: number): void }) {
  if (totalPages <= 1) return null;
  return (
    <nav className="pager" aria-label="Paginación">
      <button type="button" className="button button-outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>‹ Anterior</button>
      <span>Página {page} de {totalPages}</span>
      <button type="button" className="button button-outline" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Siguiente ›</button>
    </nav>
  );
}
