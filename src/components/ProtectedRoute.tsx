import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/auth';

interface ProtectedRouteProps {
  roles?: UserRole[];
  children?: ReactNode;
}

export default function ProtectedRoute({ roles = [], children }: ProtectedRouteProps) {
  const auth = useAuth();

  if (!auth.isAuthenticated) {
    return <Navigate to={roles.includes('admin') ? '/admin/login' : '/login'} replace />;
  }

  const userRole = auth.user?.role ?? auth.user?.userType;

  if (roles.length > 0 && (!userRole || !roles.includes(userRole))) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Access Denied
      </div>
    );
  }

  return children ? <>{children}</> : null;
}
