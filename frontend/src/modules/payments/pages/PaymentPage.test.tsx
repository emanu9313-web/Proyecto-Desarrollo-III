// PROPÓSITO: pruebas de la pasarela simulada (FE-16) con adaptadores falsos: validaciones del formulario de
//   tarjeta, pago aprobado, pago rechazado y que los datos de la tarjeta no se guardan ni quedan en pantalla.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '../../../shared/api-client';
import { PaymentPage } from './PaymentPage';

// pay registra las llamadas; payResult decide la respuesta (una función normal: así Vitest no marca
// como error no manejado la promesa rechazada que la página sí captura).
const pay = vi.fn();
let payResult: () => Promise<unknown> = async () => ({});
vi.mock('../adapters/http-payment.repository', () => ({
  httpPaymentRepository: {
    methods: async () => ({ notice: 'x', banks: [{ code: 'BANCO_APROBADO', name: 'Banco de pruebas — aprobado' }], testCards: [{ number: '4242 4242 4242 4242', brand: 'VISA', result: 'APPROVED' }] }),
    pay: (...args: unknown[]) => { pay(...args); return payResult(); },
  },
}));
vi.mock('../../orders/adapters/http-orders.repository', () => ({
  httpOrdersRepository: {
    get: async () => ({ id: 'o1', orderNumber: 'UV-TEST0001', status: 'PENDING_PAYMENT', total: 52000, items: [{ productId: 'p1', name: 'Termo', unitPrice: 52000, quantity: 1, subtotal: 52000, imageUrl: null }], deliveryMethod: 'PICKUP_ON_CAMPUS', createdAt: '2026-12-11T00:00:00Z' }),
  },
}));
vi.mock('../../../app/CartContext', () => ({ useCart: () => ({ refresh: vi.fn() }) }));

async function renderPage() {
  render(<MemoryRouter initialEntries={['/pago/o1']}><Routes><Route path="/pago/:orderId" element={<PaymentPage />} /></Routes></MemoryRouter>);
  await screen.findByText('PASARELA SIMULADA — Proyecto académico. No ingreses datos reales.');
}

async function fillCard(number: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Titular'), 'ANA GOMEZ');
  await user.type(screen.getByLabelText(/Número de tarjeta/), number);
  await user.type(screen.getByLabelText('Vencimiento'), '1230');
  await user.type(screen.getByLabelText('CVV'), '123');
  await user.click(screen.getByRole('button', { name: /Pagar/ }));
}

describe('PaymentPage (pasarela simulada)', () => {
  beforeEach(() => pay.mockReset());

  it('muestra el aviso, el pedido y el total a pagar', async () => {
    await renderPage();
    expect(screen.getByText('Pedido UV-TEST0001')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Pagar/ }).textContent).toMatch(/52\.000/);
  });

  it('valida en el cliente y no llama a la API con una tarjeta inválida', async () => {
    await renderPage();
    await fillCard('4242424242424241');
    expect(screen.getByText('Número inválido. Solo Visa o Mastercard.')).toBeTruthy();
    expect(pay).not.toHaveBeenCalled();
  });

  it('pago aprobado: envía solo dígitos y muestra la referencia', async () => {
    payResult = async () => ({ id: 'pay1', reference: 'PAY-ABC12345', amount: 52000, status: 'APPROVED', message: 'ok' });
    await renderPage();
    await fillCard('4242 4242 4242 4242');
    expect(await screen.findByText('PAY-ABC12345')).toBeTruthy();
    expect(pay).toHaveBeenCalledWith({ orderId: 'o1', method: 'CARD', card: { holderName: 'ANA GOMEZ', number: '4242424242424242', expMonth: 12, expYear: 2030, cvv: '123' } });
  });

  it('pago rechazado: muestra el motivo, limpia la tarjeta y no la guarda en el navegador', async () => {
    payResult = () => Promise.reject(new ApiError('Fondos insuficientes (simulado)', 402, 'PAYMENT_DECLINED'));
    await renderPage();
    await fillCard('4000000000009995');
    expect(await screen.findByText(/Fondos insuficientes/)).toBeTruthy();
    expect((screen.getByLabelText(/Número de tarjeta/) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('CVV') as HTMLInputElement).value).toBe('');
    const stored = JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage });
    expect(stored).not.toMatch(/4000000000009995|9995/);
  });
});
