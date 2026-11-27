import React from 'react';
import { MessageCircle, ShieldCheck, Server, Clock, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useChurch } from '../context/ChurchContext';
import WhatsAppConnection from '../components/WhatsAppConnection';
import WelcomeAutoSend from '../components/WelcomeAutoSend';
import WelcomeVideo from '../components/WelcomeVideo';

// WhatsApp > Configurações: o WhatsApp da igreja que está conectado ao sistema
// (foto, nome, número, situação) e a conexão por QR Code quando cair.
// Também ficam aqui as boas-vindas automáticas dos visitantes (liga/desliga) e o vídeo de boas-vindas.
// A chave de acesso da Evolution fica guardada no servidor e nunca aparece aqui.

// Mesma regra das telas de notificações: nome salvo em church_settings, senão Control_Church_<igreja>
const instanceFor = (settings, church) => {
  const saved = (settings?.evolution_instance || '').trim();
  if (saved) return saved;
  const slug = church?.name
    ? church.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]/g, '_').replace(/__+/g, '_')
    : church?.id?.substring(0, 8);
  return slug ? `Control_Church_${slug}` : 'Control_Church';
};

// Cartão no padrão do site da igreja (fundo escuro, borda fina, raio 16)
const card = {
  background: '#141414',
  borderRadius: '16px',
  padding: '1.1rem 1.25rem',
  boxShadow: 'none',
  border: '1px solid #2e2e2e',
};

// Linha curta de informação (só consulta)
const InfoLine = ({ icon, title, text }) => (
  <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', padding: '0.55rem 0', borderTop: '1px solid #262626' }}>
    <span style={{ color: '#a3a3a3', marginTop: 2, flexShrink: 0 }}>{icon}</span>
    <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.45, color: '#a3a3a3', minWidth: 0, overflowWrap: 'anywhere' }}>
      <strong style={{ color: '#ffffff', fontWeight: 700 }}>{title}:</strong> {text}
    </p>
  </div>
);

const WhatsAppSettings = () => {
  const { churchSettings, loading } = useApp();
  const { activeChurch } = useChurch();
  // Só usa as configurações se forem da igreja ativa (ao trocar de igreja, as antigas ainda ficam na memória)
  const settings = churchSettings && churchSettings.church_id === activeChurch?.id ? churchSettings : null;
  // Enquanto as configurações carregam, não consulta nada (evita mostrar "não encontrada" por engano)
  const instance = !settings && loading ? '' : instanceFor(settings, activeChurch);
  const column = { display: 'grid', gap: '1.25rem', alignContent: 'start', minWidth: 0 };

  return (
    <div className="animate-fade-in" style={{ padding: 'clamp(1rem, 3vw, 1.75rem) clamp(0.75rem, 3vw, 2rem)' }}>
      {/* título simples: ícone do WhatsApp + nome */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
        <MessageCircle size={30} color="#22c55e" style={{ flexShrink: 0 }} />
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700, color: '#ffffff', lineHeight: 1.2, letterSpacing: '-0.01em' }}>WhatsApp</h2>
          <p style={{ margin: 0, color: '#a3a3a3', fontSize: '0.88rem' }}>
            Configurações{activeChurch?.name ? ` · ${activeChurch.name}` : ''}
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        {/* coluna 1: conexão e vídeo */}
        <div style={column}>
          <WhatsAppConnection instance={instance} churchName={activeChurch?.name} />
          <WelcomeVideo key={`video-${activeChurch?.id || ''}`} />
        </div>

        {/* coluna 2: boas-vindas automáticas e como está configurado */}
        <div style={column}>
          <WelcomeAutoSend key={`auto-${activeChurch?.id || ''}`} />
          <div style={card}>
            <h3 style={{ margin: '0 0 0.35rem', fontSize: '0.95rem', fontWeight: 700, color: '#ffffff' }}>Como está configurado</h3>
            <InfoLine icon={<Server size={15} />} title="Servidor" text="Evolution API, no Easypanel da igreja" />
            <InfoLine icon={<MessageCircle size={15} />} title="Conexão" text={instance || 'carregando…'} />
            <InfoLine icon={<ShieldCheck size={15} />} title="Chave" text="guardada no servidor (não aparece no sistema)" />
            <InfoLine icon={<Clock size={15} />} title="Boas-vindas" text="1 hora depois de cada cadastro, com o vídeo e o link da pesquisa" />
            <InfoLine icon={<Send size={15} />} title="Também usa" text="aviso ao coordenador, visitante sem coordenador e envio em massa" />
          </div>
        </div>
      </div>

      <p style={{ marginTop: '1rem', color: '#737373', fontSize: '0.8rem' }}>
        Cada unidade tem o seu WhatsApp. Para ver a outra unidade, troque a igreja ativa no topo do menu.
      </p>
    </div>
  );
};

export default WhatsAppSettings;
