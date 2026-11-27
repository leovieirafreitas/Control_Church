import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { Search, MapPin, X, Check } from 'lucide-react';

const Autocomplete = ({ label, value, onChange, options, placeholder, icon: Icon, required = false }) => {
  const [open, setOpen] = useState(false);
  const [inputValue, setInputValue] = useState(value || '');
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
  const ref = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setInputValue(value || '');
  }, [value]);

  useEffect(() => {
    const h = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        const panel = document.getElementById('autocomplete-portal-panel');
        if (panel && panel.contains(e.target)) return;
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const filteredOptions = React.useMemo(() => {
    if (!inputValue) return options.slice(0, 50); // Show first 50 if empty
    const normalizedSearch = inputValue.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return options.filter(opt => {
      const normalizedOpt = opt.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return normalizedOpt.includes(normalizedSearch);
    }).slice(0, 50);
  }, [inputValue, options]);

  useEffect(() => {
    if (open && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const panelHeight = Math.min(filteredOptions.length * 42 + 20, 240);
      const spaceBelow = window.innerHeight - rect.bottom;
      const shouldOpenUp = spaceBelow < panelHeight && rect.top > panelHeight;

      setCoords({
        top: shouldOpenUp 
          ? rect.top + window.scrollY - panelHeight - 6 
          : rect.bottom + window.scrollY + 6,
        left: rect.left + window.scrollX,
        width: rect.width,
        openUp: shouldOpenUp,
        panelHeight
      });
    }
  }, [open, filteredOptions]);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setInputValue(val);
    onChange(val);
    setOpen(true);
  };

  const handleSelect = (opt) => {
    setInputValue(opt);
    onChange(opt);
    setOpen(false);
  };

  return (
    <div className="form-group" ref={ref} style={{ position: 'relative', marginBottom: '1rem' }}>
      <style>{`.ac-input::placeholder { color: #6b6b6b; } .ac-clear:hover { background: #262626 !important; color: #ffffff !important; }`}</style>
      {label && <label className="form-label">{label} {required && <span style={{ color: '#f87171' }}>*</span>}</label>}
      <div style={{ position: 'relative' }}>
        <div style={{
          position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)',
          color: open ? '#ffffff' : '#a3a3a3', display: 'flex', alignItems: 'center', transition: 'color 0.2s', pointerEvents: 'none'
        }}>
          {Icon ? <Icon size={18} /> : <MapPin size={18} />}
        </div>
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={handleInputChange}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          autoComplete="off"
          className="ac-input"
          style={{
            width: '100%', padding: '0.85rem 2.5rem 0.85rem 2.75rem', borderRadius: '12px',
            border: `1px solid ${open ? '#ffffff' : '#2e2e2e'}`,
            fontSize: '0.9rem', outline: 'none', transition: 'border-color 0.2s, box-shadow 0.2s', fontWeight: '500',
            boxShadow: open ? '0 0 0 3px rgba(255,255,255,0.12)' : 'none',
            background: '#0a0a0a', color: '#ffffff', fontFamily: 'inherit'
          }}
        />
        {inputValue && (
          <button
            type="button"
            onClick={() => { setInputValue(''); onChange(''); inputRef.current?.focus(); }}
            className="ac-clear"
            style={{
              position: 'absolute', right: '1rem', top: '50%', transform: 'translateY(-50%)',
              background: 'none', border: 'none', cursor: 'pointer', padding: '4px',
              color: '#a3a3a3', display: 'flex', alignItems: 'center', borderRadius: '6px'
            }}
            title="Limpar"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && filteredOptions.length > 0 && ReactDOM.createPortal(
        <div 
          id="autocomplete-portal-panel"
          className="custom-scrollbar"
          style={{
            position: 'absolute', 
            top: `${coords.top}px`, 
            left: `${coords.left}px`,
            width: `${coords.width}px`,
            background: '#141414', color: '#ffffff', colorScheme: 'dark',
            fontFamily: "'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
            border: '1px solid #2e2e2e', borderRadius: '12px',
            boxShadow: '0 16px 40px rgba(0,0,0,0.6)', zIndex: 10000, 
            maxHeight: '240px', overflowY: 'auto',
            animation: coords.openUp ? 'fadeIn 0.15s ease' : 'fadeInDown 0.15s ease',
            padding: '4px'
          }}
        >
          {filteredOptions.map((opt, i) => {
            const isSelected = opt === value;
            return (
              <button
                key={i}
                type="button"
                onClick={() => handleSelect(opt)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem',
                  padding: '0.65rem 1rem', border: 'none', cursor: 'pointer', textAlign: 'left',
                  background: isSelected ? 'rgba(255,255,255,0.10)' : 'transparent',
                  borderRadius: '8px', transition: 'background 0.15s',
                  marginBottom: '2px', fontFamily: 'inherit'
                }}
                onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#1f1f1f'; }}
                onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
              >
                <div style={{ flex: 1, fontSize: '0.85rem', fontWeight: isSelected ? 700 : 500, color: isSelected ? '#ffffff' : '#d4d4d4' }}>
                  {opt}
                </div>
                {isSelected && <Check size={14} color="#ffffff" />}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
};

export default Autocomplete;
