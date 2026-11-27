import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { Mail, MailCheck, ArrowLeft, RotateCw } from 'lucide-react';
import logoImg from '../assets/logo.png';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

const emptyDigits = () => Array(CODE_LENGTH).fill('');

// Horário atual em milissegundos (usado só nas ações, nunca durante o desenho da tela)
const currentTime = () => Date.now();

// "For security purposes, you can only request this after 37 seconds." -> 37
const waitSecondsFrom = (message) => {
  const match = /after\s+(\d+)\s+second/i.exec(message || '');
  return match ? parseInt(match[1], 10) : null;
};

// Traduz os erros do Supabase para mensagens simples em português.
// step: 'email' (pedindo o código) ou 'code' (conferindo o código)
const translateError = (error, step) => {
  const msg = error?.message || '';
  const code = error?.code || '';
  const status = error?.status;

  // Sem internet
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false)
    || (error?.name === 'AuthRetryableFetchError' && !status)
    || /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(msg);
  if (offline) {
    return { kind: 'offline', message: 'Sem conexão com a internet. Confira sua internet e tente de novo.' };
  }

  // Muitos pedidos seguidos
  const wait = waitSecondsFrom(msg);
  if (wait) return { kind: 'wait', wait, message: '' };
  if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || /rate limit/i.test(msg)) {
    return {
      kind: 'limit',
      message: step === 'code'
        ? 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'
        : 'Muitos pedidos de código seguidos. Espere alguns minutos e tente de novo.',
    };
  }

  // O serviço de e-mail ainda não pode enviar para este endereço
  if (code === 'email_address_not_authorized' || /not authorized/i.test(msg)) {
    return { kind: 'not-authorized', message: 'Ainda não conseguimos enviar o código para este e-mail. Fale com o administrador.' };
  }

  // E-mail cadastrado, mas a pessoa ainda não ativou o acesso (não abriu o convite).
  // Com shouldCreateUser: false, o Supabase só responde "Signups not allowed for this
  // instance" quando o e-mail existe mas ainda não foi confirmado.
  if (step === 'email' && (code === 'signup_disabled' || /not allowed for this instance/i.test(msg))) {
    return {
      kind: 'not-activated',
      message: 'Seu acesso ainda não foi ativado. Abra o e-mail de convite do sistema e clique no link uma vez. Depois volte aqui e peça o código. Se não achar o convite, fale com o administrador.',
    };
  }

  // E-mail sem acesso ao sistema (não cadastrado ou bloqueado)
  if (['otp_disabled', 'signup_disabled', 'user_not_found', 'user_banned'].includes(code)
    || /signups? not allowed|user not found|not allowed for otp/i.test(msg)) {
    return { kind: 'no-access', message: 'Este e-mail não tem acesso ao sistema. Fale com o administrador.' };
  }

  if (step === 'email' && (code === 'email_address_invalid' || code === 'validation_failed' || /invalid.*email|email.*invalid/i.test(msg))) {
    return { kind: 'invalid-email', message: 'Confira o e-mail digitado. Parece que tem algo errado nele.' };
  }

  // Código errado ou vencido
  if (step === 'code' && (code === 'otp_expired' || status === 401 || status === 403 || /expired|invalid/i.test(msg))) {
    return { kind: 'invalid-code', message: 'Código incorreto ou vencido. Confira os números ou peça um novo código.' };
  }

  if ((status && status >= 500) || error?.name === 'AuthRetryableFetchError') {
    return { kind: 'server', message: 'O sistema de login está instável agora. Tente de novo em instantes.' };
  }

  return {
    kind: 'other',
    message: step === 'code'
      ? 'Não foi possível confirmar o código agora. Tente de novo em instantes.'
      : 'Não foi possível enviar o código agora. Tente de novo em instantes.',
  };
};

// O quadradinho já tinha um número e o teclado do celular colocou o código
// inteiro antes ou depois dele (ex.: tinha "5" e entrou "123456" -> "5123456").
// Tira o número antigo para ficar só o que acabou de entrar.
// caret: posição do cursor, que fica logo depois do texto que entrou.
const removeOldDigit = (typed, old, caret) => {
  const atStart = typed[0] === old;
  const atEnd = typed[typed.length - 1] === old;
  if (atStart && atEnd) return caret === typed.length - 1 ? typed.slice(0, -1) : typed.slice(1);
  if (atStart) return typed.slice(1);
  if (atEnd) return typed.slice(0, -1);
  return typed;
};

const Login = () => {
  const { requestCode, verifyCode } = useAuth();
  const [step, setStep] = useState('email'); // 'email' | 'code'
  // Link do convite: /login?convite=1&email=pessoa@exemplo.com (o e-mail já vem preenchido)
  const [inviteParams] = useState(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const e = (q.get('email') || '').trim().toLowerCase();
      return { email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '', invite: q.get('convite') === '1' };
    } catch {
      return { email: '', invite: false };
    }
  });
  const [email, setEmail] = useState(inviteParams.email);
  const [digits, setDigits] = useState(emptyDigits);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // Contagem regressiva: horário em que pode pedir outro código
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  // true quando o Supabase pediu para esperar alguns segundos (mostra a contagem na mensagem)
  const [rateLimited, setRateLimited] = useState(false);
  const [canSkipToCode, setCanSkipToCode] = useState(false);

  const emailInputRef = useRef(null);
  const inputsRef = useRef([]);
  const busyRef = useRef(false);

  const secondsLeft = Math.max(0, Math.ceil((resendAt - now) / 1000));

  // Relógio da contagem regressiva (usa o horário real, então continua certo
  // mesmo se a pessoa sair para abrir o e-mail e voltar)
  useEffect(() => {
    if (resendAt <= currentTime()) return undefined;
    const id = setInterval(() => {
      const t = currentTime();
      setNow(t);
      if (t >= resendAt) clearInterval(id);
    }, 500);
    return () => clearInterval(id);
  }, [resendAt]);

  // Coloca o cursor no lugar certo ao trocar de etapa
  useEffect(() => {
    if (step === 'code') inputsRef.current[0]?.focus();
    else emailInputRef.current?.focus();
  }, [step]);

  const startCooldown = (seconds) => {
    const t = currentTime();
    setNow(t);
    setResendAt(t + seconds * 1000);
  };

  const focusBox = (index) => {
    const i = Math.max(0, Math.min(index, CODE_LENGTH - 1));
    inputsRef.current[i]?.focus();
  };

  const showError = (result) => {
    if (result.kind === 'wait') {
      startCooldown(result.wait);
      setRateLimited(true);
      setError('');
    } else {
      setRateLimited(false);
      setError(result.message);
    }
  };

  // ── Etapa 1: pedir o código ──────────────────────────────
  const handleSendCode = async (e) => {
    e.preventDefault();
    if (busyRef.current) return;
    const clean = email.trim().toLowerCase();
    if (!clean) return;

    busyRef.current = true;
    setError('');
    setNotice('');
    setRateLimited(false);
    setCanSkipToCode(false);
    setLoading(true);

    const { error } = await requestCode(clean);

    busyRef.current = false;
    setLoading(false);

    if (error) {
      const result = translateError(error, 'email');
      showError(result);
      // Se o Supabase pediu para esperar, é porque um código já foi enviado há pouco
      if (result.kind === 'wait') setCanSkipToCode(true);
      return;
    }

    setEmail(clean);
    setDigits(emptyDigits());
    startCooldown(RESEND_SECONDS);
    setStep('code');
  };

  const goToCodeStep = () => {
    setEmail(email.trim().toLowerCase());
    setDigits(emptyDigits());
    setError('');
    setRateLimited(false);
    setCanSkipToCode(false);
    setStep('code');
  };

  const handleChangeEmail = () => {
    if (busyRef.current) return;
    setDigits(emptyDigits());
    setError('');
    setNotice('');
    setRateLimited(false);
    setCanSkipToCode(false);
    setStep('email');
  };

  // ── Etapa 2: conferir o código ───────────────────────────
  const handleVerify = async (codeValue) => {
    const code = (codeValue ?? digits.join('')).replace(/\D/g, '');
    if (code.length !== CODE_LENGTH || busyRef.current) return;

    busyRef.current = true;
    setError('');
    setNotice('');
    setRateLimited(false);
    setLoading(true);

    const { error } = await verifyCode(email, code);

    busyRef.current = false;
    if (error) {
      setLoading(false);
      const result = translateError(error, 'code');
      showError(result);
      if (result.kind === 'invalid-code') {
        setDigits(emptyDigits());
        focusBox(0);
      }
      return;
    }
    // Deu certo: a sessão é criada e o sistema leva para o painel sozinho.
  };

  const handleResend = async () => {
    if (busyRef.current || secondsLeft > 0) return;

    busyRef.current = true;
    setError('');
    setNotice('');
    setRateLimited(false);
    setResending(true);

    const { error } = await requestCode(email);

    busyRef.current = false;
    setResending(false);

    if (error) {
      showError(translateError(error, 'email'));
      return;
    }

    setDigits(emptyDigits());
    setNotice('Enviamos um novo código. Use sempre o mais recente.');
    startCooldown(RESEND_SECONDS);
    focusBox(0);
  };

  // ── Quadradinhos do código ───────────────────────────────
  const applyDigits = (next, focusIndex) => {
    setDigits(next);
    if (error) setError('');
    if (notice) setNotice('');
    focusBox(focusIndex);
    // Completou os 6 números: envia sozinho
    if (next.every(d => d !== '')) handleVerify(next.join(''));
  };

  // Coloca vários números a partir de um quadradinho (colar / código vindo do celular)
  const fillFrom = (start, chars) => {
    // Código inteiro: sempre começa do primeiro quadradinho
    if (chars.length >= CODE_LENGTH) {
      applyDigits(chars.slice(0, CODE_LENGTH), CODE_LENGTH - 1);
      return;
    }
    const next = [...digits];
    let i = start;
    for (const ch of chars) {
      if (i >= CODE_LENGTH) break;
      next[i] = ch;
      i += 1;
    }
    applyDigits(next, i);
  };

  const handleDigitChange = (index, e) => {
    if (loading) return;
    const typed = e.target.value;
    const onlyNumbers = typed.replace(/\D/g, '');
    const current = digits[index];

    if (!onlyNumbers) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    if (onlyNumbers === current) {
      // Digitou o mesmo número por cima: só avança. Digitou letra: ignora.
      if (typed.length === 1) focusBox(index + 1);
      return;
    }

    // Digitou um número por cima de outro que já estava no quadradinho
    if (onlyNumbers.length === 2 && current) {
      const newChar = onlyNumbers[0] === current ? onlyNumbers[1] : onlyNumbers[0];
      fillFrom(index, [newChar]);
      return;
    }

    // Já tinha um número e entrou o código inteiro junto (sugestão do teclado,
    // preenchimento automático ou "colar" do celular): descarta o número antigo
    if (current && onlyNumbers.length > CODE_LENGTH) {
      const fresh = removeOldDigit(typed, current, e.target.selectionStart).replace(/\D/g, '');
      fillFrom(index, fresh.split(''));
      return;
    }

    fillFrom(index, onlyNumbers.split(''));
  };

  const handleDigitKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (loading) return;
      e.preventDefault();
      const next = [...digits];
      if (digits[index]) {
        next[index] = '';
        setDigits(next);
      } else if (index > 0) {
        next[index - 1] = '';
        setDigits(next);
        focusBox(index - 1);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusBox(index - 1);
    } else if (e.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      e.preventDefault();
      focusBox(index + 1);
    }
  };

  const handleDigitPaste = (index, e) => {
    e.preventDefault();
    if (loading) return;
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '');
    if (!pasted) return;
    fillFrom(index, pasted.split(''));
  };

  const shownError = rateLimited
    ? (secondsLeft > 0
      ? `Por segurança, espere ${secondsLeft} ${secondsLeft === 1 ? 'segundo' : 'segundos'} para pedir um novo código.`
      : '')
    : error;

  const codeComplete = digits.every(d => d !== '');

  return (
    <div className="login-bg">
      <style>{otpStyles}</style>

      {/* Orbs decorativos */}
      <div className="login-orb login-orb-1" />
      <div className="login-orb login-orb-2" />
      <div className="login-orb login-orb-3" />

      <div className="login-card">
        {/* Logo */}
        <div className="flex items-center justify-center mb-6">
          <img src={logoImg} alt="Rede Chama" className="login-logo-img" style={{ height: '48px', objectFit: 'contain' }} />
        </div>

        <div className="login-divider" />

        {step === 'email' ? (
          <>
            <h2 className="login-heading">{inviteParams.invite ? 'Bem-vindo(a) à equipe!' : 'Bem-vindo de volta'}</h2>
            <p className="login-desc">
              {inviteParams.invite
                ? 'Seu acesso já está liberado. Toque em Entrar e digite o código de 6 números que vamos enviar para o seu e-mail.'
                : 'Digite seu e-mail para receber um código de acesso'}
            </p>

            <form onSubmit={handleSendCode} className="login-form">
              {/* E-mail */}
              <div className="login-field">
                <label className="login-label" htmlFor="login-email">E-mail</label>
                <div className="login-input-wrap">
                  <Mail size={17} className="login-input-icon" />
                  <input
                    ref={emailInputRef}
                    id="login-email"
                    type="email"
                    className="login-input"
                    placeholder="seu@email.com"
                    value={email}
                    onChange={e => {
                      setEmail(e.target.value);
                      if (rateLimited || canSkipToCode) {
                        setRateLimited(false);
                        setCanSkipToCode(false);
                      }
                    }}
                    required
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </div>
              </div>

              {/* Erro */}
              {shownError && (
                <div className="login-error" role="alert">
                  {shownError}
                </div>
              )}

              {canSkipToCode && (
                <button type="button" className="otp-link otp-link-center" onClick={goToCodeStep}>
                  Já recebi um código
                </button>
              )}

              {/* Botão */}
              <button
                id="login-submit"
                type="submit"
                className="login-btn"
                disabled={loading}
              >
                {loading ? <span className="login-spinner" /> : 'Entrar'}
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="otp-icon">
              <MailCheck size={26} />
            </div>
            <h2 className="login-heading otp-center">Confira seu e-mail</h2>
            <p className="login-desc otp-center">
              Digite o código de 6 números que enviamos para{' '}
              <span className="otp-email">{email}</span>
            </p>

            <form
              onSubmit={e => { e.preventDefault(); handleVerify(); }}
              className="login-form"
            >
              <div className={`otp-row${shownError ? ' has-error' : ''}`}>
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={el => { inputsRef.current[i] = el; }}
                    id={i === 0 ? 'login-code' : undefined}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    className={`otp-box${d ? ' filled' : ''}`}
                    value={d}
                    readOnly={loading}
                    onChange={e => handleDigitChange(i, e)}
                    onKeyDown={e => handleDigitKeyDown(i, e)}
                    onPaste={e => handleDigitPaste(i, e)}
                    onFocus={e => e.target.select()}
                    aria-label={`Número ${i + 1} de ${CODE_LENGTH}`}
                  />
                ))}
              </div>

              {notice && !shownError && (
                <div className="otp-notice" role="status">{notice}</div>
              )}

              {shownError && (
                <div className="login-error" role="alert">
                  {shownError}
                </div>
              )}

              <button
                id="login-submit"
                type="submit"
                className="login-btn"
                disabled={loading || !codeComplete}
              >
                {loading ? <span className="login-spinner" /> : 'Confirmar'}
              </button>

              <div className="otp-links">
                <button type="button" className="otp-link" onClick={handleChangeEmail} disabled={loading}>
                  <ArrowLeft size={15} /> Trocar e-mail
                </button>
                <button
                  type="button"
                  className="otp-link"
                  onClick={handleResend}
                  disabled={loading || resending || secondsLeft > 0}
                >
                  <RotateCw size={15} className={resending ? 'otp-spin' : undefined} />
                  {resending
                    ? 'Enviando...'
                    : secondsLeft > 0
                      ? `Reenviar código em ${secondsLeft}s`
                      : 'Reenviar código'}
                </button>
              </div>
            </form>

            <p className="otp-hint">Não chegou? Olhe também a caixa de spam ou lixo eletrônico.</p>
          </>
        )}

        <p className="login-footer">
          ChamaChurch © {new Date().getFullYear()} · Controle de Voluntários
        </p>
      </div>
    </div>
  );
};

// Estilos dos quadradinhos do código (mesmo visual do card de login)
const otpStyles = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&display=swap');
.otp-center { text-align: center; }
.otp-icon {
  width: 52px; height: 52px;
  margin: 0 auto 1rem;
  border-radius: 14px;
  background: var(--primary-light);
  color: var(--primary-dark);
  display: flex; align-items: center; justify-content: center;
}
.otp-email {
  color: var(--text-dark);
  font-weight: 600;
  word-break: break-all;
}
.otp-row {
  display: flex;
  justify-content: center;
  gap: 8px;
}
.otp-box {
  flex: 1 1 0;
  min-width: 0;
  max-width: 52px;
  height: 58px;
  padding: 0;
  text-align: center;
  font-family: 'Inter', sans-serif;
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-dark);
  background: var(--bg-color);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  outline: none;
  caret-color: var(--primary);
  transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;
}
.otp-box.filled { background: #fff; border-color: #93c5fd; }
.otp-box:focus {
  background: #fff;
  border-color: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-light);
}
.otp-row.has-error .otp-box { border-color: #fca5a5; }
.otp-notice {
  background: #f0fdf4;
  border: 1px solid #86efac;
  color: #15803d;
  font-size: 0.83rem;
  padding: 0.75rem 1rem;
  border-radius: 10px;
  text-align: center;
}
.otp-links {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
}
.otp-link {
  background: none;
  border: none;
  padding: 0.25rem 0;
  color: var(--primary-dark);
  font-family: 'Inter', sans-serif;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}
.otp-link:hover:not(:disabled) { text-decoration: underline; }
.otp-link:disabled { color: var(--text-muted); font-weight: 500; cursor: default; }
.otp-link-center { align-self: center; }
.otp-spin { animation: spin 0.8s linear infinite; }
.otp-hint {
  margin-top: 1rem;
  text-align: center;
  font-size: 0.78rem;
  color: var(--text-muted);
}
/* ─── Identidade visual do site da igreja (só nesta tela) ─────────────── */
.login-bg {
  background: #0a0a0a;
  color: #fff;
  color-scheme: dark;
  font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
}
.login-bg .login-orb { display: none; }
.login-bg .login-card {
  background: #141414;
  border: 1px solid #2e2e2e;
  border-radius: 16px;
  box-shadow: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.login-bg .login-logo-img { filter: brightness(0) invert(1); }
.login-bg .login-divider { background: #262626; }
.login-bg .login-heading { color: #fff; font-size: 1.5rem; font-weight: 700; }
.login-bg .login-desc { color: #a3a3a3; font-size: 0.95rem; }
.login-bg .login-label { color: #d4d4d4; font-size: 0.875rem; font-weight: 600; }
.login-bg .login-input-icon { color: #a3a3a3; }
.login-bg .login-input {
  background: #0a0a0a;
  border: 1.5px solid #2e2e2e;
  color: #fff;
  font-family: inherit;
  font-size: 16px;
}
.login-bg .login-input::placeholder { color: #6b6b6b; }
.login-bg .login-input:focus { border-color: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); background: #0a0a0a; }
.login-bg .login-error { background: rgba(239,68,68,0.10); border: 1px solid rgba(239,68,68,0.35); color: #fca5a5; }
.login-bg .login-btn {
  background: #fff;
  color: #000;
  font-family: inherit;
  font-size: 1rem;
  font-weight: 700;
  box-shadow: none;
  transition: background-color 0.2s, opacity 0.2s;
}
.login-bg .login-btn:hover:not(:disabled) { background: #e5e5e5; transform: none; box-shadow: none; }
.login-bg .login-spinner { border-color: rgba(0,0,0,0.2); border-top-color: #000; }
.login-bg .login-footer { color: #737373; }
.login-bg .otp-icon { background: #262626; color: #fff; }
.login-bg .otp-email { color: #fff; }
.login-bg .otp-box {
  font-family: inherit;
  color: #fff;
  background: #0a0a0a;
  border: 1.5px solid #2e2e2e;
  caret-color: #fff;
}
.login-bg .otp-box.filled { background: #141414; border-color: #6a6a6a; }
.login-bg .otp-box:focus { background: #0a0a0a; border-color: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }
.login-bg .otp-row.has-error .otp-box { border-color: #7f2a2a; }
.login-bg .otp-notice { background: rgba(34,197,94,0.10); border: 1px solid rgba(34,197,94,0.35); color: #86efac; }
.login-bg .otp-link { color: #fff; font-family: inherit; text-underline-offset: 3px; }
.login-bg .otp-link:disabled { color: #737373; }
.login-bg .otp-hint { color: #a3a3a3; }

@media (max-width: 480px) {
  .login-bg { padding: 16px; }
  .login-card { padding: 2rem 1.25rem; }
  .login-input { font-size: 16px; }
  .otp-row { gap: 6px; }
  .otp-box { height: 52px; font-size: 1.35rem; }
}
`;

export default Login;
