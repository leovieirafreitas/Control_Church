import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Star, Send, CheckCircle2, Loader2, MessageSquare, Heart, Sparkles, Frown, Meh, Smile, Mail, MailCheck, RotateCw } from 'lucide-react';
import logoImg from '../assets/chama-logo-branco.png';

// ── Entrada do visitante (e-mail + código) ─────────────────
// A sessão fica guardada neste navegador para a pessoa não precisar entrar de novo.
const SESSION_KEY = 'chama-visitante';
const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

// As 7 notas que o banco recebe (pergunta desligada vai como 0)
const RATING_FIELDS = [
  'reception_rating',
  'worship_rating',
  'facilities_rating',
  'program_rating',
  'kids_ministry_rating',
  'preaching_rating',
  'spiritual_atmosphere_rating',
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isUuid = (value) => typeof value === 'string' && UUID_RE.test(value);
const emptyDigits = () => Array(CODE_LENGTH).fill('');
const emptyForm = () => ({
  reception_rating: 0,
  worship_rating: 0,
  facilities_rating: 0,
  program_rating: 0,
  kids_ministry_rating: 0,
  preaching_rating: 0,
  spiritual_atmosphere_rating: 0,
  comments: ''
});

// Horário atual em milissegundos (usado só nas ações, nunca durante o desenho da tela)
const currentTime = () => Date.now();

// ── Sessão guardada no navegador ({ token, email }) ────────
const readSession = () => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) || 'null');
    if (saved && typeof saved.token === 'string' && saved.token) {
      return { token: saved.token, email: typeof saved.email === 'string' ? saved.email : '' };
    }
  } catch {
    // Navegador sem acesso ao armazenamento (aba anônima, bloqueado...): segue sem sessão
  }
  return null;
};

const saveSession = (session) => {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: session.token, email: session.email }));
  } catch {
    // Sem armazenamento: a sessão vale só enquanto a página estiver aberta
  }
};

const clearSession = () => {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Nada a fazer
  }
};

// ── Chamadas ao banco ──────────────────────────────────────
const isOfflineError = (err, status) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (status === 0) return true;
  const text = `${err?.message || ''} ${err?.details || ''}`;
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(text);
};

// Sempre devolve um objeto { ok, ... }. Erros de rede viram 'sem_conexao';
// outros problemas inesperados viram 'falha'.
const callRpc = async (name, args) => {
  try {
    const { data, error, status } = await supabase.rpc(name, args);
    if (error) {
      console.error(name, error);
      return { ok: false, error: isOfflineError(error, status) ? 'sem_conexao' : 'falha' };
    }
    let result = data;
    if (typeof result === 'string') {
      try { result = JSON.parse(result); } catch { result = null; }
    }
    if (!result || typeof result !== 'object') return { ok: false, error: 'falha' };
    return result;
  } catch (err) {
    console.error(name, err);
    return { ok: false, error: isOfflineError(err) ? 'sem_conexao' : 'falha' };
  }
};

// ── Mensagens ──────────────────────────────────────────────
const MSG_OFFLINE = 'Sem conexão. Verifique a internet e tente de novo.';
const MSG_BLOCKED = 'Muitas tentativas erradas. Espere 15 minutos e tente de novo.';
const MSG_CODE_SENT = 'Enviamos um código para o seu e-mail. Se não chegar em 1 minuto, confira a caixa de spam.';
const MSG_CODE_ALREADY_SENT = 'Já enviamos um código há pouco. Confira o seu e-mail (e o spam).';
const MSG_SESSION_ENDED = 'Sua sessão terminou. Entre de novo com o seu e-mail.';
const MSG_BAD_EMAIL = 'Confira o e-mail: parece que está incompleto.';

const requestCodeMessage = (error) => ({
  email: MSG_BAD_EMAIL,
  muitos_pedidos: 'Muitos pedidos de código. Espere alguns minutos e tente de novo.',
  bloqueado: MSG_BLOCKED,
  envio: 'Não conseguimos enviar o e-mail agora. Tente de novo em instantes.',
  sem_conexao: MSG_OFFLINE,
}[error] || 'Não conseguimos enviar o código agora. Tente de novo em instantes.');

// Não deixa "e-mail" quebrar no meio da linha ("e-" numa linha e "mail" na outra)
const keepEmailWord = (text) => String(text).split(/(e-mail)/).map((part, i) => (
  part === 'e-mail' ? <span key={i} className="nowrap">e-mail</span> : part
));

// O quadradinho já tinha um número e o teclado do celular colocou o código
// inteiro junto (ex.: tinha "5" e entrou "123456" -> "5123456").
// Fica com os 6 últimos números. Só quando o código entrou ANTES do número
// antigo (cursor logo antes do último caractere) fica com os 6 primeiros.
const pickNewCode = (typed, caret) => {
  const numbers = typed.replace(/\D/g, '');
  return caret === typed.length - 1
    ? numbers.slice(0, CODE_LENGTH)
    : numbers.slice(-CODE_LENGTH);
};

const PublicFeedback = () => {
  const { churchId } = useParams();
  const searchParams = new URLSearchParams(window.location.search);
  const visitorId = searchParams.get('visitor_id');

  const [config, setConfig] = useState({
    title: 'Pesquisa CHAMA CHURCH',
    description: 'Olá, seja bem-vindo(a)! Queremos saber a sua opinião sobre sua experiência conosco.',
    questions: [
      { id: 'reception_rating', label: 'Recepção', active: true },
      { id: 'worship_rating', label: 'Louvor e Adoração', active: true },
      { id: 'facilities_rating', label: 'Instalações (Limpeza, Banheiros, etc.)', active: true },
      { id: 'program_rating', label: 'Programação (Duração, Dinâmica, etc.)', active: true },
      { id: 'kids_ministry_rating', label: 'Ministério Infantil (KIDS)', active: true },
      { id: 'preaching_rating', label: 'Mensagem (Pregação)', active: true },
      { id: 'spiritual_atmosphere_rating', label: 'Atmosfera Espiritual', active: true },
    ]
  });
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorModal, setErrorModal] = useState({ show: false, message: '' });
  const [churches, setChurches] = useState([]);
  const [selectedChurchId, setSelectedChurchId] = useState(churchId || '');
  // true quando o banco pediu para escolher a unidade (mostra a lista mesmo com a igreja no link)
  const [needChurch, setNeedChurch] = useState(false);

  // Etapas: 'checking' (conferindo a sessão guardada) | 'email' | 'code' | 'form'
  //         | 'answered' (já tinha respondido) | 'success' (acabou de responder)
  const [stage, setStage] = useState(() => (readSession() ? 'checking' : 'email'));
  const [session, setSession] = useState(readSession);
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState(() => readSession()?.email || '');
  const [digits, setDigits] = useState(emptyDigits);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [authError, setAuthError] = useState('');
  const [notice, setNotice] = useState(null); // { type: 'success' | 'info' | 'warn', text }
  // Contagem regressiva do "Reenviar código": horário em que pode pedir outro
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);

  const emailInputRef = useRef(null);
  const inputsRef = useRef([]);
  const busyRef = useRef(false);

  const secondsLeft = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const visitorParam = isUuid(visitorId) ? visitorId : null;

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      const { data: churchesData } = await supabase.from('churches').select('id, name').eq('is_active', true);
      if (churchesData) setChurches(churchesData);

      let resolvedChurchId = selectedChurchId;

      // Se não for um UUID válido (36 caracteres), tenta resolver como slug
      if (selectedChurchId && selectedChurchId.length !== 36) {
        const urlSlug = selectedChurchId.toLowerCase().trim();
        const matched = churchesData?.find(c => {
          const longSlug = c.name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
          const shortSlug = c.name.toLowerCase().replace('chama church - ', '').replace('chama church ', '').trim().replace(/\s+/g, '-');
          return longSlug === urlSlug || shortSlug === urlSlug;
        });

        if (matched) {
          resolvedChurchId = matched.id;
          setSelectedChurchId(matched.id);
        } else {
          // Se não encontrou pelo slug, evita quebrar a query com um valor inválido para UUID
          resolvedChurchId = null;
        }
      }

      let query = supabase.from('feedback_config').select('*');
      if (resolvedChurchId) {
        query = query.eq('church_id', resolvedChurchId);
      } else {
        query = query.is('church_id', null);
      }

      const { data: configData } = await query.maybeSingle();

      if (configData) {
        setConfig({
          title: configData.title || 'Pesquisa CHAMA CHURCH',
          description: configData.description || 'Olá, seja bem-vindo(a)!',
          questions: (configData.questions || []).filter(q => q.active !== false)
        });
      }
      setLoading(false);
    };
    fetchData();
  }, [selectedChurchId]);

  // Ao abrir a página: confere se a sessão guardada ainda vale
  useEffect(() => {
    const saved = readSession();
    if (!saved) return undefined;
    let cancelled = false;

    const check = async () => {
      const res = await callRpc('pub_visitante_sessao', { p_token: saved.token });
      if (cancelled) return;

      // Link de outro visitante aberto no mesmo celular: a sessão guardada é de outra pessoa.
      // Pede o e-mail de novo para a resposta ir para o visitante certo.
      if (res.ok && visitorParam && res.visitor_id !== visitorParam) {
        clearSession();
        setSession(null);
        setEmail('');
        setStage('email');
        return;
      }

      if (res.ok) {
        const confirmed = { token: saved.token, email: res.email || saved.email };
        setSession(confirmed);
        setEmail(confirmed.email);
        setFirstName(res.first_name || '');
        // Sem igreja no link: já deixa marcada a unidade do visitante
        if (isUuid(res.church_id)) setSelectedChurchId(prev => prev || res.church_id);
        setStage(res.ja_respondeu ? 'answered' : 'form');
        return;
      }

      if (res.error === 'sem_conexao' || res.error === 'falha') {
        // Não deu para conferir agora: mostra o formulário. O envio confere a sessão de novo.
        setStage('form');
        return;
      }

      // Sessão vencida ou inválida
      clearSession();
      setSession(null);
      setStage('email');
    };

    check();
    return () => { cancelled = true; };
  }, []);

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
    if (stage === 'code') inputsRef.current[0]?.focus();
    else if (stage === 'email') emailInputRef.current?.focus();
  }, [stage]);

  const startCooldown = (seconds) => {
    const t = currentTime();
    setNow(t);
    setResendAt(t + seconds * 1000);
  };

  const focusBox = (index) => {
    const i = Math.max(0, Math.min(index, CODE_LENGTH - 1));
    inputsRef.current[i]?.focus();
  };

  // Volta para a etapa do e-mail (sessão terminou ou a pessoa saiu)
  const backToEmail = (noticeText) => {
    clearSession();
    setSession(null);
    setFirstName('');
    setDigits(emptyDigits());
    setAuthError('');
    setNotice(noticeText ? { type: 'warn', text: noticeText } : null);
    setStage('email');
  };

  // ── Etapa 1: pedir o código ──────────────────────────────
  const handleSendCode = async (e) => {
    e.preventDefault();
    if (busyRef.current) return;
    const clean = email.trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) {
      setAuthError(MSG_BAD_EMAIL);
      return;
    }

    busyRef.current = true;
    setAuthError('');
    setNotice(null);
    setSending(true);

    const res = await callRpc('pub_visitante_pedir_codigo', { p_email: clean });

    busyRef.current = false;
    setSending(false);

    if (res.ok || res.error === 'aguarde') {
      setEmail(clean);
      setDigits(emptyDigits());
      if (res.ok) {
        startCooldown(RESEND_SECONDS);
        setNotice({ type: 'success', text: MSG_CODE_SENT });
      } else {
        startCooldown(Number(res.wait) > 0 ? Number(res.wait) : RESEND_SECONDS);
        setNotice({ type: 'info', text: MSG_CODE_ALREADY_SENT });
      }
      setStage('code');
      return;
    }

    setAuthError(requestCodeMessage(res.error));
  };

  const handleChangeEmail = () => {
    if (busyRef.current) return;
    setDigits(emptyDigits());
    setAuthError('');
    setNotice(null);
    setStage('email');
  };

  // ── Etapa 2: conferir o código ───────────────────────────
  const handleVerify = async (codeValue) => {
    const code = (codeValue ?? digits.join('')).replace(/\D/g, '');
    if (code.length !== CODE_LENGTH || busyRef.current) return;

    busyRef.current = true;
    setAuthError('');
    setNotice(null);
    setVerifying(true);

    const res = await callRpc('pub_visitante_entrar', { p_email: email, p_code: code, p_visitor: visitorParam });

    busyRef.current = false;
    setVerifying(false);

    if (res.ok && res.token) {
      const newSession = { token: res.token, email };
      saveSession(newSession);
      setSession(newSession);
      setFirstName(res.first_name || '');
      setDigits(emptyDigits());
      setStage(res.ja_respondeu ? 'answered' : 'form');
      return;
    }

    if (res.error === 'sem_conexao') {
      setAuthError(MSG_OFFLINE);
      return;
    }

    if (res.error === 'invalido') setAuthError('Código incorreto. Confira e tente de novo.');
    else if (res.error === 'expirado') setAuthError('Esse código venceu. Toque em “Reenviar código” para receber outro.');
    else if (res.error === 'bloqueado' || res.error === 'muitas_tentativas') setAuthError(MSG_BLOCKED);
    else {
      setAuthError('Não conseguimos confirmar o código agora. Tente de novo em instantes.');
      return;
    }
    setDigits(emptyDigits());
    focusBox(0);
  };

  const handleResend = async () => {
    if (busyRef.current || secondsLeft > 0) return;

    busyRef.current = true;
    setAuthError('');
    setNotice(null);
    setResending(true);

    const res = await callRpc('pub_visitante_pedir_codigo', { p_email: email });

    busyRef.current = false;
    setResending(false);

    if (res.ok) {
      setDigits(emptyDigits());
      setNotice({ type: 'success', text: 'Enviamos um novo código. Use sempre o mais recente.' });
      startCooldown(RESEND_SECONDS);
      focusBox(0);
      return;
    }
    if (res.error === 'aguarde') {
      setNotice({ type: 'info', text: MSG_CODE_ALREADY_SENT });
      startCooldown(Number(res.wait) > 0 ? Number(res.wait) : RESEND_SECONDS);
      return;
    }
    setAuthError(requestCodeMessage(res.error));
  };

  // ── Quadradinhos do código ───────────────────────────────
  const applyDigits = (next, focusIndex) => {
    setDigits(next);
    if (authError) setAuthError('');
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
    if (verifying) return;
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
    // preenchimento automático ou "colar" do celular): fica só o código novo
    if (current && onlyNumbers.length > CODE_LENGTH) {
      fillFrom(0, pickNewCode(typed, e.target.selectionStart).split(''));
      return;
    }

    fillFrom(index, onlyNumbers.split(''));
  };

  const handleDigitKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (verifying) return;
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
    if (verifying) return;
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '');
    if (!pasted) return;
    fillFrom(index, pasted.split(''));
  };

  // ── Sair ─────────────────────────────────────────────────
  const handleLogout = () => {
    const token = session?.token;
    backToEmail();
    setEmail('');
    setForm(emptyForm());
    // Encerra a sessão no banco (não precisa esperar)
    if (token) callRpc('pub_visitante_sair', { p_token: token });
  };

  // ── Etapa 3: enviar a pesquisa ───────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!selectedChurchId) {
      showAlert('Por favor, selecione a unidade.');
      return;
    }

    const hasUnanswered = config.questions.some(q => !form[q.id] || form[q.id] === 0);
    if (hasUnanswered) {
      showAlert('Por favor, avalie todos os itens da pesquisa antes de enviar.');
      return;
    }

    if (!form.comments || form.comments.trim().length < 5) {
      showAlert('Por favor, preencha o campo de sugestões/elogios (mínimo 5 caracteres).');
      return;
    }

    if (!session?.token) {
      backToEmail(MSG_SESSION_ENDED);
      return;
    }

    // Notas só das perguntas ativas; as desligadas vão como 0
    const activeIds = new Set(config.questions.map(q => q.id));
    const answers = { comments: form.comments.trim() };
    RATING_FIELDS.forEach(field => {
      const value = Math.round(Number(form[field]) || 0);
      answers[field] = activeIds.has(field) ? Math.min(5, Math.max(0, value)) : 0;
    });

    setSubmitting(true);
    const res = await callRpc('pub_visitante_feedback', {
      p_token: session.token,
      p_church: isUuid(selectedChurchId) ? selectedChurchId : null,
      p: answers
    });
    setSubmitting(false);

    if (res.ok) {
      setStage('success');
      return;
    }

    switch (res.error) {
      case 'sessao':
        backToEmail(MSG_SESSION_ENDED);
        break;
      case 'ja_respondeu':
        setStage('answered');
        break;
      case 'igreja':
        setNeedChurch(true);
        if (!churches.some(c => c.id === selectedChurchId)) setSelectedChurchId('');
        showAlert('Escolha a sua unidade.');
        break;
      case 'notas':
        showAlert('Confira as notas: dê de 1 a 5 estrelas em cada item da pesquisa e tente de novo.');
        break;
      case 'comentario':
        showAlert('O comentário ficou muito longo. Escreva no máximo 2000 caracteres e tente de novo.');
        break;
      case 'sem_conexao':
        showAlert(MSG_OFFLINE);
        break;
      default:
        showAlert('Não conseguimos enviar a sua resposta agora. Tente de novo em instantes.');
    }
  };

  const handleRating = (id, value) => {
    setForm(prev => ({ ...prev, [id]: value }));
  };

  const showAlert = (message) => {
    setErrorModal({ show: true, message });
  };

  const getMood = (rating) => {
    // Cores claras para aparecerem bem no fundo escuro
    if (rating === 0) return { icon: null, color: '#4a4a4a', label: '' };
    if (rating <= 2) return { icon: <Frown size={24} />, color: '#f87171', label: 'Pode melhorar' };
    if (rating === 3) return { icon: <Meh size={24} />, color: '#fbbf24', label: 'Bom' };
    if (rating === 4) return { icon: <Smile size={24} />, color: '#4ade80', label: 'Muito bom' };
    return { icon: <Heart size={24} fill="#f472b6" />, color: '#f472b6', label: 'Excelente!' };
  };

  const codeComplete = digits.every(d => d !== '');
  const showChurchSelect = !churchId || needChurch;

  const signedInLine = (centered) => (
    <p className={`visitor-who${centered ? ' centered' : ''}`}>
      {session?.email
        ? <>Você entrou como <strong>{session.email}</strong></>
        : <>Você entrou com o seu <span className="nowrap">e-mail</span></>}
      <span className="nowrap">
        <span className="visitor-sep" aria-hidden="true">·</span>
        <button type="button" className="link-btn" onClick={handleLogout}>Sair</button>
      </span>
    </p>
  );

  const centered = loading || stage === 'checking' || stage === 'success' || stage === 'answered';

  return (
    <div className={`feedback-page${centered ? ' centered' : ''}`}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700;9..40,800&display=swap');

        /* Identidade visual do site da igreja: fundo preto, cartões escuros, letra DM Sans, destaque branco */
        .feedback-page {
          --fb-bg: #0a0a0a;
          --fb-surface: #141414;
          --fb-surface-2: #1c1c1c;
          --fb-surface-3: #262626;
          --fb-line: #2e2e2e;
          --fb-text: #ffffff;
          --fb-soft: #d4d4d4;
          --fb-muted: #a3a3a3;
          --fb-faint: #737373;
          --fb-star: #fbbf24;
          min-height: 100vh;
          min-height: 100dvh;
          width: 100%;
          box-sizing: border-box;
          background: var(--fb-bg);
          color: var(--fb-text);
          color-scheme: dark;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: flex-start;
          padding: 3.5rem 1.5rem;
          font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
          position: relative;
          overflow-x: hidden;
          overflow-y: auto;
        }
        .feedback-page *, .feedback-page *::before, .feedback-page *::after { box-sizing: border-box; }
        .feedback-page.centered { justify-content: center; }

        .feedback-container {
          position: relative;
          z-index: 10;
          width: 100%;
          max-width: 600px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .feedback-header { text-align: center; margin-bottom: 2rem; width: 100%; }
        .feedback-header .logo { height: 52px; width: auto; object-fit: contain; margin: 0 auto 1.5rem; display: block; }
        .feedback-header h1 { font-size: 1.85rem; font-weight: 700; color: var(--fb-text); margin: 0 0 0.5rem; letter-spacing: -0.01em; line-height: 1.2; }
        .feedback-header p { color: var(--fb-muted); font-size: 0.95rem; line-height: 1.6; margin: 0; }

        .feedback-form {
          background: var(--fb-surface);
          border: 1px solid var(--fb-line);
          padding: 2rem;
          border-radius: 16px;
          display: flex;
          flex-direction: column;
          gap: 1.75rem;
          width: 100%;
        }

        .form-section { display: flex; flex-direction: column; gap: 0.5rem; width: 100%; }
        .section-label { font-size: 0.85rem; font-weight: 600; color: var(--fb-soft); margin-left: 2px; }

        .feedback-input {
          width: 100%; height: 48px; padding: 0 1rem; border-radius: 12px; border: 1.5px solid var(--fb-line);
          background: var(--fb-bg); color: var(--fb-text); font-family: inherit; font-size: 16px;
          outline: none; transition: border-color 0.2s, box-shadow 0.2s;
        }
        .feedback-input::placeholder { color: #6b6b6b; }
        .feedback-input:focus { border-color: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }
        select.feedback-input {
          appearance: none; -webkit-appearance: none; cursor: pointer; padding-right: 2.75rem;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23a3a3a3' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
          background-repeat: no-repeat; background-position: right 1rem center;
        }
        select.feedback-input option { background: var(--fb-surface); color: var(--fb-text); }

        .rating-item { display: flex; flex-direction: column; gap: 0.9rem; padding-bottom: 1.5rem; border-bottom: 1px solid var(--fb-surface-3); width: 100%; }
        .rating-info { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; min-height: 32px; width: 100%; }
        .rating-label { font-size: 1rem; font-weight: 600; color: var(--fb-text); line-height: 1.35; }
        .mood-badge { flex-shrink: 0; }

        .stars { display: flex; gap: 0.5rem; justify-content: center; }
        .star-btn {
          background: none; border: none; padding: 2px; cursor: pointer; color: #4a4a4a;
          border-radius: 8px; transition: transform 0.2s, color 0.15s;
        }
        .star-btn.on { color: var(--fb-star); }
        .star-btn:hover { transform: scale(1.15); }
        .star-btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }

        .rating-legend { display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--fb-faint); width: 100%; }

        .textarea-wrapper { position: relative; width: 100%; }
        .textarea-icon { position: absolute; left: 1rem; top: 1rem; color: var(--fb-muted); pointer-events: none; }
        .feedback-textarea {
          width: 100%; min-height: 120px; padding: 0.875rem 1rem 0.875rem 2.75rem;
          border-radius: 12px; border: 1.5px solid var(--fb-line); background: var(--fb-bg); color: var(--fb-text);
          font-size: 16px; line-height: 1.5; outline: none; resize: vertical; font-family: inherit;
          transition: border-color 0.2s, box-shadow 0.2s;
        }
        .feedback-textarea::placeholder { color: #6b6b6b; }
        .feedback-textarea:focus { border-color: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }

        /* Botão principal: branco com texto preto, como no site */
        .submit-btn {
          width: 100%; height: 52px; padding: 0 1rem; border-radius: 12px; border: none;
          background: #fff; color: #000; font-family: inherit; font-size: 1rem; font-weight: 700;
          cursor: pointer; transition: background-color 0.2s, transform 0.2s, opacity 0.2s;
          display: flex; align-items: center; justify-content: center; gap: 0.6rem;
        }
        .submit-btn:hover:not(:disabled) { background: #e5e5e5; }
        .submit-btn:active:not(:disabled) { transform: scale(0.98); }
        .submit-btn:disabled { opacity: 0.55; cursor: default; }
        .submit-btn:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }

        /* Telas de "obrigado" */
        .done-card {
          background: var(--fb-surface); border: 1px solid var(--fb-line); border-radius: 16px;
          padding: 2.5rem 2rem; text-align: center;
          display: flex; flex-direction: column; align-items: center;
          width: 100%; max-width: 460px;
        }
        .done-card .logo { height: 48px; width: auto; object-fit: contain; margin-bottom: 1.75rem; }
        .icon-circle {
          background: rgba(34,197,94,0.12); color: #4ade80; width: 68px; height: 68px; border-radius: 50%;
          display: flex; align-items: center; justify-content: center; margin-bottom: 1.25rem;
        }
        .done-title { font-size: 1.9rem; font-weight: 700; color: var(--fb-text); margin: 0 0 0.75rem; line-height: 1.2; letter-spacing: -0.01em; }
        .done-title.small { font-size: 1.45rem; line-height: 1.3; }
        .done-text { color: var(--fb-muted); font-size: 1.02rem; line-height: 1.6; margin: 0; max-width: 380px; }
        .done-card .visitor-who { margin-top: 1.5rem; padding-top: 1.25rem; border-top: 1px solid var(--fb-surface-3); width: 100%; }

        .fb-loading { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1.25rem; min-height: 60vh; width: 100%; }
        .fb-loading p { margin: 0; color: var(--fb-muted); font-weight: 600; font-size: 1.05rem; }

        .animate-spin { animation: spin 0.9s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
        .animate-pop { animation: pop 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); }
        @keyframes pop { 0% { transform: scale(0.5); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
        .animate-fade-in { animation: fadeIn 0.8s ease-out; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .animate-scale-up { animation: scaleUp 0.4s ease-out; }
        @keyframes scaleUp { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }
        .animate-slide-up { animation: slideUp 0.5s ease-out; }
        @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }

        .modal-overlay {
          position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.75);
          backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
          display: flex; align-items: center; justify-content: center; z-index: 9999; padding: 1rem;
          font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
        }
        .modal-content {
          background: var(--fb-surface); border: 1px solid var(--fb-line); padding: 2rem;
          border-radius: 16px; width: 100%; max-width: 400px; text-align: center; color: var(--fb-text);
        }
        .modal-icon {
          width: 52px; height: 52px; border-radius: 14px; background: var(--fb-surface-3); color: #fff;
          display: flex; align-items: center; justify-content: center; margin: 0 auto 1.1rem;
        }
        .modal-content h3 { font-size: 1.25rem; font-weight: 700; color: var(--fb-text); margin: 0 0 0.5rem; }
        .modal-content p { color: var(--fb-muted); font-size: 0.95rem; line-height: 1.55; margin: 0 0 1.5rem; }
        .btn-modal {
          width: 100%; height: 48px; border-radius: 12px; border: none; background: #fff;
          color: #000; font-family: inherit; font-size: 1rem; font-weight: 700; cursor: pointer;
          transition: background-color 0.2s;
        }
        .btn-modal:hover { background: #e5e5e5; }
        .feedback-footer { text-align: center; margin-top: 2rem; color: var(--fb-faint); font-size: 0.8rem; font-weight: 500; width: 100%; }
        .feedback-footer p { margin: 0; }

        /* ── Entrada com e-mail + código ── */
        .auth-card {
          background: var(--fb-surface); border: 1px solid var(--fb-line); padding: 2rem; border-radius: 16px;
          display: flex; flex-direction: column; gap: 1.25rem;
          width: 100%; max-width: 440px;
        }
        .auth-icon {
          width: 52px; height: 52px; margin: 0 auto; border-radius: 14px;
          background: var(--fb-surface-3); color: #fff;
          display: flex; align-items: center; justify-content: center;
        }
        .auth-text { color: var(--fb-muted); font-size: 0.98rem; line-height: 1.55; text-align: center; margin: 0; }
        .auth-email-line {
          display: flex; flex-wrap: wrap; justify-content: center; align-items: baseline;
          gap: 0.25rem 0.75rem; margin: -0.75rem 0 0; text-align: center;
        }
        .auth-email-line strong { color: var(--fb-text); font-weight: 700; overflow-wrap: anywhere; }
        .auth-email { font-size: 16px; }
        .link-btn {
          background: none; border: none; padding: 0; cursor: pointer;
          font-family: inherit; font-size: 0.9rem; font-weight: 600; color: #fff;
          text-decoration: underline; text-underline-offset: 3px;
        }
        .link-btn:hover:not(:disabled) { color: var(--fb-soft); }
        .link-btn:disabled { color: var(--fb-faint); cursor: default; }
        .auth-notice, .auth-error {
          font-size: 0.9rem; line-height: 1.45; padding: 0.75rem 1rem;
          border-radius: 12px; text-align: center;
        }
        .auth-notice.success { background: rgba(34,197,94,0.10); border: 1px solid rgba(34,197,94,0.35); color: #86efac; }
        .auth-notice.info { background: var(--fb-surface-2); border: 1px solid var(--fb-line); color: var(--fb-soft); }
        .auth-notice.warn { background: rgba(245,158,11,0.10); border: 1px solid rgba(245,158,11,0.35); color: #fcd34d; }
        .auth-error { background: rgba(239,68,68,0.10); border: 1px solid rgba(239,68,68,0.35); color: #fca5a5; }

        /* Quadradinhos do código: escuros, como no Login */
        .otp-row { display: flex; justify-content: center; gap: 8px; }
        .otp-box {
          flex: 1 1 0; min-width: 0; max-width: 52px; height: 58px; padding: 0;
          text-align: center; font-family: inherit; font-size: 1.5rem; font-weight: 700;
          color: #fff; background: var(--fb-bg); border: 1.5px solid var(--fb-line); border-radius: 12px;
          outline: none; caret-color: #fff;
          transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;
        }
        .otp-box.filled { background: var(--fb-surface); border-color: #6a6a6a; }
        .otp-box:focus { background: var(--fb-bg); border-color: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }
        .otp-row.has-error .otp-box { border-color: #7f2a2a; }

        .resend-btn {
          width: 100%; height: 48px; padding: 0 1rem; border-radius: 12px; border: 1.5px solid var(--fb-line);
          background: transparent; color: #fff; font-family: inherit; font-size: 0.95rem; font-weight: 600;
          cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.5rem;
          transition: border-color 0.2s, background-color 0.2s, color 0.2s;
        }
        .resend-btn:hover:not(:disabled) { border-color: #fff; background: var(--fb-surface-2); }
        .resend-btn:disabled { color: var(--fb-faint); cursor: default; }

        .visitor-bar {
          display: flex; flex-direction: column; gap: 0.25rem;
          padding-bottom: 1.25rem; border-bottom: 1px solid var(--fb-surface-3);
        }
        .visitor-hello { font-size: 1.3rem; font-weight: 700; color: var(--fb-text); margin: 0; }
        .visitor-who { font-size: 0.85rem; line-height: 1.5; color: var(--fb-muted); margin: 0; }
        .visitor-who.centered { text-align: center; }
        .visitor-who strong { color: var(--fb-soft); font-weight: 600; overflow-wrap: anywhere; }
        .visitor-who .link-btn { font-size: 0.85rem; }
        .visitor-sep { margin: 0 0.45rem; }
        .nowrap { white-space: nowrap; }

        .feedback-page ::-webkit-scrollbar { width: 10px; height: 10px; background: transparent; }
        .feedback-page ::-webkit-scrollbar-thumb { background: #4a4a4a; border: 3px solid transparent; border-radius: 999px; background-clip: padding-box; }

        @media (max-width: 500px) {
          .feedback-page { padding: 1.75rem 0.75rem 2rem; }
          .feedback-header .logo { height: 46px; margin-bottom: 1.25rem; }
          .feedback-header h1 { font-size: 1.55rem; }
          .feedback-form { padding: 1.5rem 1.25rem; gap: 1.5rem; }
          .auth-card { padding: 1.5rem 1.25rem; }
          .done-card { padding: 2rem 1.25rem; }
          .done-title { font-size: 1.65rem; }
          .done-title.small { font-size: 1.3rem; }
          .otp-row { gap: 6px; }
          .otp-box { height: 52px; font-size: 1.35rem; }
          .stars { gap: 0.35rem; }
        }
      `}</style>

      {loading || stage === 'checking' ? (
        <div className="fb-loading">
          <Loader2 className="animate-spin" size={44} color="#fff" />
          <p>Carregando pesquisa...</p>
        </div>
      ) : stage === 'success' ? (
        <div className="done-card animate-scale-up">
          <img src={logoImg} alt="Chama Church" className="logo" />
          <div className="icon-circle">
            <CheckCircle2 size={36} />
          </div>
          <h2 className="done-title">Muito obrigado!</h2>
          <p className="done-text">
            Sua opinião é muito importante para nós e nos ajuda a melhorar a cada dia. Que Deus te abençoe!
          </p>
        </div>
      ) : stage === 'answered' ? (
        <div className="done-card animate-scale-up">
          <img src={logoImg} alt="Chama Church" className="logo" />
          <div className="icon-circle">
            <CheckCircle2 size={36} />
          </div>
          <h2 className="done-title small">Você já respondeu a nossa pesquisa. Obrigado!</h2>
          <p className="done-text">
            Sua opinião é muito importante para nós. Que Deus te abençoe!
          </p>
          {signedInLine(true)}
        </div>
      ) : (
        <div className="feedback-container">
          <header className="feedback-header animate-fade-in">
            <img src={logoImg} alt="Chama Church" className="logo" />
            <h1>{config.title}</h1>
            <p>{config.description}</p>
          </header>

          {stage === 'email' && (
            <form onSubmit={handleSendCode} className="auth-card animate-slide-up" noValidate>
              <div className="auth-icon"><Mail size={26} /></div>
              <p className="auth-text">Para responder, entre com o seu <span className="nowrap">e-mail</span>. Vamos te mandar um código de 6 números.</p>

              {notice && <div className={`auth-notice ${notice.type}`} role="status">{keepEmailWord(notice.text)}</div>}

              <div className="form-section">
                <label className="section-label" htmlFor="visitante-email">E-mail</label>
                <input
                  ref={emailInputRef}
                  id="visitante-email"
                  type="email"
                  inputMode="email"
                  className="feedback-input auth-email"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={e => { setEmail(e.target.value); if (authError) setAuthError(''); }}
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </div>

              {authError && <div className="auth-error" role="alert">{keepEmailWord(authError)}</div>}

              <button type="submit" className="submit-btn" disabled={sending}>
                {sending ? <><Loader2 className="animate-spin" size={20} /> Enviando código…</> : 'Receber código'}
              </button>
            </form>
          )}

          {stage === 'code' && (
            <form onSubmit={e => { e.preventDefault(); handleVerify(); }} className="auth-card animate-slide-up">
              <div className="auth-icon"><MailCheck size={26} /></div>
              <p className="auth-text">Digite o código de 6 números que enviamos para:</p>
              <p className="auth-email-line">
                <strong>{email}</strong>
                <button type="button" className="link-btn" onClick={handleChangeEmail} disabled={verifying || resending}>
                  Trocar e-mail
                </button>
              </p>

              {notice && <div className={`auth-notice ${notice.type}`} role="status">{keepEmailWord(notice.text)}</div>}

              <div className={`otp-row${authError ? ' has-error' : ''}`}>
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={el => { inputsRef.current[i] = el; }}
                    id={i === 0 ? 'visitante-codigo' : undefined}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    className={`otp-box${d ? ' filled' : ''}`}
                    value={d}
                    readOnly={verifying}
                    onChange={e => handleDigitChange(i, e)}
                    onKeyDown={e => handleDigitKeyDown(i, e)}
                    onPaste={e => handleDigitPaste(i, e)}
                    onFocus={e => e.target.select()}
                    aria-label={`Número ${i + 1} de ${CODE_LENGTH}`}
                  />
                ))}
              </div>

              {authError && <div className="auth-error" role="alert">{keepEmailWord(authError)}</div>}

              <button type="submit" className="submit-btn" disabled={verifying || !codeComplete}>
                {verifying ? <><Loader2 className="animate-spin" size={20} /> Confirmando…</> : 'Confirmar'}
              </button>

              <button
                type="button"
                className="resend-btn"
                onClick={handleResend}
                disabled={verifying || resending || secondsLeft > 0}
              >
                <RotateCw size={16} className={resending ? 'animate-spin' : undefined} />
                {resending
                  ? 'Enviando…'
                  : secondsLeft > 0
                    ? `Reenviar código em ${secondsLeft}s`
                    : 'Reenviar código'}
              </button>
            </form>
          )}

          {stage === 'form' && (
            <form onSubmit={handleSubmit} className="feedback-form animate-slide-up">
              <div className="visitor-bar">
                {firstName && <p className="visitor-hello">Olá, {firstName}!</p>}
                {signedInLine(false)}
              </div>

              {showChurchSelect && (
                <div className="form-section">
                  <label className="section-label">Unidade (Igreja)</label>
                  <select value={selectedChurchId} onChange={(e) => setSelectedChurchId(e.target.value)} className="feedback-input" required>
                    <option value="">Selecione sua unidade...</option>
                    {churches.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              )}

              {config.questions.map((q, idx) => {
                const mood = getMood(form[q.id]);
                return (
                  <div key={q.id} className="rating-item" style={{ animationDelay: `${idx * 0.1}s` }}>
                    <div className="rating-info">
                      <span className="rating-label">{q.label}</span>
                      {mood.icon && (
                        <div className="mood-badge animate-pop" style={{ color: mood.color, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 800 }}>{mood.label}</span>
                          {mood.icon}
                        </div>
                      )}
                    </div>
                    <div className="stars">
                      {[1, 2, 3, 4, 5].map(star => (
                        <button key={star} type="button" onClick={() => handleRating(q.id, star)} className={`star-btn${form[q.id] >= star ? ' on' : ''}`} aria-label={`${star} de 5 estrelas para ${q.label}`} aria-pressed={form[q.id] === star}>
                          <Star size={32} fill={form[q.id] >= star ? 'currentColor' : 'none'} />
                        </button>
                      ))}
                    </div>
                    <div className="rating-legend"><span>Muito insatisfeito</span><span>Muito satisfeito</span></div>
                  </div>
                );
              })}

              <div className="form-section">
                <label className="section-label">Sugestões, Críticas ou Elogios</label>
                <div className="textarea-wrapper">
                  <MessageSquare className="textarea-icon" size={18} />
                  <textarea placeholder="Conte-nos mais sobre sua experiência... (Obrigatório)" value={form.comments} onChange={(e) => setForm(p => ({ ...p, comments: e.target.value }))} className="feedback-textarea" required minLength={5} maxLength={2000} />
                </div>
              </div>

              <button type="submit" disabled={submitting} className="submit-btn">
                {submitting ? <Loader2 className="animate-spin" /> : <><Send size={18} /> Enviar Feedback</>}
              </button>
            </form>
          )}
          <footer className="feedback-footer"><p>© {new Date().getFullYear()} Chama Church • Sua opinião constrói nossa igreja</p></footer>
        </div>
      )}

      {/* Custom Alert Modal */}
      {errorModal.show && (
        <div className="modal-overlay animate-fade-in">
          <div className="modal-content animate-pop">
            <div className="modal-icon"><Sparkles size={26} /></div>
            <h3>Atenção</h3>
            <p>{errorModal.message}</p>
            <button onClick={() => setErrorModal({ show: false, message: '' })} className="btn-modal">Entendido</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PublicFeedback;
