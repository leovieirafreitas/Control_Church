import React, { useState, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, Network, DollarSign, LogOut, Copy, MessageCircle, ChevronDown, Check, Building2, MessageSquare, Settings, X, Clock, Mail, MapPin, Heart, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChurch } from '../context/ChurchContext';
import { useApp } from '../context/AppContext';
import logoImg from '../assets/logo.png';
import { PUBLIC_URL } from '../utils/publicUrl';

// Identidade visual do site da igreja: o menu lateral é sempre escuro (classes em index.css)
const SITE = {
  surface: '#141414', surface2: '#1c1c1c', surface3: '#262626',
  line: '#262626', border: '#2e2e2e',
  text: '#ffffff', soft: '#d4d4d4', muted: '#a3a3a3',
};
const sectionLabel = { fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: SITE.muted, marginBottom: '0.6rem' };
const sectionBox = { background: SITE.surface2, borderRadius: '14px', border: `1px solid ${SITE.border}` };
const iconBox = (size) => ({
  width: `${size}px`, height: `${size}px`, borderRadius: '10px', flexShrink: 0,
  background: SITE.surface3, display: 'flex', alignItems: 'center', justifyContent: 'center',
});

// ── Dados da igreja (CNPJ e PIX) ───────────────────────────────────────────
// Só aparece com as configurações da igreja carregadas, para os campos nunca começarem vazios.
const ChurchDataSection = ({ settings, onSave }) => {
  const [church, setChurch] = useState({ cnpj: settings.cnpj || '', pix_key: settings.pix_key || '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);
  const save = async () => {
    setSaving(true);
    setMsg(null);
    const { error } = await onSave({ cnpj: church.cnpj.trim(), pix_key: church.pix_key.trim() });
    setSaving(false);
    setMsg(error ? { ok: false, text: 'Não foi possível salvar. Tente de novo.' } : { ok: true, text: 'Dados da igreja salvos.' });
  };
  return (
    <section>
      <div style={sectionLabel}>
        Dados da igreja
      </div>
      <div style={{ ...sectionBox, padding: '0.85rem 1rem', display: 'grid', gap: '0.65rem' }}>
        <label style={{ display: 'grid', gap: '0.3rem' }}>
          <span style={{ fontSize: '0.72rem', color: SITE.soft, fontWeight: 600 }}>CNPJ</span>
          <input className="sb-field" value={church.cnpj} onChange={e => setChurch(c => ({ ...c, cnpj: e.target.value }))} placeholder="00.000.000/0000-00" inputMode="numeric" />
        </label>
        <label style={{ display: 'grid', gap: '0.3rem' }}>
          <span style={{ fontSize: '0.72rem', color: SITE.soft, fontWeight: 600 }}>Chave PIX (dízimos)</span>
          <input className="sb-field" value={church.pix_key} onChange={e => setChurch(c => ({ ...c, pix_key: e.target.value }))} placeholder="Chave para dízimos" />
        </label>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
          <span style={{ fontSize: '0.72rem', color: msg ? (msg.ok ? '#4ade80' : '#f87171') : SITE.muted }}>
            {msg ? msg.text : 'O CNPJ ajuda a conferir os comprovantes de dízimo.'}
          </span>
          <button
            className="ts-btn-primary"
            onClick={save}
            disabled={saving}
            style={{ flexShrink: 0 }}
          >
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>
    </section>
  );
};

// ── Modal de Configurações ─────────────────────────────────────────────────
// Vai direto para o <body> (portal): no celular o menu fica dentro de uma caixa deslizante,
// e sem isso o modal ficaria preso na largura do menu.
const SettingsModal = ({ onClose, user, activeChurch }) => {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const fmtDate = (date, tz) =>
    date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', timeZone: tz });

  const manausDate  = fmtDate(now, 'America/Manaus');
  const unitName    = activeChurch?.name?.replace('Chama Church - ', '') ?? '—';
  const { churchSettings, updateChurchSettings } = useApp();

  return ReactDOM.createPortal(
    <>
      {/* Overlay */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 9998,
          animation: 'fadeIn 0.18s ease',
        }}
      />

      {/* Panel */}
      <div className="sb-modal" style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 'min(440px, 94vw)',
        maxHeight: '92vh',
        overflowY: 'auto',
        borderRadius: '16px',
        boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
        zIndex: 9999,
        animation: 'slideUp 0.22s cubic-bezier(.16,1,.3,1)',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '1.15rem 1.5rem',
          borderBottom: `1px solid ${SITE.line}`,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={iconBox(36)}>
              <Settings size={18} color="#ffffff" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.05rem', color: SITE.text }}>Configurações</div>
              <div style={{ fontSize: '0.75rem', color: SITE.muted }}>Perfil e horários do sistema</div>
            </div>
          </div>
          <button className="sb-modal-close" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>

          {/* ── Perfil da Unidade ── */}
          <section>
            <div style={sectionLabel}>
              Perfil
            </div>
            <div style={{ ...sectionBox, overflow: 'hidden' }}>
              {/* Unidade */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.85rem 1rem', borderBottom: `1px solid ${SITE.border}` }}>
                <div style={iconBox(34)}>
                  <Building2 size={16} color="#ffffff" />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: SITE.muted }}>Unidade ativa</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: SITE.text }}>{unitName}</div>
                </div>
              </div>
              {/* E-mail */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.85rem 1rem' }}>
                <div style={iconBox(34)}>
                  <Mail size={16} color={SITE.muted} />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: SITE.muted }}>E-mail logado</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: SITE.text, wordBreak: 'break-all' }}>{user?.email ?? '—'}</div>
                </div>
              </div>
            </div>
          </section>

          {/* ── Dados da Igreja (usados nos comprovantes de dízimo) ── */}
          {churchSettings?.id
            ? <ChurchDataSection key={churchSettings.id} settings={churchSettings} onSave={updateChurchSettings} />
            : null}

          {/* ── Horários ── */}
          <section>
            <div style={sectionLabel}>
              Horários do sistema
            </div>
            <div style={{ ...sectionBox, overflow: 'hidden' }}>
              {/* Horário Manaus */}
              <div style={{ padding: '0.85rem 1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <MapPin size={15} color="#ffffff" />
                    <div>
                      <div style={{ fontSize: '0.72rem', color: SITE.muted }}>
                        Manaus (UTC−4) &nbsp;
                        <span style={{
                          fontSize: '0.62rem', fontWeight: 700, background: SITE.surface3,
                          color: SITE.soft, padding: '0.1rem 0.45rem', borderRadius: '6px',
                        }}>Sistema</span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: SITE.soft, marginTop: '0.1rem', textTransform: 'capitalize' }}>{manausDate}</div>
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: '0.7rem', color: SITE.muted, paddingLeft: '1.5rem', marginTop: '0.4rem' }}>
                  Fuso usado para automações de envio de mensagens
                </div>
              </div>
            </div>
          </section>

        </div>
      </div>

      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translate(-50%, calc(-50% + 20px)); }
          to   { opacity: 1; transform: translate(-50%, -50%); }
        }
        @keyframes fadeIn {
          from { opacity: 0; } to { opacity: 1; }
        }
      `}</style>
    </>,
    document.body
  );
};

const Sidebar = () => {
  const { signOut, user } = useAuth();
  const { churches, activeChurch, switchChurch } = useChurch();
  const [copied, setCopied] = useState(false);
  const [churchDropdownOpen, setChurchDropdownOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const location = useLocation();

  // Fecha dropdown ao clicar fora
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setChurchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleCopyLink = () => {
    let slug = '';
    if (activeChurch) {
      slug = activeChurch.name
        .toLowerCase()
        .replace('chama church - ', '')
        .replace('chama church ', '')
        .trim()
        .replace(/\s+/g, '-');
    }
    const churchQuery = slug ? `?church=${slug}` : '';
    const baseUrl = PUBLIC_URL;
    const registerUrl = `${baseUrl}/register${churchQuery}`;
    navigator.clipboard.writeText(registerUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const [openSubmenus, setOpenSubmenus] = useState(() => {
    const initial = [];
    const path = window.location.pathname;
    if (path.startsWith('/notifications') || path.startsWith('/whatsapp')) initial.push('notificacoes');
    if (['/volunteers', '/members', '/visitors', '/coordenadores'].some(p => path.startsWith(p))) initial.push('membresia');
    return initial;
  });

  useEffect(() => {
    if (location.pathname.startsWith('/notifications') || location.pathname.startsWith('/whatsapp')) {
      setOpenSubmenus(prev => prev.includes('notificacoes') ? prev : [...prev, 'notificacoes']);
    }
    if (['/volunteers', '/members', '/visitors', '/coordenadores'].some(p => location.pathname.startsWith(p))) {
      setOpenSubmenus(prev => prev.includes('membresia') ? prev : [...prev, 'membresia']);
    }
  }, [location.pathname]);

  const toggleSubmenu = (id) => {
    setOpenSubmenus(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const menuItems = [
    { name: 'Dashboard', icon: <LayoutDashboard size={20} />, path: '/' },
    { 
      id: 'membresia',
      name: 'Membresia', 
      icon: <Users size={20} />, 
      children: [
        { name: 'Voluntários', path: '/volunteers' },
        { name: 'Membros', path: '/members' },
        { name: 'Visitantes', path: '/visitors' },
        { name: 'Coordenadores', path: '/coordenadores' },
      ]
    },
    { name: 'Departamentos', icon: <Network size={20} />, path: '/departments' },
    { name: 'Contribuições', icon: <DollarSign size={20} />, path: '/tithes', mobileHidden: true },
    { 
      id: 'notificacoes',
      name: 'WhatsApp',
      icon: <MessageCircle size={20} />,
      mobileHidden: true,
      children: [
        { name: 'Configurações', path: '/whatsapp' },
        { name: 'Visitantes', path: '/notifications/visitantes' },
        { name: 'Voluntários', path: '/notifications' },
      ]
    },
    { name: 'Feedback', icon: <MessageSquare size={20} />, path: '/feedback', mobileHidden: true },
    { name: 'Social', icon: <Heart size={20} />, path: '/social' },
    { name: 'Administradores', icon: <ShieldCheck size={20} />, path: '/administradores' },
  ];

  // Abreviação do nome da igreja para exibição compacta
  const shortName = activeChurch?.name?.replace('Chama Church - ', '') ?? '—';

  return (
    <aside className="sidebar site-sidebar">
      {/* Logo (em branco, como no site) */}
      <div className="flex items-center gap-2 mb-6" style={{ padding: '0.5rem' }}>
        <img src={logoImg} alt="ChamaChurch Logo" className="sb-logo" style={{ maxWidth: '100%', height: '28px', objectFit: 'contain', marginLeft: '-0.5rem' }} />
      </div>

      {/* ── Church Selector ────────────────────────────── */}
      <div ref={dropdownRef} style={{ marginBottom: '1.5rem', position: 'relative' }}>
        <button
          className={`sb-church${churchDropdownOpen ? ' open' : ''}`}
          onClick={() => setChurchDropdownOpen(prev => !prev)}
        >
          <div className="sb-icon-box">
            <Building2 size={16} color="#ffffff" />
          </div>

          <div style={{ flex: 1, textAlign: 'left', overflow: 'hidden' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {shortName}
            </div>
            <div style={{ fontSize: '0.7rem', color: SITE.muted }}>
              Igreja ativa
            </div>
          </div>

          <ChevronDown
            size={16}
            color={SITE.muted}
            style={{ flexShrink: 0, transition: 'transform 0.2s ease', transform: churchDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
          />
        </button>

        {churchDropdownOpen && (
          <div className="sb-menu">
            <div className="sb-menu-head">
              Selecionar unidade
            </div>

            {churches.map(church => {
              const isSelected = church.id === activeChurch?.id;
              const name = church.name.replace('Chama Church - ', '');
              return (
                <button
                  key={church.id}
                  className={`sb-menu-opt${isSelected ? ' selected' : ''}`}
                  onClick={() => { switchChurch(church); setChurchDropdownOpen(false); }}
                >
                  <div style={{
                    width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0,
                    background: isSelected ? '#ffffff' : '#3f3f3f',
                  }} />
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: isSelected ? 700 : 500, color: isSelected ? '#ffffff' : SITE.soft, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {name}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: SITE.muted }}>
                      {church.city} - {church.network_name}
                    </div>
                  </div>
                  {isSelected && <Check size={15} color="#ffffff" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Nav ────────────────────────────────────────── */}
      <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', flex: 1 }}>
        {menuItems.map((item) => {
          if (item.children) {
            const isOpen = openSubmenus.includes(item.id);
            const hasActive = item.children.some(child => location.pathname === child.path);
            return (
              <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                <button
                  className={`sb-group${hasActive ? ' has-active' : ''}`}
                  onClick={() => toggleSubmenu(item.id)}
                >
                  {item.icon}
                  {item.name}
                  <div style={{ flex: 1 }} />
                  <ChevronDown size={14} style={{ transition: 'transform 0.2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0)' }} />
                </button>

                {isOpen && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', paddingLeft: '1.6rem' }}>
                    {item.children.map(child => (
                      <NavLink
                        key={child.path}
                        to={child.path}
                        end
                        className={({ isActive }) => `sb-sublink${isActive ? ' active' : ''}`}
                      >
                        {child.name}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          }

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `sb-link${isActive ? ' active' : ''}${item.mobileHidden ? ' hide-mobile' : ''}`}
              style={{ display: (item.mobileHidden && window.innerWidth < 768) ? 'none' : 'flex' }}
            >
              {item.icon}
              {item.name}
            </NavLink>
          );
        })}
      </nav>

      {/* ── Link de Cadastro Público ───────────────────── */}
      <div style={{ marginTop: 'auto', paddingTop: '1rem' }}>
        <button
          className={`sb-copy${copied ? ' done' : ''}`}
          onClick={handleCopyLink}
          title="Copiar link público para cadastro de voluntários"
        >
          {copied ? <Check size={18} /> : <Copy size={18} />}
          {copied ? 'Link Copiado!' : 'Copiar Link Cadastro'}
        </button>
      </div>

      {/* ── Configurações + Logout ────────────────────── */}
      <div style={{ borderTop: `1px solid ${SITE.line}`, paddingTop: '1rem', marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
        {/* Botão Configurações */}
        <button className="sb-foot" onClick={() => setSettingsOpen(true)}>
          <Settings size={18} />
          Configurações
        </button>

        {/* Botão Sair */}
        <button className="sb-foot danger" onClick={signOut}>
          <LogOut size={18} />
          Sair
        </button>
      </div>

      {/* ── Modal de Configurações ─────────────────────── */}
      {settingsOpen && (
        <SettingsModal
          onClose={() => setSettingsOpen(false)}
          user={user}
          activeChurch={activeChurch}
        />
      )}
    </aside>
  );
};

export default Sidebar;
