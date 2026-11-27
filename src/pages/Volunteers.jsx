import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useApp } from '../context/AppContext';
import logoImg from '../assets/cc-logo-small.png';
import { 
  Plus, Edit2, X, Check, Search, Trash2, Users, Briefcase, 
  FileDown, UserPlus, Phone, Calendar, Mail, Fingerprint,
  MoreVertical, CheckCircle, AlertCircle
} from 'lucide-react';
import DatePicker from '../components/DatePicker';
import { callWhatsApp } from '../utils/whatsapp';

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

/* Extras desta tela: departamentos para escolher, etiquetas e o aviso de boas-vindas */
const VOL_STYLE = `
.mbr-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.mbr-box { background: #1c1c1c; border: 1px solid #2e2e2e; border-radius: 12px; padding: 1rem; }
.mbr-box-title { margin: 0 0 0.75rem; font-size: 0.68rem; font-weight: 700; color: #a3a3a3; text-transform: uppercase; letter-spacing: 0.06em; }
.mbr-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; max-height: 132px; overflow-y: auto; padding: 0.1rem; }
.mbr-chip { padding: 0.4rem 0.8rem; border-radius: 999px; font-size: 0.78rem; font-weight: 600; cursor: pointer; background: #1c1c1c; color: #d4d4d4; border: 1px solid #2e2e2e; transition: background-color 0.15s, border-color 0.15s, color 0.15s; }
.mbr-chip:hover { border-color: #525252; color: #ffffff; }
.mbr-chip.on { background: #ffffff; color: #000000; border-color: #ffffff; }
.mbr-tags { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.mbr-tag { background: #1c1c1c; color: #d4d4d4; border: 1px solid #2e2e2e; padding: 2px 10px; border-radius: 999px; font-size: 0.72rem; font-weight: 600; white-space: nowrap; }
.mbr-toggle { display: flex; align-items: center; gap: 0.75rem; cursor: pointer; padding: 0.75rem 0.9rem; border-radius: 12px; background: #1c1c1c; border: 1px solid #2e2e2e; transition: background-color 0.2s, border-color 0.2s; user-select: none; }
.mbr-toggle span { font-size: 0.875rem; font-weight: 600; color: #a3a3a3; }
.mbr-toggle.on { background: rgba(34,197,94,0.10); border-color: rgba(34,197,94,0.35); }
.mbr-toggle.on span { color: #86efac; }
.mbr-check { width: 20px; height: 20px; border-radius: 6px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: #0a0a0a; border: 1.5px solid #525252; color: #0a0a0a; transition: background-color 0.2s, border-color 0.2s; }
.mbr-toggle.on .mbr-check { background: #22c55e; border-color: #22c55e; }
@media (max-width: 480px) { .mbr-grid2 { grid-template-columns: 1fr; } }
`;

/* ─── Modal de Novo Voluntário ─────────────────────────────── */
const AddVolunteerModal = ({ onSave, onClose }) => {
  const { departments, templates, churchSettings } = useApp();
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [departmentIds, setDepartmentIds] = useState([]);
  const [deptSearch, setDeptSearch] = useState('');
  const [sendWelcome, setSendWelcome] = useState(true);
  const [saving, setSaving] = useState(false);

  const handlePhoneChange = (e) => {
    let v = e.target.value.replace(/\D/g, '');
    if (v.length > 11) v = v.substring(0, 11);
    if (v.length > 2) v = `(${v.substring(0, 2)}) ${v.substring(2)}`;
    if (v.length > 10) v = `${v.substring(0, 10)}-${v.substring(10)}`;
    setContact(v);
  };

  const handleCpfChange = (e) => {
    let v = e.target.value.replace(/\D/g, '').substring(0, 11);
    if (v.length > 9) v = `${v.substring(0,3)}.${v.substring(3,6)}.${v.substring(6,9)}-${v.substring(9)}`;
    else if (v.length > 6) v = `${v.substring(0,3)}.${v.substring(3,6)}.${v.substring(6)}`;
    else if (v.length > 3) v = `${v.substring(0,3)}.${v.substring(3)}`;
    setCpf(v);
  };

  const toggleDept = (id) => {
    setDepartmentIds(prev => prev.includes(id) ? prev.filter(d => d !== id) : [...prev, id]);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim() || departmentIds.length === 0) {
      alert('Preencha o nome e selecione pelo menos um departamento.');
      return;
    }
    setSaving(true);

    // Salva o voluntário
    await onSave({ name: name.trim(), contact, departmentIds, birthDate, cpf, email });

    // Envia Boas-Vindas se solicitado
    if (sendWelcome && contact) {
      const welcomeTemplate = templates.find(t => t.id === 'welcome');
      if (welcomeTemplate) {
        const number = contact.replace(/\D/g, '');
        const formattedNumber = number.startsWith('55') ? number : `55${number}`;
        const volDepts = departmentIds.map(id => departments.find(d => d.id === id)?.name).filter(Boolean).join(', ');

        const message = welcomeTemplate.text
          .replace(/{{nome}}/g, name.trim())
          .replace(/{{departamentos}}/g, volDepts);

        try {
          const instance = churchSettings?.evolution_instance || 'Control_Church';

          // Envio pelo servidor (função 'whatsapp'): a chave da Evolution não fica no navegador
          const result = await callWhatsApp('send_text', {
            instance,
            number: formattedNumber,
            text: message
          });
          if (!result.ok) {
            console.error('Erro ao enviar boas-vindas:', result.status, result.data);
          }
        } catch (error) {
          console.error('Erro ao enviar boas-vindas:', error);
        }
      }
    }

    setSaving(false);
    onClose();
  };

  const filtered = departments.filter(d => d.name.toLowerCase().includes(deptSearch.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));

  return ReactDOM.createPortal(
    <div className="mbr-overlay">
      <div className="mbr-modal animate-scale-up">
        <div className="mbr-modal-head">
          <h3>Novo Voluntário</h3>
          <button type="button" onClick={onClose} className="mbr-x" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSave} className="mbr-modal-body custom-scrollbar">
          <div>
            <label className="mbr-label">Nome completo</label>
            <input 
              type="text" 
              autoFocus
              className="mbr-input"
              value={name} 
              onChange={e => setName(e.target.value)} 
              required 
            />
          </div>
          
          <div className="mbr-grid2">
            <div>
              <label className="mbr-label">WhatsApp</label>
              <div className="mbr-field">
                <Phone size={15} />
                <input 
                  type="text" 
                  className="mbr-input"
                  value={contact} 
                  onChange={handlePhoneChange} 
                />
              </div>
            </div>
            <div>
              <label className="mbr-label">Nascimento</label>
              <DatePicker value={birthDate} onChange={setBirthDate} placeholder="00/00/0000" />
            </div>
          </div>

          <div className="mbr-box">
            <p className="mbr-box-title">Dados Auxiliares</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="mbr-field">
                <Fingerprint size={15} />
                <input 
                  type="text" 
                  placeholder="CPF (Opcional)"
                  className="mbr-input"
                  value={cpf} onChange={handleCpfChange}
                />
              </div>
              <div className="mbr-field">
                <Mail size={15} />
                <input 
                  type="email" 
                  placeholder="E-mail (Opcional)"
                  className="mbr-input"
                  value={email} onChange={e => setEmail(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mbr-label">Departamentos <span className="mbr-req">*</span></label>
            <div className="mbr-field" style={{ marginBottom: '0.75rem' }}>
              <Search size={15} />
              <input 
                type="text" 
                placeholder="Buscar departamento..." 
                className="mbr-input"
                value={deptSearch} 
                onChange={e => setDeptSearch(e.target.value)}
              />
            </div>
            <div className="mbr-chips custom-scrollbar">
              {filtered.map(d => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => toggleDept(d.id)}
                  className={`mbr-chip${departmentIds.includes(d.id) ? ' on' : ''}`}
                >
                  {d.name}
                </button>
              ))}
            </div>
          </div>

          <div 
            onClick={() => setSendWelcome(!sendWelcome)}
            className={`mbr-toggle${sendWelcome ? ' on' : ''}`}
          >
            <div className="mbr-check">
              {sendWelcome && <Check size={12} strokeWidth={3} />}
            </div>
            <span>Enviar boas-vindas via WhatsApp</span>
          </div>
        </form>

        <div className="mbr-modal-foot">
          <button type="button" onClick={onClose} className="mbr-btn mbr-btn-ghost">Cancelar</button>
          <button type="button" onClick={handleSave} disabled={saving || !name.trim() || departmentIds.length === 0} className="mbr-btn mbr-btn-primary">
            {saving ? 'Processando...' : <><UserPlus size={18} /> Cadastrar</>}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ─── Modal de Edição ──────────────────────────────────────── */
const EditVolunteerModal = ({ volunteer, departments, onSave, onClose }) => {
  const [name, setName] = useState(volunteer.name);
  const [contact, setContact] = useState(volunteer.contact ?? '');
  const [birthDate, setBirthDate] = useState(volunteer.birthDate ?? '');
  const [cpf, setCpf] = useState(volunteer.cpf ?? '');
  const [email, setEmail] = useState(volunteer.email ?? '');
  const [departmentIds, setDepartmentIds] = useState(volunteer.departmentIds ?? []);
  const [deptSearch, setDeptSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const handlePhoneChange = (e) => {
    let v = e.target.value.replace(/\D/g, '');
    if (v.length > 11) v = v.substring(0, 11);
    if (v.length > 2) v = `(${v.substring(0, 2)}) ${v.substring(2)}`;
    if (v.length > 10) v = `${v.substring(0, 10)}-${v.substring(10)}`;
    setContact(v);
  };

  const handleCpfChange = (e) => {
    let v = e.target.value.replace(/\D/g, '').substring(0, 11);
    if (v.length > 9) v = `${v.substring(0,3)}.${v.substring(3,6)}.${v.substring(6,9)}-${v.substring(9)}`;
    else if (v.length > 6) v = `${v.substring(0,3)}.${v.substring(3,6)}.${v.substring(6)}`;
    else if (v.length > 3) v = `${v.substring(0,3)}.${v.substring(3)}`;
    setCpf(v);
  };

  const toggleDept = (id) => {
    setDepartmentIds(prev => prev.includes(id) ? prev.filter(d => d !== id) : [...prev, id]);
  };

  const handleSave = async () => {
    if (!name.trim() || departmentIds.length === 0) {
      alert('Preencha o nome e selecione pelo menos um departamento.');
      return;
    }
    setSaving(true);
    await onSave(volunteer.id, { name: name.trim(), contact, departmentIds, birthDate, cpf, email });
    setSaving(false);
    onClose();
  };

  const filtered = departments.filter(d => d.name.toLowerCase().includes(deptSearch.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));

  return ReactDOM.createPortal(
    <div className="mbr-overlay">
      <div className="mbr-modal animate-scale-up">
        <div className="mbr-modal-head">
          <h3>Editar Voluntário</h3>
          <button type="button" onClick={onClose} className="mbr-x" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div className="mbr-modal-body custom-scrollbar">
          <div>
            <label className="mbr-label">Nome completo</label>
            <input 
              type="text" 
              className="mbr-input"
              value={name} 
              onChange={e => setName(e.target.value)} 
            />
          </div>

          <div className="mbr-grid2">
            <div>
              <label className="mbr-label">WhatsApp</label>
              <div className="mbr-field">
                <Phone size={15} />
                <input 
                  type="text" 
                  className="mbr-input"
                  value={contact} 
                  onChange={handlePhoneChange} 
                />
              </div>
            </div>
            <div>
              <label className="mbr-label">Nascimento</label>
              <DatePicker value={birthDate} onChange={setBirthDate} placeholder="00/00/0000" />
            </div>
          </div>

          <div className="mbr-box">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="mbr-field">
                <Fingerprint size={15} />
                <input 
                  type="text" 
                  placeholder="CPF"
                  className="mbr-input"
                  value={cpf} onChange={handleCpfChange}
                />
              </div>
              <div className="mbr-field">
                <Mail size={15} />
                <input 
                  type="email" 
                  placeholder="E-mail"
                  className="mbr-input"
                  value={email} onChange={e => setEmail(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mbr-label">Departamentos <span className="mbr-req">*</span></label>
            <div className="mbr-field" style={{ marginBottom: '0.75rem' }}>
              <Search size={15} />
              <input 
                type="text" 
                placeholder="Buscar departamento..." 
                className="mbr-input"
                value={deptSearch} 
                onChange={e => setDeptSearch(e.target.value)}
              />
            </div>
            <div className="mbr-chips custom-scrollbar">
              {filtered.map(d => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => toggleDept(d.id)}
                  className={`mbr-chip${departmentIds.includes(d.id) ? ' on' : ''}`}
                >
                  {d.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mbr-modal-foot">
          <button type="button" onClick={onClose} className="mbr-btn mbr-btn-ghost">Cancelar</button>
          <button type="button" onClick={handleSave} disabled={saving} className="mbr-btn mbr-btn-primary">
            {saving ? 'Processando...' : <><Check size={18} /> Salvar Alterações</>}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ─── Página Principal ─────────────────────────────────────── */
const Volunteers = () => {
  const { 
    volunteers, addVolunteer, updateVolunteer, deleteVolunteer, 
    departments, volunteerSearch, setVolunteerSearch, activeChurch 
  } = useApp();
  
  const [editingVolunteer, setEditingVolunteer] = useState(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [volunteerToDelete, setVolunteerToDelete] = useState(null);

  const filteredVolunteers = React.useMemo(() => {
    return [...volunteers]
      .filter(v => v.name.toLowerCase().includes(volunteerSearch.toLowerCase()))
      .sort((a, b) => a.name.trim().localeCompare(b.name.trim(), 'pt-BR', { sensitivity: 'base' }));
  }, [volunteers, volunteerSearch]);

  const handleDeleteClick = (vol) => {
    setVolunteerToDelete(vol);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (volunteerToDelete) {
      await deleteVolunteer(volunteerToDelete.id);
      setShowDeleteModal(false);
      setVolunteerToDelete(null);
    }
  };

  const exportToPDF = () => {
    const doc = new jsPDF();
    const now = new Date().toLocaleDateString('pt-BR');
    const churchName = activeChurch?.name || 'Chama Church';
    
    // Logo
    try { doc.addImage(logoImg, 'PNG', 160, 10, 35, 12); } catch (e) {}

    // Header
    doc.setFontSize(22);
    doc.setTextColor(59, 130, 246); // blue-500
    doc.text('Relatório de Voluntários', 14, 22);
    
    doc.setFontSize(14);
    doc.setTextColor(100, 116, 139);
    doc.text(churchName, 14, 30);
    
    doc.setFontSize(10);
    doc.text(`Data: ${now}`, 14, 36);
    doc.line(14, 40, 196, 40);

    // Tabela
    const body = filteredVolunteers.map(v => [
      v.name,
      v.contact || '---',
      v.departmentIds.map(id => departments.find(d => d.id === id)?.name).filter(Boolean).join(', '),
      new Date(v.createdAt).toLocaleDateString('pt-BR')
    ]);

    autoTable(doc, {
      startY: 45,
      head: [['Nome', 'Contato', 'Departamentos', 'Cadastro']],
      body: body,
      theme: 'grid',
      headStyles: { fillColor: [59, 130, 246] },
      styles: { fontSize: 9 }
    });

    doc.save(`Voluntarios_${churchName.replace(/\s+/g, '_')}_${now.replace(/\//g, '-')}.pdf`);
  };

  const activeDeptsCount = Array.from(new Set(volunteers.flatMap(v => v.departmentIds))).length;

  return (
    <div className="mbr-page animate-fade-in">
      <style>{MBR_STYLE + VOL_STYLE}</style>
      
      {/* ── Header ── */}
      <div className="mbr-head">
        <div>
          <h2 className="mbr-title">Gestão de Voluntários</h2>
          <p className="mbr-sub">Administre a equipe e departamentos da igreja</p>
        </div>
        <div className="mbr-actions">
          <button onClick={() => setIsAddModalOpen(true)} className="ts-btn-primary">
            <Plus size={18} /> Novo Voluntário
          </button>
        </div>
      </div>

      {/* ── Stats Cards ── */}
      <div className="mbr-stats">
        <div className="mbr-stat">
          <div className="mbr-stat-icon main">
            <Users size={24} />
          </div>
          <div className="mbr-stat-text">
            <p className="mbr-stat-label">Total de Voluntários</p>
            <h2 className="mbr-stat-val">{volunteers.length}</h2>
          </div>
        </div>

        <div className="mbr-stat">
          <div className="mbr-stat-icon">
            <Briefcase size={24} />
          </div>
          <div className="mbr-stat-text">
            <p className="mbr-stat-label">Depts Ativos</p>
            <h2 className="mbr-stat-val">{activeDeptsCount}</h2>
          </div>
        </div>
      </div>

      {/* ── Table Card ── */}
      <div className="card mbr-card">
        <div className="mbr-card-head">
          <h3 className="mbr-card-title">
            Listagem de Voluntários <span className="mbr-count">{filteredVolunteers.length}</span>
          </h3>
          <div className="mbr-search">
            <Search size={16} />
            <input
              type="text"
              placeholder="Pesquisar por nome..."
              value={volunteerSearch}
              onChange={(e) => setVolunteerSearch(e.target.value)}
            />
          </div>
        </div>

        {volunteers.length > 0 ? (
          <div className="mbr-scroll custom-scrollbar">
            <table className="table mbr-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Contato</th>
                  <th>Departamentos</th>
                  <th>Cadastro</th>
                  <th style={{ textAlign: 'right' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredVolunteers.map((vol) => (
                  <tr key={vol.id}>
                    <td className="mbr-name">{vol.name}</td>
                    <td>
                      <div className="mbr-cell">
                        <Phone size={14} className="mbr-muted" /> {vol.contact || '---'}
                      </div>
                    </td>
                    <td>
                      <div className="mbr-tags">
                        {vol.departmentIds.map(id => {
                          const name = departments.find(d => d.id === id)?.name;
                          return name ? (
                            <span key={id} className="mbr-tag">
                              {name}
                            </span>
                          ) : null;
                        })}
                      </div>
                    </td>
                    <td className="mbr-muted" style={{ whiteSpace: 'nowrap' }}>{new Date(vol.createdAt).toLocaleDateString('pt-BR')}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                        <button onClick={() => setEditingVolunteer(vol)} className="btn-icon" title="Editar">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => handleDeleteClick(vol)} className="btn-icon danger" title="Excluir">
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
            <Users size={44} color="#525252" style={{ marginBottom: '0.75rem' }} />
            <p style={{ margin: 0, fontWeight: 600 }}>Nenhum voluntário cadastrado no momento.</p>
          </div>
        )}
      </div>

      {isAddModalOpen && (
        <AddVolunteerModal
          onSave={addVolunteer}
          onClose={() => setIsAddModalOpen(false)}
        />
      )}

      {editingVolunteer && (
        <EditVolunteerModal
          volunteer={editingVolunteer}
          departments={departments}
          onSave={updateVolunteer}
          onClose={() => setEditingVolunteer(null)}
        />
      )}

      {showDeleteModal && ReactDOM.createPortal(
        <div className="mbr-overlay" style={{ zIndex: 99999 }}>
          <div className="mbr-modal animate-scale-up" style={{ maxWidth: '400px' }}>
            <div className="mbr-confirm">
              <div className="mbr-confirm-icon">
                <Trash2 size={28} />
              </div>
              <h3>Excluir Voluntário</h3>
              <p>Deseja mesmo remover <strong>{volunteerToDelete?.name}</strong>? Esta ação é permanente.</p>
            </div>
            <div className="mbr-modal-foot">
              <button type="button" onClick={() => setShowDeleteModal(false)} className="mbr-btn mbr-btn-ghost">Cancelar</button>
              <button type="button" onClick={confirmDelete} className="mbr-btn mbr-btn-danger">Confirmar</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default Volunteers;

