import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, LogOut, MessageCircle, QrCode, RefreshCw } from 'lucide-react';
import { callWhatsApp } from '../utils/whatsapp';

/**
 * Cartão do WhatsApp da igreja: mostra qual WhatsApp está conectado (foto, nome, número e situação)
 * e permite conectar por QR Code ou desconectar.
 *
 * Tudo passa pela função 'whatsapp' do servidor (callWhatsApp): a chave da Evolution nunca vem
 * para o navegador e este cartão não cria nem apaga instâncias.
 *
 * Props:
 *   instance        nome da instância da igreja (church_settings.evolution_instance)
 *   churchName      opcional: nome da igreja, aparece embaixo do título
 *   onStatusChange  opcional: avisa a página quando a situação muda
 *                   ('open' | 'close' | 'connecting' | 'missing')
 */

const INFO_EVERY_MS = 20000; // consulta o cartão a cada 20 s
const STATE_EVERY_MS = 3000; // com o QR na tela, confere a conexão a cada 3 s
const QR_EVERY_MS = 40000; // o QR vence: pede um novo a cada 40 s
const NOTICE_MS = 8000;
const QR_RETRY_MS = 4000; // a Evolution às vezes responde sem a imagem: tenta de novo logo
const QR_MAX_RETRIES = 5;

const GENERIC_ERROR = 'Não foi possível falar com o servidor do WhatsApp agora. Tente de novo em instantes.';
const SESSION_ERROR = 'Sua sessão terminou. Entre no sistema de novo.';
const NOT_FOUND_TEXT = 'A conexão do WhatsApp desta igreja não foi encontrada no servidor. Fale com o suporte técnico.';

// Cores para fundo escuro (padrão do site da igreja)
const STATUS_LOOK = {
  open: { label: 'Conectado', color: '#86efac', bg: 'rgba(34,197,94,0.12)', dot: '#22c55e' },
  close: { label: 'Desconectado', color: '#fca5a5', bg: 'rgba(239,68,68,0.12)', dot: '#ef4444' },
  connecting: { label: 'Conectando…', color: '#fcd34d', bg: 'rgba(245,158,11,0.12)', dot: '#f59e0b' },
  unknown: { label: 'Verificando…', color: '#a3a3a3', bg: '#262626', dot: '#737373' }
};

// Caixas de aviso para fundo escuro: [fundo, borda, texto]
const TONE = {
  success: ['rgba(34,197,94,0.12)', 'rgba(34,197,94,0.35)', '#86efac'],
  error: ['rgba(239,68,68,0.12)', 'rgba(239,68,68,0.35)', '#fca5a5'],
  warning: ['rgba(245,158,11,0.12)', 'rgba(245,158,11,0.35)', '#fcd34d'],
  info: ['#1c1c1c', '#2e2e2e', '#d4d4d4']
};

const normalizeStatus = (value) => (value === 'open' || value === 'connecting' ? value : 'close');

// '559284045474@s.whatsapp.net' -> '+55 (92) 98404-5474'
const formatPhone = (jid) => {
  const digits = String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    const ddd = digits.slice(2, 4);
    let local = digits.slice(4);
    // O WhatsApp guarda muitos celulares sem o 9 da frente: mostra o número como a gente conhece
    if (local.length === 8 && /^[6-9]/.test(local)) local = `9${local}`;
    return local.length === 9
      ? `+55 (${ddd}) ${local.slice(0, 5)}-${local.slice(5)}`
      : `+55 (${ddd}) ${local.slice(0, 4)}-${local.slice(4)}`;
  }
  return `+${digits}`;
};

const getInitials = (name) => {
  const words = String(name || '').trim().split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w[0] || ''));
  if (words.length === 0) return '';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return `${first}${last}`.toUpperCase();
};

// Mensagem simples para cada tipo de erro
const friendlyError = (result, fallback = GENERIC_ERROR) => {
  if (!result) return fallback;
  if (result.error) {
    // Erro da própria função do servidor
    if (result.status === 401) return SESSION_ERROR;
    if ((result.status === 400 || result.status === 403) && typeof result.data?.error === 'string') {
      return result.data.error;
    }
    return fallback;
  }
  // Erro devolvido pelo servidor do WhatsApp (Evolution)
  if (result.status === 401 || result.status === 403) {
    return 'O servidor do WhatsApp recusou o acesso. Fale com o suporte técnico.';
  }
  return fallback;
};

const readState = (data) => data?.instance?.state || data?.state || null;

const spin = { animation: 'spin 0.9s linear infinite' };

// Foto do perfil; sem foto (ou se a imagem falhar): círculo verde (cor do WhatsApp) com as iniciais ou o ícone
const Avatar = ({ picUrl, initials, size, dotColor, alt, onError }) => {
  const box = {
    width: `${size}px`, height: `${size}px`, borderRadius: '50%', objectFit: 'cover', display: 'flex',
    alignItems: 'center', justifyContent: 'center', background: '#25D366', color: 'white',
    fontWeight: 800, fontSize: `${Math.round(size * 0.32)}px`
  };
  const dot = Math.max(10, Math.round(size * 0.25));
  return (
    <div style={{ position: 'relative', width: `${size}px`, height: `${size}px`, flexShrink: 0 }}>
      {picUrl ? (
        <img src={picUrl} alt={alt} referrerPolicy="no-referrer" onError={onError} style={{ ...box, display: 'block', background: '#262626' }} />
      ) : (
        <div style={box} aria-hidden="true">
          {initials || <MessageCircle size={Math.round(size * 0.46)} />}
        </div>
      )}
      {dotColor && (
        <span style={{ position: 'absolute', right: 0, bottom: 0, width: `${dot}px`, height: `${dot}px`, borderRadius: '50%', background: dotColor, border: '2px solid #1c1c1c', boxSizing: 'border-box' }} />
      )}
    </div>
  );
};

const styles = {
  card: {
    background: '#141414', border: '1px solid #2e2e2e', borderRadius: '16px',
    padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem',
    boxShadow: 'none', width: '100%', minWidth: 0, boxSizing: 'border-box',
    color: '#ffffff', fontFamily: 'inherit', textAlign: 'left'
  },
  header: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' },
  title: { margin: 0, fontSize: '1rem', fontWeight: 700, color: '#ffffff' },
  subtitle: { margin: '0.15rem 0 0', fontSize: '0.8rem', color: '#a3a3a3' },
  smallButton: {
    display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem',
    borderRadius: '10px', border: '1px solid #2e2e2e', background: '#1c1c1c',
    color: '#ffffff', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
    fontFamily: 'inherit', flexShrink: 0
  },
  profile: {
    display: 'flex', alignItems: 'center', gap: '0.9rem', padding: '0.9rem',
    background: '#1c1c1c', border: '1px solid #2e2e2e', borderRadius: '14px', minWidth: 0
  },
  profileText: { display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0, flex: 1 },
  profileName: {
    fontSize: '1.02rem', fontWeight: 700, color: '#ffffff',
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
  },
  phone: { fontSize: '0.9rem', fontWeight: 600, color: '#d4d4d4', fontVariantNumeric: 'tabular-nums' },
  badge: {
    display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.2rem 0.6rem',
    borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700, width: 'fit-content', marginTop: '0.15rem'
  },
  // Botão principal do site: branco com texto preto (o hover #e5e5e5 vem da classe ts-btn-primary)
  primaryButton: {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', width: '100%',
    padding: '0.75rem 1rem', borderRadius: '12px', border: 'none', color: '#000000',
    fontSize: '0.9rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'none'
  },
  outlineButton: {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', flex: '1 1 140px',
    padding: '0.65rem 1rem', borderRadius: '12px', border: '1px solid #2e2e2e',
    background: '#262626', color: '#ffffff', fontSize: '0.85rem', fontWeight: 600,
    cursor: 'pointer', fontFamily: 'inherit'
  },
  dangerOutline: {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', width: '100%',
    padding: '0.7rem 1rem', borderRadius: '12px', border: '1px solid rgba(239,68,68,0.35)', background: 'rgba(239,68,68,0.12)',
    color: '#fca5a5', fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit'
  },
  box: ([bg, border, color]) => ({
    display: 'flex', alignItems: 'flex-start', gap: '0.6rem', padding: '0.8rem 0.9rem',
    borderRadius: '14px', background: bg, border: `1px solid ${border}`, color,
    fontSize: '0.85rem', lineHeight: 1.45
  }),
  qrPanel: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.85rem', padding: '1rem',
    background: '#1c1c1c', border: '1px solid #2e2e2e', borderRadius: '14px', textAlign: 'center'
  },
  // O QR fica sempre sobre um quadrado BRANCO com margem, senão o celular não lê
  qrFrame: {
    width: 'min(240px, 100%)', aspectRatio: '1 / 1', background: '#ffffff', borderRadius: '12px', padding: '0.85rem',
    boxSizing: 'border-box', boxShadow: 'none', display: 'flex',
    alignItems: 'center', justifyContent: 'center'
  }
};

const WhatsAppConnectionCard = ({ instance, churchName, onStatusChange }) => {
  const [info, setInfo] = useState(null); // { name, connectionStatus, ownerJid, profileName, profilePicUrl }
  const [found, setFound] = useState(null); // null = ainda não sabe; true/false = achou ou não a conexão
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null); // { type: 'success' | 'info', text }
  const [failedPic, setFailedPic] = useState(null);

  const [qrOpen, setQrOpen] = useState(false);
  const [qrImage, setQrImage] = useState(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState('');
  const [qrCycle, setQrCycle] = useState(0);

  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const aliveRef = useRef(true);
  const infoReqRef = useRef(0);
  const qrReqRef = useRef(0);
  const qrOpenRef = useRef(false);
  const noticeTimerRef = useRef(null);
  const qrRetryTimerRef = useRef(null);
  const qrRetriesRef = useRef(0);
  const onStatusChangeRef = useRef(onStatusChange);

  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  });

  // Para tudo ao sair da tela
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      qrOpenRef.current = false;
      clearTimeout(noticeTimerRef.current);
      clearTimeout(qrRetryTimerRef.current);
    };
  }, []);

  const showNotice = useCallback((type, text) => {
    clearTimeout(noticeTimerRef.current);
    setNotice({ type, text });
    noticeTimerRef.current = setTimeout(() => {
      if (aliveRef.current) setNotice(null);
    }, NOTICE_MS);
  }, []);

  // Busca foto, nome, número e situação do WhatsApp da igreja
  const loadInfo = useCallback(async (manual = false) => {
    if (!instance) return;
    const reqId = ++infoReqRef.current;
    if (manual) setChecking(true);
    try {
      const result = await callWhatsApp('fetch_instances', { instance });
      if (!aliveRef.current || reqId !== infoReqRef.current) return;

      if (result.ok && Array.isArray(result.data)) {
        const item = result.data.find(i => i && i.name === instance) || null;
        setError('');
        if (item) {
          setInfo(item);
          setFound(true);
          onStatusChangeRef.current?.(normalizeStatus(item.connectionStatus));
        } else {
          setInfo(null);
          setFound(false);
          onStatusChangeRef.current?.('missing');
        }
        return;
      }
      // Erro: mantém o que já estava na tela e só mostra o aviso
      setError(friendlyError(result));
    } finally {
      if (manual && aliveRef.current) setChecking(false);
    }
  }, [instance]);

  // Ao abrir, a cada 20 s e quando a aba volta a ficar visível
  useEffect(() => {
    if (!instance) return undefined;
    loadInfo();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') loadInfo();
    }, INFO_EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadInfo();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [instance, loadInfo]);

  const closeQr = useCallback(() => {
    qrOpenRef.current = false;
    qrReqRef.current += 1; // ignora respostas de QR que ainda estejam a caminho
    clearTimeout(qrRetryTimerRef.current);
    qrRetriesRef.current = 0;
    setQrOpen(false);
    setQrImage(null);
    setQrError('');
    setQrLoading(false);
  }, []);

  const finishConnected = useCallback(() => {
    closeQr();
    showNotice('success', 'WhatsApp conectado!');
    loadInfo();
  }, [closeQr, showNotice, loadInfo]);

  // Pede um QR Code novo ao servidor
  const requestQr = useCallback(async () => {
    if (!instance || !qrOpenRef.current) return;
    const reqId = ++qrReqRef.current;
    clearTimeout(qrRetryTimerRef.current);
    setQrLoading(true);
    const result = await callWhatsApp('connect', { instance });
    if (!aliveRef.current || !qrOpenRef.current || reqId !== qrReqRef.current) return;
    setQrLoading(false);

    if (result.ok) {
      const data = result.data || {};
      if (readState(data) === 'open') {
        finishConnected();
        return;
      }
      if (typeof data.base64 === 'string' && data.base64) {
        qrRetriesRef.current = 0;
        setQrError('');
        setQrImage(data.base64.startsWith('data:image') ? data.base64 : `data:image/png;base64,${data.base64}`);
        return;
      }
      // Veio sem a imagem: tenta de novo daqui a pouco (algumas vezes)
      if (qrRetriesRef.current < QR_MAX_RETRIES) {
        qrRetriesRef.current += 1;
        setQrLoading(true);
        qrRetryTimerRef.current = setTimeout(() => {
          if (aliveRef.current && qrOpenRef.current) setQrCycle(c => c + 1);
        }, QR_RETRY_MS);
        return;
      }
      setQrError('O servidor ainda não mandou o código. Clique em "Gerar novo código".');
      return;
    }
    if (!result.error && result.status === 404) {
      setQrError(NOT_FOUND_TEXT);
      return;
    }
    setQrError(friendlyError(result));
  }, [instance, finishConnected]);

  // Com o QR aberto: pede o código agora e de novo a cada 40 s
  useEffect(() => {
    if (!qrOpen || !instance) return undefined;
    requestQr();
    const timer = setInterval(() => requestQr(), QR_EVERY_MS);
    return () => clearInterval(timer);
  }, [qrOpen, qrCycle, instance, requestQr]);

  // Com o QR aberto: confere a cada 3 s se o celular já conectou
  useEffect(() => {
    if (!qrOpen || !instance) return undefined;
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await callWhatsApp('connection_state', { instance });
        if (!aliveRef.current || !qrOpenRef.current) return;
        if (result.ok && readState(result.data) === 'open') {
          finishConnected();
        } else if (result.error && result.status === 401) {
          setQrError(SESSION_ERROR);
        }
      } finally {
        busy = false;
      }
    }, STATE_EVERY_MS);
    return () => clearInterval(timer);
  }, [qrOpen, instance, finishConnected]);

  const openQr = () => {
    qrOpenRef.current = true;
    clearTimeout(noticeTimerRef.current);
    setNotice(null);
    setConfirmingLogout(false);
    setQrImage(null);
    setQrError('');
    setQrOpen(true);
  };

  const cancelQr = () => {
    closeQr();
    loadInfo();
  };

  const newQr = () => {
    qrRetriesRef.current = 0;
    setQrImage(null);
    setQrError('');
    setQrCycle(c => c + 1);
  };

  const doLogout = async () => {
    if (!instance) return;
    setLoggingOut(true);
    const result = await callWhatsApp('logout', { instance });
    if (!aliveRef.current) return;
    setLoggingOut(false);
    setConfirmingLogout(false);
    if (result.ok) {
      setError('');
      showNotice('info', 'WhatsApp desconectado. As mensagens automáticas ficam paradas até conectar de novo.');
    } else {
      setError(friendlyError(result, 'Não foi possível desconectar agora. Tente de novo em instantes.'));
    }
    loadInfo();
  };

  // ── O que mostrar ───────────────────────────────────────────
  const status = found && info ? normalizeStatus(info.connectionStatus) : 'unknown';
  const look = STATUS_LOOK[status];
  const phone = info?.ownerJid ? formatPhone(info.ownerJid) : '';
  const displayName = info?.profileName || churchName || 'WhatsApp da igreja';
  const initials = getInitials(info?.profileName || '');
  const picUrl = info?.profilePicUrl && info.profilePicUrl !== failedPic ? info.profilePicUrl : null;
  const firstLoad = found === null && !error;

  return (
    <div style={styles.card}>
      {/* Título + Atualizar */}
      <div style={styles.header}>
        <div style={{ minWidth: 0 }}>
          <h3 style={styles.title}>WhatsApp da igreja</h3>
          {churchName && <p style={styles.subtitle}>{churchName}</p>}
        </div>
        <button
          type="button"
          onClick={() => loadInfo(true)}
          disabled={checking || !instance}
          style={{ ...styles.smallButton, opacity: checking || !instance ? 0.6 : 1, cursor: checking || !instance ? 'default' : 'pointer' }}
        >
          <RefreshCw size={14} style={checking ? spin : undefined} />
          Atualizar
        </button>
      </div>

      {/* Primeira consulta */}
      {firstLoad && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#a3a3a3', fontSize: '0.85rem', padding: '0.5rem 0' }}>
          <Loader2 size={18} style={{ ...spin, color: '#ffffff' }} />
          Verificando a conexão do WhatsApp…
        </div>
      )}

      {/* Conexão não existe no servidor */}
      {found === false && (
        <div style={styles.box(TONE.warning)}>
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
          <div>
            <div style={{ fontWeight: 600 }}>{NOT_FOUND_TEXT}</div>
            <div style={{ fontSize: '0.75rem', marginTop: '0.3rem', opacity: 0.85, wordBreak: 'break-all' }}>Nome da conexão: {instance}</div>
          </div>
        </div>
      )}

      {/* Cartão do WhatsApp */}
      {found && info && (
        <div style={styles.profile}>
          <Avatar
            picUrl={picUrl}
            initials={initials}
            size={56}
            dotColor={look.dot}
            alt={`Foto do WhatsApp ${displayName}`}
            onError={() => setFailedPic(picUrl)}
          />
          <div style={styles.profileText}>
            <span style={styles.profileName} title={displayName}>{displayName}</span>
            <span style={styles.phone}>{phone || 'Nenhum número conectado'}</span>
            <span style={{ ...styles.badge, background: look.bg, color: look.color }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: look.dot }} />
              {look.label}
            </span>
          </div>
        </div>
      )}

      {/* Avisos */}
      {notice && (
        <div
          role="status"
          style={styles.box(notice.type === 'success' ? TONE.success : TONE.info)}
        >
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
          <span style={{ fontWeight: 600 }}>{notice.text}</span>
        </div>
      )}

      {error && (
        <div role="alert" style={styles.box(TONE.error)}>
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
          <span>{error}</span>
        </div>
      )}

      {/* Desconectado / conectando: conectar com QR Code */}
      {found && info && status !== 'open' && !qrOpen && (
        <>
          {status === 'connecting' && (
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#fcd34d', lineHeight: 1.45 }}>
              O WhatsApp está tentando se conectar. Se não mudar para &quot;Conectado&quot; em alguns segundos, conecte com o QR Code.
            </p>
          )}
          <button type="button" onClick={openQr} className="ts-btn-primary" style={styles.primaryButton}>
            <QrCode size={18} />
            Conectar com QR Code
          </button>
        </>
      )}

      {/* QR Code na tela */}
      {qrOpen && (
        <div style={styles.qrPanel}>
          <div style={styles.qrFrame}>
            {qrImage ? (
              <img src={qrImage} alt="QR Code para conectar o WhatsApp" style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain', imageRendering: 'pixelated' }} />
            ) : qrLoading ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem', color: '#525252', fontSize: '0.8rem' }}>
                <Loader2 size={30} style={{ ...spin, color: '#0a0a0a' }} />
                Gerando o código…
              </div>
            ) : (
              <QrCode size={48} color="#d4d4d4" />
            )}
          </div>

          {qrError ? (
            <div role="alert" style={{ ...styles.box(TONE.error), width: '100%', boxSizing: 'border-box', textAlign: 'left' }}>
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>{qrError}</span>
            </div>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#ffffff', lineHeight: 1.5, fontWeight: 500 }}>
                No celular, abra o WhatsApp &gt; Aparelhos conectados &gt; Conectar um aparelho e aponte a câmera para o código.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', fontWeight: 700, color: '#d4d4d4' }}>
                <Loader2 size={14} style={spin} />
                Aguardando a leitura do código…
              </div>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#a3a3a3' }}>
                O código é trocado sozinho a cada 40 segundos.
              </p>
            </>
          )}

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', width: '100%' }}>
            <button
              type="button"
              onClick={newQr}
              disabled={qrLoading}
              style={{ ...styles.outlineButton, opacity: qrLoading ? 0.6 : 1, cursor: qrLoading ? 'default' : 'pointer' }}
            >
              <RefreshCw size={16} style={qrLoading ? spin : undefined} />
              Gerar novo código
            </button>
            <button type="button" onClick={cancelQr} style={styles.outlineButton}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Conectado: desconectar (com confirmação) */}
      {found && info && status === 'open' && !qrOpen && (
        confirmingLogout ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', padding: '1rem', borderRadius: '14px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.35)' }}>
            <p style={{ margin: 0, fontSize: '0.88rem', color: '#fca5a5', lineHeight: 1.5, fontWeight: 500 }}>
              Isso desconecta o WhatsApp da igreja do sistema. As mensagens automáticas param até conectar de novo. Deseja continuar?
            </p>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setConfirmingLogout(false)}
                disabled={loggingOut}
                style={{ ...styles.outlineButton, opacity: loggingOut ? 0.6 : 1 }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={doLogout}
                disabled={loggingOut}
                style={{ ...styles.outlineButton, background: '#dc2626', borderColor: '#dc2626', color: 'white', fontWeight: 700, opacity: loggingOut ? 0.75 : 1, cursor: loggingOut ? 'default' : 'pointer' }}
              >
                {loggingOut ? <Loader2 size={16} style={spin} /> : <LogOut size={16} />}
                {loggingOut ? 'Desconectando…' : 'Sim, desconectar'}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmingLogout(true)} style={styles.dangerOutline}>
            <LogOut size={16} />
            Desconectar
          </button>
        )
      )}
    </div>
  );
};

// A chave por instância zera o cartão quando a igreja muda
const WhatsAppConnection = (props) => <WhatsAppConnectionCard key={props.instance || 'sem-instancia'} {...props} />;

export default WhatsAppConnection;
