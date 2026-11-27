import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { 
  MessageSquare, 
  TrendingUp, 
  Star, 
  Users, 
  Copy, 
  Check, 
  Settings,
  Plus,
  MapPin,
  Smile,
  Frown,
  Trash2,
  Calendar,
  ChevronRight,
  Meh,
  ChevronDown,
  Send,
  Loader2,
  FileDown
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Chart from 'react-apexcharts';
import DatePicker from '../components/DatePicker';
import ccLogo from '../assets/cc-logo-small.png';
import { PUBLIC_URL } from '../utils/publicUrl';

const FeedbackDashboard = () => {
  const { activeChurch } = useApp();
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedbacks, setFeedbacks] = useState([]);
  const [stats, setStats] = useState({ total: 0, avg: 0 });
  const [chartData, setChartData] = useState([]);
  const [config, setConfig] = useState(null);
  const [configId, setConfigId] = useState(null);
  const [copied, setCopied] = useState(false);
  const [newQuestionLabel, setNewQuestionLabel] = useState('');
  const now = new Date();
  const [filterMonth, setFilterMonth] = useState((now.getMonth() + 1).toString());
  const [filterYear, setFilterYear] = useState(now.getFullYear().toString());
  const [filterDay, setFilterDay] = useState('all');
  const [dropdownOpen, setDropdownOpen] = useState(null);
  const dropdownRef = useRef(null);

  const [dateRange, setDateRange] = useState({ start: '', end: '' });

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const months = [
    { value: 'all', label: 'Todos os Meses' },
    { value: '1', label: 'Janeiro' }, { value: '2', label: 'Fevereiro' },
    { value: '3', label: 'Março' }, { value: '4', label: 'Abril' },
    { value: '5', label: 'Maio' }, { value: '6', label: 'Junho' },
    { value: '7', label: 'Julho' }, { value: '8', label: 'Agosto' },
    { value: '9', label: 'Setembro' }, { value: '10', label: 'Outubro' },
    { value: '11', label: 'Novembro' }, { value: '12', label: 'Dezembro' },
  ];

  const years = [2024, 2025, 2026, 2027, 2028]
    .map(y => ({ value: y.toString(), label: y.toString() }));

  useEffect(() => {
    let start, end;
    if (filterMonth === 'all') {
      start = `${filterYear}-01-01`;
      end = `${filterYear}-12-31`;
    } else {
      const m = parseInt(filterMonth);
      const y = parseInt(filterYear);
      if (filterDay === 'all') {
        start = new Date(y, m - 1, 1).toISOString().split('T')[0];
        end = new Date(y, m, 0).toISOString().split('T')[0];
      } else {
        const d = parseInt(filterDay);
        const paddedMonth = m.toString().padStart(2, '0');
        const paddedDay = d.toString().padStart(2, '0');
        start = `${y}-${paddedMonth}-${paddedDay}`;
        end = `${y}-${paddedMonth}-${paddedDay}`;
      }
    }
    setDateRange({ start, end });
  }, [filterMonth, filterYear, filterDay]);

  const daysInMonth = filterMonth !== 'all' 
    ? new Date(parseInt(filterYear), parseInt(filterMonth), 0).getDate() 
    : 0;
  const dayOptions = [
    { value: 'all', label: 'Todos os Dias' },
    ...Array.from({ length: daysInMonth }, (_, i) => ({
      value: (i + 1).toString(),
      label: `Dia ${i + 1}`
    }))
  ];

  useEffect(() => {
    if (dateRange.start && dateRange.end) {
      fetchData();
      fetchConfig();
    }
  }, [activeChurch, dateRange]);

  const fetchConfig = async () => {
    try {
      let query = supabase.from('feedback_config').select('*');
      if (activeChurch?.id) { query = query.eq('church_id', activeChurch.id); }
      else { query = query.is('church_id', null); }
      const { data, error } = await query.maybeSingle();
      if (error && error.code !== 'PGRST116') throw error;
      const defaultConfig = {
        title: 'Pesquisa CHAMA CHURCH',
        description: 'Olá, seja bem-vindo(a)! Queremos saber a sua opinião sobre sua experiência conosco.',
        questions: [
          { id: 'reception_rating', label: 'Recepção', active: true },
          { id: 'worship_rating', label: 'Louvor e Adoração', active: true },
          { id: 'facilities_rating', label: 'Instalações', active: true },
          { id: 'program_rating', label: 'Programação', active: true },
          { id: 'kids_ministry_rating', label: 'Ministério Infantil (KIDS)', active: true },
          { id: 'preaching_rating', label: 'Mensagem (Pregação)', active: true },
          { id: 'spiritual_atmosphere_rating', label: 'Atmosfera Espiritual', active: true },
        ]
      };

      if (data) {
        setConfigId(data.id);
        // Mapeia as colunas separadas para o estado 'config'
        setConfig({
          title: data.title || defaultConfig.title,
          description: data.description || defaultConfig.description,
          questions: data.questions || defaultConfig.questions
        });
      } else {
        setConfigId(null);
        setConfig(defaultConfig);
      }
    } catch (err) { 
      console.error('Error config:', err); 
    } finally {
      setLoading(false);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from('feedbacks')
        .select('*, visitors(name)')
        .gte('created_at', dateRange.start)
        .lte('created_at', `${dateRange.end}T23:59:59`);
      if (activeChurch) { query = query.eq('church_id', activeChurch.id); }
      const { data, error } = await query;
      if (error) throw error;
      setFeedbacks(data || []);
      processStats(data || []);
    } catch (err) { console.error('Error feedbacks:', err); }
    finally { setLoading(false); }
  };

  const processStats = (data) => {
    if (!data || data.length === 0) {
      setStats({ total: 0, avg: "0.0" });
      setChartData([]);
      return;
    }
    const total = data.length;
    let sumTotal = 0;
    let countTotal = 0;
    const ratingColumns = [
      'reception_rating', 'worship_rating', 'facilities_rating', 
      'program_rating', 'kids_ministry_rating', 'preaching_rating', 
      'spiritual_atmosphere_rating'
    ];
    const categorySums = {};
    const categoryCounts = {};
    data.forEach(f => {
      ratingColumns.forEach(col => {
        const val = f[col];
        if (val !== undefined && val !== null) {
          categorySums[col] = (categorySums[col] || 0) + val;
          categoryCounts[col] = (categoryCounts[col] || 0) + 1;
          sumTotal += val;
          countTotal += 1;
        }
      });
    });
    const avgTotal = countTotal > 0 ? (sumTotal / countTotal).toFixed(1) : "0.0";
    setStats({ total, avg: avgTotal });
    const friendlyNames = {
      reception_rating: 'Recepção', worship_rating: 'Louvor', facilities_rating: 'Instalações',
      program_rating: 'Programação', kids_ministry_rating: 'Kids', preaching_rating: 'Mensagem',
      spiritual_atmosphere_rating: 'Atmosfera'
    };
    const chart = Object.keys(categorySums).map(col => ({
      name: friendlyNames[col] || col,
      avg: parseFloat((categorySums[col] / categoryCounts[col]).toFixed(1))
    }));
    setChartData(chart);
  };

  const exportPDF = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const churchName = activeChurch?.name || 'Rede Chama';
    const monthLabel = months.find(m => m.value === filterMonth)?.label || '';
    const dayLabel = filterDay !== 'all' ? `Dia ${filterDay} de ` : '';
    const periodLabel = filterMonth === 'all' ? `Ano ${filterYear}` : `${dayLabel}${monthLabel} / ${filterYear}`;
    const pageWidth = doc.internal.pageSize.getWidth();

    // ── Header ──
    doc.setFillColor(5, 150, 105);
    doc.rect(0, 0, pageWidth, 32, 'F');
    
    // Add Logo (Original ratio is approx 3:1)
    try {
      doc.addImage(ccLogo, 'PNG', pageWidth - 52, 8, 39, 13, undefined, 'FAST');
    } catch (e) {
      console.error('Error adding logo to PDF:', e);
    }
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Relatório de Feedback', 14, 13);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(churchName, 14, 21);
    doc.text(`Período: ${periodLabel}`, 14, 27);
    doc.text(`Gerado em: ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`, pageWidth - 14, 27, { align: 'right' });

    let y = 42;

    // ── Resumo ──
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('Resumo Geral', 14, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      head: [['Indicador', 'Valor']],
      body: [
        ['Total de Respostas', stats.total.toString()],
        ['Média Geral de Satisfação', `${stats.avg} / 5.0`],
        ['Status', parseFloat(stats.avg) >= 4.5 ? 'Excelente' : parseFloat(stats.avg) >= 4 ? 'Muito Bom' : parseFloat(stats.avg) >= 3 ? 'Bom' : 'Abaixo da Média'],
      ],
      headStyles: { fillColor: [5, 150, 105], textColor: 255, fontStyle: 'bold', fontSize: 10 },
      bodyStyles: { fontSize: 10, textColor: [30, 41, 59] },
      alternateRowStyles: { fillColor: [240, 253, 244] },
      margin: { left: 14, right: 14 },
      theme: 'grid',
    });

    y = doc.lastAutoTable.finalY + 12;

    // ── Categorias ──
    if (chartData.length > 0) {
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      doc.text('Avaliação por Categoria', 14, y);
      y += 8;

      autoTable(doc, {
        startY: y,
        head: [['Categoria', 'Média', 'Status']],
        body: chartData.map(d => [
          d.name,
          `${d.avg.toFixed(1)} / 5.0`,
          d.avg >= 4.5 ? 'Excelente' : d.avg >= 4 ? 'Muito Bom' : d.avg >= 3 ? 'Bom' : 'Abaixo da Média'
        ]),
        headStyles: { fillColor: [59, 130, 246], textColor: 255, fontStyle: 'bold', fontSize: 10 },
        bodyStyles: { fontSize: 10, textColor: [30, 41, 59] },
        alternateRowStyles: { fillColor: [239, 246, 255] },
        columnStyles: { 1: { halign: 'center' }, 2: { halign: 'center' } },
        margin: { left: 14, right: 14 },
        theme: 'grid',
      });

      y = doc.lastAutoTable.finalY + 12;
    }

    // ── Comentários ──
    const comments = feedbacks.filter(f => f.comments);
    if (comments.length > 0) {
      if (y > 220) { doc.addPage(); y = 20; }
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      doc.text('Comentários dos Membros', 14, y);
      y += 8;

      autoTable(doc, {
        startY: y,
        head: [['Data', 'Comentário', 'Média']],
        body: comments.map(f => {
          const ratings = [
            f.reception_rating, f.worship_rating, f.facilities_rating,
            f.program_rating, f.kids_ministry_rating, f.preaching_rating, f.spiritual_atmosphere_rating
          ].filter(v => v !== null && v !== undefined);
          const avg = ratings.length > 0 ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : '-';
          return [
            new Date(f.created_at).toLocaleDateString('pt-BR'),
            f.comments,
            avg
          ];
        }),
        headStyles: { fillColor: [100, 116, 139], textColor: 255, fontStyle: 'bold', fontSize: 10 },
        bodyStyles: { fontSize: 9, textColor: [30, 41, 59] },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: { 0: { cellWidth: 22, halign: 'center' }, 2: { cellWidth: 18, halign: 'center' } },
        margin: { left: 14, right: 14 },
        theme: 'grid',
      });
    } else {
      if (y > 250) { doc.addPage(); y = 20; }
      doc.setFontSize(10);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(148, 163, 184);
      doc.text('Nenhum comentário registrado no período.', 14, y + 8);
    }

    // ── Footer ──
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.setFont('helvetica', 'normal');
      doc.text(`${churchName} — Relatório de Feedback — ${periodLabel}`, 14, doc.internal.pageSize.getHeight() - 8);
      doc.text(`Página ${i} de ${pageCount}`, pageWidth - 14, doc.internal.pageSize.getHeight() - 8, { align: 'right' });
    }

    doc.save(`feedback_${churchName.replace(/\s+/g, '_')}_${periodLabel.replace(/\s+\/\s+/g, '_')}.pdf`);
  };

  const copyLink = () => {
    let slug = '';
    if (activeChurch) {
      slug = activeChurch.name
        .toLowerCase()
        .replace('chama church - ', '')
        .replace('chama church ', '')
        .trim()
        .replace(/\s+/g, '-');
    }
    const baseUrl = PUBLIC_URL;
    const link = `${baseUrl}/pesquisa${slug ? `/${slug}` : ''}`;
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const saveConfig = async () => {
    if (!activeChurch?.id) {
      alert('Selecione uma igreja ativa para salvar as configurações.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        church_id: activeChurch.id,
        title: config.title,
        description: config.description,
        questions: config.questions,
        updated_at: new Date().toISOString()
      };

      let result;
      if (configId) {
        result = await supabase
          .from('feedback_config')
          .update(payload)
          .eq('id', configId);
      } else {
        result = await supabase
          .from('feedback_config')
          .insert(payload)
          .select()
          .single();
        if (!result.error && result.data) {
          setConfigId(result.data.id);
        }
      }

      if (result.error) throw result.error;
      alert('Configurações salvas com sucesso!');
    } catch (err) { 
      console.error('Save error:', err);
      alert('Erro ao salvar configurações: ' + (err.message || 'Erro desconhecido')); 
    }
    finally { setSaving(false); }
  };

  // IDs dos campos padrão que não podem ser removidos
  const DEFAULT_QUESTION_IDS = [
    'reception_rating', 'worship_rating', 'facilities_rating',
    'program_rating', 'kids_ministry_rating', 'preaching_rating',
    'spiritual_atmosphere_rating'
  ];

  const addQuestion = () => {
    const label = newQuestionLabel.trim();
    if (!label) return;
    // Gera um ID único baseado no timestamp
    const id = `custom_${Date.now()}`;
    setConfig(prev => ({
      ...prev,
      questions: [...(prev.questions || []), { id, label, active: true }]
    }));
    setNewQuestionLabel('');
  };

  const removeQuestion = (index) => {
    setConfig(prev => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== index)
    }));
  };

  // Cor do cartão de status, na versão para fundo escuro
  const avgNum = parseFloat(stats.avg);
  const statusTone = avgNum >= 4
    ? { bg: 'rgba(34,197,94,0.10)', border: 'rgba(34,197,94,0.30)', icon: '#4ade80', iconBg: 'rgba(34,197,94,0.16)' }
    : avgNum >= 3
      ? { bg: 'var(--surface)', border: 'var(--border-color)', icon: '#ffffff', iconBg: 'var(--surface-3)' }
      : { bg: 'rgba(239,68,68,0.10)', border: 'rgba(239,68,68,0.30)', icon: '#f87171', iconBg: 'rgba(239,68,68,0.16)' };

  const chartFont = "'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";

  if (!config && loading) return <div className="p-20 text-center text-muted">Carregando painel...</div>;

  return (
    <div className="animate-fade-in dashboard-main-wrapper fb-page" style={{ display: 'flex', flexDirection: 'column', padding: '1.5rem' }}>
      
      {/* ── Top Header ── */}
      <div className="dashboard-header fb-header">
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-dark)', margin: 0 }}>Feedback Dashboard</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>Análise de satisfação e experiência dos membros</p>
        </div>
        <div className="fb-toolbar">
          <div className="fb-tabs" role="tablist">
            {[['overview', 'Visão Geral'], ['comments', 'Comentários'], ['settings', 'Ajustes']].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                className={`fb-tab${activeTab === key ? ' active' : ''}`}
                onClick={() => setActiveTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="fb-filters" ref={dropdownRef}>
            {/* Day */}
            {filterMonth !== 'all' && (
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`ts-select${dropdownOpen === 'day' ? ' open' : ''}`}
                  style={{ minWidth: '130px' }}
                  onClick={() => setDropdownOpen(dropdownOpen === 'day' ? null : 'day')}
                >
                  <span>{filterDay === 'all' ? 'Todos os Dias' : `Dia ${filterDay}`}</span>
                  <ChevronDown size={16} />
                </button>
                {dropdownOpen === 'day' && (
                  <div className="ts-menu" style={{ maxHeight: '240px' }}>
                    {dayOptions.map(d => (
                      <div key={d.value}
                        className={`ts-menu-item${filterDay === d.value ? ' selected' : ''}`}
                        onClick={() => { setFilterDay(d.value); setDropdownOpen(null); }}
                      >{d.label}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Month */}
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
                    <div key={m.value}
                      className={`ts-menu-item${filterMonth === m.value ? ' selected' : ''}`}
                      onClick={() => { setFilterMonth(m.value); setDropdownOpen(null); }}
                    >{m.label}</div>
                  ))}
                </div>
              )}
            </div>

            {/* Year */}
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
                    <div key={y.value}
                      className={`ts-menu-item${filterYear === y.value ? ' selected' : ''}`}
                      onClick={() => { setFilterYear(y.value); setDropdownOpen(null); }}
                    >{y.label}</div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="fb-actions">
            <button type="button" onClick={exportPDF} className="ts-btn-secondary" style={{ height: '42px', padding: '0 1.1rem' }}>
              <FileDown size={18} />
              Relatório PDF
            </button>

            <button type="button" onClick={copyLink} className="ts-btn-primary" style={{ height: '42px', padding: '0 1.1rem' }}>
              {copied ? <Check size={18} /> : <Copy size={18} />}
              {copied ? 'Link Copiado' : 'Link da Pesquisa'}
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', flex: 1 }}>
          
          {/* Status Section */}
          <div className="fb-stats">
            <div className="fb-status" style={{
              background: statusTone.bg, border: `1px solid ${statusTone.border}`,
              borderRadius: '16px', padding: '1.25rem 2rem', color: 'var(--text-dark)', display: 'flex', alignItems: 'center', gap: '1.5rem',
              transition: 'background-color 0.4s ease, border-color 0.4s ease'
            }}>
              <div style={{ background: statusTone.iconBg, width: '52px', height: '52px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {avgNum >= 4 ? (
                  <Smile size={28} color={statusTone.icon} strokeWidth={2.5} />
                ) : avgNum >= 3 ? (
                  <Meh size={28} color={statusTone.icon} strokeWidth={2.5} />
                ) : (
                  <Frown size={28} color={statusTone.icon} strokeWidth={2.5} />
                )}
              </div>
              <div>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500 }}>Status de Satisfação</p>
                <h2 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-dark)' }}>
                  {avgNum >= 4.5 ? 'Excelente' : avgNum >= 4 ? 'Muito Bom' : avgNum >= 3 ? 'Bom' : 'Abaixo da Média'}
                </h2>
              </div>
            </div>

            <div className="card" style={{ padding: '1rem 1.5rem', display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
              <div style={{ background: 'rgba(34,197,94,0.14)', color: '#4ade80', width: '48px', height: '48px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Star size={24} />
              </div>
              <div>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Média Geral</p>
                <h3 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-dark)', margin: 0 }}>{stats.avg}</h3>
              </div>
            </div>

            <div className="card" style={{ padding: '1rem 1.5rem', display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
              <div style={{ background: 'var(--surface-3)', color: '#ffffff', width: '48px', height: '48px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Users size={24} />
              </div>
              <div>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Respostas</p>
                <h3 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-dark)', margin: 0 }}>{stats.total}</h3>
              </div>
            </div>
          </div>

          {/* Main Charts */}
          <div className="fb-charts">
            <div className="card" style={{ padding: '1.75rem', minWidth: 0 }}>
              <div className="flex justify-between items-center mb-8">
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-dark)' }}>Evolução do NPS</h3>
              </div>
              <div style={{ height: '300px' }}>
                <Chart 
                  type="line"
                  height="100%"
                  series={[{ name: 'Nota', data: chartData.map(d => d.avg) }]}
                  options={{
                    chart: { toolbar: { show: false }, zoom: { enabled: false }, background: 'transparent', foreColor: '#a3a3a3', fontFamily: chartFont },
                    stroke: { curve: 'smooth', width: 3, colors: ['#ffffff'] },
                    markers: { size: 5, colors: ['#ffffff'], strokeColors: '#141414', strokeWidth: 3, hover: { size: 7 } },
                    dataLabels: {
                      enabled: true, offsetY: -12,
                      style: { fontSize: '11px', colors: ['#262626'], fontWeight: 600 },
                      background: { enabled: true, backgroundColor: '#262626', foreColor: '#ffffff', borderColor: '#2e2e2e', borderWidth: 1, borderRadius: 6, padding: 5, opacity: 1, dropShadow: { enabled: false } }
                    },
                    grid: { borderColor: '#262626', strokeDashArray: 5 },
                    xaxis: { 
                      categories: chartData.map(d => d.name),
                      labels: { 
                        style: { colors: '#a3a3a3', fontSize: '10px', fontWeight: 600 },
                        rotate: -30,
                        rotateAlways: false
                      },
                      axisBorder: { show: false }, axisTicks: { show: false }
                    },
                    yaxis: { max: 5, min: 0, labels: { style: { colors: '#a3a3a3', fontSize: '11px' } } },
                    tooltip: {
                      theme: 'dark',
                      y: { formatter: (v) => v.toFixed(1) + " / 5.0" },
                      style: { fontSize: '12px', fontFamily: chartFont }
                    }
                  }}
                />
              </div>
            </div>

            <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-dark)', marginBottom: '0.75rem' }}>Categorias</h3>
              <div style={{ flex: 1, marginTop: '-10px', minHeight: '300px' }}>
                <Chart 
                  type="bar"
                  height="100%"
                  series={[{ name: 'Média', data: chartData.map(d => d.avg) }]}
                  options={{
                    chart: { toolbar: { show: false }, padding: { left: 0, right: 0 }, background: 'transparent', foreColor: '#a3a3a3', fontFamily: chartFont },
                    plotOptions: { bar: { horizontal: true, borderRadius: 8, barHeight: '65%', distributed: true } },
                    // Verde = muito bom (4+), cinza = bom (3+), vermelho = abaixo da média
                    colors: chartData.map(d => d.avg >= 4 ? '#15803d' : d.avg >= 3 ? '#525252' : '#b91c1c'),
                    fill: { type: 'solid', opacity: 1 },
                    dataLabels: { 
                      enabled: true, 
                      formatter: (v) => v.toFixed(1), 
                      style: { fontSize: '12px', fontWeight: 700, colors: ['#ffffff'] },
                      dropShadow: { enabled: false }
                    },
                    xaxis: { categories: chartData.map(d => d.name), labels: { show: false }, axisBorder: { show: false }, axisTicks: { show: false } },
                    yaxis: { labels: { style: { colors: '#d4d4d4', fontSize: '12px', fontWeight: 600 } } },
                    grid: { 
                      show: false,
                      padding: { top: -20, bottom: -10, left: 15, right: 0 }
                    },
                    states: {
                      hover: { filter: { type: 'none' } },
                      active: { filter: { type: 'none' } }
                    },
                    tooltip: { 
                      enabled: true, 
                      y: { formatter: (v) => v.toFixed(1) + " / 5.0" },
                      theme: 'dark',
                      style: { fontSize: '12px', fontFamily: chartFont }
                    },
                    legend: { show: false }
                  }}
                />
              </div>
            </div>
          </div>

          {/* Feedback List */}
          <div>
            <div className="flex justify-between items-center mb-6">
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-dark)' }}>Últimos feedbacks</h3>
              <button 
                onClick={() => setActiveTab('comments')}
                style={{ 
                  background: 'none', border: 'none', color: 'var(--primary)', 
                  fontSize: '0.875rem', fontWeight: 700, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: '0.25rem',
                  padding: '0.5rem 0.75rem', borderRadius: '8px',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--primary-light)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
              >
                Ver todos <ChevronRight size={16} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {feedbacks.length > 0 ? (
                feedbacks.slice(0, 5).map((f, i) => (
                  <div key={i} className="card fb-item" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', border: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                      <div style={{ 
                        width: '48px', height: '48px', borderRadius: '50%', 
                        background: (f.reception_rating || 5) >= 4 ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: (f.reception_rating || 5) >= 4 ? '#4ade80' : '#f87171',
                        flexShrink: 0
                      }}>
                        { (f.reception_rating || 5) >= 4 ? <Smile size={28} /> : <Frown size={28} /> }
                      </div>
                      <div>
                        <div className="flex items-center gap-3 mb-1" style={{ flexWrap: 'wrap', rowGap: '0.35rem' }}>
                          <span style={{ fontWeight: 700, color: 'var(--text-dark)', fontSize: '1rem' }}>{f.visitors?.name ? `Visitante: ${f.visitors.name}` : 'Membro Anônimo'}</span>
                          <span style={{ background: 'rgba(34,197,94,0.14)', color: '#4ade80', fontSize: '10px', padding: '3px 10px', borderRadius: '8px', fontWeight: 800, textTransform: 'uppercase' }}>Respondido</span>
                          {f.comments && <span style={{ background: 'var(--surface-3)', color: 'var(--text-soft)', fontSize: '10px', padding: '3px 10px', borderRadius: '8px', fontWeight: 800, textTransform: 'uppercase' }}>Comentário</span>}
                        </div>
                        {f.comments ? (
                          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-soft)', lineHeight: '1.5' }}>"{f.comments}"</p>
                        ) : (
                          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>Nenhum comentário adicional deixado.</p>
                        )}
                      </div>
                    </div>
                    <div className="fb-item-date" style={{ textAlign: 'right', borderLeft: '1px solid var(--line-color)', paddingLeft: '1.5rem', flexShrink: 0 }}>
                      <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-dark)', fontWeight: 700 }}>{new Date(f.created_at).toLocaleDateString('pt-BR')}</p>
                      <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>às {new Date(f.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ padding: '4rem 1.5rem', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--surface)', borderRadius: '16px', border: '1px dashed var(--border-color)' }}>
                  <MessageSquare size={56} style={{ margin: '0 auto 1.5rem', opacity: 0.3 }} />
                  <p style={{ fontWeight: 600 }}>Nenhum feedback registrado no período selecionado.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'comments' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-dark)' }}>Todos os Comentários</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {feedbacks.filter(f => f.comments).map((f, i) => (
              <div key={i} className="card fb-item" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                  <div style={{ 
                    width: '48px', height: '48px', borderRadius: '50%', 
                    background: (f.reception_rating || 5) >= 4 ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: (f.reception_rating || 5) >= 4 ? '#4ade80' : '#f87171',
                    flexShrink: 0
                  }}>
                    { (f.reception_rating || 5) >= 4 ? <Smile size={28} /> : <Frown size={28} /> }
                  </div>
                  <div>
                    <div className="flex items-center gap-3 mb-1" style={{ flexWrap: 'wrap', rowGap: '0.35rem' }}>
                      <span style={{ fontWeight: 700, color: 'var(--text-dark)', fontSize: '1rem' }}>{f.visitors?.name ? `Visitante: ${f.visitors.name}` : 'Membro Anônimo'}</span>
                      <span style={{ background: 'rgba(34,197,94,0.14)', color: '#4ade80', fontSize: '10px', padding: '3px 10px', borderRadius: '8px', fontWeight: 800, textTransform: 'uppercase' }}>Respondido</span>
                      <span style={{ background: 'var(--surface-3)', color: 'var(--text-soft)', fontSize: '10px', padding: '3px 10px', borderRadius: '8px', fontWeight: 800, textTransform: 'uppercase' }}>Comentário</span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-soft)', lineHeight: '1.5' }}>"{f.comments}"</p>
                  </div>
                </div>
                <div className="fb-item-date" style={{ textAlign: 'right', borderLeft: '1px solid var(--line-color)', paddingLeft: '1.5rem', flexShrink: 0 }}>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-dark)', fontWeight: 700 }}>{new Date(f.created_at).toLocaleDateString('pt-BR')}</p>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>às {new Date(f.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'settings' && (
        <div style={{ maxWidth: '800px', margin: '0 auto', width: '100%' }}>
          <div className="card fb-settings-card" style={{ padding: '2.5rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-dark)', marginBottom: '0.5rem' }}>Configurações do Formulário</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Personalize como os membros visualizam sua pesquisa de feedback.</p>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-soft)', marginBottom: '0.5rem', textTransform: 'uppercase' }}>Título do Formulário</label>
                <input 
                  type="text" 
                  value={config?.title || ''} 
                  onChange={(e) => setConfig({ ...config, title: e.target.value })}
                  placeholder="Ex: Pesquisa de Satisfação - Chama Church"
                  className="form-input"
                  style={{ padding: '0.875rem 1rem', fontSize: '0.95rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-soft)', marginBottom: '0.5rem', textTransform: 'uppercase' }}>Descrição / Boas-vindas</label>
                <textarea 
                  value={config?.description || ''} 
                  onChange={(e) => setConfig({ ...config, description: e.target.value })}
                  placeholder="Mensagem que aparece abaixo do título..."
                  className="form-input"
                  style={{ padding: '0.875rem 1rem', fontSize: '0.95rem', minHeight: '100px', resize: 'vertical' }}
                />
              </div>

              <div style={{ borderTop: '1px solid var(--line-color)', paddingTop: '1.5rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-soft)', marginBottom: '1rem', textTransform: 'uppercase' }}>Campos de Avaliação</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {config?.questions?.map((q, i) => (
                    <div key={q.id} className="fb-question" style={{ 
                      background: 'var(--surface-2)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)',
                      display: 'flex', alignItems: 'center', gap: '1rem'
                    }}>
                      <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
                        <input 
                          type="text" 
                          value={q.label} 
                          onChange={(e) => {
                            const newQs = [...config.questions];
                            newQs[i].label = e.target.value;
                            setConfig({ ...config, questions: newQs });
                          }}
                          className="form-input"
                          style={{ padding: '0.5rem 0.75rem', borderRadius: '10px', fontSize: '0.95rem', fontWeight: 600 }}
                        />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: '130px', justifyContent: 'flex-end' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: q.active ? '#ffffff' : '#737373' }}>
                          {q.active ? 'Ativo' : 'Inativo'}
                        </span>
                        <button 
                          onClick={() => {
                            const newQs = [...config.questions];
                            newQs[i].active = !newQs[i].active;
                            setConfig({ ...config, questions: newQs });
                          }}
                          role="switch"
                          aria-checked={!!q.active}
                          aria-label={`${q.active ? 'Desativar' : 'Ativar'} ${q.label}`}
                          style={{
                            width: '40px', height: '22px', borderRadius: '11px', border: 'none', padding: 0,
                            background: q.active ? '#ffffff' : '#404040', cursor: 'pointer',
                            position: 'relative', transition: 'all 0.3s', flexShrink: 0
                          }}
                        >
                          <div style={{
                            width: '18px', height: '18px', background: q.active ? '#000000' : '#a3a3a3', borderRadius: '50%',
                            position: 'absolute', top: '2px', left: q.active ? '20px' : '2px',
                            transition: 'all 0.3s'
                          }} />
                        </button>
                        {/* Botão excluir — apenas para campos personalizados */}
                        {!DEFAULT_QUESTION_IDS.includes(q.id) && (
                          <button
                            onClick={() => removeQuestion(i)}
                            className="btn-icon danger"
                            title="Remover campo"
                            style={{ width: '32px', height: '32px' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Adicionar Novo Campo */}
                  <div style={{
                    marginTop: '0.5rem',
                    border: '1px dashed #404040',
                    borderRadius: '12px',
                    padding: '1rem',
                    background: 'transparent',
                    flexWrap: 'wrap',
                    display: 'flex',
                    gap: '0.75rem',
                    alignItems: 'center'
                  }}>
                    <input
                      type="text"
                      value={newQuestionLabel}
                      onChange={e => setNewQuestionLabel(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && addQuestion()}
                      placeholder="Nome do novo campo (ex: Estacionamento)..."
                      className="form-input"
                      style={{ flex: '1 1 200px', width: 'auto', minWidth: 0, padding: '0.6rem 0.875rem', borderRadius: '10px', fontSize: '0.9rem' }}
                    />
                    <button
                      onClick={addQuestion}
                      disabled={!newQuestionLabel.trim()}
                      className="ts-btn-primary"
                      style={newQuestionLabel.trim()
                        ? { padding: '0.65rem 1.1rem', flexShrink: 0 }
                        : { padding: '0.65rem 1.1rem', flexShrink: 0, background: 'var(--surface-3)', color: '#737373', opacity: 1 }}
                    >
                      <Plus size={16} /> Adicionar
                    </button>
                  </div>
                </div>
              </div>

              <button 
                onClick={saveConfig} 
                disabled={saving}
                className="ts-btn-primary"
                style={{ height: '52px', fontSize: '1rem', width: '100%', marginTop: '1.5rem', gap: '0.5rem' }}
              >
                {saving ? <Loader2 className="animate-spin" size={20} /> : <Send size={20} />}
                {saving ? 'Salvando...' : 'Publicar Alterações'}
              </button>
            </div>
          </div>
          <div style={{ height: '5rem' }} />
        </div>
      )}

      <style>{fbStyles}</style>

    </div>
  );
};

// Abas, filtros, grades e encaixe no celular (padrão escuro do site)
const fbStyles = `
.fb-header {
  flex-shrink: 0; margin-bottom: 2rem;
  display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;
}
.fb-toolbar { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.fb-tabs {
  display: inline-flex; gap: 0.25rem; padding: 0.25rem;
  background: var(--surface-2); border: 1px solid var(--border-color); border-radius: 12px;
}
.fb-tab {
  padding: 0.5rem 1.1rem; border: none; border-radius: 9px; cursor: pointer; white-space: nowrap;
  background: transparent; color: var(--text-muted);
  font-family: inherit; font-size: 0.875rem; font-weight: 600;
  transition: background-color 0.15s, color 0.15s;
}
.fb-tab:hover { color: #ffffff; }
.fb-tab.active { background: #ffffff; color: #000000; }
.fb-filters { display: flex; align-items: center; gap: 0.5rem; position: relative; z-index: 1100; flex-wrap: wrap; }
.fb-actions { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.fb-stats { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 1.25rem; }
.fb-charts { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(0, 1fr); gap: 1.5rem; }
.fb-page .dp-compact .dp-trigger {
  padding: 0.5rem 1rem !important; font-size: 0.85rem !important; border-radius: 10px !important;
  background: var(--bg-color) !important; border: 1px solid var(--border-color) !important;
}
.fb-page .dp-compact .dp-trigger:hover { border-color: #ffffff !important; }

@media (max-width: 1100px) {
  .fb-stats { grid-template-columns: 1fr 1fr; }
  .fb-status { grid-column: 1 / -1; }
  .fb-charts { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 768px) {
  .fb-page { padding: 0.5rem 0 1.5rem !important; }
  .fb-header { align-items: stretch; }
  .fb-toolbar, .fb-tabs { width: 100%; }
  .fb-tab { flex: 1; padding: 0.5rem 0.5rem; }
  .fb-actions { width: 100%; }
  .fb-actions > button { flex: 1 1 0; }
  .fb-status { padding: 1.25rem !important; gap: 1rem !important; }
  .fb-settings-card { padding: 1.25rem !important; }
  .fb-question { padding: 0.75rem !important; gap: 0.75rem !important; }
  .fb-question > div:last-child { min-width: 0 !important; }
}
@media (max-width: 600px) {
  .fb-item { flex-direction: column; align-items: flex-start !important; }
  .fb-item > div:first-child { gap: 1rem !important; }
  .fb-item-date {
    text-align: left !important; border-left: none !important; padding-left: 0 !important;
    display: flex; gap: 0.4rem; align-items: baseline;
  }
}
@media (max-width: 480px) {
  .fb-stats { grid-template-columns: 1fr; }
}
`;

export default FeedbackDashboard;
