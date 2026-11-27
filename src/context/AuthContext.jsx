import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

// Deixa o e-mail sempre no mesmo formato (sem espaços e em minúsculas)
const normalizeEmail = (email) => (email || '').trim().toLowerCase();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    // Pega sessão atual ao carregar
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });

    // Escuta mudanças de auth (login/logout)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Etapa 1: envia o código de 6 números para o e-mail.
  // shouldCreateUser: false -> só entra quem já tem acesso (não cria conta nova).
  const requestCode = async (email) => {
    try {
      const { data, error } = await supabase.auth.signInWithOtp({
        email: normalizeEmail(email),
        options: { shouldCreateUser: false },
      });
      return { data, error };
    } catch (error) {
      return { data: null, error };
    }
  };

  // Etapa 2: confere o código digitado. Se estiver certo, a sessão é criada
  // e o onAuthStateChange acima atualiza o usuário (o app redireciona sozinho).
  const verifyCode = async (email, code) => {
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: normalizeEmail(email),
        token: String(code || '').replace(/\D/g, ''),
        type: 'email',
      });
      return { data, error };
    } catch (error) {
      return { data: null, error };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, authLoading, requestCode, verifyCode, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
