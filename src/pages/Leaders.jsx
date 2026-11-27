import React, { useState } from 'react';
import ReactDOM from 'react-dom';
import { useApp } from '../context/AppContext';
import { Plus, Edit2, X, Search, Trash2, Shield, Phone, MapPin, Map, CheckCircle, Check, Link2, Copy } from 'lucide-react';
import { MANAUS_NEIGHBORHOODS_TO_ZONES } from '../utils/manausMapping';
import { useChurch } from '../context/ChurchContext';
import { PUBLIC_URL } from '../utils/publicUrl';

// Mapeamento de Zonas de Manaus
const MANAUS_ZONES = [
  "Zona Norte",
  "Zona Sul",
  "Zona Leste",
  "Zona Oeste",
  "Zona Centro-Sul",
  "Zona Centro-Oeste"
];

/* ─── Visual do site da igreja (igual nas 4 telas de Membresia) ───
   Fundo #0a0a0a, cartões #141414 com borda #2e2e2e, destaque branco, letra DM Sans. */
const MBR_STYLE = `
.mbr-page { display: flex; flex-direction: column; gap: 1.5rem; padding: 1.5rem; height: calc(100vh - 64px); overflow: hidden; color: #ffffff; }
.mbr-head { flex-shrink: 0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; }
.mbr-title { margin: 0; font-size: 1.5rem; font-weight: 700; color: #ffffff; letter-spacing: -0.02em; line-height: 1.2; }
.mbr-sub { margin: 0.2rem 0 0; font-size: 0.9rem; color: #a3a3a3; }
.mbr-actions { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.mbr-actions .ts-btn-primary, .mbr-actions .ts-btn-secondary { height: 44px; padding: 0 1.25rem; font-size: 0.875rem; }

.mbr-stats { flex-shrink: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1rem; }
.mbr-stat { background: #141414; border: 1px solid #2e2e2e; border-radius: 16px; padding: 1.1rem 1.35rem; display: flex; align-items: center; gap: 1rem; min-width: 0; }
.mbr-stat-icon { width: 46px; height: 46px; border-radius: 12px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: #262626; color: #ffffff; }
.mbr-stat-icon.main { background: #ffffff; color: #000000; }
.mbr-stat-icon.ok { background: rgba(34,197,94,0.12); color: #4ade80; }
.mbr-stat-icon.warn { background: rgba(245,158,11,0.12); color: #fbbf24; }
.mbr-stat-icon.queue { background: rgba(249,115,22,0.12); color: #fb923c; }
.mbr-stat-icon.bad { background: rgba(239,68,68,0.12); color: #f87171; }
.mbr-stat-text { min-width: 0; }
.mbr-stat-label { margin: 0; font-size: 0.72rem; font-weight: 600; color: #a3a3a3; text-transform: uppercase; letter-spacing: 0.06em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mbr-stat-val { margin: 0.15rem 0 0; font-size: 2rem; font-weight: 700; color: #ffffff; letter-spacing: -0.02em; line-height: 1.1; font-variant-numeric: tabular-nums; }

.mbr-page .card.mbr-card { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; background: #141414; border: 1px solid #2e2e2e; border-radius: 16px; padding: 1.5rem; box-shadow: none; }
.mbr-card-head { flex-shrink: 0; display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.25rem; }
.mbr-card-title { margin: 0; font-size: 1.1rem; font-weight: 700; color: #ffffff; display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
.mbr-count { background: #262626; color: #ffffff; border-radius: 999px; padding: 2px 10px; font-size: 0.78rem; font-weight: 600; }
.mbr-search { position: relative; width: 100%; max-width: 320px; }
.mbr-search > svg { position: absolute; left: 0.9rem; top: 50%; transform: translateY(-50%); color: #a3a3a3; pointer-events: none; }
.mbr-search input { width: 100%; padding: 0.65rem 1rem 0.65rem 2.6rem; border-radius: 12px; border: 1px solid #2e2e2e; background: #0a0a0a; color: #ffffff; font-family: inherit; font-size: 0.9rem; font-weight: 500; outline: none; transition: border-color 0.2s, box-shadow 0.2s; }
.mbr-search input::placeholder { color: #6b6b6b; }
.mbr-search input:focus { border-color: #ffffff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }
.mbr-scroll { flex: 1; min-height: 0; overflow: auto; }
.mbr-page .table.mbr-table { background: transparent; color: #d4d4d4; }
.mbr-page .table.mbr-table th { position: sticky; top: 0; z-index: 1; background: #141414; color: #a3a3a3; font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; border-bottom: 1px solid #2e2e2e; }
.mbr-page .table.mbr-table td { border-bottom: 1px solid #262626; color: #d4d4d4; font-size: 0.875rem; vertical-align: middle; }
.mbr-page .table.mbr-table td.mbr-name { color: #ffffff; font-weight: 600; }
.mbr-page .table.mbr-table tbody tr:hover { background: #1a1a1a; }
.mbr-cell { display: flex; align-items: center; gap: 0.5rem; white-space: nowrap; }
.mbr-muted { color: #a3a3a3; }
.mbr-empty { padding: 3.5rem 1rem; text-align: center; color: #a3a3a3; background: #101010; border: 1px dashed #2e2e2e; border-radius: 16px; }

.mbr-overlay { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 1rem; background: rgba(0,0,0,0.7); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
.mbr-modal { width: 100%; max-width: 500px; max-height: 90vh; display: flex; flex-direction: column; overflow: hidden; background: #141414; border: 1px solid #2e2e2e; border-radius: 16px; box-shadow: 0 24px 60px rgba(0,0,0,0.6); color: #ffffff; color-scheme: dark; font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif; }
.mbr-modal button, .mbr-modal input { font-family: inherit; }
.mbr-modal-head { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1.15rem 1.5rem; border-bottom: 1px solid #262626; }
.mbr-modal-head h3 { margin: 0; font-size: 1.1rem; font-weight: 700; color: #ffffff; letter-spacing: -0.01em; }
.mbr-x { width: 34px; height: 34px; flex-shrink: 0; border: none; border-radius: 10px; background: transparent; color: #a3a3a3; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background-color 0.15s, color 0.15s; }
.mbr-x:hover { background: #262626; color: #ffffff; }
.mbr-modal-body { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 1.1rem; padding: 1.35rem 1.5rem; }
.mbr-modal-foot { flex-shrink: 0; display: flex; gap: 0.75rem; padding: 1rem 1.5rem; border-top: 1px solid #262626; }
.mbr-label { display: block; margin-bottom: 0.4rem; font-size: 0.85rem; font-weight: 600; color: #d4d4d4; }
.mbr-req { color: #f87171; }
.mbr-hint { margin: 0.4rem 0 0; font-size: 0.75rem; color: #a3a3a3; }
/* Campos compartilhados (Dropdown, Autocomplete) dentro do modal: mesmo rótulo e espaçamento */
.mbr-modal-body .form-group { margin-bottom: 0 !important; }
.mbr-modal .form-group .form-label { margin-bottom: 0.4rem; font-size: 0.85rem; font-weight: 600; color: #d4d4d4; }
.mbr-field { position: relative; }
.mbr-field > svg { position: absolute; left: 0.9rem; top: 50%; transform: translateY(-50%); color: #a3a3a3; pointer-events: none; }
.mbr-input { width: 100%; padding: 0.8rem 1rem; border-radius: 12px; border: 1px solid #2e2e2e; background: #0a0a0a; color: #ffffff; font-size: 0.9rem; font-weight: 500; outline: none; transition: border-color 0.2s, box-shadow 0.2s; }
.mbr-field > .mbr-input { padding-left: 2.5rem; }
.mbr-input::placeholder { color: #6b6b6b; }
.mbr-input:focus { border-color: #ffffff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }
.mbr-btn { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.8rem 1rem; border-radius: 12px; font-size: 0.9rem; font-weight: 700; cursor: pointer; white-space: nowrap; transition: background-color 0.2s, border-color 0.2s, color 0.2s, opacity 0.2s; }
.mbr-btn:disabled { opacity: 0.5; cursor: default; }
.mbr-btn-primary { background: #ffffff; color: #000000; border: 1px solid #ffffff; }
.mbr-btn-primary:hover:not(:disabled) { background: #e5e5e5; border-color: #e5e5e5; }
.mbr-btn-ghost { background: #1c1c1c; color: #ffffff; border: 1px solid #2e2e2e; }
.mbr-btn-ghost:hover:not(:disabled) { background: #262626; }
.mbr-btn-danger { background: rgba(239,68,68,0.14); color: #fca5a5; border: 1px solid rgba(239,68,68,0.35); }
.mbr-btn-danger:hover:not(:disabled) { background: rgba(239,68,68,0.24); color: #fecaca; }
.mbr-confirm { padding: 2rem 1.75rem 1.5rem; text-align: center; }
.mbr-confirm-icon { width: 60px; height: 60px; margin: 0 auto 1.25rem; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: rgba(239,68,68,0.12); color: #f87171; }
.mbr-confirm h3 { margin: 0 0 0.5rem; font-size: 1.2rem; font-weight: 700; color: #ffffff; }
.mbr-confirm p { margin: 0; color: #a3a3a3; font-size: 0.92rem; line-height: 1.55; }
.mbr-confirm p strong { color: #ffffff; }

@media (max-width: 1100px) {
  .mbr-page { height: auto; overflow: visible; }
  .mbr-page .card.mbr-card { flex: none; }
  .mbr-scroll { flex: none; max-height: 70vh; }
}
@media (max-width: 768px) {
  .mbr-page { padding: 0.25rem 0 1rem; gap: 1rem; }
  .mbr-title { font-size: 1.35rem; }
  .mbr-actions { width: 100%; }
  .mbr-actions > * { flex: 1 1 auto; }
  .mbr-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; }
  .mbr-stat { flex-direction: column; align-items: flex-start; gap: 0.6rem; padding: 0.9rem 1rem; }
  .mbr-stat-icon { width: 36px; height: 36px; border-radius: 10px; }
  .mbr-stat-icon svg { width: 18px; height: 18px; }
  .mbr-stat-text { width: 100%; }
  .mbr-stat-label { font-size: 0.66rem; white-space: normal; line-height: 1.35; }
  .mbr-stat-val { font-size: 1.5rem; }
  .mbr-page .card.mbr-card { padding: 1rem; }
  .mbr-search { max-width: none; }
  .mbr-page .table.mbr-table td.mbr-name { min-width: 150px; }
  .mbr-modal-head, .mbr-modal-body, .mbr-modal-foot { padding-left: 1.15rem; padding-right: 1.15rem; }
}
`;

/* Extras desta tela: modal grande de bairros (2 colunas), selos e etiquetas */
const LDR_STYLE = `
.ldr-modal { max-width: 1000px; }
.ldr-head { padding: 1.5rem 2rem; align-items: flex-start; }
.ldr-head-title { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.3rem; }
.ldr-head-icon { width: 38px; height: 38px; border-radius: 10px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: #ffffff; color: #000000; }
.mbr-modal-head .ldr-head-title h3 { font-size: 1.35rem; letter-spacing: -0.02em; }
.ldr-head-sub { margin: 0 0 0 calc(38px + 0.75rem); color: #a3a3a3; font-size: 0.875rem; }
.ldr-body { flex: 1; min-height: 0; display: flex; overflow: hidden; }
.ldr-left { width: 340px; flex-shrink: 0; overflow-y: auto; padding: 1.75rem; background: #101010; border-right: 1px solid #262626; display: flex; flex-direction: column; gap: 1.25rem; }
.ldr-right { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1.25rem; padding: 1.75rem; background: #141414; }
.ldr-summary { background: #141414; border: 1px solid #2e2e2e; border-radius: 16px; padding: 1.1rem; }
.ldr-summary-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.9rem; }
.ldr-summary-title { font-size: 0.72rem; font-weight: 700; color: #a3a3a3; text-transform: uppercase; letter-spacing: 0.06em; }
.ldr-summary-count { background: #ffffff; color: #000000; padding: 0.15rem 0.6rem; border-radius: 8px; font-size: 0.85rem; font-weight: 700; }
.ldr-picked { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; background: #1c1c1c; border: 1px solid #262626; padding: 0.55rem 0.5rem 0.55rem 0.8rem; border-radius: 10px; font-size: 0.82rem; font-weight: 600; color: #ffffff; }
.ldr-picked button { width: 26px; height: 26px; border: none; border-radius: 8px; background: transparent; color: #a3a3a3; cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ldr-picked button:hover { background: #262626; color: #ffffff; }
.ldr-empty-pick { padding: 1.75rem 1rem; text-align: center; border: 1px dashed #2e2e2e; border-radius: 12px; font-size: 0.78rem; color: #a3a3a3; line-height: 1.45; }
.ldr-tools { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; }
.ldr-tabs { display: flex; gap: 0.3rem; background: #1c1c1c; border: 1px solid #262626; padding: 0.3rem; border-radius: 12px; overflow-x: auto; max-width: 100%; }
.ldr-tab { padding: 0.55rem 0.95rem; border-radius: 9px; border: none; font-size: 0.78rem; font-weight: 700; cursor: pointer; white-space: nowrap; background: transparent; color: #a3a3a3; transition: background-color 0.15s, color 0.15s; }
.ldr-tab:hover { color: #ffffff; }
.ldr-tab.on { background: #ffffff; color: #000000; }
.ldr-tools .mbr-search { flex: 1; min-width: 200px; max-width: none; }
.ldr-list { flex: 1; min-height: 0; overflow-y: auto; padding-right: 0.4rem; }
.ldr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 0.75rem; }
.ldr-nb { padding: 1rem 1.1rem; border-radius: 14px; border: 1px solid #262626; background: #1c1c1c; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 0.35rem; transition: border-color 0.15s, background-color 0.15s; }
.ldr-nb:hover:not(:disabled) { border-color: #525252; }
.ldr-nb.on { background: rgba(255,255,255,0.08); border-color: #ffffff; }
.ldr-nb:disabled { cursor: not-allowed; background: #141414; border-style: dashed; opacity: 0.75; }
.ldr-nb-top { display: flex; align-items: center; justify-content: space-between; width: 100%; }
.ldr-nb-icon { padding: 0.4rem; border-radius: 8px; display: flex; background: #262626; color: #a3a3a3; }
.ldr-nb.on .ldr-nb-icon { background: #ffffff; color: #000000; }
.ldr-nb-dot { width: 8px; height: 8px; border-radius: 50%; background: #ffffff; }
.ldr-nb-name { margin-top: 0.4rem; font-size: 0.9rem; font-weight: 700; color: #d4d4d4; }
.ldr-nb.on .ldr-nb-name { color: #ffffff; }
.ldr-nb:disabled .ldr-nb-name { color: #737373; }
.ldr-nb-sub { font-size: 0.65rem; font-weight: 700; color: #737373; text-transform: uppercase; letter-spacing: 0.04em; }
.ldr-nb-sub.taken { color: #f87171; }
.ldr-foot { justify-content: space-between; align-items: center; padding: 1.1rem 2rem; }
.ldr-foot-info { font-size: 0.85rem; color: #a3a3a3; font-weight: 500; }
.ldr-foot-btns { display: flex; gap: 0.75rem; }
.ldr-foot-btns .mbr-btn { flex: 0 1 auto; padding: 0.75rem 1.25rem; }
.ldr-pending { font-size: 0.8rem; font-weight: 700; color: #fbbf24; }
.ldr-badge-wait { display: inline-flex; align-items: center; background: rgba(245,158,11,0.14); color: #fbbf24; border: 1px solid rgba(245,158,11,0.3); font-size: 0.72rem; padding: 0.28rem 0.65rem; border-radius: 999px; font-weight: 700; white-space: nowrap; }
.ldr-nbs { display: flex; flex-wrap: wrap; gap: 0.4rem; max-width: 380px; }
.ldr-nb-tag { display: inline-flex; align-items: center; line-height: 1; white-space: nowrap; background: #1c1c1c; color: #d4d4d4; border: 1px solid #2e2e2e; font-size: 0.74rem; font-weight: 600; padding: 0.38rem 0.7rem; border-radius: 999px; }
.ldr-nb-tag.more { background: #262626; color: #ffffff; font-weight: 700; cursor: help; }
.ldr-approve { height: 32px; padding: 0 0.85rem; display: inline-flex; gap: 0.35rem; align-items: center; border-radius: 10px; cursor: pointer; white-space: nowrap; font-family: inherit; font-size: 0.78rem; font-weight: 700; background: rgba(34,197,94,0.14); color: #4ade80; border: 1px solid rgba(34,197,94,0.35); transition: background-color 0.2s; }
.ldr-approve:hover { background: rgba(34,197,94,0.24); }
.ldr-copy.done { border-color: #ffffff; }
@media (max-width: 768px) {
  .ldr-modal { max-height: 92vh; }
  .ldr-head { padding: 1.1rem 1.15rem; }
  .mbr-modal-head .ldr-head-title h3 { font-size: 1.1rem; }
  .ldr-head-sub { margin-left: 0; font-size: 0.8rem; }
  .ldr-body { flex-direction: column; overflow-y: auto; }
  .ldr-left { width: auto; overflow: visible; padding: 1.15rem; border-right: none; border-bottom: 1px solid #262626; }
  .ldr-right { padding: 1.15rem; overflow: visible; }
  .ldr-list { overflow: visible; padding-right: 0; }
  .ldr-grid { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 0.5rem; }
  .ldr-foot { flex-direction: column; align-items: stretch; gap: 0.75rem; padding: 1rem 1.15rem; }
  .ldr-foot-info { text-align: center; }
  .ldr-foot-btns { flex-direction: column-reverse; gap: 0.6rem; }
  .ldr-foot-btns .mbr-btn { flex: none; width: 100%; }
  .ldr-picked-list { max-height: 220px; overflow-y: auto; }
}
`;

/* ─── Modal de Coordenador ────────────────────────────────── */
const LeaderModal = ({ leader, onSave, onClose, allLeaders = [] }) => {
  const [form, setForm] = useState(leader ? {
    name: leader.name,
    phone: leader.phone ?? '',
    neighborhoods: leader.neighborhoods ? leader.neighborhoods.split(', ') : []
  } : {
    name: '',
    phone: '',
    neighborhoods: []
  });

  // Mapear quais bairros já estão ocupados e por quem
  const takenNeighborhoods = React.useMemo(() => {
    const map = {};
    allLeaders.forEach(l => {
      // Ignora o próprio líder que está sendo editado
      if (leader && l.id === leader.id) return;
      
      if (l.neighborhoods) {
        l.neighborhoods.split(', ').forEach(nb => {
          map[nb] = l.name;
        });
      }
    });
    return map;
  }, [allLeaders, leader]);
  const [saving, setSaving] = useState(false);
  const [activeZone, setActiveZone] = useState('Zona Centro-Sul');
  const [nbSearch, setNbSearch] = useState('');

  const neighborhoodsByZone = React.useMemo(() => {
    const zones = {};
    Object.entries(MANAUS_NEIGHBORHOODS_TO_ZONES).forEach(([nb, zone]) => {
      if (!zones[zone]) zones[zone] = [];
      zones[zone].push(nb);
    });
    return zones;
  }, []);

  const toggleNeighborhood = (nb) => {
    setForm(p => ({
      ...p,
      neighborhoods: p.neighborhoods.includes(nb)
        ? p.neighborhoods.filter(x => x !== nb)
        : [...p.neighborhoods, nb]
    }));
  };

  const handlePhoneChange = (e) => {
    let v = e.target.value.replace(/\D/g, '');
    if (v.length > 11) v = v.substring(0, 11);
    if (v.length > 2) v = `(${v.substring(0, 2)}) ${v.substring(2)}`;
    if (v.length > 10) v = `${v.substring(0, 10)}-${v.substring(10)}`;
    setForm(p => ({ ...p, phone: v }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    await onSave(leader?.id, {
      ...form,
      neighborhoods: form.neighborhoods.join(', ')
    });
    setSaving(false);
    onClose();
  };

  return ReactDOM.createPortal(
    <div className="mbr-overlay">
      <div className="mbr-modal ldr-modal animate-scale-up">
        {/* Header */}
        <div className="mbr-modal-head ldr-head">
          <div>
            <div className="ldr-head-title">
              <div className="ldr-head-icon">
                <Shield size={20} />
              </div>
              <h3>
                {leader ? 'Editar Coordenação' : 'Nova Coordenação de Bairro'}
              </h3>
            </div>
            <p className="ldr-head-sub">
              Vincule coordenadores aos bairros para automação de visitantes.
            </p>
          </div>
          <button type="button" onClick={onClose} className="mbr-x" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div className="ldr-body">
          {/* Coluna Esquerda: Dados e Resumo */}
          <div className="ldr-left custom-scrollbar">
            <div>
              <label className="mbr-label">Coordenador ou Casal</label>
              <input 
                type="text" 
                className="mbr-input"
                placeholder="Ex: Pedro e Ana"
                value={form.name} 
                onChange={e => setForm(p => ({ ...p, name: e.target.value }))} 
              />
            </div>

            <div>
              <label className="mbr-label">WhatsApp / Contato</label>
              <div className="mbr-field">
                <Phone size={16} />
                <input 
                  type="text" 
                  className="mbr-input"
                  placeholder="(92) 00000-0000"
                  value={form.phone} 
                  onChange={handlePhoneChange} 
                />
              </div>
            </div>

            <div className="ldr-summary">
              <div className="ldr-summary-head">
                <span className="ldr-summary-title">Bairros Ativos</span>
                <span className="ldr-summary-count">{form.neighborhoods.length}</span>
              </div>
              
              <div className="ldr-picked-list custom-scrollbar" style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {form.neighborhoods.length > 0 ? form.neighborhoods.map(nb => (
                  <div key={nb} className="ldr-picked">
                    {nb}
                    <button type="button" onClick={() => toggleNeighborhood(nb)} title="Remover">
                      <X size={14} />
                    </button>
                  </div>
                )) : (
                  <div className="ldr-empty-pick">
                    Selecione os bairros no painel ao lado.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Coluna Direita: Seleção de Bairros */}
          <div className="ldr-right">
            <div className="ldr-tools">
              <div className="ldr-tabs scrollbar-hide">
                {Object.keys(neighborhoodsByZone).map(zone => (
                  <button
                    key={zone}
                    type="button"
                    onClick={() => setActiveZone(zone)}
                    className={`ldr-tab${activeZone === zone ? ' on' : ''}`}
                  >
                    {zone.replace('Zona ', '')}
                  </button>
                ))}
              </div>

              <div className="mbr-search">
                <Search size={18} />
                <input
                  type="text"
                  placeholder="Pesquisar bairro..."
                  value={nbSearch}
                  onChange={e => setNbSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="ldr-list custom-scrollbar">
              <div className="ldr-grid">
                {neighborhoodsByZone[activeZone]
                  .filter(nb => nb.toLowerCase().includes(nbSearch.toLowerCase()))
                  .map(nb => {
                    const isSelected = form.neighborhoods.includes(nb);
                    const takenBy = takenNeighborhoods[nb];
                    const isTaken = !!takenBy;

                    return (
                      <button
                        key={nb}
                        type="button"
                        onClick={() => !isTaken && toggleNeighborhood(nb)}
                        disabled={isTaken}
                        className={`ldr-nb${isSelected ? ' on' : ''}`}
                      >
                        <div className="ldr-nb-top">
                          <div className="ldr-nb-icon">
                            {isSelected ? <Check size={14} /> : (isTaken ? <Shield size={14} /> : <MapPin size={14} />)}
                          </div>
                          {isSelected && <div className="ldr-nb-dot" />}
                        </div>
                        <span className="ldr-nb-name">{nb}</span>
                        {isTaken ? (
                          <span className="ldr-nb-sub taken">Ocupado: {takenBy}</span>
                        ) : (
                          <span className="ldr-nb-sub">{activeZone}</span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mbr-modal-foot ldr-foot">
          <span className="ldr-foot-info">
            {form.neighborhoods.length} bairro(s) selecionado(s)
          </span>
          <div className="ldr-foot-btns">
            <button type="button" onClick={onClose} className="mbr-btn mbr-btn-ghost">
              Cancelar
            </button>
            <button 
              type="button"
              onClick={handleSave} 
              disabled={saving} 
              className="mbr-btn mbr-btn-primary"
            >
              {saving ? 'Processando...' : <><Shield size={18} /> Confirmar Coordenação</>}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ─── Página Principal ─────────────────────────────────────── */
const Leaders = () => {
  const { leaders, addLeader, updateLeader, deleteLeader, approveLeader, loading } = useApp();
  const { activeChurch } = useChurch();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLeader, setEditingLeader] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
   const [leaderToDelete, setLeaderToDelete] = useState(null);
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);

  const copyRegisterLink = () => {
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
    const url = `${baseUrl}/register/coordenador${churchQuery}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Quem se cadastrou pelo link público e ainda não foi aprovado aparece primeiro.
  const isPending = (l) => l.aprovado === false;
  const pendingCount = leaders.filter(isPending).length;
  const filteredLeaders = leaders
    .filter(l => l.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (isPending(b) - isPending(a)) || a.name.localeCompare(b.name));

  const handleApprove = async (l) => {
    if (!window.confirm(`Aprovar ${l.name} como coordenador?\n\nDepois de aprovado, os visitantes dos bairros dele passam a ser enviados para ele automaticamente.`)) return;
    const { error } = await approveLeader(l.id);
    if (error) alert('Erro ao aprovar coordenador: ' + error.message);
  };

  const handleSave = async (id, data) => {
    if (id) await updateLeader(id, data);
    else await addLeader(data);
  };

  const confirmDelete = async () => {
    if (leaderToDelete) {
      const { error } = await deleteLeader(leaderToDelete.id);
      if (error) {
        alert("Erro ao excluir coordenador: " + error.message);
      }
      setShowDeleteModal(false);
      setLeaderToDelete(null);
    }
  };

  const totalNeighborhoodsCount = leaders.reduce((acc, l) => {
    const nbs = l.neighborhoods ? l.neighborhoods.split(', ') : [];
    return acc + nbs.length;
  }, 0);

  if (loading) return <div className="p-8 text-center" style={{ color: '#a3a3a3' }}>Carregando coordenadores...</div>;

  return (
    <div className="mbr-page animate-fade-in">
      <style>{MBR_STYLE + LDR_STYLE}</style>
      <div className="mbr-head">
        <div>
          <h2 className="mbr-title">Coordenadores de Bairro</h2>
          <p className="mbr-sub">Gestão de coordenadores responsáveis por áreas geográficas</p>
        </div>
        <div className="mbr-actions">
          <button onClick={copyRegisterLink} className={`ts-btn-secondary ldr-copy${copied ? ' done' : ''}`}>
            {copied ? <><Check size={18} /> Link Copiado!</> : <><Link2 size={18} /> Copiar Link Cadastro</>}
          </button>
          <button onClick={() => { setEditingLeader(null); setModalOpen(true); }} className="ts-btn-primary">
            <Plus size={20} /> Novo Coordenador
          </button>
        </div>
      </div>

      {/* ── Stats Cards ── */}
      <div className="mbr-stats">
        <div className="mbr-stat">
          <div className="mbr-stat-icon main">
            <Shield size={24} />
          </div>
          <div className="mbr-stat-text">
            <p className="mbr-stat-label">Total de Coordenadores</p>
            <h2 className="mbr-stat-val">{leaders.length}</h2>
          </div>
        </div>

        <div className="mbr-stat">
          <div className="mbr-stat-icon">
            <MapPin size={24} />
          </div>
          <div className="mbr-stat-text">
            <p className="mbr-stat-label">Bairros Atendidos</p>
            <h2 className="mbr-stat-val">{totalNeighborhoodsCount}</h2>
          </div>
        </div>
      </div>

      <div className="card mbr-card">
        <div className="mbr-card-head">
          <h3 className="mbr-card-title">
            Coordenadores Ativos <span className="mbr-count">{filteredLeaders.length}</span>
            {pendingCount > 0 && (
              <span className="ldr-pending">· {pendingCount} aguardando aprovação</span>
            )}
          </h3>
          <div className="mbr-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Pesquisar coordenador..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {filteredLeaders.length > 0 ? (
          <div className="mbr-scroll custom-scrollbar">
            <table className="table mbr-table">
              <thead>
                <tr>
                  <th>Nome / Casal</th>
                  <th>Bairros Sob Responsabilidade</th>
                  <th>Contato</th>
                  <th style={{ width: '170px' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeaders.map((l) => (
                  <tr key={l.id}>
                    <td className="mbr-name">
                      {l.name}
                      {isPending(l) && (
                        <div style={{ marginTop: '0.35rem' }}>
                          <span className="ldr-badge-wait" title="Cadastrou-se pelo link público. Não recebe visitantes até ser aprovado.">Aguardando aprovação</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="ldr-nbs" title={l.neighborhoods}>
                        {l.neighborhoods ? (
                          (() => {
                            const allNbs = l.neighborhoods.split(',').map(n => n.trim()).filter(Boolean);
                            const visibleNbs = allNbs.slice(0, 3);
                            const hiddenCount = allNbs.length - 3;
                            
                            return (
                              <>
                                {visibleNbs.map(nb => (
                                  <span key={nb} className="ldr-nb-tag">{nb}</span>
                                ))}
                                {hiddenCount > 0 && (
                                  <span className="ldr-nb-tag more">
                                    +{hiddenCount}
                                  </span>
                                )}
                              </>
                            );
                          })()
                        ) : <span className="mbr-muted" style={{ fontSize: '0.85rem' }}>Nenhum bairro vinculado</span>}
                      </div>
                    </td>
                    <td>
                      <div className="mbr-cell">
                        <Phone size={14} className="mbr-muted" />
                        {l.phone || '—'}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        {isPending(l) && (
                          <button
                            onClick={() => handleApprove(l)}
                            title="Aprovar coordenador"
                            className="ldr-approve"
                          >
                            <Check size={14} /> Aprovar
                          </button>
                        )}
                        <button onClick={() => { setEditingLeader(l); setModalOpen(true); }} className="btn-icon" title="Editar">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => { setLeaderToDelete(l); setShowDeleteModal(true); }} className="btn-icon danger" title="Excluir">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mbr-empty">
            {search ? 'Nenhum coordenador encontrado.' : 'Nenhum coordenador cadastrado.'}
          </div>
        )}
      </div>

      {modalOpen && (
        <LeaderModal
          leader={editingLeader}
          allLeaders={leaders}
          onSave={handleSave}
          onClose={() => setModalOpen(false)}
        />
      )}

      {showDeleteModal && ReactDOM.createPortal(
        <div className="mbr-overlay">
          <div className="mbr-modal animate-scale-up" style={{ maxWidth: '400px' }}>
            <div className="mbr-confirm">
              <div className="mbr-confirm-icon">
                <Trash2 size={28} />
              </div>
              <h3>Excluir Coordenador</h3>
              <p>
                Deseja realmente excluir <strong>{leaderToDelete?.name}</strong>? Esta ação não pode ser desfeita.
              </p>
            </div>
            <div className="mbr-modal-foot">
              <button type="button" onClick={() => setShowDeleteModal(false)} className="mbr-btn mbr-btn-ghost">Cancelar</button>
              <button type="button" onClick={confirmDelete} className="mbr-btn mbr-btn-danger">Excluir</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default Leaders;
