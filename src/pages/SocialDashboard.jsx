import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/ChurchContext';
import { Plus, Users, Heart, Search, Copy, Check, Link, ChevronRight, Edit2, Trash2, Download } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PUBLIC_URL } from '../utils/publicUrl';

const SocialDashboard = () => {
  const { activeChurch } = useChurch();
  const [campaigns, setCampaigns] = useState([]);
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(null);
  const [editingCampaignId, setEditingCampaignId] = useState(null);

  // Formulário nova campanha
  const [newCampaign, setNewCampaign] = useState({
    title: '',
    description: '',
    max_capacity: 100
  });

  useEffect(() => {
    if (activeChurch) {
      fetchCampaigns();
    }
  }, [activeChurch]);

  useEffect(() => {
    if (selectedCampaign) {
      fetchRegistrations(selectedCampaign.id);
    }
  }, [selectedCampaign]);

  const fetchCampaigns = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('social_campaigns')
        .select(`*, social_registrations(count)`)
        .eq('church_id', activeChurch.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setCampaigns(data || []);
      if (data && data.length > 0 && !selectedCampaign) {
        setSelectedCampaign(data[0]);
      }
    } catch (err) {
      console.error('Erro ao buscar campanhas:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchRegistrations = async (campaignId) => {
    try {
      setLoadingRegs(true);
      const { data, error } = await supabase
        .from('social_registrations')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRegistrations(data || []);
    } catch (err) {
      console.error('Erro ao buscar cadastros:', err);
    } finally {
      setLoadingRegs(false);
    }
  };

  const handleDeleteRegistration = async (id) => {
    if (!window.confirm('Tem certeza que deseja remover este cadastro?')) return;
    try {
      const { error } = await supabase
        .from('social_registrations')
        .delete()
        .eq('id', id);
      if (error) throw error;
      
      if (selectedCampaign) {
        fetchRegistrations(selectedCampaign.id);
      }
      fetchCampaigns(); // Atualiza a contagem na lista de campanhas
    } catch (err) {
      console.error('Erro ao remover cadastro:', err);
      alert('Erro ao remover cadastro.');
    }
  };

  const handleExportPDF = () => {
    if (!registrations || registrations.length === 0) {
      alert('Não há dados para exportar.');
      return;
    }

    const doc = new jsPDF();
    
    // Header vermelho
    doc.setFillColor(239, 68, 68);
    doc.rect(0, 0, 210, 20, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Instituto Chama Social', 14, 13);
    
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(`Campanha: ${selectedCampaign?.title}`, 14, 32);
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(`Exportado em: ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')}`, 14, 38);
    doc.text(`Total de Cadastros: ${registrations.length} / ${selectedCampaign?.max_capacity}`, 14, 43);

    const tableColumn = ["Nome", "CPF", "RG", "Telefone", "Idade", "Família", "Data"];
    const tableRows = [];

    registrations.forEach(reg => {
      const date = new Date(reg.created_at).toLocaleDateString('pt-BR');
      const regData = [
        reg.full_name,
        reg.document_id,
        reg.rg || '-',
        reg.phone,
        reg.age.toString(),
        reg.family_size.toString(),
        date
      ];
      tableRows.push(regData);
    });

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 50,
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [239, 68, 68], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { top: 50, right: 14, bottom: 20, left: 14 }
    });

    doc.save(`cadastros_${selectedCampaign?.title.replace(/\s+/g, '_')}.pdf`);
  };

  const handleCreateCampaign = async (e) => {
    e.preventDefault();
    try {
      if (editingCampaignId) {
        const { error } = await supabase
          .from('social_campaigns')
          .update({
            title: newCampaign.title,
            description: newCampaign.description,
            max_capacity: parseInt(newCampaign.max_capacity) || 0
          })
          .eq('id', editingCampaignId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('social_campaigns')
          .insert([
            {
              church_id: activeChurch.id,
              title: newCampaign.title,
              description: newCampaign.description,
              max_capacity: parseInt(newCampaign.max_capacity) || 0
            }
          ]);
        if (error) throw error;
      }

      setIsModalOpen(false);
      setEditingCampaignId(null);
      setNewCampaign({ title: '', description: '', max_capacity: 100 });
      fetchCampaigns();
    } catch (err) {
      console.error('Erro ao salvar campanha:', err);
      alert('Erro ao salvar campanha.');
    }
  };

  const handleCopyLink = (campaignId) => {
    const link = `${PUBLIC_URL}/cadastro-social/${campaignId}`;
    navigator.clipboard.writeText(link);
    setCopiedLink(campaignId);
    setTimeout(() => setCopiedLink(null), 2000);
  };

  if (!activeChurch) return null;

  return (
    <div className="sc-page" style={{ padding: '2rem 1rem', maxWidth: '1200px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <style>{scStyles}</style>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-dark)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'var(--surface-3)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Heart size={20} color="#ffffff" />
            </div>
            Social
          </h1>
          <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem', fontSize: '0.95rem' }}>
            Gerencie campanhas de doação e limites de cadastros.
          </p>
        </div>
        
        <button
          type="button"
          onClick={() => { setEditingCampaignId(null); setNewCampaign({ title: '', description: '', max_capacity: 100 }); setIsModalOpen(true); }}
          className="ts-btn-primary"
          style={{ height: '44px', padding: '0 1.25rem', fontSize: '0.9rem' }}
        >
          <Plus size={18} />
          Nova Campanha
        </button>
      </div>

      <div className="sc-grid">
        
        {/* Lista de Campanhas */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-dark)', margin: 0 }}>Campanhas Ativas</h3>
          
          {loading ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Carregando...</div>
          ) : campaigns.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', background: 'var(--card-bg)', borderRadius: '16px', border: '1px dashed var(--border-color)', color: 'var(--text-muted)' }}>
              Nenhuma campanha criada.
            </div>
          ) : (
            campaigns.map(camp => {
              const regsCount = camp.social_registrations?.[0]?.count || 0;
              const isSelected = selectedCampaign?.id === camp.id;
              const progress = Math.min((regsCount / camp.max_capacity) * 100, 100);

              return (
                <div
                  key={camp.id}
                  onClick={() => setSelectedCampaign(camp)}
                  style={{
                    padding: '1.25rem', borderRadius: '16px',
                    background: isSelected ? 'var(--primary-light)' : 'var(--card-bg)',
                    border: `1px solid ${isSelected ? '#ffffff' : 'var(--border-color)'}`,
                    cursor: 'pointer', transition: 'background-color 0.2s, border-color 0.2s',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: isSelected ? 'var(--primary-dark)' : 'var(--text-dark)' }}>{camp.title}</h4>
                      <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {camp.description || 'Sem descrição'}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                      <button
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          setEditingCampaignId(camp.id);
                          setNewCampaign({ title: camp.title, description: camp.description || '', max_capacity: camp.max_capacity });
                          setIsModalOpen(true);
                        }}
                        className="sc-icon-btn"
                        title="Editar Campanha"
                      >
                        <Edit2 size={18} />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleCopyLink(camp.id); }}
                        className="sc-icon-btn"
                        style={copiedLink === camp.id ? { color: '#4ade80' } : undefined}
                        title="Copiar Link Público"
                      >
                        {copiedLink === camp.id ? <Check size={18} /> : <Link size={18} />}
                      </button>
                    </div>
                  </div>
                  
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-dark)', marginBottom: '0.25rem' }}>
                      <span>Cadastros: {regsCount} / {camp.max_capacity}</span>
                      <span>{Math.round(progress)}%</span>
                    </div>
                    <div style={{ height: '6px', background: 'var(--surface-3)', borderRadius: '100px', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${progress}%`, background: progress >= 100 ? '#f87171' : '#ffffff', borderRadius: '100px', transition: 'width 0.5s ease' }} />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Detalhes e Cadastros */}
        <div className="sc-detail" style={{ background: 'var(--card-bg)', borderRadius: '16px', border: '1px solid var(--border-color)', padding: '1.5rem', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {selectedCampaign ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.5rem', borderBottom: '1px solid var(--line-color)', paddingBottom: '1rem' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-dark)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Users size={20} color="#ffffff" />
                  Pessoas Cadastradas
                </h3>
                {registrations.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportPDF}
                    className="ts-btn-secondary"
                  >
                    <Download size={16} />
                    Exportar
                  </button>
                )}
              </div>
              
              {loadingRegs ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Buscando cadastros...</div>
              ) : registrations.length === 0 ? (
                <div style={{ padding: '3rem 1rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <Users size={40} style={{ opacity: 0.2, margin: '0 auto 1rem' }} />
                  <p>Nenhuma pessoa cadastrada nesta campanha ainda.</p>
                </div>
              ) : (
                <div className="custom-scrollbar" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', overflowY: 'auto', maxHeight: '600px' }}>
                  {registrations.map(reg => (
                    <div key={reg.id} style={{ padding: '1rem', border: '1px solid var(--border-color)', borderRadius: '12px', background: 'var(--bg-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-dark)', fontSize: '0.95rem' }}>{reg.full_name}</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1rem', marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          <span>Doc: {reg.document_id}</span>
                          <span>Tel: {reg.phone}</span>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1rem', marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          <span>Idade: {reg.age}</span>
                          <span>Família: {reg.family_size} pessoas</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '0.25rem', flexShrink: 0 }}>
                        <button type="button" className="sc-icon-btn" title="Editar (Em breve)">
                          <Edit2 size={16} />
                        </button>
                        <button 
                          onClick={() => handleDeleteRegistration(reg.id)}
                          type="button"
                          className="sc-icon-btn danger"
                          title="Remover Cadastro"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div style={{ padding: '3rem 1rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              Selecione uma campanha para ver os cadastros.
            </div>
          )}
        </div>
      </div>

      {/* Modal Nova Campanha */}
      {isModalOpen && createPortal(
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999, padding: '1rem' }}>
          <div className="sc-modal" style={{ background: 'var(--surface)', color: 'var(--text-dark)', padding: '2.5rem', borderRadius: '16px', width: '100%', maxWidth: '420px', maxHeight: 'calc(100vh - 2rem)', overflowY: 'auto', boxShadow: '0 24px 60px rgba(0,0,0,0.6)', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {editingCampaignId ? <Edit2 size={18} color="#000000" /> : <Plus size={20} color="#000000" />}
              </div>
              <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-dark)' }}>
                {editingCampaignId ? 'Editar Campanha' : 'Nova Campanha'}
              </h3>
            </div>
            
            <form onSubmit={handleCreateCampaign} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-soft)', marginBottom: '0.5rem' }}>Nome da Campanha</label>
                <input
                  type="text" required
                  placeholder="Ex: Cestas Básicas - Junho"
                  value={newCampaign.title}
                  onChange={e => setNewCampaign({...newCampaign, title: e.target.value})}
                  className="form-input"
                  style={{ padding: '0.85rem 1rem', fontSize: '0.95rem' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-soft)', marginBottom: '0.5rem' }}>Descrição (Opcional)</label>
                <textarea
                  rows={3}
                  value={newCampaign.description}
                  onChange={e => setNewCampaign({...newCampaign, description: e.target.value})}
                  className="form-input"
                  style={{ padding: '0.85rem 1rem', resize: 'vertical', fontSize: '0.95rem' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-soft)', marginBottom: '0.5rem' }}>Limite de Cadastros (Vagas)</label>
                <input
                  type="number" required min="1"
                  value={newCampaign.max_capacity}
                  onChange={e => setNewCampaign({...newCampaign, max_capacity: e.target.value})}
                  className="form-input"
                  style={{ padding: '0.85rem 1rem', fontSize: '0.95rem' }}
                />
              </div>
              
              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="ts-btn-secondary"
                  style={{ flex: 1, padding: '0.85rem', fontSize: '0.9rem' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="ts-btn-primary"
                  style={{ flex: 1, padding: '0.85rem', fontSize: '0.9rem' }}
                >
                  {editingCampaignId ? 'Salvar Alterações' : 'Criar Campanha'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
};

// Grade, botões de ícone e encaixe no celular (padrão escuro do site)
const scStyles = `
.sc-grid {
  display: grid; gap: 2rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
}
.sc-icon-btn {
  padding: 0.45rem; border-radius: 10px; border: none; cursor: pointer;
  background: transparent; color: var(--text-muted);
  display: inline-flex; align-items: center; justify-content: center;
  transition: background-color 0.15s, color 0.15s;
}
.sc-icon-btn:hover { background: var(--surface-3); color: #ffffff; }
.sc-icon-btn.danger { color: #f87171; }
.sc-icon-btn.danger:hover { background: rgba(239,68,68,0.14); color: #fca5a5; }
@media (max-width: 768px) {
  .sc-page { padding: 0.5rem 0 1.5rem !important; gap: 1.5rem !important; }
  .sc-grid { gap: 1.5rem; }
  .sc-detail { padding: 1.1rem !important; }
  .sc-modal { padding: 1.5rem !important; }
}
`;

export default SocialDashboard;
