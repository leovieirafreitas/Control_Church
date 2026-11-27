import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useChurch } from '../context/ChurchContext';
import { supabase } from '../lib/supabase';
import DatePicker from '../components/DatePicker';
import {
  CheckCircle, AlertCircle, Loader2, Users, RefreshCw, UserCheck, Radio,
  Clock, Sparkles, MessageSquare,
  Zap, ShieldCheck, Mail, Send, Bell, ExternalLink, Calendar
} from 'lucide-react';
import Dropdown from '../components/Dropdown';
import { callWhatsApp, getConnectedNumber } from '../utils/whatsapp';
import { PUBLIC_URL } from '../utils/publicUrl';
import { Link } from 'react-router-dom';

// Nome do arquivo do vídeo a partir do endereço salvo
const videoNameFromUrl = (url) => {
  try {
    return decodeURIComponent(String(url).split('?')[0].split('/').pop() || '') || url;
  } catch {
    return url;
  }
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

// Selo de situação na lista do envio em massa (cores para fundo escuro)
const statusPill = (bg, color) => ({
  display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.2rem 0.55rem', fontSize: '0.7rem', fontWeight: 700,
  width: 'fit-content', borderRadius: '999px', background: bg, color, whiteSpace: 'nowrap'
});

const NotificationsVisitors = () => {
  const { activeChurch } = useChurch();

  // -- View States --
  const [activeTab, setActiveTab] = useState('templates');
  const [massSendSubTab, setMassSendSubTab] = useState('visitors');
  const [selectedTemplateId, setSelectedTemplateId] = useState('welcome_visitor');

  const [sundayVisitors, setSundayVisitors] = useState([]);
  const [followupVisitors, setFollowupVisitors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState({ total: 0, sent: 0, failed: 0, done: false });
  const [selectedIds, setSelectedIds] = useState([]);
  // Data de hoje no fuso de Manaus (UTC-4) — evita mostrar amanhã após as 20h em UTC
  const [selectedDate, setSelectedDate] = useState(
    new Date().toLocaleDateString('en-CA', { timeZone: 'America/Manaus' }) // retorna YYYY-MM-DD
  );

  // -- Settings --
  const [visitorSendInterval, setVisitorSendInterval] = useState(10);
  const [evolutionInstance, setEvolutionInstance] = useState(''); // vem de church_settings.evolution_instance (a chave fica só no servidor)
  const [autoScheduleEnabled, setAutoScheduleEnabled] = useState(false);
  const [sundayVideoUrl, setSundayVideoUrl] = useState('');
  const [sundayMsg, setSundayMsg] = useState(`Olá, {{nome}}! 👋\nQue alegria ter você conosco recentemente! ✨\n\nPreparamos um vídeo especial de boas-vindas para você. Assista aqui:\n{{video}}\n\nSeja muito bem-vindo(a) à nossa família! 🔥🙏`);
  const [sundayCoordMsg, setSundayCoordMsg] = useState(`🚨 *NOVO VISITANTE REGISTRADO* 🚨\n\n👤 *Nome:* {{nome}}\n📱 *Telefone:* {{telefone}}\n📍 *Bairro:* {{bairro}}\n💍 *Estado Civil:* {{estado_civil}}\n🎂 *Idade:* {{idade}}\n\nPor favor, faça o acompanhamento deste visitante o quanto antes! 🏃💨\n{{unidade}}`);
  const [coordCheckMsg, setCoordCheckMsg] = useState(`Olá, {{nome}}! 👋\nTudo bem? Aqui é da Equipe Chama Church. 🔥\n\nGostaríamos de saber: o coordenador {{coordenador}} já entrou em contato com você? 😊\nQueremos garantir que você esteja sendo muito bem acompanhado(a)!\n\nPor favor, confirme clicando no link abaixo:\n👇\n{{confirmar}}\n\nDeus te abençoe! 🙏`);
  const [systemAlertMsg, setSystemAlertMsg] = useState(() => {
    let saved = localStorage.getItem('system_alert_msg') || `*ALERTA DE CONTINGÊNCIA*\n\nNovo visitante em bairro *sem coordenador* mapeado!\n\nNome: *{{nome}}*\nTelefone: {{telefone}}\nBairro: {{bairro}}\nEstado Civil: {{estado_civil}}\nIdade: {{idade}}\nUnidade: {{unidade}}\n\nO contato foi salvo na "fila de espera" do sistema. Por favor, atribua um coordenador manualmente.`;
    if (saved.includes('{{sexo}}')) {
      saved = saved
        .replace(/🚻 \*Sexo:\* {{sexo}}/g, '💍 *Estado Civil:* {{estado_civil}}\n🎂 *Idade:* {{idade}}')
        .replace(/Sexo: {{sexo}}/g, 'Estado Civil: {{estado_civil}}\nIdade: {{idade}}')
        .replace(/{{sexo}}/g, '{{estado_civil}}, {{idade}} anos');
    }
    return saved;
  });

  // -- UI States --
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const [isVideosOpen, setIsVideosOpen] = useState(false);

  const showToast = (message, type = 'info') => {
    setToast({ visible: true, message, type });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 4000);
  };

  const fetchData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [y, m, d] = selectedDate.split('-').map(Number);
      const startOfDay = new Date(y, m - 1, d, 0, 0, 0, 0);
      const endOfDay = new Date(y, m - 1, d, 23, 59, 59, 999);

      // 1. Visitantes do Dia selecionado
      let todayQuery = supabase
        .from('visitors')
        .select('*, coordenadores(id, name, phone)')
        .gte('created_at', startOfDay.toISOString())
        .lte('created_at', endOfDay.toISOString())
        .order('created_at', { ascending: false });

      if (activeChurch?.id) todayQuery = todayQuery.eq('church_id', activeChurch.id);
      const { data: todayList } = await todayQuery;
      setSundayVisitors(todayList || []);

      // 2. Acompanhamento (Pós-visita)
      let followupQuery = supabase
        .from('visitors')
        .select('*, coordenadores(id, name, phone)')
        .eq('followup_status', 'pending')
        .gte('created_at', startOfDay.toISOString())
        .lte('created_at', endOfDay.toISOString())
        .order('created_at', { ascending: false });

      if (activeChurch?.id) followupQuery = followupQuery.eq('church_id', activeChurch.id);
      const { data: followupList } = await followupQuery;
      setFollowupVisitors(followupList || []);

      // Auto-seleção apenas na carga inicial ou troca de aba (não no intervalo de 1s)
      if (autoScheduleEnabled && massSendSubTab !== 'followup' && !silent) {
        const activeList = todayList || [];
        const pendingIds = activeList
          .filter(v => !v.welcome_sent && v.phone)
          .map(v => v.id);
        setSelectedIds(pendingIds);
      }
    } catch (e) { console.error(e); }
    finally { if (!silent) setLoading(false); }
  };

  const formatPreview = (text) => {
    if (!text) return '';
    let churchId = activeChurch?.id || 'id-da-unidade';
    
    return text
      .replace(/{{nome}}/g, 'João Silva')
      .replace(/{{video}}/g, sundayVideoUrl || 'https://link.com/video')
      .replace(/{{telefone}}/g, '(92) 98888-7777')
      .replace(/{{bairro}}/g, 'Centro')
      .replace(/{{estado_civil}}/g, 'Solteiro(a)')
      .replace(/{{idade}}/g, '25')
      .replace(/{{unidade}}/g, activeChurch?.name || 'Chama Church Sede')
      .replace(/{{coordenador}}/g, 'Pr. Marcos')
      .replace(/{{confirmar}}/g, `${PUBLIC_URL}/confirmar/exemplo-id-123`)
      .replace(/{{feedback}}/g, `${PUBLIC_URL}/pesquisa/${churchId}?visitor_id=exemplo-id-123`);
  };

  const visitorTemplates = [
    {
      id: 'welcome_visitor',
      name: 'Boas-vindas (Visitante)',
      icon: <Sparkles size={18} />,
      text: sundayMsg,
      setText: setSundayMsg,
      vars: [
        { label: 'Nome do Visitante', var: '{{nome}}' },
        { label: 'Link do Vídeo', var: '{{video}}' },
        { label: 'Link de Feedback', var: '{{feedback}}' }
      ],
      premium: `Olá, {{nome}}! 👋\nQue alegria ter você conosco recentemente! ✨\n\nPreparamos um vídeo especial de boas-vindas para você. Assista aqui:\n{{video}}\n\nSeja muito bem-vindo(a) à nossa família! 🔥🙏`
    },
    {
      id: 'coord_alert',
      name: 'Aviso ao Coordenador',
      icon: <Bell size={18} />,
      text: sundayCoordMsg,
      setText: setSundayCoordMsg,
      vars: [
        { label: 'Nome do Visitante', var: '{{nome}}' },
        { label: 'Telefone', var: '{{telefone}}' },
        { label: 'Bairro', var: '{{bairro}}' },
        { label: 'Estado Civil', var: '{{estado_civil}}' },
        { label: 'Idade', var: '{{idade}}' },
        { label: 'Unidade/Igreja', var: '{{unidade}}' }
      ],
      premium: `🚨 *NOVO VISITANTE REGISTRADO* 🚨\n\n👤 *Nome:* {{nome}}\n📱 *Telefone:* {{telefone}}\n📍 *Bairro:* {{bairro}}\n💍 *Estado Civil:* {{estado_civil}}\n🎂 *Idade:* {{idade}}\n\nPor favor, faça o acompanhamento deste visitante o quanto antes! 🏃💨\n{{unidade}}`
    },
    {
      id: 'manual_followup',
      name: 'Acompanhamento',
      icon: <UserCheck size={18} />,
      text: coordCheckMsg,
      setText: setCoordCheckMsg,
      vars: [
        { label: 'Nome do Visitante', var: '{{nome}}' },
        { label: 'Nome do Coordenador', var: '{{coordenador}}' },
        { label: 'Link de Confirmação', var: '{{confirmar}}' }
      ],
      premium: `Olá, {{nome}}! 👋\nTudo bem? Aqui é da Equipe Chama Church. 🔥\n\nGostaríamos de saber: o coordenador {{coordenador}} já entrou em contato com você? 😊\nQueremos garantir que você esteja sendo muito bem acompanhado(a)!\n\nPor favor, confirme clicando no link abaixo:\n👇\n{{confirmar}}\n\nDeus te abençoe! 🙏`
    },
    {
      id: 'system_alert',
      name: 'Aviso (Fila de Espera)',
      icon: <AlertCircle size={18} />,
      text: systemAlertMsg,
      setText: setSystemAlertMsg,
      vars: [
        { label: 'Nome do Visitante', var: '{{nome}}' },
        { label: 'Telefone', var: '{{telefone}}' },
        { label: 'Bairro', var: '{{bairro}}' },
        { label: 'Estado Civil', var: '{{estado_civil}}' },
        { label: 'Idade', var: '{{idade}}' },
        { label: 'Unidade/Igreja', var: '{{unidade}}' }
      ],
      premium: `*ALERTA DE CONTINGÊNCIA*\n\nNovo visitante em bairro *sem coordenador* mapeado!\n\nNome: *{{nome}}*\nTelefone: {{telefone}}\nBairro: {{bairro}}\nEstado Civil: {{estado_civil}}\nIdade: {{idade}}\nUnidade: {{unidade}}\n\nO contato foi salvo na "fila de espera" do sistema. Por favor, atribua um coordenador manualmente.`
    }
  ];

  const fetchSettings = async () => {
    if (!activeChurch?.id) return;
    try {
      // Colunas explícitas: a chave da Evolution nunca é lida pelo navegador
      const { data: list } = await supabase
        .from('church_settings')
        .select('visitor_auto_send_enabled, visitor_video_url, visitor_send_interval, evolution_instance, visitor_welcome_msg, visitor_coord_msg, visitor_coord_check_msg')
        .eq('church_id', activeChurch.id)
        .limit(1);
      const data = list?.[0];

      let instance = '';

      if (data) {
        setAutoScheduleEnabled(data.visitor_auto_send_enabled || false);
        setSundayVideoUrl(data.visitor_video_url || '');
        setVisitorSendInterval(data.visitor_send_interval || 10);

        if (data.evolution_instance) {
          instance = data.evolution_instance;
        } else {
          const slug = activeChurch?.name
            ? activeChurch.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, '_').replace(/__+/g, '_')
            : activeChurch?.id?.substring(0, 8);
          instance = `Control_Church_${slug}`;
        }

        setSundayMsg((data.visitor_welcome_msg || '').replace(/\\n/g, '\n') || `Olá, {{nome}}! 👋\nQue alegria ter você conosco recentemente! ✨\n\nPreparamos um vídeo especial de boas-vindas para você. Assista aqui:\n{{video}}\n\nSeja muito bem-vindo(a) à nossa família! 🔥🙏`);
        let coordMsg = (data.visitor_coord_msg || '').replace(/\\n/g, '\n');
        if (!coordMsg) {
          coordMsg = `🚨 *NOVO VISITANTE REGISTRADO* 🚨\n\n👤 *Nome:* {{nome}}\n📱 *Telefone:* {{telefone}}\n📍 *Bairro:* {{bairro}}\n💍 *Estado Civil:* {{estado_civil}}\n🎂 *Idade:* {{idade}}\n\nPor favor, faça o acompanhamento deste visitante o quanto antes! 🏃💨\n{{unidade}}`;
        } else if (coordMsg.includes('{{sexo}}')) {
          coordMsg = coordMsg
            .replace(/🚻 \*Sexo:\* {{sexo}}/g, '💍 *Estado Civil:* {{estado_civil}}\n🎂 *Idade:* {{idade}}')
            .replace(/Sexo: {{sexo}}/g, 'Estado Civil: {{estado_civil}}\nIdade: {{idade}}')
            .replace(/{{sexo}}/g, '{{estado_civil}}, {{idade}} anos');
        }
        setSundayCoordMsg(coordMsg);
        setCoordCheckMsg((data.visitor_coord_check_msg || '').replace(/\\n/g, '\n') || `Olá, {{nome}}! 👋\nTudo bem? Aqui é da Equipe Chama Church. 🔥\n\nGostaríamos de saber: o coordenador {{coordenador}} já entrou em contato com você? 😊\nQueremos garantir que você esteja sendo muito bem acompanhado(a)!\n\nPor favor, confirme clicando no link abaixo:\n👇\n{{confirmar}}\n\nDeus te abençoe! 🙏`);
      } else {
        const slug = activeChurch?.name
          ? activeChurch.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, '_').replace(/__+/g, '_')
          : activeChurch?.id?.substring(0, 8);
        instance = `Control_Church_${slug}`;
      }

      setEvolutionInstance(instance);
    } catch (e) { console.error(e); }
  };

  const handleSaveAll = async () => {
    if (!activeChurch?.id) return;
    try {
      const { data: list } = await supabase.from('church_settings').select('church_name').eq('church_id', activeChurch.id).limit(1);
      const existing = list?.[0];
      // Só as mensagens. As boas-vindas saem pelo servidor 1 hora depois de cada cadastro; o liga/desliga,
      // o vídeo e a conexão do WhatsApp ficam em WhatsApp › Configurações (/whatsapp).
      const { error } = await supabase.from('church_settings').upsert({
        ...existing,
        church_id: activeChurch.id,
        church_name: existing?.church_name || activeChurch.name,
        visitor_welcome_msg: sundayMsg,
        visitor_coord_msg: sundayCoordMsg,
        visitor_coord_check_msg: coordCheckMsg,
        updated_at: new Date().toISOString()
      }, { onConflict: 'church_id' });

      if (error) throw error;

      // Salva o template da fila de espera localmente (evita erro de coluna não existente no DB)
      localStorage.setItem('system_alert_msg', systemAlertMsg);

      showToast('Configurações salvas!', 'success');
    } catch (e) { showToast(e.message, 'error'); }
  };


  const sendWA = async (number, text, mediaUrl = null) => {
    if (!text || text.trim() === '') {
      console.error('sendWA: O texto da mensagem está vazio!', { number });
      return false;
    }
    try {
      const raw = (number || '').replace(/\D/g, '');
      const formatted = raw.startsWith('55') ? raw : `55${raw}`;

      // Validação básica de URL de mídia
      const hasValidMedia = mediaUrl && mediaUrl.startsWith('http');
      const endpoint = hasValidMedia ? 'sendMedia' : 'sendText';
      const action = hasValidMedia ? 'send_media' : 'send_text';

      const body = hasValidMedia
        ? {
          number: formatted,
          mediatype: 'video',
          mimetype: 'video/mp4',
          caption: text,
          media: mediaUrl
        }
        : { number: formatted, text: text };

      // Envio pelo servidor (função 'whatsapp'): a chave da Evolution não fica no navegador
      const res = await callWhatsApp(action, { instance: evolutionInstance, ...body });

      if (!res.ok) {
        console.error(`Erro Evolution API (${endpoint}):`, res.status, res.data);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Erro ao conectar com Evolution API:', err);
      return false;
    }
  };

  // Disparo manual (botão "Disparar Agora"). As boas-vindas automáticas são do servidor, não do navegador.
  const executeManualSend = async () => {
    if (sending) return;

    const mode = massSendSubTab;
    const activeList = mode === 'followup' ? followupVisitors : sundayVisitors;

    const targets = activeList.filter(v => {
      const isSent = mode === 'followup' ? v.coord_check_sent : v.welcome_sent;

      // Se houver seleção manual, usa ela. Se não houver nada selecionado, pega todos os pendentes.
      if (selectedIds.length > 0) {
        return selectedIds.includes(v.id);
      }
      return !isSent; // Fallback: enviar para todos os pendentes
    });

    if (targets.length === 0) {
      const msg = mode === 'followup' ? 'Nenhum acompanhamento pendente.' : 'Nenhum visitante/coordenador pendente.';
      showToast(msg, 'info');
      return;
    }

    setSending(true);
    try {
      setProgress({ sent: 0, failed: 0, total: targets.length, done: false });
      let sent = 0, failed = 0;
      for (const v of targets) {
        const cleanPhone = (v.phone || '').replace(/\D/g, '');
        const fieldToLock = mode === 'followup' ? 'coord_check_sent' : 'welcome_sent';

        // ── LOCK ATÔMICO: atualiza apenas se o campo ainda for FALSE no banco ──
        // Isso garante que somente UMA instância consiga processar cada registro, 
        // EXCETO se o usuário selecionou manualmente (forçando reenvio).
        let query = supabase.from('visitors').update({ [fieldToLock]: true }).eq('id', v.id);
        
        if (!selectedIds.includes(v.id)) {
          query = query.eq(fieldToLock, false);
        }

        const { data: locked, error: lockErr } = await query.select('id');

        // Se não retornou nenhuma linha e não foi seleção forçada, pula.
        if (lockErr || !locked || locked.length === 0) {
          console.log(`[SKIP] Registro ${v.id} já foi processado ou bloqueado.`);
          continue;
        }

        // ── MODO VISITANTES (Envia para Visitante + Coordenador) ──
        if (mode === 'visitors') {
          const baseUrl = PUBLIC_URL;
          
          const churchId = activeChurch?.id || '';
          const feedbackUrl = `${baseUrl}/pesquisa/${churchId}?visitor_id=${v.id}`;
          
          const msg = (sundayMsg || '')
            .replace(/{{nome}}/g, v.name || 'Visitante')
            .replace(/{{feedback}}/g, feedbackUrl)
            .replace(/\n/g, '\n');
            
          const okV = await sendWA(v.phone, msg, sundayVideoUrl).catch(() => false);
          if (okV) sent++; else failed++;

          // Aviso ao Coordenador (com delay para não parecer spam)
          await new Promise(r => setTimeout(r, 2000));
          if (v.coordenadores?.phone) {
            const cMsg = (sundayCoordMsg || '')
              .replace(/{{nome}}/g, v.name || '')
              .replace(/{{telefone}}/g, v.phone || '')
              .replace(/{{bairro}}/g, v.neighborhood || '')
              .replace(/{{estado_civil}}/g, v.maritalStatus || v.marital_status || 'Não informado')
              .replace(/{{idade}}/g, v.age ? `${v.age} anos` : 'Não informado')
              .replace(/{{unidade}}/g, activeChurch?.name || '')
              .replace(/\n/g, '\n');
            await sendWA(v.coordenadores.phone, cMsg).catch(() => false);
          } else {
            const adminNumber = await getConnectedNumber(evolutionInstance || 'Control_Church');
            if (adminNumber) {
              const sMsg = (systemAlertMsg || '')
                .replace(/{{nome}}/g, v.name || '')
                .replace(/{{telefone}}/g, v.phone || '')
                .replace(/{{bairro}}/g, v.neighborhood || 'Não informado')
                .replace(/{{estado_civil}}/g, v.maritalStatus || v.marital_status || 'Não informado')
                .replace(/{{idade}}/g, v.age ? `${v.age} anos` : 'Não informado')
                .replace(/{{unidade}}/g, activeChurch?.name || '')
                .replace(/\n/g, '\n');
              await sendWA(adminNumber, sMsg).catch(() => false);
            }
          }
        }
        // ── MODO COORDENADORES (Apenas Coordenador) ──────────
        else if (mode === 'coordinators') {
          if (v.coordenadores?.phone) {
            const cMsg = (sundayCoordMsg || '')
              .replace(/{{nome}}/g, v.name || '')
              .replace(/{{telefone}}/g, v.phone || '')
              .replace(/{{bairro}}/g, v.neighborhood || '')
              .replace(/{{estado_civil}}/g, v.maritalStatus || v.marital_status || 'Não informado')
              .replace(/{{idade}}/g, v.age ? `${v.age} anos` : 'Não informado')
              .replace(/{{unidade}}/g, activeChurch?.name || '')
              .replace(/\n/g, '\n');
            const ok = await sendWA(v.coordenadores.phone, cMsg).catch(() => false);
            if (ok) sent++; else failed++;
          } else {
            const adminNumber = await getConnectedNumber(evolutionInstance || 'Control_Church');
            if (adminNumber) {
              const sMsg = (systemAlertMsg || '')
                .replace(/{{nome}}/g, v.name || '')
                .replace(/{{telefone}}/g, v.phone || '')
                .replace(/{{bairro}}/g, v.neighborhood || 'Não informado')
                .replace(/{{estado_civil}}/g, v.maritalStatus || v.marital_status || 'Não informado')
                .replace(/{{idade}}/g, v.age ? `${v.age} anos` : 'Não informado')
                .replace(/{{unidade}}/g, activeChurch?.name || '')
                .replace(/\n/g, '\n');
              const ok = await sendWA(adminNumber, sMsg).catch(() => false);
              if (ok) sent++; else failed++;
            } else failed++;
          }
        }
        // ── MODO ACOMPANHAMENTO ──────────────────────────────
        else if (mode === 'followup') {
          const baseUrl = PUBLIC_URL;
          const confirmUrl = `${baseUrl}/confirmar/${v.id}`;
          const msg = (coordCheckMsg || 'Olá {{nome}}, o coordenador {{coordenador}} já falou com você? Confirme: {{confirmar}}')
            .replace(/{{nome}}/g, v.name || 'Visitante')
            .replace(/{{coordenador}}/g, v.coordenadores?.name || 'Coordenador')
            .replace(/{{confirmar}}/g, confirmUrl)
            .replace(/\n/g, '\n');
          const ok = await sendWA(v.phone, msg).catch(() => false);
          if (ok) sent++; else failed++;
        }
        setProgress({ sent, failed, total: targets.length, done: false });
        
        // Aplica o delay apenas se NÃO for o último registro da fila (evita a página ficar 'carregando' no fim)
        if (targets.indexOf(v) < targets.length - 1) {
          await new Promise(r => setTimeout(r, visitorSendInterval * 1000));
        }
      }
      setProgress({ sent, failed, total: targets.length, done: true });
      showToast(`Envio finalizado! ${sent} enviados, ${failed} falhas.`, 'success');
    } catch (err) {
      console.error('Erro no disparo:', err);
      showToast('Erro no disparo: ' + err.message, 'error');
    } finally {
      setSending(false);
      setSelectedIds([]); // Limpa seleção após o envio
      fetchData(true); // silent=true: atualiza dados sem causar re-render/loading visual
    }
  };


  useEffect(() => { fetchData(); fetchSettings(); }, [activeChurch, selectedDate]);

  // Atualização silenciosa dos dados (30s) — só roda quando NÃO está enviando
  useEffect(() => {
    const dataTimer = setInterval(() => {
      if (!sending) fetchData(true);
    }, 30000);
    return () => clearInterval(dataTimer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sending, activeChurch, selectedDate]);


  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, gap: '1.25rem' }}>

      <style>{WA_PAGE_CSS}</style>

      {/* CABEÇALHO */}
      <div className="wa-head">
        <div className="wa-head-title">
          <div className="wa-head-icon">
            <Radio size={24} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h2>Fluxo de Visitantes</h2>
            <p>Gerencie modelos e acompanhamentos</p>
          </div>
        </div>

        <div className="wa-tabs">
          {[
            { id: 'templates', label: 'Modelos', icon: <MessageSquare size={16} /> },
            { id: 'mass_send', label: 'Envio em Massa', icon: <Users size={16} /> }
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

      {/* CONTEÚDO DINÂMICO POR ABA */}
      <div style={{ flex: 1, overflowY: activeTab === 'templates' ? 'hidden' : 'auto', display: 'flex', flexDirection: 'column', gap: '1.5rem', minHeight: 0 }}>

        {activeTab === 'templates' && (
          <div className="animate-slide-up wa-tpl">
            {/* SIDEBAR DE MODELOS */}
            <div className="wa-tpl-side">
              <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid #262626' }}>
                <h3 style={{ fontWeight: 700, fontSize: '1rem', margin: 0, color: '#ffffff' }}>Meus Modelos</h3>
                <p style={{ fontSize: '0.75rem', color: '#a3a3a3', margin: '0.15rem 0 0' }}>Selecione para editar</p>
              </div>
              <div className="wa-tpl-list" style={{ flex: 1, overflowY: 'auto', padding: '0.75rem' }}>
                {visitorTemplates.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTemplateId(t.id)}
                    className={`wa-tpl-item${selectedTemplateId === t.id ? ' active' : ''}`}
                    style={{ padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.85rem' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {React.cloneElement(t.icon, { size: 16, color: selectedTemplateId === t.id ? '#ffffff' : '#a3a3a3' })}
                    </div>
                    <span style={{ fontWeight: 700, fontSize: '0.85rem', letterSpacing: '-0.01em' }}>{t.name}</span>
                  </button>
                ))}
              </div>

              <div style={{ padding: '1rem 1.25rem', borderTop: '1px solid #262626' }}>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  className="ts-btn-primary"
                  style={{ width: '100%', height: '42px', borderRadius: '12px', fontWeight: 700, fontSize: '0.88rem', boxShadow: 'none' }}
                >
                  Salvar Tudo
                </button>
              </div>
            </div>

            {/* AREA DO EDITOR */}
            {(() => {
              const template = visitorTemplates.find(t => t.id === selectedTemplateId);
              return (
                  <div className="wa-tpl-editor">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem 1rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                      <div style={{ minWidth: 0 }}>
                        <h4 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: '#ffffff' }}>{template.name}</h4>
                        <span style={{ fontSize: '0.8rem', color: '#a3a3a3' }}>ID: {template.id}</span>
                      </div>

                      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => template.setText(template.premium)}
                          className="wa-btn-2"
                          style={{ fontSize: '0.78rem', padding: '0 1rem', borderRadius: '10px', height: '36px' }}
                        >
                          Carregar Modelo Premium
                        </button>

                        <div style={{ width: '180px' }}>
                          <Dropdown
                            options={template.vars}
                            onSelect={(v) => template.setText(prev => prev + ' ' + v.var)}
                            placeholder="Inserir Variável"
                            icon={Zap}
                            size="small"
                          />
                        </div>
                      </div>
                    </div>

                    {template.id === 'welcome_visitor' && (
                      <div style={{ marginBottom: '1.5rem', padding: '0.9rem 1rem', background: '#1c1c1c', borderRadius: '14px', border: '1px solid #2e2e2e', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <div style={{ minWidth: 0 }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#a3a3a3', display: 'block', marginBottom: '0.2rem' }}>Vídeo de Boas-vindas</span>
                          <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#ffffff', wordBreak: 'break-all' }}>
                            {sundayVideoUrl ? videoNameFromUrl(sundayVideoUrl) : 'Nenhum (vai só o texto)'}
                          </span>
                        </div>
                        <Link to="/whatsapp" style={{ fontSize: '0.82rem', fontWeight: 700, color: '#ffffff', textDecoration: 'underline', textUnderlineOffset: '3px', whiteSpace: 'normal' }}>
                          Trocar em WhatsApp › Configurações
                        </Link>
                      </div>
                    )}

                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                      <textarea
                        value={template.text}
                        onChange={e => template.setText(e.target.value)}
                        className="wa-input"
                        style={{
                          flex: 1, minHeight: '180px', width: '100%', padding: '1.25rem',
                          borderRadius: '14px', resize: 'vertical', lineHeight: 1.6, fontSize: '1rem'
                        }}
                        placeholder="Escreva sua mensagem aqui..."
                      />

                      <div className="wa-preview">
                        <div className="wa-preview-title">
                          <CheckCircle size={16} />
                          PRÉ-VISUALIZAÇÃO (EXEMPLO)
                        </div>
                        <div style={{ fontSize: '0.95rem', color: '#d4d4d4', whiteSpace: 'pre-wrap', fontStyle: 'italic', lineHeight: 1.6, overflowWrap: 'anywhere' }}>
                          {formatPreview(template.text)}
                        </div>
                      </div>
                    </div>
                  </div>
              );
            })()}
          </div>
        )}

        {activeTab === 'mass_send' && (
          <div className="animate-slide-up card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div className="wa-bar" style={{ padding: '1.25rem 1.5rem', background: '#141414', borderBottom: '1px solid #262626', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0, maxWidth: '100%' }}>
                <div className="wa-tabs" style={{ alignSelf: 'flex-start' }}>
                  <button type="button" onClick={() => setMassSendSubTab('visitors')} className={`wa-tab${massSendSubTab === 'visitors' ? ' active' : ''}`} style={{ padding: '0.5rem 1rem' }}>Visitantes</button>
                  <button type="button" onClick={() => setMassSendSubTab('coordinators')} className={`wa-tab${massSendSubTab === 'coordinators' ? ' active' : ''}`} style={{ padding: '0.5rem 1rem' }}>Coordenadores</button>
                  <button type="button" onClick={() => setMassSendSubTab('followup')} className={`wa-tab${massSendSubTab === 'followup' ? ' active' : ''}`} style={{ padding: '0.5rem 1rem' }}>Acompanhamento</button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem 1rem', flexWrap: 'wrap' }}>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#a3a3a3' }}>
                    {massSendSubTab === 'followup' ? 'Acompanhamento com link de confirmação.' : 'Cadastros realizados na data selecionada.'}
                  </p>

                  {massSendSubTab !== 'followup' && (
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.35rem 0.85rem', borderRadius: '999px',
                      background: autoScheduleEnabled ? 'rgba(34,197,94,0.12)' : '#1c1c1c',
                      border: `1px solid ${autoScheduleEnabled ? 'rgba(34,197,94,0.35)' : '#2e2e2e'}`,
                      color: autoScheduleEnabled ? '#86efac' : '#a3a3a3'
                    }}>
                      <Clock size={14} style={{ flexShrink: 0 }} />
                      <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                        {autoScheduleEnabled ? 'Boas-vindas automáticas: 1 hora depois de cada cadastro' : 'Boas-vindas automáticas desligadas'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ width: '200px', maxWidth: '100%' }}>
                  <DatePicker value={selectedDate} onChange={setSelectedDate} placeholder="Data dos registros" />
                </div>
                <button
                  type="button"
                  onClick={() => fetchData()}
                  className="wa-btn-2"
                  disabled={loading}
                  style={{ padding: '0 1.1rem', fontSize: '0.85rem', height: '42px', gap: '0.5rem' }}
                >
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} style={{ color: '#a3a3a3' }} />
                  Atualizar
                </button>
                <button
                  type="button"
                  onClick={() => executeManualSend()}
                  disabled={sending}
                  className="ts-btn-primary"
                  style={{ height: '42px', padding: '0 1.5rem', fontWeight: 700, borderRadius: '12px', boxShadow: 'none', fontSize: '0.85rem' }}
                >
                  {sending ? <Loader2 size={18} className="animate-spin" /> : 'Disparar Agora'}
                </button>
              </div>
            </div>

            <div className="custom-scrollbar" style={{ flex: 1, overflow: 'auto' }}>
              <table className="table" style={{ width: '100%' }}>
                <thead style={{ position: 'sticky', top: 0, background: '#1a1a1a', zIndex: 10 }}>
                  <tr>
                    <th style={{ width: '50px' }}>
                      <input
                        type="checkbox"
                        checked={selectedIds.length > 0 && selectedIds.length === (massSendSubTab === 'followup' ? followupVisitors.length : (massSendSubTab === 'coordinators' ? sundayVisitors.filter(v => v.coordenadores).length : sundayVisitors.length))}
                        onChange={() => {
                          const list = massSendSubTab === 'followup' ? followupVisitors : sundayVisitors;
                          if (selectedIds.length > 0) setSelectedIds([]);
                          else setSelectedIds(list.map(v => v.id));
                        }}
                        style={{ width: '16px', height: '16px', accentColor: '#ffffff', cursor: 'pointer', borderRadius: '4px' }}
                      />
                    </th>
                    <th style={{ textAlign: 'left' }}>{massSendSubTab === 'coordinators' ? 'Coordenador Designado' : 'Nome do Visitante'}</th>
                    <th style={{ textAlign: 'left' }}>{massSendSubTab === 'coordinators' ? 'Visitante Vinculado' : 'Telefone'}</th>
                    <th style={{ textAlign: 'left' }}>{massSendSubTab === 'coordinators' ? 'Telefone Coordenador' : 'Coordenador'}</th>
                    <th style={{ textAlign: 'left' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(massSendSubTab === 'followup' ? followupVisitors : sundayVisitors).map(v => {
                    if (massSendSubTab === 'coordinators' && !v.coordenadores) return null;
                    const isSent = massSendSubTab === 'followup' ? v.coord_check_sent : v.welcome_sent;
                    return (
                      <tr key={v.id}>
                        <td><input type="checkbox" style={{ width: '16px', height: '16px', accentColor: '#ffffff', cursor: 'pointer', borderRadius: '4px' }} checked={selectedIds.includes(v.id)} onChange={() => setSelectedIds(prev => prev.includes(v.id) ? prev.filter(id => id !== v.id) : [...prev, v.id])} /></td>
                        <td style={{ fontWeight: 600 }}>{massSendSubTab === 'coordinators' ? (v.coordenadores?.name || 'Sem Coordenador') : v.name}</td>
                        <td>{massSendSubTab === 'coordinators' ? v.name : (v.phone || '—')}</td>
                        <td>{massSendSubTab === 'coordinators' ? (v.coordenadores?.phone || '—') : (v.coordenadores?.name || <span style={{ color: '#fca5a5', fontWeight: 600 }}>Pendente</span>)}</td>
                        <td style={{ verticalAlign: 'middle' }}>
                          {!v.phone ? (
                            <span style={statusPill('rgba(239,68,68,0.12)', '#fca5a5')}>
                              Sem contato
                            </span>
                          ) : isSent ? (
                            <span style={statusPill('rgba(34,197,94,0.12)', '#86efac')}>
                              Enviado
                            </span>
                          ) : (
                            <span style={statusPill('#262626', '#a3a3a3')}>Pendente</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {((massSendSubTab === 'followup' ? followupVisitors : sundayVisitors).length === 0) && (
                    <tr><td colSpan={5} style={{ textAlign: 'center', padding: '4rem 1rem', color: '#a3a3a3' }}>Nenhum registro encontrado.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </div>

      {sending && createPortal(
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }}>
          <div className="animate-scale-up" style={{ background: '#141414', border: '1px solid #2e2e2e', borderRadius: '16px', padding: '2rem', width: '90%', maxWidth: '400px', textAlign: 'center', boxShadow: '0 24px 60px rgba(0,0,0,0.6)', color: '#ffffff' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: '#262626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
              <Send size={30} color="#ffffff" className="animate-bounce" />
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 0.5rem', color: '#ffffff' }}>Enviando Mensagens...</h3>
            <p style={{ color: '#a3a3a3', fontSize: '0.9rem', marginBottom: '1.5rem' }}>Por favor, não feche esta página.</p>

            <div style={{ background: '#1c1c1c', border: '1px solid #2e2e2e', borderRadius: '14px', padding: '1.25rem', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.85rem', fontWeight: 700 }}>
                <span style={{ color: '#a3a3a3' }}>Progresso</span>
                <span style={{ color: '#ffffff', fontVariantNumeric: 'tabular-nums' }}>{progress.sent + progress.failed} / {progress.total}</span>
              </div>
              <div style={{ height: '8px', background: '#262626', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{ height: '100%', background: '#ffffff', width: `${progress.total > 0 ? ((progress.sent + progress.failed) / progress.total) * 100 : 0}%`, transition: 'width 0.3s ease' }} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
              <div style={{ flex: 1, padding: '0.75rem', background: 'rgba(34,197,94,0.12)', borderRadius: '12px', border: '1px solid rgba(34,197,94,0.3)' }}>
                <span style={{ display: 'block', fontSize: '1.25rem', fontWeight: 800, color: '#86efac' }}>{progress.sent}</span>
                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#86efac', textTransform: 'uppercase' }}>Sucesso</span>
              </div>
              <div style={{ flex: 1, padding: '0.75rem', background: 'rgba(239,68,68,0.12)', borderRadius: '12px', border: '1px solid rgba(239,68,68,0.3)' }}>
                <span style={{ display: 'block', fontSize: '1.25rem', fontWeight: 800, color: '#fca5a5' }}>{progress.failed}</span>
                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#fca5a5', textTransform: 'uppercase' }}>Falhas</span>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {toast.visible && createPortal(
        <div style={{ position: 'fixed', bottom: '2rem', left: '50%', transform: 'translateX(-50%)', zIndex: 10000, background: '#1c1c1c', border: '1px solid #2e2e2e', color: '#ffffff', padding: '0.9rem 1.5rem', borderRadius: '999px', display: 'flex', alignItems: 'center', gap: '0.75rem', boxShadow: '0 12px 32px rgba(0,0,0,0.6)', maxWidth: 'calc(100vw - 2rem)', boxSizing: 'border-box', animation: 'slide-up 0.3s cubic-bezier(0.18, 0.89, 0.32, 1.28)' }}>
          {toast.type === 'error'
            ? <AlertCircle size={20} style={{ color: '#f87171', flexShrink: 0 }} />
            : <CheckCircle size={20} style={{ color: '#86efac', flexShrink: 0 }} />}
          <span style={{ fontWeight: 700 }}>{toast.message}</span>
        </div>,
        document.body
      )}
    </div>
  );
};

export default NotificationsVisitors;
