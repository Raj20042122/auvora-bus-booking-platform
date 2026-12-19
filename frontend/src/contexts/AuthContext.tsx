import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { accountsApi } from '../services/accounts';
import type { PassengerAccountDto } from '../types/api';

interface AuthContextValue {
  account: PassengerAccountDto | null;
  loading: boolean;
  login(email: string, password: string): Promise<void>;
  register(data: { full_name: string; email: string; phone: string; password: string }): Promise<void>;
  logout(): Promise<void>;
  refresh(): Promise<void>;
  setAccount(account: PassengerAccountDto): void;
}
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<PassengerAccountDto | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = async () => {
    try { setAccount(await accountsApi.me()); }
    catch { setAccount(null); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);
  const value = useMemo<AuthContextValue>(() => ({
    account, loading,
    async login(email, password) { setAccount(await accountsApi.login({ email, password })); },
    async register(data) { setAccount(await accountsApi.register(data)); },
    async logout() { await accountsApi.logout(); setAccount(null); },
    refresh,
    setAccount,
  }), [account, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
