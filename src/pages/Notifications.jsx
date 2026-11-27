import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { useChurch } from '../context/ChurchContext';
import { supabase } from '../lib/supabase';
import { Bell, Send, CheckCircle, AlertCircle, Loader2, Calendar, ChevronDown, Search, X, Users, Clock, RefreshCw, UserCheck, Radio, Upload, MessageSquare, Zap, Save } from 'lucide-react';
import { Link } from 'react-router-dom';
import { callWhatsApp } from '../utils/whatsapp';

// Envio em massa pela função 'whatsapp' (o navegador não fala mais direto com a bulk-notify):
//   bulk_start  -> começa (o servidor repassa para a bulk-notify, que usa a chave guardada no servidor)
//   bulk_status -> andamento { status, total, sent, failed, ... }
//   bulk_cancel -> cancela
// Devolve o JSON da resposta ou lança erro com a mensagem do servidor.
const callBulk = async (action, params = {}) => {
  const { data, error } = await supabase.functions.invoke('whatsapp', { body: { action, ...params } });
  if (error) {
    let details = null;
    try { details = await error.context?.json(); } catch { details = null; }
    const err = new Error(details?.error || details?.message || details?.msg || 'Falha na comunicação com o servidor');
    err.status = error.context?.status || 0;
    throw err;
  }
  return data;
};

// ── Registro dos envios de hoje (tabela whatsapp_envios; só o servidor grava) ──

// Meia-noite de hoje no horário de Manaus (UTC-4, sem horário de verão), em ISO
const manausMidnightISO = () => {
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Manaus' }); // AAAA-MM-DD
  return new Date(`${day}T00:00:00-04:00`).toISOString();
};

const formatManausTime = (iso) => new Date(iso).toLocaleTimeString('pt-BR', {
  timeZone: 'America/Manaus', hour: '2-digit', minute: '2-digit', hour12: false
});

// Registros de hoje (mais novo primeiro) -> Map(volunteer_id -> { status, at, modelo }).
// 'enviado' vale mais que 'falhou' (falhou e depois foi = enviado); 'pulado' não conta.
const summarizeSends = (rows) => {
  const map = new Map();
  for (const r of rows) {
    if (!r.volunteer_id || (r.status !== 'enviado' && r.status !== 'falhou')) continue;
    const prev = map.get(r.volunteer_id);
    if (!prev || (prev.status !== 'enviado' && r.status === 'enviado')) {
      map.set(r.volunteer_id, { status: r.status, at: r.enviado_em, modelo: r.modelo });
    }
  }
  return map;
};

// Visual do site da igreja nas telas do WhatsApp (escuro, destaque em branco).
// Classes com prefixo wa- só existem nestas telas.
const WA_PAGE_CSS = `
.wa-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; flex-shrink: 0;
  background: #141414; padding: 1.25rem 1.5rem; border-radius: 16px; border: 1px solid #2e2e2e; }
.wa-head-title { display: flex; align-items: center; gap: 1rem; min-width: 0; }
.wa-head-icon { width: 48px; height: 48px; border-radius: 12px; background: #262626; color: #ffffff;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.wa-head h2 { margin: 0; font-size: 1.35rem; font-weight: 700; letter-spacing: -0.01em; color: #ffffff; line-height: 1.2; }
.wa-head p { margin: 0.15rem 0 0; font-size: 0.82rem; color: #a3a3a3; }
.wa-tabs { display: flex; background: #0a0a0a; padding: 0.3rem; border-radius: 12px; gap: 0.25rem; border: 1px solid #2e2e2e; max-width: 100%; }
.wa-tab { display: flex; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.6rem 1.1rem; border-radius: 9px;
  border: none; background: transparent; color: #a3a3a3; font-family: inherit; font-size: 0.88rem; font-weight: 600;
  cursor: pointer; white-space: nowrap; transition: background-color 0.2s, color 0.2s; }
.wa-tab:hover { color: #ffffff; }
.wa-tab.active { background: #262626; color: #ffffff; }
.wa-input { background: #0a0a0a; border: 1px solid #2e2e2e; color: #ffffff; border-radius: 12px; outline: none;
  font-family: inherit; transition: border-color 0.2s, box-shadow 0.2s; box-sizing: border-box; }
.wa-input:focus { border-color: #ffffff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }
.wa-input::placeholder { color: #6b6b6b; }
.wa-search { display: flex; align-items: center; gap: 0.6rem; background: #0a0a0a; border: 1px solid #2e2e2e; border-radius: 12px;
  padding: 0.5rem 0.9rem; color: #a3a3a3; transition: border-color 0.2s, box-shadow 0.2s; box-sizing: border-box; }
.wa-search:focus-within { border-color: #ffffff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }
.wa-search input { border: none; background: transparent; outline: none; color: #ffffff; width: 100%; min-width: 0; font-size: 0.9rem; padding: 0; font-family: inherit; }
.wa-search input::placeholder { color: #6b6b6b; }
.wa-btn-2 { display: inline-flex; align-items: center; justify-content: center; gap: 0.45rem; background: #1c1c1c; border: 1px solid #2e2e2e;
  color: #ffffff; border-radius: 12px; font-family: inherit; font-weight: 600; cursor: pointer; white-space: nowrap; transition: background-color 0.2s; }
.wa-btn-2:hover:not(:disabled) { background: #262626; }
.wa-btn-2:disabled { opacity: 0.6; cursor: default; }
.wa-tpl { display: flex; flex: 1; min-height: 0; border: 1px solid #2e2e2e; border-radius: 16px; overflow: hidden; background: #141414; }
.wa-tpl-side { width: 280px; flex-shrink: 0; border-right: 1px solid #262626; background: #141414; display: flex; flex-direction: column; }
.wa-tpl-item { width: 100%; border: none; border-radius: 12px; text-align: left; margin-bottom: 0.3rem; cursor: pointer; font-family: inherit;
  background: transparent; color: #d4d4d4; transition: background-color 0.2s, color 0.2s; }
.wa-tpl-item:hover { background: #1c1c1c; color: #ffffff; }
.wa-tpl-item.active { background: #262626; color: #ffffff; }
.wa-tpl-editor { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 2rem; background: #141414; overflow-y: auto; }
.wa-preview { background: #1c1c1c; padding: 1.25rem 1.5rem; border-radius: 14px; border: 1px dashed #404040; }
.wa-preview-title { font-weight: 700; font-size: 0.75rem; color: #a3a3a3; margin-bottom: 0.75rem; display: flex; align-items: center; gap: 0.5rem; text-transform: uppercase; letter-spacing: 0.05em; }
@media (min-width: 769px) { .wa-show-sm { display: none !important; } }
@media (max-width: 768px) {
  .wa-head { padding: 1rem; }
  .wa-head-icon { width: 40px; height: 40px; }
  .wa-head h2 { font-size: 1.15rem; }
  .wa-tabs { width: 100%; flex-wrap: wrap; }
  .wa-tab { flex: 1 1 auto; padding: 0.55rem 0.5rem; font-size: 0.8rem; }
  .wa-tpl { flex-direction: column; }
  .wa-tpl-side { width: 100%; border-right: none; border-bottom: 1px solid #262626; }
  .wa-tpl-list { max-height: 260px; }
  .wa-tpl-editor { padding: 1rem; overflow: visible; }
  .wa-hide-sm { display: none !important; }
  .wa-bar { padding: 1rem !important; }
}
@media (max-width: 420px) { .wa-tab svg { display: none; } }
`;

// Selo "✓ Enviado hoje às HH:mm" (verde) ou "Falhou às HH:mm" (vermelho), cores para fundo escuro
const SendBadge = ({ info, title }) => {
  if (!info) return null;
  const ok = info.status === 'enviado';
  return (
    <span
      title={title}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.15rem 0.55rem', borderRadius: '999px',
        fontSize: '0.7rem', fontWeight: 700, whiteSpace: 'nowrap', width: 'fit-content',
        background: ok ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)', color: ok ? '#86efac' : '#fca5a5'
      }}
    >
      {ok ? `✓ Enviado hoje às ${formatManausTime(info.at)}` : `Falhou às ${formatManausTime(info.at)}`}
    </span>
  );
};

const Notifications = ({ defaultTab = 'pending' }) => {
  const { volunteers, tithes, departments, templates, setTemplates, saveTemplateToDb } = useApp();
  const { activeChurch } = useChurch();
  const churchId = activeChurch?.id;
  const now = new Date();

  const [activeTab, setActiveTab] = useState(defaultTab); // 'pending' | 'mass' | 'templates'

  // Reseta a tab ativa quando a rota muda
  useEffect(() => {
    setActiveTab(defaultTab === 'sunday' ? 'pending' : defaultTab);
  }, [defaultTab]);
  const [filterMonth, setFilterMonth] = useState((now.getMonth() + 1).toString());
  const [filterYear, setFilterYear] = useState(now.getFullYear().toString());
  const [dropdownOpen, setDropdownOpen] = useState(null);
  const [sendingId, setSendingId] = useState(null);
  const [status, setStatus] = useState({}); // { [volId]: 'success' | 'error' }

  // WhatsApp: a instância vem de church_settings.evolution_instance; a chave fica só no servidor.
  // A conexão (QR Code, desconectar) fica na página WhatsApp › Configurações (/whatsapp).
  const [evolutionInstance, setEvolutionInstance] = useState('');
  const [connectionStatus, setConnectionStatus] = useState('checking'); // 'checking' | 'open' | 'close' | 'missing'
  const [showConnModal, setShowConnModal] = useState(false);

  // Bulk Send States (agora via Edge Function)
  const [isBulkSending, setIsBulkSending] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(0);
  const [bulkTotal, setBulkTotal] = useState(0);
  const [bulkFailed, setBulkFailed] = useState(0);
  const [selectedVolIds, setSelectedVolIds] = useState([]);
  const [searchMassVolunteer, setSearchMassVolunteer] = useState('');
  const [sendInterval, setSendInterval] = useState(5); // Segundos entre mensagens
  const [currentJobId, setCurrentJobId] = useState(null);
  // Envios de hoje desta igreja (para saber onde parou ao atualizar a página)
  const [todaySends, setTodaySends] = useState({ churchId: null, rows: [], error: false });
  const pollingRef = useRef(null);
  const stopSignal = useRef(false);

  const [selectedTemplateId, setSelectedTemplateId] = useState('default');
  const [searchVolunteer, setSearchVolunteer] = useState('');
  const [targetAudience, setTargetAudience] = useState('pending'); // 'pending' | 'paid'

  // Custom Notifications States
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const [confirmModal, setConfirmModal] = useState({ visible: false, message: '', onConfirm: null });

  const showToast = (message, type = 'info') => {
    setToast({ visible: true, message, type });
    if (type !== 'confirm') {
      setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 4000);
    }
  };

  const fetchSettings = async () => {
    if (!activeChurch?.id) return;
    try {
      // Colunas explícitas: a chave da Evolution nunca é lida pelo navegador
      const { data: list } = await supabase.from('church_settings').select('evolution_instance').eq('church_id', activeChurch.id).limit(1);

      let instance = '';

      if (list?.[0]?.evolution_instance) {
        instance = list[0].evolution_instance;
      } else {
        const churchSlug = activeChurch?.name
          ? activeChurch.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, '_').replace(/__+/g, '_')
          : activeChurch?.id?.substring(0,8);
        instance = `Control_Church_${churchSlug}`;
      }

      setEvolutionInstance(instance);
    } catch (e) { console.error('Erro ao buscar configurações:', e); }
  };

  useEffect(() => {
    fetchSettings();
  }, [activeChurch?.id]);

  // Lê os envios de hoje (meia-noite de Manaus em diante) da igreja ativa
  const fetchTodaySends = useCallback(async () => {
    if (!churchId) return;
    const { data, error } = await supabase
      .from('whatsapp_envios')
      .select('volunteer_id, modelo, status, enviado_em')
      .eq('church_id', churchId)
      .gte('enviado_em', manausMidnightISO())
      .order('enviado_em', { ascending: false });
    if (error) {
      console.error('Erro ao ler os envios de hoje:', error);
      setTodaySends(prev => ({ churchId, rows: prev.churchId === churchId ? prev.rows : [], error: true }));
      return;
    }
    setTodaySends({ churchId, rows: data || [], error: false });
  }, [churchId]);

  // Ao abrir a Lista ou o Envio em Massa
  useEffect(() => {
    if (activeTab === 'mass' || activeTab === 'pending') fetchTodaySends();
  }, [activeTab, fetchTodaySends]);

  // Enquanto um envio em massa estiver rodando: atualiza a cada 10 s
  useEffect(() => {
    if (!isBulkSending) return undefined;
    const timer = setInterval(() => fetchTodaySends(), 10000);
    return () => clearInterval(timer);
  }, [isBulkSending, fetchTodaySends]);


  const updateTemplateText = (id, newText) => {
    setTemplates(prev => prev.map(t => t.id === id ? { ...t, text: newText } : t));
  };

  const currentTemplate = templates.find(t => t.id === selectedTemplateId) || templates[0];

  const months = [
    { value: '1', label: 'Janeiro' },
    { value: '2', label: 'Fevereiro' },
    { value: '3', label: 'Março' },
    { value: '4', label: 'Abril' },
    { value: '5', label: 'Maio' },
    { value: '6', label: 'Junho' },
    { value: '7', label: 'Julho' },
    { value: '8', label: 'Agosto' },
    { value: '9', label: 'Setembro' },
    { value: '10', label: 'Outubro' },
    { value: '11', label: 'Novembro' },
    { value: '12', label: 'Dezembro' }
  ];

  const years = [2026, 2027, 2028, 2029, 2030, 2031, 2032].map(y => ({ value: y.toString(), label: y.toString() }));

  const isFutureMonth = parseInt(filterYear) > now.getFullYear() ||
    (parseInt(filterYear) === now.getFullYear() && parseInt(filterMonth) > now.getMonth() + 1);

  const pendingVolunteers = isFutureMonth ? [] : volunteers.filter(v => {
    if (activeTab === 'pending' && searchVolunteer.trim() !== '' && !v.name.toLowerCase().includes(searchVolunteer.toLowerCase())) {
      return false;
    }

    const hasTithed = tithes.some(t => {
      const d = new Date(t.date + 'T12:00:00');
      return (
        t.volunteerId === v.id &&
        d.getFullYear().toString() === filterYear &&
        (d.getMonth() + 1).toString() === filterMonth
      );
    });
    
    if (activeTab === 'mass') {
      if (targetAudience === 'all') return true;
      return targetAudience === 'pending' ? !hasTithed : hasTithed;
    }
    
    return !hasTithed;
  });

  // Situação de hoje: por voluntário (qualquer modelo) e só com o modelo escolhido
  const sendRows = todaySends.churchId === churchId ? todaySends.rows : [];
  const sendsByVolunteer = summarizeSends(sendRows);
  const sendsForTemplate = summarizeSends(sendRows.filter(r => r.modelo === currentTemplate?.id));
  const sentTodayWithTemplate = (id) => sendsForTemplate.get(id)?.status === 'enviado';
  const templateName = (id) => templates.find(t => t.id === id)?.name || id;

  // Envio em Massa: quem tem contato, quem já recebeu este modelo hoje e quem falta
  const massAudience = activeTab === 'mass' ? pendingVolunteers.filter(v => v.contact) : [];
  const massMissing = massAudience.filter(v => !sentTodayWithTemplate(v.id));
  const massSentCount = massAudience.length - massMissing.length;
  const massFailedCount = massMissing.filter(v => sendsForTemplate.get(v.id)?.status === 'falhou').length;
  const massVisible = massAudience.filter(v => v.name.toLowerCase().includes(searchMassVolunteer.toLowerCase()));
  const massVisibleMissingIds = massVisible.filter(v => !sentTodayWithTemplate(v.id)).map(v => v.id);
  const selectedIdSet = new Set(selectedVolIds);
  // Quem já recebeu este modelo hoje nunca entra na seleção (o servidor também pula)
  const massToSend = massMissing.filter(v => selectedIdSet.has(v.id));
  const selectButtonStyle = { padding: '0.5rem 0.9rem', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700, cursor: isBulkSending ? 'default' : 'pointer', opacity: isBulkSending ? 0.6 : 1 };

  const formatMessage = (templateText, volunteer) => {
    const monthName = months.find(m => m.value === filterMonth)?.label;
    const volDepts = volunteer.departmentIds?.map(id => departments.find(d => d.id === id)?.name).filter(Boolean).join(', ') || 'Nenhum';

    let message = templateText
      .replace(/{{nome}}/g, volunteer.name)
      .replace(/{{mes}}/g, monthName)
      .replace(/{{ano}}/g, filterYear)
      .replace(/{{departamentos}}/g, volDepts);

    if (message.includes('{{valor}}') || message.includes('{{data}}')) {
      const volTithes = tithes.filter(t => {
        const d = new Date(t.date + 'T12:00:00');
        return (
          t.volunteerId === volunteer.id &&
          d.getFullYear().toString() === filterYear &&
          (d.getMonth() + 1).toString() === filterMonth
        );
      });
      const totalAmount = volTithes.reduce((acc, curr) => acc + Number(curr.amount), 0);
      const formattedAmount = totalAmount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      
      const sortedTithes = [...volTithes].sort((a, b) => new Date(b.date) - new Date(a.date));
      const lastDate = sortedTithes.length > 0 ? new Date(sortedTithes[0].date + 'T12:00:00').toLocaleDateString('pt-BR') : '-';

      message = message.replace(/{{valor}}/g, formattedAmount).replace(/{{data}}/g, lastDate);
    }

    return message;
  };

  const sendNotification = async (volunteer) => {
    if (!volunteer.contact) return false;

    setSendingId(volunteer.id);

    const number = volunteer.contact.replace(/\D/g, '');
    const formattedNumber = number.startsWith('55') ? number : `55${number}`;

    const message = formatMessage(currentTemplate.text, volunteer);

    try {
      // Envio pelo servidor (função 'whatsapp'): a chave da Evolution não fica no navegador
      const response = await callWhatsApp('send_text', {
        instance: evolutionInstance,
        number: formattedNumber,
        text: message,
        // Para o envio ficar registrado em whatsapp_envios
        volunteer_id: volunteer.id,
        modelo: currentTemplate.id,
        church_id: churchId
      });

      if (response.ok) {
        setStatus(prev => ({ ...prev, [volunteer.id]: 'success' }));
        return true;
      } else {
        setStatus(prev => ({ ...prev, [volunteer.id]: 'error' }));
        return false;
      }
    } catch (error) {
      console.error('Error sending message:', error);
      setStatus(prev => ({ ...prev, [volunteer.id]: 'error' }));
      return false;
    } finally {
      fetchTodaySends();
      if (!isBulkSending) {
        setSendingId(null);
        setTimeout(() => {
          setStatus(prev => {
            const newStatus = { ...prev };
            delete newStatus[volunteer.id];
            return newStatus;
          });
        }, 3000);
      }
    }
  };

  const startBulkSend = async () => {
    const toSend = massToSend;
    if (toSend.length === 0) {
      showToast('Selecione ao menos um voluntário que ainda não recebeu este modelo hoje.', 'error');
      return;
    }

    setConfirmModal({
      visible: true,
      message: `Deseja iniciar o envio em massa para ${toSend.length} voluntários?`,
      onConfirm: async () => {
        setConfirmModal({ visible: false, message: '', onConfirm: null });
        await executeBulkSend(toSend);
      }
    });
  };

  const executeBulkSend = async (toSend) => {
    setIsBulkSending(true);
    setBulkTotal(toSend.length);
    setBulkProgress(0);
    setBulkFailed(0);

    try {
      const volunteersPayload = toSend.map(v => {
        const rawNumber = v.contact.replace(/\D/g, '');
        const formattedNumber = rawNumber.startsWith('55') ? rawNumber : `55${rawNumber}`;
        return {
          id: v.id,
          name: v.name,
          contact: formattedNumber,
          number: formattedNumber,
          message: formatMessage(currentTemplate.text, v),
        };
      });

      // Começa pelo servidor (função 'whatsapp', ação 'bulk_start'): ela repassa a lista e o nome
      // da instância para a função bulk-notify, que usa a chave do WhatsApp guardada no servidor.
      // A chave não passa pelo navegador nem fica salva no job.
      const data = await callBulk('bulk_start', {
        volunteers: volunteersPayload,
        filterMonth,
        filterYear,
        sendInterval,
        evolution_instance: evolutionInstance,
        instance: evolutionInstance,
        template_text: currentTemplate.text,
        // Registro em whatsapp_envios: quem já recebeu este modelo hoje é pulado pelo servidor
        template_id: currentTemplate.id,
        church_id: churchId,
        skip_already_sent: true
      });

      if (!data?.jobId) {
        throw new Error(data?.error || 'Falha ao iniciar o job de envio');
      }

      setCurrentJobId(data.jobId);
      showToast(`Job iniciado no servidor! ID: ${data.jobId.slice(0, 8)}...`, 'success');
      startPolling(data.jobId);

    } catch (err) {
      console.error('Erro ao iniciar envio em massa:', err);
      showToast(`Erro: ${err.message}`, 'error');
      setIsBulkSending(false);
    }
  };

  const startPolling = (jobId) => {
    if (pollingRef.current) clearInterval(pollingRef.current);

    pollingRef.current = setInterval(async () => {
      try {
        const job = await callBulk('bulk_status', { jobId });
        if (!job || typeof job.sent !== 'number') {
          console.error('Erro no polling: resposta inesperada', job);
          return;
        }

        setBulkProgress(job.sent + job.failed);
        setBulkFailed(job.failed);
        setBulkTotal(job.total);

        if (job.status === 'completed' || job.status === 'cancelled' || job.status === 'error') {
          clearInterval(pollingRef.current);
          pollingRef.current = null;
          setIsBulkSending(false);
          setCurrentJobId(null);
          setSelectedVolIds([]);
          fetchTodaySends(); // atualiza os selos de "Enviado hoje"

          if (job.status === 'completed') {
            showToast(`Envio concluído! ${job.sent} enviados, ${job.failed} falhas.`, 'success');
          } else if (job.status === 'cancelled') {
            showToast('Envio interrompido.', 'warning');
          } else {
            showToast('Erro no processo de envio.', 'error');
          }
        }
      } catch (err) {
        console.error('Erro no polling:', err);
      }
    }, 3000);
  };

  const handleBulkCancel = async () => {
    if (!currentJobId) return;
    try {
      await callBulk('bulk_cancel', { jobId: currentJobId });
      showToast('Solicitação de cancelamento enviada...', 'success');
    } catch (err) {
      showToast('Erro ao cancelar.', 'error');
    }
  };

  // Ao abrir a página, confere uma vez (sem mostrar nada) se o WhatsApp da igreja está conectado.
  // Se estiver desconectado, ou se a conexão não existir no servidor, mostra um aviso.
  useEffect(() => {
    if (!evolutionInstance) return undefined;
    let alive = true;
    callWhatsApp('connection_state', { instance: evolutionInstance }).then((response) => {
      if (!alive || response.error) return; // sessão expirada / servidor fora: não avisa nada
      let state = null;
      if (response.ok) state = response.data?.instance?.state === 'open' ? 'open' : (response.data?.instance?.state === 'close' ? 'close' : null);
      else if (response.status === 404) state = 'missing';
      if (!state) return;
      setConnectionStatus(state);
      if (state !== 'open') setShowConnModal(true);
    });
    return () => { alive = false; };
  }, [evolutionInstance]);

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, gap: '1.25rem' }}>
      
      <style>{WA_PAGE_CSS}</style>

      {/* CABEÇALHO */}
      <div className="wa-head">
        <div className="wa-head-title">
          <div className="wa-head-icon">
            <Bell size={24} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h2>Notificações de Voluntários</h2>
            <p>Gestão de avisos e lembretes via WhatsApp</p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', maxWidth: '100%' }}>
          <div className="wa-tabs">
            {[
              { id: 'pending', label: 'Lista', icon: <Clock size={16} /> },
              { id: 'mass', label: 'Envio em Massa', icon: <Users size={16} /> },
              { id: 'templates', label: 'Modelos', icon: <MessageSquare size={16} /> }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`wa-tab${activeTab === tab.id ? ' active' : ''}`}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* CONTEÚDO DINÂMICO POR ABA */}
      <div style={{ flex: 1, overflowY: activeTab === 'templates' ? 'hidden' : 'auto', display: 'flex', flexDirection: 'column', gap: '1.5rem', minHeight: 0 }}>


      {/* Content */}
        {activeTab === 'pending' && (
          <div className="animate-slide-up card" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0, borderRadius: '16px' }}>
            <div className="wa-bar" style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid #262626', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#141414', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem 1.5rem', flexWrap: 'wrap', minWidth: 0 }}>
                <span style={{ fontWeight: 700, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#ffffff' }}>
                  Pendentes em {months.find(m => m.value === filterMonth)?.label}
                  <span className="badge badge-blue" style={{ fontSize: '0.85rem', padding: '0.3rem 0.8rem', borderRadius: '10px' }}>{pendingVolunteers.length}</span>
                </span>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                   {/* Filtro de Mês */}
                   <div style={{ position: 'relative' }}>
                    <button
                      type="button"
                      onClick={() => setDropdownOpen(dropdownOpen === 'month' ? null : 'month')}
                      className={`ts-select${dropdownOpen === 'month' ? ' open' : ''}`}
                      style={{ minWidth: '130px' }}
                    >
                      {months.find(m => m.value === filterMonth)?.label}
                      <ChevronDown size={14} />
                    </button>
                    {dropdownOpen === 'month' && (
                      <div className="ts-menu" style={{ width: '160px', maxHeight: '240px' }}>
                        {months.map(m => (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => { setFilterMonth(m.value); setDropdownOpen(null); }}
                            className={`ts-menu-item${filterMonth === m.value ? ' selected' : ''}`}
                            style={{ width: '100%', textAlign: 'left', border: 'none', display: 'block' }}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Filtro de Ano */}
                  <div style={{ position: 'relative' }}>
                    <button
                      type="button"
                      onClick={() => setDropdownOpen(dropdownOpen === 'year' ? null : 'year')}
                      className={`ts-select${dropdownOpen === 'year' ? ' open' : ''}`}
                      style={{ minWidth: '92px' }}
                    >
                      {filterYear}
                      <ChevronDown size={14} />
                    </button>
                    {dropdownOpen === 'year' && (
                      <div className="ts-menu" style={{ width: '110px' }}>
                        {years.map(y => (
                          <button
                            key={y.value}
                            type="button"
                            onClick={() => { setFilterYear(y.value); setDropdownOpen(null); }}
                            className={`ts-menu-item${filterYear === y.value ? ' selected' : ''}`}
                            style={{ width: '100%', textAlign: 'left', border: 'none', display: 'block' }}
                          >
                            {y.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="wa-search" style={{ width: '280px', maxWidth: '100%' }}>
                  <Search size={18} style={{ flexShrink: 0 }} />
                  <input
                    type="text"
                    placeholder="Pesquisar voluntário..."
                    value={searchVolunteer}
                    onChange={(e) => setSearchVolunteer(e.target.value)}
                    style={{ fontWeight: 500 }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, maxWidth: '100%' }}>
                <span style={{ fontSize: '0.75rem', color: '#a3a3a3', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>MODELO:</span>
                <div style={{ position: 'relative', minWidth: 0 }}>
                  <button
                    type="button"
                    onClick={() => setDropdownOpen(dropdownOpen === 'template' ? null : 'template')}
                    className={`ts-select${dropdownOpen === 'template' ? ' open' : ''}`}
                    style={{ minWidth: 'min(220px, 100%)', maxWidth: '100%', padding: '0.55rem 1rem', fontSize: '0.88rem', fontWeight: 700 }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{currentTemplate.name}</span>
                    <ChevronDown size={16} />
                  </button>
                  {dropdownOpen === 'template' && (
                    <div className="ts-menu" style={{ left: 'auto', right: 0 }}>
                      {templates.filter(t => t.id !== 'welcome' && t.id !== 'tithe_receipt').map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => { setSelectedTemplateId(t.id); setDropdownOpen(null); }}
                          className={`ts-menu-item${selectedTemplateId === t.id ? ' selected' : ''}`}
                          style={{ width: '100%', textAlign: 'left', border: 'none', display: 'block' }}
                        >
                          {t.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>


            <div className="table-container" style={{ flex: 1, overflowY: 'auto', border: 'none', borderRadius: 0 }}>
              {isFutureMonth ? (
                <div style={{ padding: '4rem 2rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
                  <Calendar size={48} style={{ color: 'var(--text-muted)', opacity: 0.3 }} />
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-dark)' }}>Este mês ainda não chegou</h3>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Não é possível ter pendentes em meses futuros.</p>
                  </div>
                </div>
              ) : pendingVolunteers.length > 0 ? (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Voluntário</th>
                      <th className="wa-hide-sm">Contato</th>
                      <th className="wa-hide-sm">Departamentos</th>
                      <th style={{ textAlign: 'right' }}>Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingVolunteers.map(vol => (
                      <tr key={vol.id}>
                        <td className="font-bold">
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                            <span>{vol.name}</span>
                            <span className="wa-show-sm" style={{ fontSize: '0.8rem', fontWeight: 500, color: '#a3a3a3' }}>{vol.contact || 'Sem contato'}</span>
                            <SendBadge
                              info={sendsByVolunteer.get(vol.id)}
                              title={sendsByVolunteer.get(vol.id) ? `Modelo: ${templateName(sendsByVolunteer.get(vol.id).modelo)}` : undefined}
                            />
                          </div>
                        </td>
                        <td className="wa-hide-sm" style={{ whiteSpace: 'nowrap' }}>{vol.contact || <span className="text-muted">Sem contato</span>}</td>
                        <td className="wa-hide-sm">
                          <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                            {vol.departmentIds?.map(id => {
                              const dept = departments?.find(d => d.id === id);
                              return dept ? (
                                <span key={id} className="badge badge-blue" style={{ fontSize: '0.65rem', padding: '0.1rem 0.6rem' }}>
                                  {dept.name}
                                </span>
                              ) : null;
                            })}
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            className={`btn ${status[vol.id] === 'success' ? 'btn-success' : status[vol.id] === 'error' ? 'btn-danger' : 'btn-primary'}`}
                            style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem', minWidth: '120px', gap: '0.5rem', borderRadius: '10px', whiteSpace: 'nowrap' }}
                            onClick={() => sendNotification(vol)}
                            disabled={sendingId === vol.id || !vol.contact || isBulkSending}
                          >
                            {sendingId === vol.id ? (
                              <>
                                <Loader2 size={16} className="animate-spin" />
                                Enviando...
                              </>
                            ) : status[vol.id] === 'success' ? (
                              <>
                                <CheckCircle size={16} />
                                Enviado!
                              </>
                            ) : status[vol.id] === 'error' ? (
                              <>
                                <AlertCircle size={16} />
                                Erro no Envio
                              </>
                            ) : (
                              <>
                                <Send size={16} />
                                Notificar
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <CheckCircle size={48} style={{ margin: '0 auto 1rem', color: '#22c55e', opacity: 0.6 }} />
                  <p style={{ fontSize: '1.1rem', fontWeight: 600 }}>Nenhuma pendência encontrada!</p>
                  <p>Todos os voluntários deste período já contribuíram.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'mass' && (
          <div className="mass-send-wrap" style={{ padding: 0, height: '100%', display: 'flex', gap: '1.5rem', overflow: 'hidden' }}>
            {/* No celular: uma coluna (configuração em cima, lista embaixo) */}
            <style>{`
              @media (max-width: 820px) {
                .mass-send-wrap { height: auto !important; overflow: visible !important; }
                .mass-send-row { flex-direction: column; min-width: 0; width: 100%; }
                .mass-send-side { width: 100% !important; min-width: 0; overflow: visible !important; padding-right: 0 !important; }
                .mass-send-list { min-height: 420px; }
                .mass-send-list-head { padding: 1rem !important; }
                .mass-send-list-head .wa-btn-2 { white-space: normal; text-align: center; }
              }
            `}</style>
            <div className="mass-send-row" style={{ display: 'flex', gap: '1.5rem', flex: 1, minHeight: 0 }}>
              
              {/* Sidebar de Configuração de Envio */}
              <div className="mass-send-side" style={{ width: '340px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '1.25rem', overflowY: 'auto', paddingRight: '0.25rem' }}>
                
                <div style={{ padding: '1.75rem 1.5rem', borderRadius: '16px', border: '1px solid #2e2e2e', background: '#141414', textAlign: 'center', boxShadow: 'none' }}>
                  <div style={{ background: '#262626', color: '#ffffff', width: '56px', height: '56px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
                    <Send size={26} />
                  </div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '0.5rem', letterSpacing: '-0.01em', color: '#ffffff' }}>Envio em Massa</h3>
                  <p style={{ color: '#a3a3a3', fontSize: '0.85rem', lineHeight: 1.6, margin: 0 }}>
                    Selecione os destinatários para disparar as notificações automáticas via servidor.
                  </p>
                </div>

                <div style={{ padding: '1.5rem', borderRadius: '16px', border: '1px solid #2e2e2e', background: '#141414', display: 'flex', flexDirection: 'column', gap: '1.25rem', boxShadow: 'none' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '0.5rem', display: 'block', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Público-alvo:</label>
                    <div style={{ position: 'relative' }}>
                      <button
                        type="button"
                        onClick={() => setDropdownOpen(dropdownOpen === 'target' ? null : 'target')}
                        className={`ts-select${dropdownOpen === 'target' ? ' open' : ''}`}
                        style={{ width: '100%', padding: '0.7rem 1rem', fontSize: '0.9rem', fontWeight: 700 }}
                      >
                        <span>
                          {targetAudience === 'pending' ? 'Voluntários Pendentes' : 
                           targetAudience === 'paid' ? 'Dizimistas (Já Contribuíram)' : 
                           'Todos os Voluntários'}
                        </span>
                        <ChevronDown size={16} />
                      </button>
                      {dropdownOpen === 'target' && (
                        <div className="ts-menu" style={{ right: 0 }}>
                          {[
                            { value: 'pending', label: 'Voluntários Pendentes' },
                            { value: 'paid', label: 'Dizimistas (Já Contribuíram)' },
                            { value: 'all', label: 'Todos os Voluntários' }
                          ].map(opt => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => { setTargetAudience(opt.value); setSelectedVolIds([]); setDropdownOpen(null); }}
                              className={`ts-menu-item${targetAudience === opt.value ? ' selected' : ''}`}
                              style={{ width: '100%', textAlign: 'left', border: 'none', display: 'block' }}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '0.5rem', display: 'block', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Modelo de Mensagem:</label>
                    <div style={{ position: 'relative' }}>
                      <button
                        type="button"
                        onClick={() => setDropdownOpen(dropdownOpen === 'mass-template' ? null : 'mass-template')}
                        className={`ts-select${dropdownOpen === 'mass-template' ? ' open' : ''}`}
                        style={{ width: '100%', padding: '0.7rem 1rem', fontSize: '0.9rem', fontWeight: 700 }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentTemplate.name}</span>
                        <ChevronDown size={16} />
                      </button>
                      {dropdownOpen === 'mass-template' && (
                        <div className="ts-menu" style={{ right: 0, maxHeight: '220px' }}>
                          {templates.filter(t => t.id !== 'welcome' && t.id !== 'tithe_receipt').map(t => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => { setSelectedTemplateId(t.id); setDropdownOpen(null); }}
                              className={`ts-menu-item${selectedTemplateId === t.id ? ' selected' : ''}`}
                              style={{ width: '100%', textAlign: 'left', border: 'none', display: 'block' }}
                            >
                              {t.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '0.5rem', display: 'block', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Intervalo (segundos):</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <input 
                        type="range" min="1" max="60" 
                        value={sendInterval} 
                        onChange={(e) => setSendInterval(parseInt(e.target.value))}
                        style={{ flex: 1, accentColor: '#ffffff' }}
                      />
                      <span style={{ fontWeight: 700, color: '#ffffff', minWidth: '35px', fontSize: '0.9rem', fontVariantNumeric: 'tabular-nums' }}>{sendInterval}s</span>
                    </div>
                  </div>

                  {isBulkSending ? (
                    <div style={{ padding: '1.25rem', background: '#1c1c1c', borderRadius: '14px', border: '1px solid #2e2e2e' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                        <Loader2 size={18} className="animate-spin" color="#ffffff" />
                        <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#ffffff' }}>Processando envio...</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: 700, color: '#d4d4d4' }}>
                        <span>Progresso</span>
                        <span style={{ color: '#ffffff', fontVariantNumeric: 'tabular-nums' }}>{bulkProgress} / {bulkTotal}</span>
                      </div>
                      <div style={{ width: '100%', height: '8px', background: '#262626', borderRadius: '8px', overflow: 'hidden' }}>
                        <div style={{ width: `${bulkTotal > 0 ? (bulkProgress / bulkTotal) * 100 : 0}%`, height: '100%', background: '#ffffff', transition: 'width 0.6s ease' }}></div>
                      </div>
                      <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                        <div style={{ flex: 1, padding: '0.75rem', background: 'rgba(34,197,94,0.12)', borderRadius: '12px', textAlign: 'center', border: '1px solid rgba(34,197,94,0.3)' }}>
                          <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#86efac' }}>{bulkProgress - bulkFailed}</div>
                          <div style={{ fontSize: '0.6rem', color: '#86efac', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Sucesso</div>
                        </div>
                        <div style={{ flex: 1, padding: '0.75rem', background: 'rgba(239,68,68,0.12)', borderRadius: '12px', textAlign: 'center', border: '1px solid rgba(239,68,68,0.3)' }}>
                          <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fca5a5' }}>{bulkFailed}</div>
                          <div style={{ fontSize: '0.6rem', color: '#fca5a5', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Falhas</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleBulkCancel}
                        style={{ marginTop: '1.25rem', width: '100%', padding: '0.75rem', borderRadius: '12px', fontSize: '0.85rem', background: 'rgba(239,68,68,0.12)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.35)', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                      >
                        <X size={16} /> Parar Envio
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={startBulkSend}
                      disabled={massToSend.length === 0}
                      className="ts-btn-primary"
                      style={{
                        padding: '0.9rem 1rem', fontSize: '0.95rem', fontWeight: 700, gap: '0.6rem', borderRadius: '12px',
                        color: '#000000', border: 'none', cursor: massToSend.length === 0 ? 'default' : 'pointer', boxShadow: 'none',
                        display: 'flex', width: '100%', opacity: massToSend.length === 0 ? 0.5 : 1
                      }}
                    >
                      <Send size={18} /> Iniciar para {massToSend.length}
                    </button>
                  )}
                </div>
              </div>

              {/* Lista de Destinatários */}
              <div className="card mass-send-list" style={{ flex: 1, borderRadius: '16px', display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0, minWidth: 0 }}>
                <div className="mass-send-list-head" style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid #262626', background: '#141414', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={isBulkSending}
                        onClick={() => setSelectedVolIds(massVisibleMissingIds)}
                        className="wa-btn-2"
                        style={selectButtonStyle}
                      >
                        Selecionar os que faltam
                      </button>
                      <button
                        type="button"
                        disabled={isBulkSending}
                        onClick={() => setSelectedVolIds(massVisibleMissingIds.slice(0, 30))}
                        className="wa-btn-2"
                        style={{ ...selectButtonStyle, borderColor: '#ffffff' }}
                      >
                        Selecionar os próximos 30 que faltam
                      </button>
                      {selectedVolIds.length > 0 && (
                        <button
                          type="button"
                          disabled={isBulkSending}
                          onClick={() => setSelectedVolIds([])}
                          style={{ ...selectButtonStyle, border: 'none', background: 'transparent', color: '#a3a3a3', fontFamily: 'inherit' }}
                        >
                          Limpar seleção
                        </button>
                      )}
                      <span style={{ fontSize: '0.8rem', color: '#d4d4d4', fontWeight: 700, background: '#1c1c1c', padding: '0.3rem 0.75rem', borderRadius: '10px', border: '1px solid #2e2e2e', whiteSpace: 'nowrap' }}>
                        {massToSend.length} selecionados
                      </span>
                    </div>

                    <div className="wa-search" style={{ width: '280px', maxWidth: '100%' }}>
                      <Search size={18} style={{ flexShrink: 0 }} />
                      <input
                        type="text"
                        placeholder="Filtrar por nome..."
                        value={searchMassVolunteer}
                        onChange={(e) => setSearchMassVolunteer(e.target.value)}
                        style={{ fontSize: '0.85rem', fontWeight: 600 }}
                      />
                    </div>
                  </div>

                  {/* Onde parou hoje, com o modelo escolhido */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.85rem', fontWeight: 600, color: '#ffffff' }}>
                    <span style={{ color: '#a3a3a3' }}>Hoje, com este modelo:</span>
                    <span style={{ color: '#86efac', fontWeight: 700 }}>{massSentCount} enviados</span>
                    <span style={{ color: '#737373' }}>·</span>
                    <span style={{ fontWeight: 700 }}>{massMissing.length} faltam</span>
                    <span style={{ color: '#737373' }}>·</span>
                    <span style={{ color: massFailedCount > 0 ? '#fca5a5' : '#a3a3a3', fontWeight: 700 }}>{massFailedCount} falharam</span>
                    {todaySends.error && (
                      <span style={{ color: '#fca5a5', fontSize: '0.78rem', fontWeight: 600 }}>(não foi possível ler os envios de hoje)</span>
                    )}
                  </div>
                </div>

                <div className="custom-scrollbar" style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.5rem' }}>
                  {(() => {
                    const filtered = massVisible;

                    if (filtered.length > 0) {
                      return (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '0.75rem' }}>
                          {filtered.map(vol => {
                            const sentInfo = sendsForTemplate.get(vol.id);
                            const done = sentInfo?.status === 'enviado';
                            const checked = !done && selectedIdSet.has(vol.id);
                            return (
                              <div
                                key={vol.id}
                                title={done ? 'Já recebeu este modelo hoje' : undefined}
                                onClick={() => {
                                  if (isBulkSending || done) return;
                                  setSelectedVolIds(prev => prev.includes(vol.id) ? prev.filter(id => id !== vol.id) : [...prev, vol.id]);
                                }}
                                style={{
                                  display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.9rem 1rem', borderRadius: '14px', transition: 'background-color 0.2s, border-color 0.2s',
                                  cursor: done || isBulkSending ? 'default' : 'pointer',
                                  background: checked ? 'rgba(255,255,255,0.08)' : (done ? '#141414' : '#1c1c1c'),
                                  border: `1px solid ${checked ? '#ffffff' : '#2e2e2e'}`,
                                  boxShadow: 'none',
                                  opacity: done ? 0.75 : 1
                                }}
                              >
                                <div style={{
                                  width: '20px', height: '20px', borderRadius: '6px', flexShrink: 0,
                                  border: `2px solid ${checked ? '#ffffff' : (done ? 'rgba(34,197,94,0.45)' : '#404040')}`,
                                  background: checked ? '#ffffff' : (done ? 'rgba(34,197,94,0.12)' : 'transparent'),
                                  display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box'
                                }}>
                                  {checked && <CheckCircle size={14} color="#000000" />}
                                  {done && <CheckCircle size={14} color="#86efac" />}
                                </div>
                                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#ffffff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{vol.name}</div>
                                  <div style={{ fontSize: '0.75rem', color: '#a3a3a3', fontWeight: 600 }}>{vol.contact}</div>
                                  <SendBadge info={sentInfo} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    } else {
                      return (
                        <div style={{ padding: '4rem 2rem', textAlign: 'center', color: '#a3a3a3' }}>
                          <Users size={48} style={{ margin: '0 auto 1rem', opacity: 0.3 }} />
                          <p style={{ fontSize: '1rem', fontWeight: 700 }}>Nenhum voluntário encontrado para os filtros atuais.</p>
                        </div>
                      );
                    }
                  })()}
                </div>
              </div>
            </div>
          </div>
        )}



        {activeTab === 'templates' && (
          <div className="animate-slide-up wa-tpl">
            {/* SIDEBAR DE MODELOS */}
            <div className="wa-tpl-side">
              <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid #262626' }}>
                <h3 style={{ fontWeight: 700, fontSize: '1rem', margin: 0, color: '#ffffff' }}>Meus Modelos</h3>
                <p style={{ fontSize: '0.75rem', color: '#a3a3a3', margin: '0.15rem 0 0' }}>Selecione para editar</p>
              </div>
              <div className="wa-tpl-list" style={{ flex: 1, overflowY: 'auto', padding: '0.75rem' }}>
                {templates.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTemplateId(t.id)}
                    className={`wa-tpl-item${selectedTemplateId === t.id ? ' active' : ''}`}
                    style={{ padding: '0.85rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}
                  >
                    <span style={{ fontWeight: 700, fontSize: '0.85rem', letterSpacing: '-0.01em' }}>{t.name}</span>
                    <span style={{ fontSize: '0.72rem', color: '#a3a3a3', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {t.text}
                    </span>
                  </button>
                ))}
              </div>
              
              <div style={{ padding: '1rem 1.25rem', borderTop: '1px solid #262626' }}>
                <button
                  type="button"
                  onClick={() => {
                    const template = templates.find(t => t.id === selectedTemplateId) || templates[0];
                    saveTemplateToDb(template.id, template.name, template.text);
                    showToast('Modelo salvo com sucesso!', 'success');
                  }}
                  className="ts-btn-primary"
                  style={{ width: '100%', padding: '0.8rem', fontSize: '0.9rem', display: 'flex', gap: '0.5rem' }}
                >
                  <Save size={18} />
                  Salvar Alterações
                </button>
              </div>
            </div>

            {/* AREA DO EDITOR */}
            <div className="wa-tpl-editor">
              {(() => {
                const template = templates.find(t => t.id === selectedTemplateId) || templates[0];
                return (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem 1rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                      <div style={{ minWidth: 0 }}>
                        <h4 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: '#ffffff' }}>{template.name}</h4>
                        <span style={{ fontSize: '0.8rem', color: '#a3a3a3' }}>ID: {template.id}</span>
                      </div>

                      <div style={{ position: 'relative' }}>
                        <button
                          type="button"
                          onClick={() => setDropdownOpen(dropdownOpen === 'vars' ? null : 'vars')}
                          className="wa-btn-2"
                          style={{ padding: '0.6rem 1.1rem', fontSize: '0.85rem', fontWeight: 700, borderColor: dropdownOpen === 'vars' ? '#ffffff' : undefined }}
                        >
                          <Zap size={16} />
                          Inserir Variável
                          <ChevronDown size={14} style={{ color: '#a3a3a3', transform: dropdownOpen === 'vars' ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />
                        </button>

                        {dropdownOpen === 'vars' && (
                          <div className="ts-menu" style={{ left: 'auto', right: 0, width: '240px', maxHeight: 'none' }}>
                            {[
                              { label: 'Nome do Voluntário', var: '{{nome}}' },
                              { label: 'Mês de Referência', var: '{{mes}}' },
                              { label: 'Ano de Referência', var: '{{ano}}' },
                              { label: 'Departamentos', var: '{{departamentos}}' },
                              { label: 'Valor da Contribuição', var: '{{valor}}' },
                              { label: 'Data da Contribuição', var: '{{data}}' }
                            ].map(v => (
                              <button
                                key={v.var}
                                onClick={() => {
                                  const newText = template.text + ' ' + v.var;
                                  updateTemplateText(template.id, newText);
                                  saveTemplateToDb(template.id, template.name, newText);
                                  setDropdownOpen(null);
                                }}
                                type="button"
                                className="ts-menu-item"
                                style={{ width: '100%', border: 'none', textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}
                              >
                                <span>{v.label}</span>
                                <code style={{ fontSize: '0.7rem', color: '#a3a3a3', fontWeight: 700 }}>{v.var}</code>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                      <textarea
                        value={template.text}
                        onChange={(e) => updateTemplateText(template.id, e.target.value)}
                        placeholder="Escreva sua mensagem aqui..."
                        className="wa-input"
                        style={{
                          flex: 1, minHeight: '200px', width: '100%', padding: '1.25rem',
                          borderRadius: '14px', fontSize: '1rem', resize: 'vertical', lineHeight: '1.6'
                        }}
                        onBlur={(e) => {
                          saveTemplateToDb(template.id, template.name, e.target.value);
                        }}
                      />

                      <div className="wa-preview">
                        <div className="wa-preview-title">
                          <CheckCircle size={16} />
                          PRÉ-VISUALIZAÇÃO (EXEMPLO)
                        </div>
                        <div style={{ fontSize: '0.95rem', color: '#d4d4d4', whiteSpace: 'pre-wrap', fontStyle: 'italic', lineHeight: '1.6', overflowWrap: 'anywhere' }}>
                          {formatMessage(template.text, volunteers[0] || { name: 'João Silva', departmentIds: [] })}
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}

      </div>

      {/* Aviso ao abrir a página com o WhatsApp desconectado (via Portal para cobrir a tela inteira) */}
      {showConnModal && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowConnModal(false); }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            overflowY: 'auto',
            zIndex: 99999,
            padding: '1rem',
            color: 'var(--text-dark)'
          }}
        >
          <div className="card animate-fade-in" style={{ width: '100%', maxWidth: '460px', margin: 'auto', padding: '1.5rem', borderRadius: '16px', background: '#141414', border: '1px solid #2e2e2e', boxShadow: '0 24px 60px rgba(0,0,0,0.6)', display: 'flex', flexDirection: 'column', gap: '1rem', position: 'relative' }}>
            <button
              type="button"
              onClick={() => setShowConnModal(false)}
              aria-label="Fechar"
              style={{ position: 'absolute', top: '0.75rem', right: '0.75rem', width: '34px', height: '34px', borderRadius: '50%', border: 'none', background: '#262626', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
            >
              <X size={18} color="#a3a3a3" />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingRight: '2.5rem' }}>
              <div style={{ background: '#262626', color: '#ffffff', width: '40px', height: '40px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Send size={20} />
              </div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>WhatsApp da igreja</h2>
            </div>

            <p style={{ margin: 0, fontSize: '0.88rem', color: '#fca5a5', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '12px', padding: '0.75rem 0.9rem', lineHeight: 1.5 }}>
              {connectionStatus === 'missing'
                ? 'A conexão do WhatsApp desta igreja não foi encontrada no servidor. As mensagens não são enviadas. Fale com o suporte técnico.'
                : 'O WhatsApp da igreja está desconectado. As mensagens não são enviadas até conectar de novo.'}
            </p>

            <Link
              to="/whatsapp"
              className="ts-btn-primary"
              style={{ width: '100%', padding: '0.8rem', borderRadius: '12px', fontWeight: 700, fontSize: '0.9rem', boxSizing: 'border-box' }}
            >
              Gerenciar conexão
            </Link>

            <p style={{ fontSize: '0.75rem', color: '#737373', textAlign: 'center', borderTop: '1px solid #262626', paddingTop: '0.75rem', margin: 0 }}>
              Você pode fechar este aviso para continuar usando o sistema.
            </p>
          </div>
        </div>,
        document.body
      )}
      {/* Custom Toast Notification */}
      {toast.visible && createPortal(
        <div style={{ position: 'fixed', top: '1rem', right: '1rem', zIndex: 100000, animation: 'slideInRight 0.3s ease-out' }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: '0.75rem',
            padding: '1rem 1.25rem', borderRadius: '12px', background: '#1c1c1c', border: '1px solid #2e2e2e',
            boxShadow: '0 12px 32px rgba(0,0,0,0.6)', maxWidth: 'calc(100vw - 2rem)', boxSizing: 'border-box',
            borderLeft: `4px solid ${toast.type === 'error' ? '#ef4444' : toast.type === 'warning' ? '#f59e0b' : '#22c55e'}`
          }}>
            {toast.type === 'error' ? <AlertCircle size={20} style={{ color: '#f87171', flexShrink: 0 }} /> : <CheckCircle size={20} style={{ color: toast.type === 'warning' ? '#fcd34d' : '#86efac', flexShrink: 0 }} />}
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#ffffff' }}>{toast.message}</span>
            <button onClick={() => setToast(prev => ({ ...prev, visible: false }))} className="btn-close" style={{ marginLeft: '1rem', padding: '0.4rem' }}>
              <X size={16} color="var(--text-muted)" />
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Custom Confirmation Modal */}
      {confirmModal.visible && createPortal(
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100001 }}>
          <div className="card animate-scale-in" style={{ maxWidth: '400px', width: '90%', padding: '2rem', textAlign: 'center', background: '#141414', border: '1px solid #2e2e2e', borderRadius: '16px', boxShadow: '0 24px 60px rgba(0,0,0,0.6)' }}>
            <div style={{ background: '#262626', color: '#ffffff', width: '56px', height: '56px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
              <AlertCircle size={28} />
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.75rem', color: '#ffffff' }}>Confirmar Ação</h3>
            <p style={{ color: '#a3a3a3', marginBottom: '2rem', fontSize: '0.95rem', lineHeight: 1.5 }}>{confirmModal.message}</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <button
                className="btn btn-outline"
                onClick={() => setConfirmModal({ visible: false, message: '', onConfirm: null })}
                style={{ padding: '0.75rem', borderRadius: '12px', justifyContent: 'center' }}
              >
                Cancelar
              </button>
              <button
                className="btn btn-primary"
                onClick={confirmModal.onConfirm}
                style={{ padding: '0.75rem', borderRadius: '12px', justifyContent: 'center' }}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default Notifications;
