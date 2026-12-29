import type { ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/auth';

interface ProtectedRouteProps {
  roles?: (UserRole | 'all')[];
  children?: ReactNode;
}

export default function ProtectedRoute({
  roles = [],
  children,
}: ProtectedRouteProps) {
  const auth = useAuth();

  // Resolve role from either role or userType
  const userRole = auth.user?.role ?? auth.user?.userType;

  // Check authentication
  if (!auth.isAuthenticated) {
    return (
      <Navigate
        to={roles.includes('admin') ? '/admin/login' : '/login'}
        replace
      />
    );
  }

  // Only enforce role validation when specific roles are provided
  if (
    roles.length > 0 &&
    !roles.includes('all') &&
    (!userRole || !roles.includes(userRole as UserRole))
  ) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Access Denied
      </div>
    );
  }

  // Render children or nested routes
  return children ? <>{children}</> : <Outlet />;
}
