import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useApp } from '../context/AppContext';
import { supabase } from '../lib/supabase';
import logoImg from '../assets/cc-logo-small.png';
import { 
  Edit2, X, Check, Search, Trash2, UserPlus, Calendar, Phone, 
  MapPin, ArrowRight, Shield, Save, Tag, AlertCircle, Clock, 
  CheckCircle, MessageSquare, FileDown, Heart, Building2
} from 'lucide-react';
import DatePicker from '../components/DatePicker';
import Dropdown from '../components/Dropdown';
import Autocomplete from '../components/Autocomplete';
import { MANAUS_NEIGHBORHOODS_TO_ZONES } from '../utils/manausMapping';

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

/* Extras desta tela: 5 números, filtros, selos de retorno e botões de ação */
const VIS_STYLE = `
.vis-stats { grid-template-columns: repeat(5, minmax(0, 1fr)); }
.vis-stats .mbr-stat { padding: 1rem 1.1rem; gap: 0.85rem; }
.vis-stats .mbr-stat-icon { width: 42px; height: 42px; }
.vis-stats .mbr-stat-label { white-space: normal; font-size: 0.7rem; letter-spacing: 0.05em; line-height: 1.3; }
.vis-date { width: 200px; }
.vis-heart { color: #f87171; }
.mbr-card-head.vis-card-head { flex-direction: column; align-items: stretch; }
.vis-filters { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; }
.vis-filters .mbr-search { flex: 1; min-width: 220px; max-width: none; }
.vis-filters .mbr-search input { height: 51px; }
/* Mesma altura nos 3 filtros (um deles tem ícone e ficava mais alto) */
.vis-filters > div > div > button { min-height: 51px !important; padding-top: 0.5rem !important; padding-bottom: 0.5rem !important; }
.mbr-page .table.mbr-table.vis-table th,
.mbr-page .table.mbr-table.vis-table td { padding: 0.85rem 0.6rem; }
.mbr-page .table.mbr-table.vis-table td { font-size: 0.84rem; }
.vis-row-actions { display: flex; gap: 0.4rem; align-items: center; }
.vis-title-row { display: flex; align-items: center; gap: 0.6rem 1rem; flex-wrap: wrap; min-width: 0; }
.vis-urlfilter { display: flex; min-width: 0; }
.vis-urlfilter-chip { display: inline-flex; align-items: center; gap: 0.55rem; max-width: 100%; min-width: 0; padding: 0.35rem 0.4rem 0.35rem 0.85rem; border-radius: 999px; background: #1c1c1c; border: 1px solid #2e2e2e; color: #d4d4d4; font-size: 0.85rem; font-weight: 500; }
.vis-urlfilter-chip > svg { color: #a3a3a3; flex-shrink: 0; }
.vis-urlfilter-text { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vis-urlfilter-text strong { color: #ffffff; font-weight: 700; }
.vis-urlfilter-count { flex-shrink: 0; background: #262626; color: #ffffff; border-radius: 999px; padding: 1px 9px; font-size: 0.75rem; font-weight: 600; white-space: nowrap; }
.vis-urlfilter-chip button { width: 26px; height: 26px; flex-shrink: 0; border-radius: 50%; border: none; background: transparent; color: #a3a3a3; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background-color 0.15s, color 0.15s; }
.vis-urlfilter-chip button:hover { background: #262626; color: #ffffff; }
.vis-pill { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.28rem 0.7rem; border-radius: 999px; font-size: 0.74rem; font-weight: 700; white-space: nowrap; width: fit-content; border: 1px solid transparent; }
.vis-pill.ok { background: rgba(34,197,94,0.12); color: #4ade80; border-color: rgba(34,197,94,0.25); }
.vis-pill.bad { background: rgba(239,68,68,0.12); color: #f87171; border-color: rgba(239,68,68,0.25); }
.vis-pill.wait { background: #1c1c1c; color: #a3a3a3; border-color: #2e2e2e; }
.vis-pill.queue { background: rgba(249,115,22,0.12); color: #fb923c; border-color: rgba(249,115,22,0.25); }
.vis-wa { width: 100%; display: flex; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.8rem; border-radius: 12px; cursor: pointer; font-size: 0.9rem; font-weight: 700; background: rgba(34,197,94,0.12); color: #4ade80; border: 1px solid rgba(34,197,94,0.3); transition: background-color 0.2s; }
.vis-wa:hover { background: rgba(34,197,94,0.2); }
.vis-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; align-items: end; }
.vis-grid2 .mbr-input { height: 56px; } /* mesma altura do campo Estado Civil ao lado */
.vis-promote-icon { width: 72px; height: 72px; margin: 0 auto 1.25rem; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: #ffffff; color: #000000; }
@media (max-width: 1100px) {
  .vis-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .vis-stats > :first-child { grid-column: 1 / -1; }
}
@media (max-width: 768px) {
  .vis-actions { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .vis-actions .ts-btn-secondary { white-space: normal; height: auto; min-height: 44px; padding: 0.55rem 0.75rem; line-height: 1.2; text-align: center; }
  .vis-actions .vis-new { order: -1; grid-column: 1 / -1; }
  .vis-actions .vis-date { width: auto; grid-column: 1 / -1; order: 1; }
  .vis-filters { justify-content: stretch; }
  .vis-filters > * { flex: 1 1 100%; min-width: 0 !important; max-width: none !important; }
  .vis-filters .mbr-search { max-width: none; }
  .vis-stats > :first-child { flex-direction: row; align-items: center; }
}
@media (max-width: 480px) { .vis-grid2 { grid-template-columns: 1fr; } }
`;

/* ─── Modal de Novo Visitante ────────────────────────── */
const AddVisitorModal = ({ leaders, neighborhoods, onSave, onClose }) => {
  const [form, setForm] = useState({
    name: '',
    phone: '',
    neighborhood: '',
    assigned_leader_id: null,
    maritalStatus: '',
    age: ''
  });
  const [saving, setSaving] = useState(false);

  const handlePhoneChange = (e) => {
    let v = e.target.value.replace(/\D/g, '');
    if (v.length > 11) v = v.substring(0, 11);
    if (v.length > 2) v = `(${v.substring(0, 2)}) ${v.substring(2)}`;
    if (v.length > 10) v = `${v.substring(0, 10)}-${v.substring(10)}`;
    setForm(p => ({ ...p, phone: v }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const res = await onSave(form);
      if (res.error) {
        alert("Erro ao cadastrar: " + res.error.message);
      } else {
        onClose();
      }
    } catch (err) {
      alert("Erro interno: " + err.message);
    }
    setSaving(false);
  };

  return ReactDOM.createPortal(
    <div className="mbr-overlay">
      <div className="mbr-modal animate-scale-up" style={{ maxWidth: '460px' }}>
        <div className="mbr-modal-head">
          <h3>Novo Visitante</h3>
          <button type="button" onClick={onClose} className="mbr-x" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mbr-modal-body custom-scrollbar">
          <div>
            <label className="mbr-label">Nome Completo</label>
            <input 
              type="text" 
              autoFocus
              className="mbr-input"
              value={form.name} 
              onChange={e => setForm(p => ({ ...p, name: e.target.value }))} 
              required 
            />
          </div>
          <div>
            <label className="mbr-label">Telefone / WhatsApp</label>
            <div className="mbr-field">
              <Phone size={16} />
              <input 
                type="text" 
                placeholder="(00) 00000-0000"
                className="mbr-input"
                value={form.phone} 
                onChange={handlePhoneChange} 
              />
            </div>
          </div>
          <Autocomplete
            label="Bairro"
            value={form.neighborhood}
            onChange={val => setForm(p => ({ ...p, neighborhood: val }))}
            options={neighborhoods}
            placeholder="Ex: Cidade Nova..."
            icon={MapPin}
          />

          <div className="vis-grid2">
            <div>
              <Dropdown
                label="Estado Civil"
                value={form.maritalStatus}
                valueLabel={form.maritalStatus}
                options={[
                  { value: 'Solteiro(a)', label: 'Solteiro(a)' },
                  { value: 'Casado(a)', label: 'Casado(a)' },
                  { value: 'Divorciado(a)', label: 'Divorciado(a)' },
                  { value: 'Viúvo(a)', label: 'Viúvo(a)' },
                  { value: 'União Estável', label: 'União Estável' }
                ]}
                onSelect={opt => setForm(p => ({ ...p, maritalStatus: opt.value }))}
                placeholder="Selecione..."
                icon={Heart}
              />
            </div>
            <div>
              <label className="mbr-label">Idade</label>
              <input 
                type="number" 
                min="0"
                max="120"
                className="mbr-input"
                value={form.age} 
                onChange={e => setForm(p => ({ ...p, age: e.target.value }))} 
              />
            </div>
          </div>

          <div>
            <Dropdown
              label="Atribuir Coordenador"
              value={form.assigned_leader_id}
              valueLabel={leaders.find(l => l.id === form.assigned_leader_id)?.name}
              options={leaders.map(l => ({ value: l.id, label: l.name }))}
              onSelect={opt => setForm(p => ({ ...p, assigned_leader_id: opt.value }))}
              placeholder="Auto-atribuição por bairro..."
              icon={Shield}
            />
            <p className="mbr-hint">Se vazio, o sistema tentará mapear pelo bairro automaticamente.</p>
          </div>
        </form>

        <div className="mbr-modal-foot">
          <button type="button" onClick={onClose} className="mbr-btn mbr-btn-ghost">Cancelar</button>
          <button type="button" onClick={handleSubmit} disabled={saving} className="mbr-btn mbr-btn-primary">
            {saving ? 'Cadastrando...' : <><CheckCircle size={18} /> Cadastrar Visitante</>}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ─── Modal de Edição de Visitante ────────────────────────── */
const EditVisitorModal = ({ visitor, leaders, neighborhoods, churches, onSave, onClose }) => {
  const [form, setForm] = useState({
    name: visitor.name,
    phone: visitor.phone ?? '',
    neighborhood: visitor.neighborhood ?? '',
    assigned_leader_id: visitor.assigned_leader_id ?? null,
    maritalStatus: visitor.maritalStatus ?? '',
    age: visitor.age ?? '',
    church_id: visitor.church_id ?? ''
  });
  const [saving, setSaving] = useState(false);
  const [localLeaders, setLocalLeaders] = useState(leaders);
  const [loadingLeaders, setLoadingLeaders] = useState(false);

  useEffect(() => {
    const fetchLeaders = async () => {
      if (!form.church_id) return;
      setLoadingLeaders(true);
      const { data } = await supabase
        .from('coordenadores')
        .select('id, name')
        .eq('church_id', form.church_id)
        .order('name');
      
      if (data) {
        setLocalLeaders(data);
      }
      setLoadingLeaders(false);
    };

    fetchLeaders();
  }, [form.church_id]);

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
    try {
      const res = await onSave(visitor.id, form);
      if (res.error) {
        alert("Erro ao salvar: " + res.error.message);
      } else {
        onClose();
      }
    } catch (err) {
      alert("Erro interno: " + err.message);
    }
    setSaving(false);
  };

  return ReactDOM.createPortal(
    <div className="mbr-overlay">
      <div className="mbr-modal animate-scale-up" style={{ maxWidth: '460px' }}>
        <div className="mbr-modal-head">
          <h3>Editar Visitante</h3>
          <button type="button" onClick={onClose} className="mbr-x" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSave} className="mbr-modal-body custom-scrollbar">
          <div>
            <label className="mbr-label">Nome Completo</label>
            <input 
              type="text" 
              className="mbr-input"
              value={form.name} 
              onChange={e => setForm(p => ({ ...p, name: e.target.value }))} 
              required 
            />
          </div>
          <div>
            <label className="mbr-label">Telefone / WhatsApp</label>
            <div className="mbr-field">
              <Phone size={16} />
              <input 
                type="text" 
                className="mbr-input"
                value={form.phone} 
                onChange={handlePhoneChange} 
              />
            </div>
          </div>
          <Autocomplete
            label="Bairro"
            value={form.neighborhood}
            onChange={val => setForm(p => ({ ...p, neighborhood: val }))}
            options={neighborhoods}
            placeholder="Ex: Cidade Nova..."
            icon={MapPin}
          />

          <div className="vis-grid2">
            <div>
              <Dropdown
                label="Estado Civil"
                value={form.maritalStatus}
                valueLabel={form.maritalStatus}
                options={[
                  { value: 'Solteiro(a)', label: 'Solteiro(a)' },
                  { value: 'Casado(a)', label: 'Casado(a)' },
                  { value: 'Divorciado(a)', label: 'Divorciado(a)' },
                  { value: 'Viúvo(a)', label: 'Viúvo(a)' },
                  { value: 'União Estável', label: 'União Estável' }
                ]}
                onSelect={opt => setForm(p => ({ ...p, maritalStatus: opt.value }))}
                placeholder="Selecione..."
                icon={Heart}
              />
            </div>
            <div>
              <label className="mbr-label">Idade</label>
              <input 
                type="number" 
                min="0"
                max="120"
                className="mbr-input"
                value={form.age} 
                onChange={e => setForm(p => ({ ...p, age: e.target.value }))} 
              />
            </div>
          </div>

          <div>
            <Dropdown
              label="Coordenador Responsável"
              value={form.assigned_leader_id}
              valueLabel={localLeaders.find(l => l.id === form.assigned_leader_id)?.name}
              options={localLeaders.map(l => ({ value: l.id, label: l.name }))}
              onSelect={opt => setForm(p => ({ ...p, assigned_leader_id: opt.value }))}
              placeholder={loadingLeaders ? "Carregando..." : "Selecione um coordenador..."}
              icon={Shield}
            />
          </div>

          <div>
            <Dropdown
              label="Unidade (Igreja)"
              value={form.church_id}
              valueLabel={churches?.find(c => c.id === form.church_id)?.name}
              options={churches?.map(c => ({ value: c.id, label: c.name })) || []}
              onSelect={opt => setForm(p => {
                if (p.church_id !== opt.value) {
                  return { ...p, church_id: opt.value, assigned_leader_id: null };
                }
                return p;
              })}
              placeholder="Selecione a unidade..."
              icon={Building2}
            />
          </div>

          {form.assigned_leader_id && (
            <button
              type="button"
              className="vis-wa"
              onClick={() => {
                const leader = leaders.find(l => l.id === form.assigned_leader_id);
                if (!leader || !leader.phone) {
                  alert('Coordenador sem telefone cadastrado.');
                  return;
                }
                const msg = encodeURIComponent(`Olá ${leader.name}!\n\nTemos um novo visitante sob sua responsabilidade:\n\nNome: *${form.name}*\nTelefone: ${form.phone}\nBairro: ${form.neighborhood}\n\nPor favor, faça o primeiro contato e dê as boas-vindas!`);
                window.open(`https://wa.me/55${leader.phone.replace(/\D/g, '')}?text=${msg}`, '_blank');
              }}
            >
              <MessageSquare size={18} /> Notificar Coordenador via WhatsApp
            </button>
          )}
        </form>

        <div className="mbr-modal-foot">
          <button type="button" onClick={onClose} className="mbr-btn mbr-btn-ghost">Cancelar</button>
          <button type="button" onClick={handleSave} disabled={saving} className="mbr-btn mbr-btn-primary">
            {saving ? 'Salvando...' : <><Save size={18} /> Salvar Alterações</>}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ─── Página Principal ─────────────────────────────────────── */
const Visitors = () => {
  const { 
    visitors, leaders, addVisitor, updateVisitor, deleteVisitor, 
    promoteVisitorToMember, visitorSearch, setVisitorSearch, loading,
    activeChurch, churches 
  } = useApp();
  
  // Computar bairros únicos do sistema + mapeamento oficial
  const systemNeighborhoods = React.useMemo(() => {
    const fromMapping = Object.keys(MANAUS_NEIGHBORHOODS_TO_ZONES);
    const fromVisitors = visitors.map(v => v.neighborhood).filter(Boolean);
    return Array.from(new Set([...fromMapping, ...fromVisitors])).sort();
  }, [visitors]);

  const [editingVisitor, setEditingVisitor] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [visitorToDelete, setVisitorToDelete] = useState(null);
  const [showPromoteModal, setShowPromoteModal] = useState(false);
  const [visitorToPromote, setVisitorToPromote] = useState(null);

  const [filterStatus, setFilterStatus] = useState('all');
  const [filterCoordinator, setFilterCoordinator] = useState('all');
  const [filterZone, setFilterZone] = useState('all');
  const [filterDate, setFilterDate] = useState('');

  // Filtro vindo do endereço (botão "Ver os N visitantes" do mapa do Dashboard):
  //   /visitors?coordenador=<id>  -> só os visitantes desse coordenador
  //   /visitors?semCoordenador=1  -> só os visitantes sem coordenador
  const [searchParams, setSearchParams] = useSearchParams();
  const urlNoCoordinator = searchParams.get('semCoordenador') === '1';
  const urlCoordinator = urlNoCoordinator ? null : (searchParams.get('coordenador') || null);
  const urlFilterActive = urlNoCoordinator || !!urlCoordinator;
  const urlCoordinatorName = urlCoordinator
    ? (leaders.find(l => String(l.id) === urlCoordinator)?.name || 'não encontrado')
    : null;

  const clearUrlFilter = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('coordenador');
    next.delete('semCoordenador');
    setSearchParams(next, { replace: true });
  };

  const filteredVisitors = React.useMemo(() => {
    return visitors
      .filter(v => {
        const matchesSearch = v.name.toLowerCase().includes(visitorSearch.toLowerCase());
        
        let matchesStatus = true;
        if (filterStatus === 'waiting') matchesStatus = !v.assigned_leader_id;
        else if (filterStatus === 'pending') matchesStatus = v.followup_status === 'pending' || !v.followup_status;
        else if (filterStatus === 'denied') matchesStatus = v.followup_status === 'denied';
        else if (filterStatus === 'confirmed') matchesStatus = v.followup_status === 'confirmed';

        let matchesCoordinator = true;
        if (filterCoordinator !== 'all') {
          matchesCoordinator = v.assigned_leader_id === filterCoordinator;
        }

        let matchesZone = true;
        if (filterZone !== 'all') {
          const zone = MANAUS_NEIGHBORHOODS_TO_ZONES[v.neighborhood] || 'Outros';
          matchesZone = zone === filterZone;
        }

        let matchesUrl = true;
        if (urlNoCoordinator) matchesUrl = !v.assigned_leader_id;
        else if (urlCoordinator) matchesUrl = String(v.assigned_leader_id) === urlCoordinator;

        let matchesDate = true;
        if (filterDate) {
          const dateObj = new Date(v.createdAt);
          const visitorDate = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
          matchesDate = visitorDate === filterDate;
        }

        return matchesSearch && matchesStatus && matchesCoordinator && matchesZone && matchesDate && matchesUrl;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)); // Mais recentes primeiro
  }, [visitors, visitorSearch, filterStatus, filterCoordinator, filterZone, filterDate, urlCoordinator, urlNoCoordinator]);

  const exportToPDF = () => {
    const doc = new jsPDF();
    const now = new Date().toLocaleDateString('pt-BR');
    const churchName = activeChurch?.name || 'Chama Church';

    // Rótulo do filtro ativo
    const statusLabel =
      filterStatus === 'all' ? null :
      filterStatus === 'waiting' ? 'Fila de Espera' :
      filterStatus === 'pending' ? 'Pendentes' :
      filterStatus === 'denied' ? 'Sem Contato' :
      'Confirmados';

    // Usa os visitantes já filtrados pela tela
    const dataSet = filteredVisitors;

    // --- LOGO ---
    try {
      doc.addImage(logoImg, 'PNG', 160, 10, 35, 12);
    } catch (e) {
      console.error('Erro ao adicionar logo:', e);
    }

    // --- CABEÇALHO ---
    doc.setFontSize(22);
    doc.setTextColor(79, 70, 229);
    doc.text('Relatório de Visitantes', 14, 22);
    
    doc.setFontSize(14);
    doc.setTextColor(100, 116, 139);
    doc.text(churchName, 14, 30);
    
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`Data de emissão: ${now}`, 14, 36);

    if (statusLabel) {
      doc.setTextColor(245, 158, 11);
      doc.text(`Filtro aplicado: ${statusLabel}  (${dataSet.length} registros)`, 14, 42);
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(14, statusLabel ? 47 : 42, 196, statusLabel ? 47 : 42);

    const startY = statusLabel ? 55 : 50;

    if (filterStatus === 'pending') {
      // --- MODO PENDENTES: tabela única com total + pendentes ---
      const pendingStats = leaders.map(leader => {
        const total = visitors.filter(v => v.assigned_leader_id === leader.id).length;
        const pending = dataSet.filter(v => v.assigned_leader_id === leader.id).length;
        if (total === 0 && pending === 0) return null;
        return [leader.name, total.toString(), pending.toString()];
      }).filter(Boolean);

      doc.setFontSize(14);
      doc.setTextColor(30, 41, 59);
      doc.text('1. Visitantes Pendentes por Coordenador', 14, startY);

      autoTable(doc, {
        startY: startY + 5,
        head: [['Coordenador Responsável', 'Total de Visitantes', 'Pendentes']],
        body: pendingStats.length > 0 ? pendingStats : [['Nenhum registro encontrado', '0', '0']],
        theme: 'grid',
        headStyles: { fillColor: [245, 158, 11], fontStyle: 'bold' },
        columnStyles: {
          1: { halign: 'center' },
          2: { halign: 'center', textColor: [245, 158, 11], fontStyle: 'bold' }
        },
        styles: { fontSize: 10, cellPadding: 5 }
      });

    } else {
      // --- MODO PADRÃO: tabela unificada por coordenador ---

      const coordStats = leaders.map(leader => {
        const total = dataSet.filter(v => v.assigned_leader_id === leader.id).length;
        const pending = dataSet.filter(v => v.assigned_leader_id === leader.id && (v.followup_status === 'pending' || !v.followup_status)).length;
        const confirmed = dataSet.filter(v => v.assigned_leader_id === leader.id && v.followup_status === 'confirmed').length;
        if (total === 0) return null;
        return [leader.name, total.toString(), pending.toString(), confirmed.toString()];
      }).filter(Boolean);

      // Fila de espera (sem coordenador)
      const waitingCount = dataSet.filter(v => !v.assigned_leader_id).length;
      if (waitingCount > 0) {
        coordStats.push(['Fila de Espera (Sem Coordenador)', waitingCount.toString(), waitingCount.toString(), '0']);
      }

      doc.setFontSize(14);
      doc.setTextColor(30, 41, 59);
      doc.text(`1. ${statusLabel ? statusLabel + ' ' : 'Visitantes '}por Coordenador`, 14, startY);

      autoTable(doc, {
        startY: startY + 5,
        head: [['Coordenador Responsável', 'Total', 'Pendentes', 'Confirmados']],
        body: coordStats.length > 0 ? coordStats : [['Nenhum registro encontrado', '0', '0', '0']],
        theme: 'grid',
        headStyles: { fillColor: [99, 102, 241], fontStyle: 'bold' },
        columnStyles: {
          1: { halign: 'center' },
          2: { halign: 'center', textColor: [245, 158, 11], fontStyle: 'bold' },
          3: { halign: 'center', textColor: [16, 185, 129], fontStyle: 'bold' }
        },
        styles: { fontSize: 10, cellPadding: 5 }
      });

      // Tabela 2: por zona
      const zones = ['Zona Norte', 'Zona Leste', 'Zona Sul', 'Zona Centro-Sul', 'Zona Centro-Oeste', 'Zona Oeste', 'Zona Rural', 'Outros'];
      const zoneStats = zones.map(zone => {
        const count = dataSet.filter(v => {
          const vZone = MANAUS_NEIGHBORHOODS_TO_ZONES[v.neighborhood] || 'Outros';
          return vZone === zone;
        }).length;
        return [zone, count.toString()];
      }).filter(row => parseInt(row[1]) > 0);

      const nextY = doc.lastAutoTable.finalY + 15;
      doc.text('2. Distribuição por Zona (Manaus)', 14, nextY);

      autoTable(doc, {
        startY: nextY + 5,
        head: [['Zona / Região', 'Total de Visitantes']],
        body: zoneStats.length > 0 ? zoneStats : [['Nenhum registro encontrado', '0']],
        theme: 'grid',
        headStyles: { fillColor: [168, 85, 247], fontStyle: 'bold' },
        styles: { fontSize: 10, cellPadding: 5 }
      });
    }

    // Rodapé
    const pageCount = doc.internal.getNumberOfPages();
    doc.setFontSize(8);
    for(let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.text(`Página ${i} de ${pageCount}`, 196, 285, { align: 'right' });
    }
    
    doc.save(`Relatorio_Visitantes_${churchName.replace(/\s+/g, '_')}_${now.replace(/\//g, '-')}.pdf`);
  };

  const handleDeleteClick = (v) => {
    setVisitorToDelete(v);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (visitorToDelete) {
      await deleteVisitor(visitorToDelete.id);
      setShowDeleteModal(false);
      setVisitorToDelete(null);
    }
  };

  const handlePromoteClick = (v) => {
    setVisitorToPromote(v);
    setShowPromoteModal(true);
  };

  const confirmPromote = async () => {
    if (visitorToPromote) {
      await promoteVisitorToMember(visitorToPromote);
      setShowPromoteModal(false);
      setVisitorToPromote(null);
    }
  };

  if (loading) return <div className="p-8 text-center" style={{ color: '#a3a3a3' }}>Carregando visitantes...</div>;

  return (
    <div className="mbr-page animate-fade-in">
      <style>{MBR_STYLE + VIS_STYLE}</style>

      {/* ── Header ── */}
      <div className="mbr-head">
        <div>
          <h2 className="mbr-title">Visitantes / Inscrições</h2>
          <p className="mbr-sub">Acompanhe novos visitantes e pessoas interessadas</p>
        </div>

        <div className="mbr-actions vis-actions">
          <button onClick={exportToPDF} className="ts-btn-secondary">
            <FileDown size={18} /> Relatório PDF
          </button>

          <div className="vis-date">
            <DatePicker value={filterDate} onChange={setFilterDate} placeholder="Filtrar por data" />
          </div>

          <button
            onClick={() => {
              const slug = activeChurch?.name ? activeChurch.name.toLowerCase().replace('chama church - ', '').replace(/ /g, '-') : '';
              window.open(`/decisoes?church=${slug}`, '_blank');
            }}
            className="ts-btn-secondary"
          >
            <Heart size={18} className="vis-heart" /> Confirmar Decisões
          </button>

          <button onClick={() => setShowAddModal(true)} className="ts-btn-primary vis-new">
            <UserPlus size={18} /> Novo Visitante
          </button>
        </div>
      </div>

      {/* ── Banners de Status ── */}
      <div className="mbr-stats vis-stats">

        {/* Total (destaque) */}
        <div className="mbr-stat">
          <div className="mbr-stat-icon main">
            <UserPlus size={24} />
          </div>
          <div className="mbr-stat-text">
            <p className="mbr-stat-label">Total de Visitantes</p>
            <h2 className="mbr-stat-val">{visitors.length}</h2>
          </div>
        </div>

        {/* Fila de Espera */}
        <div className="mbr-stat">
          <div className="mbr-stat-icon queue">
            <AlertCircle size={24} />
          </div>
          <div className="mbr-stat-text">
            <p className="mbr-stat-label">Fila de Espera</p>
            <h2 className="mbr-stat-val">{visitors.filter(v => !v.assigned_leader_id).length}</h2>
          </div>
        </div>

        {/* Pendentes */}
        <div className="mbr-stat">
          <div className="mbr-stat-icon warn">
            <Clock size={24} />
          </div>
          <div className="mbr-stat-text">
            <p className="mbr-stat-label">Pendentes</p>
            <h2 className="mbr-stat-val">{visitors.filter(v => v.followup_status === 'pending' || !v.followup_status).length}</h2>
          </div>
        </div>

        {/* Sem Contato */}
        <div className="mbr-stat">
          <div className="mbr-stat-icon bad">
            <X size={24} />
          </div>
          <div className="mbr-stat-text">
            <p className="mbr-stat-label">Sem Contato</p>
            <h2 className="mbr-stat-val">{visitors.filter(v => v.followup_status === 'denied').length}</h2>
          </div>
        </div>

        {/* Confirmados */}
        <div className="mbr-stat">
          <div className="mbr-stat-icon ok">
            <CheckCircle size={24} />
          </div>
          <div className="mbr-stat-text">
            <p className="mbr-stat-label">Confirmados</p>
            <h2 className="mbr-stat-val">{visitors.filter(v => v.followup_status === 'confirmed').length}</h2>
          </div>
        </div>
      </div>

      <div className="card mbr-card">
        <div className="mbr-card-head vis-card-head">
          <div className="vis-title-row">
            <h3 className="mbr-card-title">Novas Inscrições <span className="mbr-count">{filteredVisitors.length}</span></h3>
            {urlFilterActive && (
              <div className="vis-urlfilter">
                <span className="vis-urlfilter-chip">
                  <Shield size={14} />
                  <span className="vis-urlfilter-text">
                    {urlNoCoordinator ? <strong>Sem coordenador</strong> : <>Coordenador: <strong>{urlCoordinatorName}</strong></>}
                  </span>
                  <span className="vis-urlfilter-count">
                    {filteredVisitors.length} {filteredVisitors.length === 1 ? 'visitante' : 'visitantes'}
                  </span>
                  <button type="button" onClick={clearUrlFilter} title="Tirar este filtro" aria-label="Tirar este filtro">
                    <X size={14} />
                  </button>
                </span>
              </div>
            )}
          </div>
          <div className="vis-filters">
            {/* Status (Fila de Espera, Pendentes, etc) */}
            <div style={{ minWidth: '180px' }}>
              <Dropdown
                value={filterStatus}
                valueLabel={
                  filterStatus === 'all' ? 'Todos os Status' :
                  filterStatus === 'waiting' ? 'Fila de Espera' :
                  filterStatus === 'pending' ? 'Pendentes' :
                  filterStatus === 'denied' ? 'Sem Contato' :
                  'Confirmados'
                }
                options={[
                  { value: 'all', label: 'Todos os Status' },
                  { value: 'waiting', label: 'Fila de Espera' },
                  { value: 'pending', label: 'Pendentes' },
                  { value: 'denied', label: 'Sem Contato' },
                  { value: 'confirmed', label: 'Confirmados' }
                ]}
                onSelect={opt => setFilterStatus(opt.value)}
                icon={AlertCircle}
              />
            </div>

            {/* Zonas */}
            <div style={{ minWidth: '160px' }}>
              <Dropdown
                value={filterZone}
                valueLabel={filterZone === 'all' ? 'Todas as Zonas' : filterZone}
                options={[
                  { value: 'all', label: 'Todas as Zonas' },
                  { value: 'Zona Norte', label: 'Zona Norte' },
                  { value: 'Zona Leste', label: 'Zona Leste' },
                  { value: 'Zona Sul', label: 'Zona Sul' },
                  { value: 'Zona Centro-Sul', label: 'Zona Centro-Sul' },
                  { value: 'Zona Centro-Oeste', label: 'Zona Centro-Oeste' },
                  { value: 'Zona Oeste', label: 'Zona Oeste' },
                  { value: 'Zona Rural', label: 'Zona Rural' },
                  { value: 'Outros', label: 'Outros' }
                ]}
                onSelect={opt => setFilterZone(opt.value)}
              />
            </div>
            
            {/* Coordenadores */}
            <div style={{ minWidth: '200px' }}>
              <Dropdown
                value={filterCoordinator}
                valueLabel={filterCoordinator === 'all' ? 'Todos Coordenadores' : (leaders.find(l => l.id === filterCoordinator)?.name || 'Desconhecido')}
                options={[
                  { value: 'all', label: 'Todos Coordenadores' },
                  ...leaders.map(l => ({ value: l.id, label: l.name }))
                ]}
                onSelect={opt => setFilterCoordinator(opt.value)}
              />
            </div>

            {/* Pesquisa */}
            <div className="mbr-search">
              <Search size={18} />
              <input
                type="text"
                placeholder="Pesquisar visitante..."
                value={visitorSearch}
                onChange={(e) => setVisitorSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {filteredVisitors.length > 0 ? (
          <div className="mbr-scroll custom-scrollbar">
            <table className="table mbr-table vis-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Estado Civil</th>
                  <th>Idade</th>
                  <th>Contato</th>
                  <th>Bairro</th>
                  <th>Coordenador Responsável</th>
                  <th>Data Registro</th>
                  <th style={{ width: '120px' }}>Feedback</th>
                  <th style={{ width: '150px' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredVisitors.map((v) => (
                  <tr key={v.id}>
                    <td className="mbr-name">{v.name}</td>
                    <td>{v.maritalStatus || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{v.age ? `${v.age} anos` : '—'}</td>
                    <td>
                      <div className="mbr-cell">
                        <Phone size={14} className="mbr-muted" />
                        {v.phone || '—'}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <MapPin size={14} className="mbr-muted" style={{ flexShrink: 0 }} />
                        {v.neighborhood || '—'}
                      </div>
                    </td>
                    <td>
                      {v.assigned_leader_id ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <Shield size={14} className="mbr-muted" style={{ flexShrink: 0 }} />
                          <span style={{ fontWeight: 500, color: '#ffffff' }}>
                            {leaders.find(l => l.id === v.assigned_leader_id)?.name || 'Coordenador removido'}
                          </span>
                        </div>
                      ) : (
                        <div className="vis-pill queue">
                          <AlertCircle size={12} /> Fila de Espera
                        </div>
                      )}
                    </td>
                    <td className="mbr-muted" style={{ whiteSpace: 'nowrap' }}>
                      {new Date(v.createdAt).toLocaleDateString('pt-BR')}
                    </td>
                    <td>
                      {v.followup_status === 'confirmed' && (
                        <div className="vis-pill ok">
                          <CheckCircle size={12} /> Confirmado
                        </div>
                      )}
                      {v.followup_status === 'denied' && (
                        <div className="vis-pill bad">
                          <AlertCircle size={12} /> Sem Contato
                        </div>
                      )}
                      {(!v.followup_status || v.followup_status === 'pending') && (
                        <div className="vis-pill wait">
                          <Clock size={12} /> Pendente
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="vis-row-actions">
                        <button 
                          onClick={() => handlePromoteClick(v)} 
                          className="btn-action-text" 
                          title="Promover a Membro"
                        >
                          <ArrowRight size={14} /> Membro
                        </button>
                        <button onClick={() => setEditingVisitor(v)} className="btn-icon" title="Editar">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => handleDeleteClick(v)} className="btn-icon danger" title="Excluir">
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
            {visitorSearch ? 'Nenhum visitante encontrado para esta busca.' : 'Nenhum visitante cadastrado no momento.'}
          </div>
        )}
      </div>

      {editingVisitor && (
        <EditVisitorModal
          visitor={editingVisitor}
          leaders={leaders}
          neighborhoods={systemNeighborhoods}
          churches={churches}
          onSave={updateVisitor}
          onClose={() => setEditingVisitor(null)}
        />
      )}

      {showAddModal && (
        <AddVisitorModal 
          leaders={leaders}
          onSave={addVisitor}
          neighborhoods={systemNeighborhoods}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {showDeleteModal && ReactDOM.createPortal(
        <div className="mbr-overlay">
          <div className="mbr-modal animate-scale-up" style={{ maxWidth: '400px' }}>
            <div className="mbr-confirm">
              <div className="mbr-confirm-icon">
                <Trash2 size={28} />
              </div>
              <h3>Excluir Visitante?</h3>
              <p>Tem certeza que deseja excluir <strong>{visitorToDelete?.name}</strong>? Esta ação não pode ser desfeita.</p>
            </div>
            <div className="mbr-modal-foot">
              <button type="button" onClick={() => setShowDeleteModal(false)} className="mbr-btn mbr-btn-ghost">Cancelar</button>
              <button type="button" onClick={confirmDelete} className="mbr-btn mbr-btn-danger">Excluir</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showPromoteModal && ReactDOM.createPortal(
        <div className="mbr-overlay">
          <div className="mbr-modal animate-scale-up" style={{ maxWidth: '440px' }}>
            <div className="mbr-confirm" style={{ padding: '2.25rem 1.75rem 1.5rem' }}>
              <div className="vis-promote-icon">
                <CheckCircle size={36} />
              </div>
              <h3 style={{ fontSize: '1.4rem' }}>Efetivar Novo Membro!</h3>
              <p style={{ fontSize: '1rem' }}>Você está prestes a converter o visitante <strong>{visitorToPromote?.name}</strong> em um membro oficial da igreja. Deseja prosseguir?</p>
            </div>
            <div className="mbr-modal-foot">
              <button type="button" onClick={() => setShowPromoteModal(false)} className="mbr-btn mbr-btn-ghost">Ainda não</button>
              <button type="button" onClick={confirmPromote} className="mbr-btn mbr-btn-primary">Sim, Efetivar!</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default Visitors;
