"use client";

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";
import { api } from "./api";

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem("kit-pulse-token");
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get<{ success: boolean; data: User }>("/auth/me");
      setUser(res.data);
    } catch {
      localStorage.removeItem("kit-pulse-token");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const login = async (email: string, password: string) => {
    const res = await api.post<{ success: boolean; data: { user: User; token: string } }>(
      "/auth/login",
      { email, password }
    );
    localStorage.setItem("kit-pulse-token", res.data.token);
    setUser(res.data.user);
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await api.post<{ success: boolean; data: { user: User; token: string } }>(
      "/auth/register",
      { name, email, password }
    );
    localStorage.setItem("kit-pulse-token", res.data.token);
    setUser(res.data.user);
  };

  const logout = () => {
    localStorage.removeItem("kit-pulse-token");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
