import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { api } from '../api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<void>;
  logout: () => void;
  toggleAvailability: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('supportpilot_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('supportpilot_token'));
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchMe = async () => {
      if (token) {
        try {
          const userData = await api.getMe();
          setUser(userData);
          localStorage.setItem('supportpilot_user', JSON.stringify(userData));
        } catch {
          logout();
        }
      }
      setIsLoading(false);
    };
    fetchMe();
  }, [token]);

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password);
    setToken(res.access_token);
    setUser(res.user);
    localStorage.setItem('supportpilot_token', res.access_token);
    localStorage.setItem('supportpilot_user', JSON.stringify(res.user));
  };

  const loginWithGoogle = async (credential: string) => {
    const res = await api.loginWithGoogle({ credential });
    setToken(res.access_token);
    setUser(res.user);
    localStorage.setItem('supportpilot_token', res.access_token);
    localStorage.setItem('supportpilot_user', JSON.stringify(res.user));
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('supportpilot_token');
    localStorage.removeItem('supportpilot_user');
  };

  const toggleAvailability = async () => {
    if (!user) return;
    const newStatus = !user.is_available;
    await api.updateMyAvailability(newStatus);
    const updated = { ...user, is_available: newStatus };
    setUser(updated);
    localStorage.setItem('supportpilot_user', JSON.stringify(updated));
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, loginWithGoogle, logout, toggleAvailability }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
