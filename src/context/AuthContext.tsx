import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import type { UserRole } from '../types/auth';
import type { RootState } from '../redux/store';
import { clearUser } from '../redux/slices/userSlice';

export interface AuthUser {
  id?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  role?: UserRole;
  userType?: UserRole;
  [key: string]: unknown;
}

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  isAuthenticated: false,
  logout: async () => {},
});

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}

function loadStoredAuth(): { user: AuthUser | null; token: string | null } {
  try {
    const raw = sessionStorage.getItem('auth');
    if (raw) {
      const parsed = JSON.parse(raw) as {
        token?: string;
        user?: AuthUser;
        expiry?: number;
      };
      if (!parsed.expiry || Date.now() <= parsed.expiry) {
        if (parsed.token && parsed.user) {
          return { user: parsed.user, token: parsed.token };
        }
      } else {
        sessionStorage.removeItem('auth');
      }
    }
  } catch {
    sessionStorage.removeItem('auth');
  }

  // Fallback for sessions stored by the admin login
  const token = localStorage.getItem('token');
  const rawUser = localStorage.getItem('user');
  if (token && rawUser) {
    try {
      return { user: JSON.parse(rawUser) as AuthUser, token };
    } catch {
      localStorage.removeItem('user');
    }
  }

  return { user: null, token: null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const dispatch = useDispatch();
  const reduxAuth = useSelector((state: RootState) => state.user);
  const [stored, setStored] = useState(loadStoredAuth);

  // Keep local auth snapshot synced whenever Redux auth state changes (login/register/logout)
  useEffect(() => {
    if (reduxAuth.isAuthenticated && reduxAuth.token && reduxAuth.user) {
      setStored({
        user: reduxAuth.user as unknown as AuthUser,
        token: reduxAuth.token,
      });
    } else {
      setStored(loadStoredAuth());
    }
  }, [reduxAuth.isAuthenticated, reduxAuth.token, reduxAuth.user]);

  const user = (reduxAuth.user as unknown as AuthUser) || stored.user;
  const token = reduxAuth.token || stored.token;
  const isAuthenticated = Boolean(token && user);

  const logout = async () => {
    try {
      await fetch('/api/auth/user/logout', { method: 'POST' });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      sessionStorage.removeItem('auth');
      dispatch(clearUser());
      setStored({ user: null, token: null });
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
