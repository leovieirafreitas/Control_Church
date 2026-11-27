import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, UserPlus, Mail, RotateCw, Trash2, Loader2, Clock } from 'lucide-react';
import { supabase } from '../lib/supabase';

// Administradores do sistema: convidar por e-mail (o acesso já nasce aprovado),
// reenviar o convite e remover. Quem convida precisa estar logado.
// O convite chega por e-mail com um link que abre o login com o e-mail preenchido;
// a pessoa entra com o código de 6 números.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const card = {
  background: 'var(--surface, #141414)',
  border: '1px solid var(--border-color, #2e2e2e)',
  borderRadius: 16,
  padding: '1.25rem',
};
const input = {
  width: '100%', height: 46, padding: '0 0.9rem', borderRadius: 12,
  border: '1.5px solid var(--border-color, #2e2e2e)', background: 'var(--bg-color, #0a0a0a)',
  color: 'var(--text-dark, #fff)', fontSize: 16, outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit',
};
const label = { display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-soft, #d4d4d4)', marginBottom: 6 };

const fmt = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Manaus' })
    + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Manaus' });
};
const initials = (u) => (u.name || u.email || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

async function call(action, extra = {}) {
  const { data, error } = await supabase.functions.invoke('equipe', { body: { action, ...extra } });
  if (error) {
    let msg = 'Não foi possível concluir. Tente de novo.';
    try { const b = await error.context?.json?.(); if (b?.error) msg = b.error; } catch { /* sem corpo */ }
    if (error.context?.status === 401) msg = 'Sua sessão terminou. Entre no sistema de novo.';
    return { error: msg };
  }
  return { data };
}

const Administradores = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', email: '' });
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState(null);

  const applyList = useCallback(({ data, error }) => {
    if (error) setMsg({ ok: false, text: error });
    else setUsers(data?.users || []);
    setLoading(false);
  }, []);
  const load = useCallback(() => call('list').then(applyList), [applyList]);

  useEffect(() => {
    let alive = true;
    call('list').then((r) => { if (alive) applyList(r); });
    return () => { alive = false; };
  }, [applyList]);

  const invite = async (e) => {
    e.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) { setMsg({ ok: false, text: 'Confira o e-mail: parece que está incompleto.' }); return; }
    setSending(true);
    setMsg(null);
    const { data, error } = await call('invite', { email, name: form.name.trim() });
    setSending(false);
    if (error) { setMsg({ ok: false, text: error }); return; }
    setMsg({
      ok: data?.sent !== false,
      text: data?.already
        ? `${email} já tinha acesso. Mandamos o convite de novo.`
        : data?.sent === false
          ? `Acesso criado para ${email}, mas o e-mail do convite não saiu. Use "Reenviar convite".`
          : `Convite enviado para ${email}. O acesso já está liberado.`,
    });
    setForm({ name: '', email: '' });
    load();
  };

  const resend = async (u) => {
    setBusyId(u.id);
    const { error } = await call('resend', { email: u.email });
    setBusyId(null);
    setMsg(error ? { ok: false, text: error } : { ok: true, text: `Convite reenviado para ${u.email}.` });
  };

  const remove = async (u) => {
    if (!window.confirm(`Remover o acesso de ${u.name || u.email} ao sistema?\n\nA pessoa não consegue mais entrar. Você pode convidar de novo depois.`)) return;
    setBusyId(u.id);
    const { error } = await call('remove', { user_id: u.id });
    setBusyId(null);
    if (error) { setMsg({ ok: false, text: error }); return; }
    setMsg({ ok: true, text: `Acesso de ${u.email} removido.` });
    load();
  };

  return (
    <div className="animate-fade-in" style={{ padding: 'clamp(1rem, 3vw, 1.75rem) clamp(0.75rem, 3vw, 2rem)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
        <ShieldCheck size={30} color="var(--text-dark, #fff)" style={{ flexShrink: 0 }} />
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-dark, #fff)', lineHeight: 1.2 }}>Administradores</h2>
          <p style={{ margin: 0, color: 'var(--text-muted, #a3a3a3)', fontSize: '0.88rem' }}>Quem pode entrar no sistema de gestão</p>
        </div>
      </div>

      {msg && (
        <div role="status" style={{
          marginBottom: '1rem', padding: '0.75rem 1rem', borderRadius: 12, fontSize: '0.9rem',
          background: msg.ok ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
          border: `1px solid ${msg.ok ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)'}`,
          color: msg.ok ? '#86efac' : '#fca5a5',
        }}>{msg.text}</div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        {/* convidar */}
        <form onSubmit={invite} style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem' }}>
            <UserPlus size={20} color="var(--text-dark, #fff)" />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-dark, #fff)' }}>Convidar administrador</h3>
          </div>
          <p style={{ margin: '0 0 1rem', color: 'var(--text-muted, #a3a3a3)', fontSize: '0.88rem', lineHeight: 1.5 }}>
            O acesso já fica liberado. A pessoa recebe um e-mail com o link, confirma o e-mail e entra com o código de 6 números.
          </p>
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <label>
              <span style={label}>Nome</span>
              <input style={input} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Ex.: Maria Silva" autoComplete="off" />
            </label>
            <label>
              <span style={label}>E-mail</span>
              <input style={input} type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="pessoa@exemplo.com" autoComplete="off" autoCapitalize="none" spellCheck={false} required />
            </label>
            <button type="submit" disabled={sending} style={{
              height: 48, borderRadius: 12, border: 'none', background: '#fff', color: '#000', fontWeight: 700, fontSize: '0.95rem',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', cursor: sending ? 'default' : 'pointer',
              opacity: sending ? 0.7 : 1, fontFamily: 'inherit',
            }}>
              {sending ? <Loader2 size={18} className="animate-spin" /> : <Mail size={18} />}
              {sending ? 'Enviando convite…' : 'Enviar convite'}
            </button>
          </div>
        </form>

        {/* lista */}
        <div style={card}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-dark, #fff)' }}>
            Equipe {users.length ? `(${users.length})` : ''}
          </h3>
          {loading ? (
            <p style={{ color: 'var(--text-muted, #a3a3a3)', fontSize: '0.9rem', margin: 0 }}>Carregando…</p>
          ) : users.length === 0 ? (
            <p style={{ color: 'var(--text-muted, #a3a3a3)', fontSize: '0.9rem', margin: 0 }}>Ninguém ainda.</p>
          ) : (
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              {users.map((u) => (
                <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem', borderRadius: 12, background: 'var(--surface-2, #1c1c1c)', border: '1px solid var(--border-color, #2e2e2e)', flexWrap: 'wrap' }}>
                  <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#262626', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: '0.85rem', flexShrink: 0 }}>{initials(u)}</div>
                  <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <strong style={{ color: 'var(--text-dark, #fff)', fontSize: '0.95rem', overflowWrap: 'anywhere' }}>{u.name || u.email}</strong>
                      {u.me && <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: 999, background: '#fff', color: '#000' }}>Você</span>}
                    </div>
                    {u.name && <div style={{ color: 'var(--text-muted, #a3a3a3)', fontSize: '0.82rem', overflowWrap: 'anywhere' }}>{u.email}</div>}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--text-muted, #a3a3a3)', fontSize: '0.78rem', marginTop: 2 }}>
                      <Clock size={12} />
                      {u.last_sign_in_at ? `Último acesso: ${fmt(u.last_sign_in_at)}` : 'Ainda não entrou'}
                      {u.invited_by ? ` · convidado(a) por ${u.invited_by}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', marginLeft: 'auto' }}>
                    {!u.last_sign_in_at && (
                      <button type="button" onClick={() => resend(u)} disabled={busyId === u.id} title="Reenviar convite" style={{
                        height: 36, padding: '0 0.75rem', borderRadius: 10, border: '1px solid var(--border-color, #2e2e2e)', background: 'transparent',
                        color: 'var(--text-dark, #fff)', fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontFamily: 'inherit',
                      }}>
                        <RotateCw size={14} /> Reenviar convite
                      </button>
                    )}
                    {!u.me && (
                      <button type="button" onClick={() => remove(u)} disabled={busyId === u.id} title="Remover acesso" aria-label={`Remover ${u.email}`} style={{
                        width: 36, height: 36, borderRadius: 10, border: '1px solid rgba(239,68,68,0.35)', background: 'rgba(239,68,68,0.10)',
                        color: '#fca5a5', display: 'grid', placeItems: 'center', cursor: 'pointer',
                      }}>
                        {busyId === u.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Administradores;
