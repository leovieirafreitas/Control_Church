import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Hourglass, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useChurch } from '../context/ChurchContext';
import { supabase } from '../lib/supabase';

/**
 * Bloco "Boas-vindas automáticas".
 * O servidor manda a mensagem de boas-vindas (com o vídeo) 1 hora depois de cada cadastro.
 * Aqui só se liga/desliga (church_settings.visitor_auto_send_enabled, salvo na hora)
 * e se vê quem vai receber nas próximas horas.
 */

const WELCOME_DELAY_MS = 60 * 60 * 1000; // 1 hora depois do cadastro
const WINDOW_MS = 3 * 60 * 60 * 1000; // mostra quem se cadastrou nas últimas 3 horas
const REFRESH_MS = 30000;
const MESSAGE_MS = 4000;

// Horário de Manaus, formato HH:mm
const formatManausTime = (ms) => new Date(ms).toLocaleTimeString('pt-BR', {
  timeZone: 'America/Manaus', hour: '2-digit', minute: '2-digit', hour12: false
});

// Salva campos de church_settings da igreja ativa (e mantém o AppContext em dia quando dá)
const saveChurchSettings = async ({ fields, activeChurch, churchSettings, updateChurchSettings }) => {
  const payload = { ...fields, updated_at: new Date().toISOString() };
  if (churchSettings?.id && churchSettings.church_id === activeChurch.id && updateChurchSettings) {
    const { error } = await updateChurchSettings(payload);
    return { error };
  }
  const { error } = await supabase
    .from('church_settings')
    .upsert({ church_id: activeChurch.id, ...payload }, { onConflict: 'church_id' });
  return { error };
};

// Padrão do site da igreja: cartão escuro, borda fina, raio 16
const card = {
  background: '#141414', borderRadius: '16px', padding: '1.5rem', boxShadow: 'none',
  border: '1px solid #2e2e2e', display: 'flex', flexDirection: 'column', gap: '1.1rem', minWidth: 0
};
const label = { margin: 0, fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#a3a3a3', letterSpacing: '0.05em' };
const emptyBox = { margin: 0, fontSize: '0.85rem', color: '#a3a3a3', padding: '0.85rem 1rem', background: '#1c1c1c', borderRadius: '12px', border: '1px dashed #2e2e2e' };
const spin = { animation: 'spin 0.9s linear infinite' };

const WelcomeAutoSend = () => {
  const { visitors, churchSettings, updateChurchSettings } = useApp();
  const { activeChurch } = useChurch();
  const churchId = activeChurch?.id;
  const settings = churchSettings && churchSettings.church_id === churchId ? churchSettings : null;

  const [override, setOverride] = useState(null); // { churchId, value }: o que a pessoa acabou de escolher
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'success' | 'error', text }
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [sentIds, setSentIds] = useState(() => new Set());

  const aliveRef = useRef(true);
  const messageTimerRef = useRef(null);
  const dueIdsRef = useRef([]);

  const enabled = override && override.churchId === churchId
    ? override.value
    : Boolean(settings?.visitor_auto_send_enabled);

  // Próximos envios: visitantes da igreja ativa sem boas-vindas, cadastrados há menos de 3 horas
  const upcoming = (visitors || [])
    .filter(v => {
      if (v.welcome_sent || sentIds.has(v.id)) return false;
      if (churchId && v.church_id && v.church_id !== churchId) return false;
      const created = new Date(v.created_at || v.createdAt).getTime();
      return Number.isFinite(created) && nowTick - created < WINDOW_MS && nowTick - created >= -60000;
    })
    .map(v => ({
      id: v.id,
      name: v.name || 'Visitante',
      hasPhone: Boolean(String(v.phone || '').replace(/\D/g, '')),
      dueAt: new Date(v.created_at || v.createdAt).getTime() + WELCOME_DELAY_MS
    }))
    .sort((a, b) => a.dueAt - b.dueAt);

  // Quem já passou da hora: confere no banco se a mensagem já saiu
  useEffect(() => {
    dueIdsRef.current = upcoming.filter(i => i.hasPhone && i.dueAt <= nowTick).map(i => i.id);
  });

  useEffect(() => {
    aliveRef.current = true;
    const timer = setInterval(async () => {
      setNowTick(Date.now());
      const ids = dueIdsRef.current.slice(0, 100);
      if (ids.length === 0) return;
      const { data, error } = await supabase.from('visitors').select('id').in('id', ids).eq('welcome_sent', true);
      if (!aliveRef.current || error || !data?.length) return;
      setSentIds(prev => {
        const next = new Set(prev);
        data.forEach(row => next.add(row.id));
        return next;
      });
    }, REFRESH_MS);
    return () => {
      aliveRef.current = false;
      clearInterval(timer);
      clearTimeout(messageTimerRef.current);
    };
  }, []);

  const showMessage = (type, text) => {
    clearTimeout(messageTimerRef.current);
    setMessage({ type, text });
    messageTimerRef.current = setTimeout(() => {
      if (aliveRef.current) setMessage(null);
    }, MESSAGE_MS);
  };

  const handleToggle = async () => {
    if (!churchId || saving) return;
    const next = !enabled;
    setOverride({ churchId, value: next });
    setSaving(true);
    const { error } = await saveChurchSettings({
      fields: { visitor_auto_send_enabled: next },
      activeChurch, churchSettings, updateChurchSettings
    });
    if (!aliveRef.current) return;
    setSaving(false);
    if (error) {
      console.error('Erro ao salvar as boas-vindas automáticas:', error);
      setOverride(null);
      showMessage('error', 'Não foi possível salvar. Tente de novo.');
      return;
    }
    showMessage('success', next ? 'Boas-vindas automáticas ligadas.' : 'Boas-vindas automáticas desligadas.');
  };

  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div style={{ width: 40, height: 40, borderRadius: 12, background: '#262626', color: '#ffffff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <Clock size={20} />
        </div>
        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#ffffff' }}>Boas-vindas automáticas</h3>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', padding: '1rem 1.1rem', background: '#1c1c1c', borderRadius: '14px', border: '1px solid #2e2e2e' }}>
        <div style={{ minWidth: 0 }}>
          <span style={{ fontWeight: 700, display: 'block', color: '#ffffff' }}>Envio automático</span>
          <span
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.4rem', padding: '0.2rem 0.65rem',
              borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700, lineHeight: 1.35,
              background: enabled ? 'rgba(34,197,94,0.12)' : '#262626', color: enabled ? '#86efac' : '#a3a3a3'
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: enabled ? '#22c55e' : '#737373', flexShrink: 0 }} />
            {enabled ? 'Ligado — enviando 1 hora após cada cadastro' : 'Desligado'}
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Ligar ou desligar as boas-vindas automáticas"
          onClick={handleToggle}
          disabled={saving || !churchId}
          style={{
            width: 56, height: 28, borderRadius: 14, background: enabled ? '#22c55e' : '#262626', border: enabled ? 'none' : '1px solid #2e2e2e', boxSizing: 'border-box',
            cursor: saving || !churchId ? 'default' : 'pointer', position: 'relative', transition: '0.3s', flexShrink: 0,
            opacity: saving ? 0.7 : 1
          }}
        >
          <span style={{ width: 22, height: 22, borderRadius: '50%', background: enabled ? '#ffffff' : '#a3a3a3', position: 'absolute', top: enabled ? 3 : 2, left: enabled ? 31 : 2, transition: '0.3s', boxShadow: '0 2px 4px rgba(0,0,0,0.3)' }} />
        </button>
      </div>

      {message && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.83rem', fontWeight: 600,
            color: message.type === 'error' ? '#fca5a5' : '#86efac'
          }}
        >
          {message.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          {message.text}
        </div>
      )}

      <p style={{ margin: 0, fontSize: '0.88rem', color: '#d4d4d4', lineHeight: 1.55 }}>
        Cada visitante recebe a mensagem de boas-vindas com o vídeo 1 hora depois do cadastro. Ex.: cadastrado às 12:01, recebe às 13:01.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <p style={label}>Próximos envios</p>
        {!enabled ? (
          <p style={emptyBox}>O envio automático está desligado: ninguém recebe as boas-vindas sozinho.</p>
        ) : upcoming.length === 0 ? (
          <p style={emptyBox}>Nenhum envio pendente agora.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', border: '1px solid #2e2e2e', borderRadius: '12px', overflow: 'hidden' }}>
            {upcoming.map((item, idx) => (
              <div
                key={item.id}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', padding: '0.7rem 1rem', borderTop: idx === 0 ? 'none' : '1px solid #262626', background: '#1c1c1c' }}
              >
                <span style={{ fontWeight: 600, fontSize: '0.88rem', color: '#ffffff', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.name}>
                  {item.name}
                </span>
                {!item.hasPhone ? (
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fca5a5', flexShrink: 0 }}>sem telefone</span>
                ) : item.dueAt <= nowTick ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.8rem', fontWeight: 700, color: '#fcd34d', flexShrink: 0 }}>
                    <Loader2 size={13} style={spin} />
                    enviando…
                  </span>
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.85rem', fontWeight: 700, color: '#ffffff', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                    <Hourglass size={13} />
                    {formatManausTime(item.dueAt)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default WelcomeAutoSend;
