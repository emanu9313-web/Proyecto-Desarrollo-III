/**
 * PROPÓSITO: Protección por rol (FE-18): deja pasar solo a usuarios STAFF; cualquier otro rol vuelve al inicio.
 *   Es una ayuda de interfaz: la seguridad real la impone catalog-service con @Roles('STAFF').
 * CAPA: frontend · app (enrutamiento).
 * SE CONECTA CON: AuthContext (usuario actual) y la ruta /admin/catalogo de App.tsx.
 * LIBRERÍAS: react, react-router-dom (Navigate).
 */
import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function StaffRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return user?.role === 'STAFF' ? children : <Navigate to="/" replace />;
}
