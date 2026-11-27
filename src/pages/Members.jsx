import React, { useState } from 'react';
import ReactDOM from 'react-dom';
import { useApp } from '../context/AppContext';
import { Plus, Edit2, X, Check, Search, Trash2, UserCheck, Calendar, Phone, MapPin, Save, Tag } from 'lucide-react';
import DatePicker from '../components/DatePicker';
import Dropdown from '../components/Dropdown';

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

/* ─── Modal de Edição de Membro ────────────────────────────── */
const EditMemberModal = ({ member, onSave, onClose }) => {
  const [form, setForm] = useState({
    name: member.name,
    phone: member.phone ?? '',
    birth_date: member.birth_date ?? '',
    neighborhood: member.neighborhood ?? '',
    registration_type: member.registration_type || 'member'
  });

  const registrationOptions = [
    { value: 'member', label: 'Membro' },
    { value: 'visitor', label: 'Visitante' },
    { value: 'register', label: 'Inscrição' }
  ];
  const [saving, setSaving] = useState(false);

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
    await onSave(member.id, form);
    setSaving(false);
    onClose();
  };

  return ReactDOM.createPortal(
    <div className="mbr-overlay">
      <div className="mbr-modal animate-scale-up">
        <div className="mbr-modal-head">
          <h3>Editar Membro</h3>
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
              <Phone size={15} />
              <input 
                type="text" 
                className="mbr-input" 
                value={form.phone} 
                onChange={handlePhoneChange} 
              />
            </div>
          </div>
          <div>
            <label className="mbr-label">Bairro</label>
            <div className="mbr-field">
              <MapPin size={15} />
              <input 
                type="text" 
                className="mbr-input" 
                value={form.neighborhood} 
                onChange={e => setForm(p => ({ ...p, neighborhood: e.target.value }))} 
              />
            </div>
          </div>
          <div>
            <label className="mbr-label">Data de Nascimento</label>
            <DatePicker
              value={form.birth_date}
              onChange={val => setForm(p => ({ ...p, birth_date: val }))}
              placeholder="dd/mm/aaaa"
            />
          </div>
          <Dropdown
            label="Tipo de Registro"
            value={form.registration_type}
            valueLabel={registrationOptions.find(o => o.value === form.registration_type)?.label}
            options={registrationOptions}
            onSelect={opt => setForm(p => ({ ...p, registration_type: opt.value }))}
            placeholder="Selecione o tipo..."
            icon={Tag}
          />
        </form>

        <div className="mbr-modal-foot" style={{ justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} className="mbr-btn mbr-btn-ghost" style={{ flex: '0 1 auto' }}>Cancelar</button>
          <button type="button" onClick={handleSave} disabled={saving} className="mbr-btn mbr-btn-primary" style={{ flex: '0 1 auto' }}>
            {saving ? 'Salvando...' : <><Save size={18} /> Salvar Alterações</>}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ─── Página Principal ─────────────────────────────────────── */
const Members = () => {
  const { members, updateMember, deleteMember, memberSearch, setMemberSearch, loading } = useApp();
  const [editingMember, setEditingMember] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState(null);

  const filteredMembers = React.useMemo(() => {
    return members
      .filter(m => m.registrationType === 'member')
      .filter(m => m.name.toLowerCase().includes(memberSearch.toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [members, memberSearch]);

  const handleDeleteClick = (m) => {
    setMemberToDelete(m);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (memberToDelete) {
      await deleteMember(memberToDelete.id);
      setShowDeleteModal(false);
      setMemberToDelete(null);
    }
  };

  if (loading) return <div className="p-8 text-center" style={{ color: '#a3a3a3' }}>Carregando membros...</div>;

  return (
    <div className="mbr-page animate-fade-in">
      <style>{MBR_STYLE}</style>
      <div className="mbr-head">
        <div>
          <h2 className="mbr-title">Membros</h2>
          <p className="mbr-sub">Gestão de membros da igreja</p>
        </div>
      </div>

      <div className="card mbr-card">
        <div className="mbr-card-head">
          <h3 className="mbr-card-title">Lista de Membros <span className="mbr-count">{filteredMembers.length}</span></h3>
          <div className="mbr-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Pesquisar membro..."
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
            />
          </div>
        </div>

        {filteredMembers.length > 0 ? (
          <div className="mbr-scroll custom-scrollbar">
            <table className="table mbr-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Contato</th>
                  <th>Bairro</th>
                  <th>Nascimento</th>
                  <th style={{ width: '100px' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.map((m) => (
                  <tr key={m.id}>
                    <td className="mbr-name">{m.name}</td>
                    <td>
                      <div className="mbr-cell">
                        <Phone size={14} className="mbr-muted" />
                        {m.phone || '—'}
                      </div>
                    </td>
                    <td>
                      <div className="mbr-cell">
                        <MapPin size={14} className="mbr-muted" />
                        {m.neighborhood || '—'}
                      </div>
                    </td>
                    <td>
                      <div className="mbr-cell">
                        <Calendar size={14} className="mbr-muted" />
                        {m.birthDate ? new Date(m.birthDate).toLocaleDateString('pt-BR') : '—'}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button onClick={() => setEditingMember(m)} className="btn-icon" title="Editar">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => handleDeleteClick(m)} className="btn-icon danger" title="Excluir">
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
            {memberSearch ? 'Nenhum membro encontrado para esta busca.' : 'Nenhum membro cadastrado.'}
          </div>
        )}
      </div>

      {/* Modal de Edição */}
      {editingMember && (
        <EditMemberModal
          member={editingMember}
          onSave={updateMember}
          onClose={() => setEditingMember(null)}
        />
      )}

      {/* Modal de Exclusão */}
      {showDeleteModal && ReactDOM.createPortal(
        <div className="mbr-overlay">
          <div className="mbr-modal animate-scale-up" style={{ maxWidth: '400px' }}>
            <div className="mbr-confirm">
              <div className="mbr-confirm-icon">
                <Trash2 size={28} />
              </div>
              <h3>Excluir Membro</h3>
              <p>
                Deseja realmente excluir <strong>{memberToDelete?.name}</strong>? Esta ação não pode ser desfeita.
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

export default Members;
