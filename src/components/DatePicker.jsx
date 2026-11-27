import React, { useState, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';

const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const DAYS = ['D','S','T','Q','Q','S','S'];

/* Visual do site da igreja (fundo escuro, destaque branco). As regras usam .dp-site
   para valer em qualquer tela, com ou sem .theme-site, e vencer o estilo antigo do index.css. */
const DP_STYLE = `
.dp-wrap.dp-site { position: relative; width: 100%; }
.dp-wrap.dp-site .dp-trigger {
  width: 100%; display: flex; align-items: center; gap: 0.6rem;
  padding: 0.75rem 1rem; border-radius: 12px; cursor: pointer;
  background: #0a0a0a; border: 1px solid #2e2e2e; color: #ffffff; box-shadow: none;
  font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif; font-size: 0.875rem; font-weight: 500;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.dp-wrap.dp-site .dp-trigger:hover { border-color: #525252; box-shadow: none; }
.dp-wrap.dp-site .dp-trigger.dp-trigger-open { border-color: #ffffff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }
.dp-wrap.dp-site .dp-trigger-icon { color: #a3a3a3; flex-shrink: 0; }
.dp-wrap.dp-site .dp-trigger-open .dp-trigger-icon { color: #ffffff; }
.dp-wrap.dp-site .dp-trigger-text { flex: 1; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dp-wrap.dp-site .dp-placeholder { color: #6b6b6b; }

.dp-panel.dp-site {
  background: #141414; border: 1px solid #2e2e2e; border-radius: 16px;
  box-shadow: 0 16px 40px rgba(0,0,0,0.6); padding: 1rem; color: #ffffff; color-scheme: dark;
  font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
}
.dp-panel.dp-site .dp-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.85rem; }
.dp-panel.dp-site .dp-nav {
  width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;
  background: #1c1c1c; border: 1px solid #2e2e2e; border-radius: 10px; color: #ffffff; cursor: pointer;
  transition: background-color 0.15s, border-color 0.15s;
}
.dp-panel.dp-site .dp-nav:hover { background: #262626; border-color: #404040; color: #ffffff; }
.dp-panel.dp-site .dp-month-label { font-size: 0.92rem; font-weight: 700; color: #ffffff; letter-spacing: -0.01em; }
.dp-panel.dp-site .dp-weekday { color: #737373; font-size: 0.7rem; font-weight: 600; }
.dp-panel.dp-site .dp-day {
  aspect-ratio: 1; display: flex; align-items: center; justify-content: center;
  background: transparent; border: 1px solid transparent; border-radius: 10px; cursor: pointer;
  color: #d4d4d4; font-family: inherit; font-size: 0.82rem; font-weight: 500;
  transition: background-color 0.15s, color 0.15s;
}
.dp-panel.dp-site .dp-day:hover:not(.dp-day-empty):not(.dp-day-selected) { background: #262626; color: #ffffff; }
.dp-panel.dp-site .dp-day.dp-day-today { border-color: #737373; color: #ffffff; font-weight: 700; }
.dp-panel.dp-site .dp-day.dp-day-selected {
  background: #ffffff !important; color: #000000 !important; border-color: #ffffff; font-weight: 700; box-shadow: none;
}
.dp-panel.dp-site .dp-footer { display: flex; justify-content: space-between; margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px solid #262626; }
.dp-panel.dp-site .dp-footer-btn {
  background: transparent; border: none; cursor: pointer; padding: 0.35rem 0.65rem; border-radius: 8px;
  font-family: inherit; font-size: 0.8rem; font-weight: 600; color: #ffffff; transition: background-color 0.15s, color 0.15s;
}
.dp-panel.dp-site .dp-footer-btn:hover { background: #262626; }
.dp-panel.dp-site .dp-footer-btn.dp-footer-clear { color: #a3a3a3; }
.dp-panel.dp-site .dp-footer-btn.dp-footer-clear:hover { background: rgba(239,68,68,0.12); color: #f87171; }
`;

const DatePicker = ({ value, onChange, placeholder = 'Selecione a data' }) => {
  const today = new Date();
  const parsed = value ? new Date(value + 'T12:00:00') : today;

  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ month: parsed.getMonth(), year: parsed.getFullYear() });
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
  const containerRef = useRef(null);

  const selectedDate = value ? new Date(value + 'T12:00:00') : null;

  useEffect(() => {
    const handleClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        // Verifica se o clique foi no painel (que está no portal)
        const panel = document.getElementById('dp-portal-panel');
        if (panel && panel.contains(e.target)) return;
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    if (open && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const panelHeight = 340; // Altura aproximada do painel
      const spaceBelow = window.innerHeight - rect.bottom;
      const shouldOpenUp = spaceBelow < panelHeight && rect.top > panelHeight;

      setCoords({
        top: shouldOpenUp 
          ? rect.top + window.scrollY - panelHeight - 6 
          : rect.bottom + window.scrollY + 6,
        left: rect.left + window.scrollX,
        width: rect.width,
        openUp: shouldOpenUp
      });
    }
  }, [open]);

  const getDaysInMonth = (month, year) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (month, year) => new Date(year, month, 1).getDay();

  const prevMonth = () => {
    setView(v => {
      if (v.month === 0) return { month: 11, year: v.year - 1 };
      return { month: v.month - 1, year: v.year };
    });
  };

  const nextMonth = () => {
    setView(v => {
      if (v.month === 11) return { month: 0, year: v.year + 1 };
      return { month: v.month + 1, year: v.year };
    });
  };

  const handleSelect = (day) => {
    const month = String(view.month + 1).padStart(2, '0');
    const dayStr = String(day).padStart(2, '0');
    onChange(`${view.year}-${month}-${dayStr}`);
    setOpen(false);
  };

  const isToday = (day) => {
    return day === today.getDate() && view.month === today.getMonth() && view.year === today.getFullYear();
  };

  const isSelected = (day) => {
    if (!selectedDate) return false;
    return day === selectedDate.getDate() && view.month === selectedDate.getMonth() && view.year === selectedDate.getFullYear();
  };

  const formatDisplay = () => {
    if (!selectedDate) return placeholder;
    return selectedDate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const daysCount = getDaysInMonth(view.month, view.year);
  const firstDay = getFirstDayOfMonth(view.month, view.year);
  const cells = Array.from({ length: firstDay }, () => null).concat(
    Array.from({ length: daysCount }, (_, i) => i + 1)
  );
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="dp-wrap dp-site" ref={containerRef}>
      <style>{DP_STYLE}</style>
      <button
        type="button"
        className={`dp-trigger ${open ? 'dp-trigger-open' : ''}`}
        onClick={() => setOpen(o => !o)}
      >
        <CalendarDays size={17} className="dp-trigger-icon" />
        <span className={`dp-trigger-text ${!selectedDate ? 'dp-placeholder' : ''}`}>
          {formatDisplay()}
        </span>
        <ChevronDown
          size={16}
          style={{
            color: open ? '#ffffff' : '#a3a3a3',
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.25s ease, color 0.2s ease',
            flexShrink: 0,
          }}
        />
      </button>

      {open && ReactDOM.createPortal(
        <div 
          id="dp-portal-panel"
          className="dp-panel dp-site" 
          style={{ 
            position: 'absolute', 
            top: `${coords.top}px`, 
            left: `${coords.left}px`,
            width: '280px',
            zIndex: 9999,
            animation: coords.openUp ? 'fadeIn 0.15s ease' : 'fadeInDown 0.15s ease'
          }}
        >
          <div className="dp-header">
            <button type="button" className="dp-nav" onClick={prevMonth}>
              <ChevronLeft size={18} />
            </button>
            <span className="dp-month-label">
              {MONTHS[view.month]} {view.year}
            </span>
            <button type="button" className="dp-nav" onClick={nextMonth}>
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="dp-weekdays">
            {DAYS.map((d, i) => <span key={i} className="dp-weekday">{d}</span>)}
          </div>

          <div className="dp-grid">
            {cells.map((day, i) => (
              <button
                key={i}
                type="button"
                className={`dp-day ${!day ? 'dp-day-empty' : ''} ${isSelected(day) ? 'dp-day-selected' : ''} ${isToday(day) && !isSelected(day) ? 'dp-day-today' : ''}`}
                onClick={() => day && handleSelect(day)}
                disabled={!day}
              >
                {day || ''}
              </button>
            ))}
          </div>

          <div className="dp-footer">
            <button type="button" className="dp-footer-btn" onClick={() => { const t = today; setView({ month: t.getMonth(), year: t.getFullYear() }); handleSelect(t.getDate()); }}>
              Hoje
            </button>
            <button type="button" className="dp-footer-btn dp-footer-clear" onClick={() => { onChange(''); setOpen(false); }}>
              Limpar
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default DatePicker;
