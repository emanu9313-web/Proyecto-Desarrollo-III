// PROPÓSITO: prueba de FE-18: /admin/catalogo solo deja pasar a STAFF; otro rol vuelve al inicio.
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { StaffRoute } from './StaffRoute';
import * as auth from './AuthContext';

function renderAt(role: string) {
  vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: '1', fullName: 'Ana', email: 'a@correounivalle.edu.co', role }, loading: false } as unknown as ReturnType<typeof auth.useAuth>);
  render(<MemoryRouter initialEntries={['/admin/catalogo']}><Routes>
    <Route path="/" element={<p>Inicio</p>} />
    <Route path="/admin/catalogo" element={<StaffRoute><p>Panel admin</p></StaffRoute>} />
  </Routes></MemoryRouter>);
}

describe('StaffRoute', () => {
  it('muestra el panel a un usuario STAFF', () => { renderAt('STAFF'); expect(screen.getByText('Panel admin')).toBeTruthy(); });
  it.each(['STUDENT', 'TEACHER'])('redirige a %s al inicio', (role) => { renderAt(role); expect(screen.getByText('Inicio')).toBeTruthy(); expect(screen.queryByText('Panel admin')).toBeNull(); });
});
