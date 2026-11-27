import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { Users, Grid, DollarSign, ArrowUpRight, TrendingUp, TrendingDown, ChevronDown, Clock, CalendarX, CheckCircle, Shield, UserPlus, MapPin, MoreVertical, ChevronRight, LayoutDashboard, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import ManausMap from '../components/ManausMap';
import { useChurch } from '../context/ChurchContext';
import Chart from 'react-apexcharts';

const Dashboard = () => {
  const { volunteers, departments, tithes, members, visitors, leaders } = useApp();
  const { activeChurch } = useChurch();

  // Zonas permitidas no mapa — Ponta Negra só exibe Oeste e Centro-Oeste
  const isPontaNegra = activeChurch?.name?.toLowerCase().includes('ponta negra');
  const mapAllowedZones = isPontaNegra
    ? ['Zona Oeste', 'Zona Centro-Oeste']
    : null; // null = todas as zonas

  const now = new Date();
  const [filterMonth, setFilterMonth] = useState((now.getMonth() + 1).toString());
  const [filterYear, setFilterYear] = useState(now.getFullYear().toString());
  const [dropdownOpen, setDropdownOpen] = useState(null);
  const dropdownRef = useRef(null);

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
    { value: '12', label: 'Dezembro' },
  ];

  const years = [2026, 2027, 2028, 2029, 2030, 2031, 2032]
    .map(y => ({ value: y.toString(), label: y.toString() }));

  const CyclingList = ({ items, renderItem, interval = 4000 }) => {
    const [index, setIndex] = useState(0);
    const [fade, setFade] = useState(true);

    useEffect(() => {
      if (items.length <= 5) return;
      const timer = setInterval(() => {
        setFade(false);
        setTimeout(() => {
          setIndex(prev => (prev + 5 >= items.length ? 0 : prev + 5));
          setFade(true);
        }, 500);
      }, interval);
      return () => clearInterval(timer);
    }, [items, interval]);

    const visibleItems = items.slice(index, index + 5);

    return (
      <div style={{
        opacity: fade ? 1 : 0,
        transition: 'opacity 0.5s ease-in-out',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.4rem',
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        paddingRight: '2px',
      }} className="scrollbar-thin">
        {visibleItems.map((item, i) => renderItem(item, i))}
        {items.length === 0 && (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Nenhum registro ativo no momento.
          </div>
        )}
      </div>
    );
  };

  const filteredTithes = tithes.filter(t => {
    const d = new Date(t.date + 'T12:00:00');
    if (filterYear !== 'all' && d.getFullYear().toString() !== filterYear) return false;
    if (filterMonth !== 'all' && (d.getMonth() + 1).toString() !== filterMonth) return false;
    return true;
  });

  const totalTithes = filteredTithes.reduce((acc, curr) => acc + curr.amount, 0);

  const getTendency = () => {
    if (filterMonth === 'all' || filterYear === 'all') return null;
    let prevMonth = parseInt(filterMonth) - 1;
    let prevYear = parseInt(filterYear);
    if (prevMonth === 0) { prevMonth = 12; prevYear -= 1; }
    const prevTithes = tithes.filter(t => {
      const d = new Date(t.date + 'T12:00:00');
      return d.getFullYear() === prevYear && (d.getMonth() + 1) === prevMonth;
    });
    const prevTotal = prevTithes.reduce((acc, curr) => acc + curr.amount, 0);
    const prevMonthLabel = months.find(m => m.value === prevMonth.toString())?.label || 'mês anterior';
    if (prevTotal === 0 && totalTithes === 0) return null;
    if (prevTotal === 0 && totalTithes > 0) return { percent: 100, isPositive: true, text: `Novo registro! (vs ${prevMonthLabel})` };
    const diff = totalTithes - prevTotal;
    const percent = Math.abs((diff / prevTotal) * 100).toFixed(1);
    return { percent: percent.replace('.0', ''), isPositive: diff >= 0, text: `vs ${prevMonthLabel}` };
  };
  const tendency = getTendency();

  const formatCurrency = (value) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

  const leadersPerformance = leaders.map(l => {
    const activeVisitors = visitors.filter(v => v.assigned_leader_id === l.id);
    return {
      ...l,
      visitorsCount: activeVisitors.length,
      visitorsDetail: activeVisitors.map(v => ({ id: v.id, name: v.name, neighborhood: v.neighborhood || null }))
    };
  }).sort((a, b) => b.visitorsCount - a.visitorsCount);

  const totalVisitors = visitors.length;
  const confirmedVisitors = visitors.filter(v => v.followup_status === 'confirmed').length;
  const responseRate = totalVisitors > 0 ? ((confirmedVisitors / totalVisitors) * 100).toFixed(1) : 0;

  // Cores das fatias do gráfico (por significado). "Pendentes" é o cinza do anel, sem destaque.
  const deniedVisitors = visitors.filter(v => v.followup_status === 'denied').length;
  const pendingVisitors = totalVisitors - confirmedVisitors - deniedVisitors;
  const RATE_COLORS = { confirmed: '#22c55e', pending: '#333333', denied: '#ef4444' };

  return (
    <div className="animate-fade-in dash">

      {/* TÍTULO + FILTROS */}
      <div className="dash-head">
        <div className="dash-title">
          <div className="dash-title-icon">
            <LayoutDashboard size={18} />
          </div>
          <h2>Dashboard</h2>
        </div>

        <div className="dash-actions">
          <div className="dash-filters" ref={dropdownRef}>
            {/* Filter Month */}
            <div className="dash-filter">
              <button className={`ts-select${dropdownOpen === 'month' ? ' open' : ''}`} onClick={() => setDropdownOpen(dropdownOpen === 'month' ? null : 'month')}>
                <span>{months.find(m => m.value === filterMonth)?.label}</span>
                <ChevronDown size={16} />
              </button>
              {dropdownOpen === 'month' && (
                <div className="ts-menu">
                  {months.map(m => (
                    <div key={m.value} className={`ts-menu-item${filterMonth === m.value ? ' selected' : ''}`}
                      onClick={() => { setFilterMonth(m.value); setDropdownOpen(null); }}>{m.label}</div>
                  ))}
                </div>
              )}
            </div>
            {/* Filter Year */}
            <div className="dash-filter">
              <button className={`ts-select${dropdownOpen === 'year' ? ' open' : ''}`} onClick={() => setDropdownOpen(dropdownOpen === 'year' ? null : 'year')}>
                <span>{filterYear}</span>
                <ChevronDown size={16} />
              </button>
              {dropdownOpen === 'year' && (
                <div className="ts-menu">
                  {years.map(y => (
                    <div key={y.value} className={`ts-menu-item${filterYear === y.value ? ' selected' : ''}`}
                      onClick={() => { setFilterYear(y.value); setDropdownOpen(null); }}>{y.label}</div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="dash-divider" />

          <Link to="/tithes" className="ts-btn-primary dash-add">
            <Plus size={16} />
            Contribuição
          </Link>
        </div>
      </div>

      {/* STAT CARDS SECTION */}
      <div className="dash-stats">
        {[
          { label: 'Membros Ativos', val: members.length + volunteers.length, icon: <Users size={18} /> },
          { label: 'Visitantes', val: visitors.length, icon: <UserPlus size={18} /> },
          { label: 'Fila de Espera', val: visitors.filter(v => !v.assigned_leader_id).length, icon: <Clock size={18} /> },
          { label: 'Coordenadores', val: leaders.length, icon: <Shield size={18} /> },
          { label: 'Arrecadação', val: formatCurrency(totalTithes), icon: <DollarSign size={18} />, isCurrency: true }
        ].map((card, idx) => (
          <div key={idx} className="dash-stat">
            <div className="dash-stat-meta">
              <div className="dash-stat-icon">
                {React.cloneElement(card.icon, { size: 15 })}
              </div>
              <p className="dash-stat-label">{card.label}</p>
              {card.isCurrency && tendency && (
                <div className={`dash-trend ${tendency.isPositive ? 'up' : 'down'}`}>
                  {tendency.isPositive ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                  {tendency.percent}%
                </div>
              )}
            </div>

            <h3 className="dash-stat-val">{card.val}</h3>
          </div>
        ))}
      </div>

      {/* MAP AND ANALYTICS SECTION */}
      <div className="dash-main">
        {/* MAP CARD */}
        <div className="dash-map">
          <ManausMap leadersPerformance={leadersPerformance} allowedZones={mapAllowedZones} />
        </div>

        {/* SIDEBAR ANALYTICS */}
        <div className="dash-side">

          {/* TAXA DE RESPOSTA CHART */}
          <div className="dash-card dash-rate">
            <h3 className="dash-card-title">Taxa de Resposta</h3>
            <div style={{ display: 'flex', justifyContent: 'center', flex: 1, alignItems: 'center', minHeight: 0 }}>
              <Chart
                type="donut"
                width="170"
                series={[confirmedVisitors, pendingVisitors, deniedVisitors]}
                options={{
                  labels: ['Confirmados', 'Pendentes', 'Recusados'],
                  colors: [RATE_COLORS.confirmed, RATE_COLORS.pending, RATE_COLORS.denied],
                  chart: {
                    animations: { enabled: true, speed: 800 },
                    background: 'transparent',
                    foreColor: '#a3a3a3',
                    fontFamily: "'DM Sans', system-ui, sans-serif",
                  },
                  stroke: { show: true, width: 2, colors: ['#141414'] },
                  dataLabels: { enabled: false, style: { colors: ['#ffffff'] } },
                  legend: { show: false, labels: { colors: '#a3a3a3' } },
                  states: { hover: { filter: { type: 'none' } }, active: { filter: { type: 'none' } } },
                  plotOptions: {
                    pie: {
                      donut: {
                        size: '76%',
                        background: 'transparent',
                        labels: {
                          show: true,
                          name: {
                            show: true,
                            fontSize: '22px',
                            fontWeight: 700,
                            color: '#ffffff',
                            offsetY: 8,
                            formatter: () => `${responseRate}%`
                          },
                          value: { show: false },
                          total: {
                            show: true,
                            showAlways: true,
                            label: `${responseRate}%`,
                            fontSize: '22px',
                            fontWeight: 700,
                            color: '#ffffff',
                            formatter: () => ''
                          }
                        }
                      }
                    }
                  },
                  tooltip: { enabled: true, theme: 'dark', fillSeriesColor: false, y: { formatter: (val) => `${val} visitantes` } }
                }}
              />
            </div>
            <div className="dash-legend">
              {[
                { label: 'Conf.', val: confirmedVisitors, color: RATE_COLORS.confirmed },
                { label: 'Pend.', val: pendingVisitors, color: '#737373' },
                { label: 'Recu.', val: deniedVisitors, color: RATE_COLORS.denied }
              ].map((s, idx) => (
                <div key={idx} style={{ textAlign: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', marginBottom: '2px' }}>
                    <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: s.color }} />
                    <span className="dash-legend-label">{s.label}</span>
                  </div>
                  <div className="dash-legend-val">{s.val}</div>
                </div>
              ))}
            </div>
          </div>

          {/* VISITANTES ATIVOS LIST */}
          <div className="dash-card dash-visitors">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexShrink: 0 }}>
              <h3 className="dash-card-title">Visitantes Ativos</h3>
              <Link to="/visitors" className="dash-link">
                Ver todos <ChevronRight size={13} />
              </Link>
            </div>
            <div style={{ flex: 1, overflow: 'hidden', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <CyclingList
                items={visitors.filter(v => v.followup_status === 'confirmed').sort((a, b) => new Date(b.created_at) - new Date(a.created_at))}
                renderItem={(v) => {
                  const leader = leaders.find(l => l.id === v.assigned_leader_id);
                  const initials = v.name.trim().split(' ').map(n => n[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();
                  return (
                    <div key={v.id} className="dash-vis-item">
                      <div className="dash-vis-avatar">
                        {initials}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="dash-vis-name">{v.name}</div>
                        <div className="dash-vis-sub">
                          <Shield size={10} style={{ flexShrink: 0 }} />
                          <span>{leader?.name || 'Sem líder'}</span>
                        </div>
                      </div>
                      <div className="dash-chip">
                        {v.neighborhood ? (v.neighborhood.length > 8 ? v.neighborhood.substring(0, 8) + '...' : v.neighborhood) : '—'}
                      </div>
                    </div>
                  );
                }}
              />
            </div>
          </div>

        </div>
      </div>

      <style>{`
        /* Dashboard no visual do site da igreja (o fundo e as variáveis vêm de .theme-site, em index.css) */
        .dash {
          display: flex; flex-direction: column; gap: 0.75rem;
          height: calc(100vh - 95px); overflow: hidden;
          padding: 0.25rem 0.75rem 0.5rem; box-sizing: border-box;
        }
        .dash-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-shrink: 0; }
        .dash-title { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }
        .dash-title-icon {
          width: 34px; height: 34px; border-radius: 10px; flex-shrink: 0;
          background: #262626; color: #ffffff; display: flex; align-items: center; justify-content: center;
        }
        .dash-title h2 { margin: 0; font-size: 1.45rem; font-weight: 700; color: #ffffff; letter-spacing: -0.02em; line-height: 1.2; }
        .dash-actions { display: flex; align-items: center; gap: 0.75rem; }
        .dash-filters { display: flex; gap: 0.5rem; }
        .dash-filter { position: relative; }
        .dash-filter .ts-select { min-width: 112px; width: 100%; }
        .dash-divider { width: 1px; height: 28px; background: #262626; }

        .dash-stats {
          display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
          gap: 0.75rem; flex-shrink: 0;
        }
        /* Cartão de número: ícone + rótulo em cima, número grande embaixo (cabe valor alto de arrecadação) */
        .dash-stat {
          background: #141414; border: 1px solid #2e2e2e; border-radius: 16px;
          padding: 0.8rem 1rem; min-width: 0;
          display: grid; grid-template-columns: auto minmax(0, 1fr) auto;
          grid-template-areas: "icon label trend" "val val val";
          align-items: center; column-gap: 0.6rem; row-gap: 0.45rem;
          transition: border-color 0.2s, transform 0.2s;
        }
        .dash-stat:hover { border-color: #404040; transform: translateY(-2px); }
        .dash-stat-meta { display: contents; }
        .dash-stat-icon {
          grid-area: icon;
          width: 30px; height: 30px; border-radius: 9px; flex-shrink: 0;
          background: #262626; color: #ffffff; display: flex; align-items: center; justify-content: center;
        }
        .dash-stat-label {
          grid-area: label;
          margin: 0; font-size: 0.68rem; font-weight: 600; color: #a3a3a3;
          text-transform: uppercase; letter-spacing: 0.06em;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
        }
        .dash-stat-val {
          grid-area: val;
          margin: 0; font-size: 1.5rem; font-weight: 700; color: #ffffff; line-height: 1.15;
          letter-spacing: -0.02em; font-variant-numeric: tabular-nums;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .dash-trend { grid-area: trend; display: flex; align-items: center; gap: 3px; font-size: 0.68rem; font-weight: 700; }
        .dash-trend.up { color: #4ade80; }
        .dash-trend.down { color: #f87171; }

        .dash-main { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 0.75rem; flex: 1; min-height: 0; }
        .dash-map { min-width: 0; min-height: 0; height: 100%; display: flex; flex-direction: column; }
        .dash-side { display: flex; flex-direction: column; gap: 0.75rem; min-height: 0; }
        .dash-card {
          background: #141414; border: 1px solid #2e2e2e; border-radius: 16px;
          padding: 0.85rem 1rem; display: flex; flex-direction: column; flex: 1; min-height: 0;
        }
        .dash-card-title { margin: 0; font-size: 1rem; font-weight: 700; color: #ffffff; letter-spacing: -0.01em; }
        .dash-rate .apexcharts-tooltip { font-family: 'DM Sans', system-ui, sans-serif; }
        .dash-legend { display: flex; justify-content: space-between; margin-top: 0.25rem; padding-top: 0.6rem; border-top: 1px solid #262626; }
        .dash-legend-label { font-size: 0.66rem; color: #a3a3a3; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
        .dash-legend-val { font-size: 0.9rem; font-weight: 700; color: #ffffff; }

        .dash-link { font-size: 0.75rem; color: #d4d4d4; font-weight: 600; text-decoration: none; display: flex; align-items: center; gap: 1px; transition: color 0.15s; }
        .dash-link:hover { color: #ffffff; }
        .dash-vis-item {
          display: flex; align-items: center; gap: 0.65rem; flex-shrink: 0;
          padding: 0.5rem 0.6rem; background: #1c1c1c; border-radius: 12px;
        }
        .dash-vis-avatar {
          width: 32px; height: 32px; border-radius: 10px; flex-shrink: 0;
          background: #262626; color: #ffffff; font-size: 0.72rem; font-weight: 700;
          display: flex; align-items: center; justify-content: center;
        }
        .dash-vis-name { font-weight: 600; font-size: 0.85rem; color: #ffffff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .dash-vis-sub { font-size: 0.72rem; color: #a3a3a3; display: flex; align-items: center; gap: 4px; min-width: 0; }
        .dash-vis-sub span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .dash-chip {
          font-size: 0.7rem; font-weight: 600; color: #d4d4d4; background: #262626;
          padding: 0.2rem 0.55rem; border-radius: 999px; flex-shrink: 0; white-space: nowrap;
        }

        /* Notebooks (até 1400 px): rótulo dos cartões um pouco mais justo para caber inteiro */
        @media (max-width: 1400px) {
          .dash-stat { column-gap: 0.5rem; padding: 0.8rem 0.85rem; }
          .dash-stat-icon { width: 28px; height: 28px; }
          .dash-stat-label { font-size: 0.64rem; letter-spacing: 0.03em; }
        }
        /* Telas médias: tudo empilhado, a página rola */
        @media (max-width: 1100px) {
          .dash { height: auto; overflow: visible; }
          .dash-main { grid-template-columns: minmax(0, 1fr); }
          .dash-map { height: 540px; }
          .dash-side { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .dash-card { flex: none; }
        }
        @media (max-width: 900px) {
          .dash-map { height: auto; }
        }
        /* Celular */
        @media (max-width: 768px) {
          .dash { padding: 0; gap: 0.75rem; }
          /* Título e "+ Contribuição" na mesma linha; mês e ano embaixo, na largura toda */
          .dash-head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.75rem; }
          .dash-actions { display: contents; }
          .dash-title { grid-column: 1; grid-row: 1; }
          .dash-add { grid-column: 2; grid-row: 1; }
          .dash-filters { grid-column: 1 / -1; grid-row: 2; }
          .dash-title h2 { font-size: 1.35rem; }
          .dash-filter { flex: 1; min-width: 0; }
          .dash-filter .ts-select { min-width: 0; }
          .dash-filter .ts-select span { overflow: hidden; text-overflow: ellipsis; }
          .dash-divider { display: none; }
          /* Cartões de número: 2 por linha, número embaixo do ícone */
          .dash-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; }
          .dash-stats > .dash-stat:last-child:nth-child(odd) { grid-column: 1 / -1; }
          .dash-stat { display: flex; flex-direction: column; align-items: flex-start; gap: 0.3rem; padding: 0.8rem 0.9rem; }
          .dash-stat-icon { order: 0; margin-bottom: 0.2rem; }
          .dash-stat-val { order: 1; font-size: 1.35rem; max-width: 100%; }
          .dash-stat-label { order: 2; max-width: 100%; }
          .dash-trend { order: 3; }
          .dash-side { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>
    </div>
  );
};

export default Dashboard;
