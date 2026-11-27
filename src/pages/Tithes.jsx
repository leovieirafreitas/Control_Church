import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { DollarSign, Download, Trash2, X, ChevronDown, CalendarX, CheckCircle, ScanLine, Search } from 'lucide-react';
import VolunteerSearch from '../components/VolunteerSearch.jsx';
import DatePicker from '../components/DatePicker';
import PdfScanner from '../components/PdfScanner';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import logoUrl from '../assets/logo.png';
import { createPortal } from 'react-dom';
import { AlertCircle, X as CloseIcon } from 'lucide-react';
import { callWhatsApp } from '../utils/whatsapp';

const Tithes = () => {
  const { volunteers, tithes, churchSettings, departments, registerTithe, deleteTithe, templates } = useApp();
  const getLocalDateString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const [formData, setFormData] = useState({
    volunteerId: '',
    amount: '',
    date: getLocalDateString()
  });

  const formatCurrency = (value) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

  const now = new Date();
  const [filterMonth, setFilterMonth] = useState((now.getMonth() + 1).toString());
  const [filterYear, setFilterYear] = useState(now.getFullYear().toString());
  const [filterDepartment, setFilterDepartment] = useState('all');
  const [dropdownOpen, setDropdownOpen] = useState(null);
  const [activeTab, setActiveTab] = useState('history');
  const [showScanner, setShowScanner] = useState(false);
  const dropdownRef = useRef(null);
  const amountRef = useRef(null);

  // Custom Notifications States
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });

  const showToast = (message, type = 'success') => {
    setToast({ visible: true, message, type });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 4000);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const months = [
    { value: 'all', label: 'Todos os Meses' },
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

  const [searchVolunteer, setSearchVolunteer] = useState('');

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [titheToDelete, setTitheToDelete] = useState(null);

  const handleDeleteClick = (tithe) => {
    setTitheToDelete(tithe);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (titheToDelete) {
      await deleteTithe(titheToDelete.id);
      setShowDeleteModal(false);
      setTitheToDelete(null);
    }
  };

  const years = [2026, 2027, 2028, 2029, 2030, 2031, 2032].map(y => ({ value: y.toString(), label: y.toString() }));

  const filteredTithes = tithes.filter(t => {
    const d = new Date(t.date + 'T12:00:00');
    if (filterYear !== 'all' && d.getFullYear().toString() !== filterYear) return false;
    if (filterMonth !== 'all' && (d.getMonth() + 1).toString() !== filterMonth) return false;

    const volunteer = volunteers.find(v => v.id === t.volunteerId);

    if (filterDepartment !== 'all') {
      if (!volunteer || !volunteer.departmentIds?.includes(filterDepartment)) return false;
    }

    if (searchVolunteer.trim() !== '') {
      if (!volunteer || !volunteer.name.toLowerCase().includes(searchVolunteer.toLowerCase())) {
        return false;
      }
    }

    return true;
  });

  // Para pendentes: sempre filtra por mês específico.
  // Se o usuário escolheu 'Todos os Meses', usa o mês/ano real atual como referência.
  const pendingRefMonth = filterMonth === 'all' ? (now.getMonth() + 1).toString() : filterMonth;
  const pendingRefYear = filterYear === 'all' ? now.getFullYear().toString() : filterYear;

  // Meses futuros não têm pendentes (ainda não chegaram)
  const refDate = new Date(parseInt(pendingRefYear), parseInt(pendingRefMonth) - 1, 1);
  const nowMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const isFuture = refDate > nowMonth;

  const pendingVolunteers = isFuture ? [] : volunteers.filter(v => {
    if (filterDepartment !== 'all' && !v.departmentIds?.includes(filterDepartment)) return false;
    
    if (searchVolunteer.trim() !== '' && !v.name.toLowerCase().includes(searchVolunteer.toLowerCase())) {
      return false;
    }
    const hasTithed = tithes.some(t => {
      const d = new Date(t.date + 'T12:00:00');
      return (
        t.volunteerId === v.id &&
        d.getFullYear().toString() === pendingRefYear &&
        (d.getMonth() + 1).toString() === pendingRefMonth
      );
    });
    return !hasTithed;
  });

  const totalAmount = filteredTithes.reduce((acc, t) => acc + Number(t.amount || 0), 0);

  const exportPDF = () => {
    const doc = new jsPDF();
    
    // Add Logo
    // params: image, type, x, y, width, height (fixed aspect ratio)
    doc.addImage(logoUrl, 'PNG', 14, 10, 56, 12);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    // Shifted text lower since logo is at top
    doc.text('Relatório de Contribuições', 14, 38);

    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.text(`Período: ${months.find(m => m.value === filterMonth)?.label} de ${filterYear === 'all' ? 'Todos os Anos' : filterYear}`, 14, 46);
    
    let currentY = 52;
    if (filterDepartment !== 'all') {
      const deptName = departments?.find(d => d.id === filterDepartment)?.name || 'Desconhecido';
      doc.text(`Departamento: ${deptName}`, 14, currentY);
      currentY += 6;
    }

    if (searchVolunteer.trim() !== '') {
      doc.text(`Filtro de Membro: ${searchVolunteer}`, 14, currentY);
      currentY += 6;
    }

    const tableColumn = ["Data", "Voluntário", "Valor", "Status"];
    const tableRows = [];

    [...filteredTithes].sort((a, b) => new Date(b.date) - new Date(a.date)).forEach(tithe => {
      const volunteer = volunteers.find(v => v.id === tithe.volunteerId);
      const titheData = [
        new Date(tithe.date + 'T12:00:00').toLocaleDateString('pt-BR'),
        volunteer?.name || 'Desconhecido',
        formatCurrency(tithe.amount),
        'Recebido'
      ];
      tableRows.push(titheData);
    });

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: currentY,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235] }
    });

    const finalY = doc.lastAutoTable?.finalY || currentY;
    doc.setFont('helvetica', 'bold');
    doc.text(`Total Contribuído: ${formatCurrency(totalAmount)}`, 14, finalY + 10);

    doc.save('relatorio_contribuicoes.pdf');
  };

  const sendReceiptWhatsApp = async (volunteer, amount, date) => {
    if (!volunteer.contact) {
      showToast('Voluntário não possui contato cadastrado.', 'error');
      return;
    }

    // Formata o número (remove caracteres não numéricos)
    let phoneNumber = volunteer.contact.replace(/\D/g, '');
    if (phoneNumber.length < 8) return;

    // Garante o código do país (55 para Brasil)
    if (!phoneNumber.startsWith('55')) {
      phoneNumber = `55${phoneNumber}`;
    }

    const formattedAmount = formatCurrency(amount);
    const formattedDate = new Date(date + 'T12:00:00').toLocaleDateString('pt-BR');

    const template = templates.find(t => t.id === 'tithe_receipt') || { 
      text: 'Olá, {{nome}}! Sua contribuição (dízimo) no valor de *{{valor}}* referente ao dia *{{data}}* foi registrada com sucesso em nosso sistema. Muito obrigado por sua fidelidade e contribuição!'
    };

    const d = new Date(date + 'T12:00:00');
    const month = d.toLocaleString('pt-BR', { month: 'long' });
    const capitalizedMonth = month.charAt(0).toUpperCase() + month.slice(1);
    const year = d.getFullYear().toString();

    const message = template.text
      .replace(/{{nome}}/g, volunteer.name)
      .replace(/{{valor}}/g, formattedAmount)
      .replace(/{{data}}/g, formattedDate)
      .replace(/{{mes}}/g, capitalizedMonth)
      .replace(/{{ano}}/g, year);

    try {
      const instance = churchSettings?.evolution_instance || 'Control_Church';

      // Envio pelo servidor (função 'whatsapp'): a chave da Evolution não fica no navegador
      const response = await callWhatsApp('send_text', {
        instance,
        number: phoneNumber,
        text: message
      });

      if (response.ok) {
        showToast('Comprovante enviado via WhatsApp!', 'success');
      } else {
        console.error('Erro na API Evolution:', response.status, response.data);
        showToast('Erro ao enviar WhatsApp. Verifique a conexão.', 'error');
      }
    } catch (error) {
      console.error('Erro ao enviar comprovante:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.volunteerId && formData.amount && formData.date) {
      const volunteer = volunteers.find(v => v.id === formData.volunteerId);
      await registerTithe(formData.volunteerId, formData.amount, formData.date);
      
      // Envia o comprovante via WhatsApp se houver contato
      if (volunteer && volunteer.contact) {
        sendReceiptWhatsApp(volunteer, formData.amount, formData.date);
      }
      
      showToast('Contribuição registrada com sucesso!', 'success');
      setFormData({ ...formData, amount: '', volunteerId: '' });
    }
  };


  return (
    <div className="animate-fade-in flex-container tt-page" style={{ padding: '1.5rem 2rem', height: 'calc(100vh - 64px)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <style>{ttStyles}</style>

      {/* ── Header ── */}
      <div style={{ flexShrink: 0, marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-dark)', margin: 0 }}>Contribuições</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>Registro e controle de contribuidores</p>
        </div>

        <div className="tt-actions">
          <div className="tt-search">
            <Search size={18} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none', zIndex: 1 }} />
            <input
              type="text"
              className="form-input"
              placeholder="Pesquisar contribuidor..."
              value={searchVolunteer}
              onChange={e => setSearchVolunteer(e.target.value)}
              style={{ height: '42px', padding: '0 1rem 0 2.5rem', fontSize: '0.85rem', fontWeight: 500 }}
            />
          </div>

          <button
            type="button"
            onClick={exportPDF}
            disabled={filteredTithes.length === 0}
            className="ts-btn-primary"
            style={{ height: '42px', padding: '0 1.1rem' }}
          >
            <Download size={18} /> Exportar PDF
          </button>

          <button
            type="button"
            onClick={() => setShowScanner(true)}
            className="ts-btn-secondary"
            style={{ height: '42px', padding: '0 1.1rem' }}
          >
            <ScanLine size={18} /> Analisar PDF
          </button>

          <div className="tt-total">
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '2px' }}>Total Filtrado</span>
            <span style={{ fontWeight: 800, color: 'var(--text-dark)', fontSize: '1.25rem', letterSpacing: '-0.02em' }}>{formatCurrency(totalAmount)}</span>
          </div>
        </div>
      </div>

      {/* ── Body: form + table ── */}
      <div className="tt-grid">

        {/* ── Formulário compacto ── */}
        <div className="card" style={{ padding: '1.5rem', alignSelf: 'start', borderRadius: '16px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1.25rem', color: 'var(--text-dark)' }}>Registrar Contribuição</h3>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

            <div>
              <label className="tt-label">Voluntário</label>
              <VolunteerSearch
                volunteers={volunteers}
                value={formData.volunteerId}
                onChange={(id) => setFormData(prev => ({ ...prev, volunteerId: id }))}
                onSelected={() => amountRef.current?.focus()}
              />
            </div>

            <div>
              <label className="tt-label">Valor (R$)</label>
              <input
                ref={amountRef}
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={formData.amount}
                onChange={(e) => setFormData(prev => ({ ...prev, amount: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (formData.volunteerId && formData.amount && formData.date) {
                      handleSubmit(e);
                    }
                  }
                }}
                className="form-input"
                style={{ padding: '0.65rem 1rem', fontSize: '0.9rem', fontWeight: 500 }}
                required
              />
            </div>

            <div>
              <label className="tt-label">Data</label>
              <DatePicker
                value={formData.date}
                onChange={(date) => setFormData(prev => ({ ...prev, date }))}
              />
            </div>

            <button
              type="submit"
              disabled={!formData.volunteerId || !formData.amount || !formData.date}
              className="ts-btn-primary"
              style={{ width: '100%', marginTop: '0.5rem', height: '44px', fontSize: '0.9rem' }}
            >
              Confirmar
            </button>
          </form>
        </div>

        {/* ── Histórico e Pendentes ── */}
        <div className="card tt-list-card" style={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden', padding: '1.5rem', borderRadius: '16px' }}>
          {/* ── Abas e filtros ── */}
          <div className="tt-toolbar">
            <div className="tt-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'history'}
                className={`tt-tab${activeTab === 'history' ? ' active' : ''}`}
                onClick={() => setActiveTab('history')}
              >
                Histórico
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'pending'}
                className={`tt-tab${activeTab === 'pending' ? ' active' : ''}`}
                onClick={() => setActiveTab('pending')}
              >
                Pendentes ({pendingVolunteers.length})
              </button>
            </div>

            <div className="tt-filters" ref={dropdownRef}>
              <button
                type="button"
                className="ts-btn-secondary"
                style={{ padding: '0.5rem 0.9rem' }}
                onClick={() => {
                  const now = new Date();
                  setFilterMonth((now.getMonth() + 1).toString());
                  setFilterYear(now.getFullYear().toString());
                  setFilterDepartment('all');
                }}
              >
                Hoje
              </button>

              {/* ── Departamento ── */}
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`ts-select${dropdownOpen === 'dept' ? ' open' : ''}`}
                  style={{ minWidth: '170px' }}
                  onClick={() => setDropdownOpen(dropdownOpen === 'dept' ? null : 'dept')}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '200px' }}>
                    {filterDepartment === 'all'
                      ? 'Todos Departamentos'
                      : departments?.find(d => d.id === filterDepartment)?.name || 'Todos Departamentos'}
                  </span>
                  <ChevronDown size={16} />
                </button>
                {dropdownOpen === 'dept' && (
                  <div className="ts-menu" style={{ minWidth: '220px', maxHeight: '300px' }}>
                    <div
                      className={`ts-menu-item${filterDepartment === 'all' ? ' selected' : ''}`}
                      onClick={() => { setFilterDepartment('all'); setDropdownOpen(null); }}
                    >
                      Todos Departamentos
                    </div>
                    {departments?.map(dept => (
                      <div
                        key={dept.id}
                        className={`ts-menu-item${filterDepartment === dept.id ? ' selected' : ''}`}
                        onClick={() => { setFilterDepartment(dept.id); setDropdownOpen(null); }}
                      >
                        {dept.name}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ── Mês ── */}
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`ts-select${dropdownOpen === 'month' ? ' open' : ''}`}
                  style={{ minWidth: '140px' }}
                  onClick={() => setDropdownOpen(dropdownOpen === 'month' ? null : 'month')}
                >
                  <span>{months.find(m => m.value === filterMonth)?.label}</span>
                  <ChevronDown size={16} />
                </button>
                {dropdownOpen === 'month' && (
                  <div className="ts-menu" style={{ maxHeight: '240px' }}>
                    {months.map(m => (
                      <div
                        key={m.value}
                        className={`ts-menu-item${filterMonth === m.value ? ' selected' : ''}`}
                        onClick={() => { setFilterMonth(m.value); setDropdownOpen(null); }}
                      >
                        {m.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ── Ano ── */}
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`ts-select${dropdownOpen === 'year' ? ' open' : ''}`}
                  style={{ minWidth: '90px' }}
                  onClick={() => setDropdownOpen(dropdownOpen === 'year' ? null : 'year')}
                >
                  <span>{years.find(y => y.value === filterYear)?.label}</span>
                  <ChevronDown size={16} />
                </button>
                {dropdownOpen === 'year' && (
                  <div className="ts-menu" style={{ maxHeight: '240px' }}>
                    {years.map(y => (
                      <div
                        key={y.value}
                        className={`ts-menu-item${filterYear === y.value ? ' selected' : ''}`}
                        onClick={() => { setFilterYear(y.value); setDropdownOpen(null); }}
                      >
                        {y.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {activeTab === 'history' ? (
            filteredTithes.length > 0 ? (
              <div className="table-container custom-scrollbar" style={{ flex: 1, overflowY: 'auto' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Voluntário</th>
                      <th>Valor</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...filteredTithes].sort((a, b) => new Date(b.date) - new Date(a.date)).map((tithe) => {
                      const volunteer = volunteers.find(v => v.id === tithe.volunteerId);
                      return (
                        <tr key={tithe.id}>
                          <td style={{ whiteSpace: 'nowrap' }}>{new Date(tithe.date + 'T12:00:00').toLocaleDateString('pt-BR')}</td>
                          <td className="font-bold">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <span>{volunteer?.name || 'Desconhecido'}</span>
                              <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                                {volunteer?.departmentIds?.map(id => {
                                  const dept = departments?.find(d => d.id === id);
                                  return dept ? (
                                    <span key={id} className="badge badge-blue" style={{ fontSize: '0.65rem', padding: '0.1rem 0.6rem', whiteSpace: 'nowrap' }}>
                                      {dept.name}
                                    </span>
                                  ) : null;
                                })}
                              </div>
                            </div>
                          </td>
                          <td className="font-bold" style={{ color: 'var(--text-dark)', whiteSpace: 'nowrap' }}>
                            {formatCurrency(tithe.amount)}
                          </td>
                          <td><span className="badge badge-green">Recebido</span></td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              className="btn-icon danger"
                              onClick={() => handleDeleteClick(tithe)}
                              title="Excluir"
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                Nenhuma contribuição registrada.
              </div>
            )
          ) : (
            pendingVolunteers.length > 0 ? (
              <div className="table-container custom-scrollbar" style={{ flex: 1, overflowY: 'auto' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Voluntário</th>
                      <th>Contato</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingVolunteers.map((vol) => (
                      <tr key={vol.id}>
                        <td className="font-bold">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <span>{vol.name}</span>
                            <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                              {vol.departmentIds?.map(id => {
                                const dept = departments?.find(d => d.id === id);
                                return dept ? (
                                  <span key={id} className="badge badge-blue" style={{ fontSize: '0.65rem', padding: '0.1rem 0.6rem', whiteSpace: 'nowrap' }}>
                                    {dept.name}
                                  </span>
                                ) : null;
                              })}
                            </div>
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{vol.contact || '-'}</td>
                        <td><span className="badge badge-red">Pendente</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', padding: '2rem', color: isFuture ? 'var(--text-muted)' : '#4ade80' }}>
                {isFuture
                  ? <CalendarX size={36} style={{ color: 'var(--text-muted)', opacity: 0.5 }} />
                  : <CheckCircle size={36} style={{ color: '#4ade80' }} />}
                <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                  {isFuture
                    ? 'Este mês ainda não chegou'
                    : 'Todos os voluntários já contribuíram!'}
                </span>
                {isFuture && (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                    Não é possível ter pendentes em meses futuros.
                  </span>
                )}
              </div>
            )
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && createPortal(
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0, 0, 0, 0.7)', backdropFilter: 'blur(4px)', zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'fadeIn 0.2s ease-out' }}>
          <div className="card" style={{ padding: '2.5rem', borderRadius: '16px', maxWidth: '420px', width: '95%', border: '1px solid var(--border-color)', boxShadow: '0 24px 60px rgba(0,0,0,0.6)', textAlign: 'center' }}>
            <div style={{ background: 'rgba(239,68,68,0.14)', color: '#f87171', width: '56px', height: '56px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
              <AlertCircle size={28} />
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '0.75rem', color: 'var(--text-dark)' }}>Confirmar Exclusão</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', lineHeight: '1.6', fontSize: '0.95rem' }}>
              Tem certeza que deseja excluir esta contribuição? O valor será permanentemente apagado dos relatórios.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <button
                onClick={() => setShowDeleteModal(false)}
                className="btn btn-outline"
                style={{ width: '100%', padding: '0.75rem' }}
              >
                Cancelar
              </button>
              <button
                onClick={confirmDelete}
                className="btn btn-danger"
                style={{ width: '100%', padding: '0.75rem' }}
              >
                Sim, Excluir
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* PDF Scanner Modal */}
      {showScanner && (
        <PdfScanner
          volunteers={volunteers}
          tithes={tithes}
          churchSettings={churchSettings}
          onRegister={registerTithe}
          onClose={() => setShowScanner(false)}
        />
      )}

      {/* Custom Toast Notification */}
      {toast.visible && createPortal(
        <div style={{ position: 'fixed', top: '2rem', right: '2rem', zIndex: 100000, animation: 'slideInRight 0.3s ease-out' }}>
          <div style={{ 
            display: 'flex', alignItems: 'center', gap: '0.75rem', 
            padding: '1rem 1.5rem', borderRadius: '12px', background: 'var(--surface-2)',
            borderTop: '1px solid var(--border-color)',
            borderRight: '1px solid var(--border-color)',
            borderBottom: '1px solid var(--border-color)',
            borderLeft: `4px solid ${toast.type === 'error' ? '#f87171' : '#4ade80'}`,
            boxShadow: '0 12px 32px rgba(0,0,0,0.6)'
          }}>
            {toast.type === 'error' ? <AlertCircle size={20} style={{ color: '#f87171' }} /> : <CheckCircle size={20} style={{ color: '#4ade80' }} />}
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-dark)' }}>{toast.message}</span>
            <button onClick={() => setToast(prev => ({ ...prev, visible: false }))} style={{ marginLeft: '1rem', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <CloseIcon size={16} />
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

// Abas, filtros e encaixe no celular (padrão escuro do site)
const ttStyles = `
.tt-actions { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.tt-search { position: relative; width: 280px; }
.tt-total {
  background: var(--surface); border: 1px solid var(--border-color); border-radius: 16px;
  padding: 0.45rem 1.25rem; min-width: 140px;
  display: flex; flex-direction: column; align-items: center;
}
.tt-grid {
  display: grid; grid-template-columns: 420px minmax(0, 1fr); gap: 1.25rem;
  flex: 1; min-height: 0; overflow: hidden;
}
.tt-label {
  display: block; margin-bottom: 0.5rem;
  font-size: 0.75rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase;
  color: var(--text-muted);
}
.tt-toolbar {
  display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap;
  gap: 0.75rem 1rem; margin-bottom: 1.25rem; flex-shrink: 0;
}
.tt-tabs {
  display: inline-flex; gap: 0.25rem; padding: 0.25rem;
  background: var(--surface-2); border: 1px solid var(--border-color); border-radius: 12px;
}
.tt-tab {
  padding: 0.45rem 1rem; border: none; border-radius: 9px; cursor: pointer; white-space: nowrap;
  background: transparent; color: var(--text-muted);
  font-family: inherit; font-size: 0.875rem; font-weight: 600;
  transition: background-color 0.15s, color 0.15s;
}
.tt-tab:hover { color: #ffffff; }
.tt-tab.active { background: #ffffff; color: #000000; }
.tt-filters { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
.tt-page .table-container { overflow-x: auto; }

@media (max-width: 1150px) {
  .tt-grid { grid-template-columns: 340px minmax(0, 1fr); }
}
@media (max-width: 900px) {
  .tt-grid { grid-template-columns: minmax(0, 1fr); overflow: visible; }
  .tt-list-card { overflow: visible !important; }
}
@media (max-width: 768px) {
  .tt-page { padding: 0.5rem 0 1.5rem !important; }
  .tt-page .tt-grid > .card { padding: 1.1rem !important; }
  .tt-actions { width: 100%; }
  .tt-search { width: 100%; }
  .tt-actions > button { flex: 1 1 0; }
  .tt-total { width: 100%; flex-direction: row; justify-content: space-between; align-items: center; }
  .tt-tabs { width: 100%; }
  .tt-tab { flex: 1; }
}
`;

export default Tithes;
