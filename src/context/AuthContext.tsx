import { createContext, useContext, useState, type ReactNode } from 'react';
import type { UserRole } from '../types/auth';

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

export const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  isAuthenticated: false,
  logout: async () => {},
});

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
  const [initial] = useState(loadStoredAuth);
  const [user, setUser] = useState<AuthUser | null>(initial.user);
  const [token, setToken] = useState<string | null>(initial.token);
  const isAuthenticated = Boolean(token && user);

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      sessionStorage.removeItem('auth');
      setUser(null);
      setToken(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
