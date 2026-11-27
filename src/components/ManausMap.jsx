import React, { useMemo, useState, useRef, useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, Tooltip, useMap, Circle, GeoJSON } from 'react-leaflet';
import { useNavigate } from 'react-router-dom';
import { MANAUS_NEIGHBORHOODS_TO_ZONES } from '../utils/manausMapping';
import { Shield, UserPlus, MapPin, Search, ChevronDown, Plus, Minus, Hand, Moon, Sun } from 'lucide-react';

import neighborhoodCoordsData from '../utils/neighborhoodCoords.json';
import zonesData from '../utils/zones.json';

const ZONES_COORDS = {
  "Zona Norte": [-3.0288, -59.9936],
  "Zona Sul": [-3.1281, -59.9837],
  "Zona Leste": [-3.0603, -59.8871],
  "Zona Oeste": [-3.0484, -60.0736],
  "Zona Centro-Sul": [-3.0756, -59.9977],
  "Zona Centro-Oeste": [-3.0788, -60.0506]
};

const ZONE_COLORS = {
  "Zona Norte": "#eab308",       // Yellow
  "Zona Sul": "#ef4444",         // Red
  "Zona Leste": "#1e40af",       // Dark Blue (Blue-800)
  "Zona Oeste": "#0ea5e9",       // Light Blue
  "Zona Centro-Sul": "#f97316",  // Orange
  "Zona Centro-Oeste": "#22c55e" // Green
};

// Caixas e controles em volta do mapa no visual do site da igreja (o mapa e as zonas mantêm as cores)
const MAP_UI = {
  surface: '#141414', field: '#0a0a0a',
  line: '#262626', border: '#2e2e2e',
  text: '#ffffff', soft: '#d4d4d4', muted: '#a3a3a3',
};

const formatZoneName = (raw) => {
  if (!raw) return null;
  const map = {
    'ZONA NORTE': 'Zona Norte',
    'ZONA SUL': 'Zona Sul',
    'ZONA LESTE': 'Zona Leste',
    'ZONA OESTE': 'Zona Oeste',
    'ZONA CENTRO-SUL': 'Zona Centro-Sul',
    'ZONA CENTRO-OESTE': 'Zona Centro-Oeste'
  };
  return map[raw.toUpperCase()] || raw;
};

// Componente auxiliar para animar/mover o mapa
const MapController = ({ center, zoom, bounds }) => {
  const map = useMap();
  React.useEffect(() => {
    if (bounds && bounds.length > 0) {
      // Usamos maxZoom 12 para garantir que nunca fique "perto demais" da rua
      map.fitBounds(bounds, { padding: [100, 100], duration: 1.5, maxZoom: 12 });
    } else if (center && zoom) {
      map.flyTo(center, zoom, { duration: 1.5 });
    }
  }, [center, zoom, bounds, map]);
  return null;
};

const GOOGLE_MAPS_API_KEY = 'AIzaSyAuIuAjS-p0SoRcKvVQm50TKEnJ6-QmoY8';

// Visual do mapa (o fundo é sempre o mesmo mapa do Google). A pessoa troca no botão lua/sol do mapa:
//   'escuro'   -> fundo escurecido, no visual do sistema (as zonas e os marcadores continuam coloridos)
//   'colorido' -> fundo claro do Google (modo normal)
// A escolha fica guardada neste navegador.
const MAP_TILES_URL = `https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${GOOGLE_MAPS_API_KEY}&apistyle=s.t%3A2%7Cp.v%3Aoff`;
const MAP_LOOKS = {
  escuro: {
    className: 'manaus-map is-dark',
    background: '#0a0a0a',
    zone: { weight: 1.5, opacity: 0.5, color: '#ffffff', dashArray: '3', fillOpacity: 0.32 },
  },
  colorido: {
    className: 'manaus-map',
    background: '#dddddd',
    zone: { weight: 2, opacity: 0.8, color: '#ffffff', dashArray: '3', fillOpacity: 0.25 },
  },
};
const MAP_THEME_KEY = 'chama-mapa-tema';
const readMapTheme = () => {
  try { return localStorage.getItem(MAP_THEME_KEY) === 'colorido' ? 'colorido' : 'escuro'; } catch { return 'escuro'; }
};

// Botões no canto do mapa: zoom (+/−), mãozinha (arrastar o mapa) e escuro/normal
const MapButton = ({ onClick, title, active = false, children }) => (
  <button type="button" className={`map-ctl-btn${active ? ' is-active' : ''}`} onClick={onClick} title={title} aria-label={title} aria-pressed={active}>
    {children}
  </button>
);

/* ── Componente de Marcador Dinâmico (Busca na API se não tiver no JSON) ── */
const DynamicNeighborhoodMarker = ({ neighborhood, visitorsCount, leaderName }) => {
  const [coords, setCoords] = useState(neighborhoodCoordsData[neighborhood] || null);

  useEffect(() => {
    // Se já temos as coordenadas (do JSON ou busca anterior), não faz nada
    if (coords) return;

    const fetchCoords = async () => {
      try {
        const query = encodeURIComponent(`${neighborhood}, Manaus, Amazonas`);
        const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${query}&key=${GOOGLE_MAPS_API_KEY}`;
        
        const response = await fetch(url);
        const json = await response.json();
        
        if (json.status === 'OK' && json.results.length > 0) {
          const { lat, lng } = json.results[0].geometry.location;
          setCoords([lat, lng]);
          console.log(`API Google: Coordenadas obtidas para ${neighborhood}`);
        } else {
          console.warn(`Nao foi possivel geolocalizar o bairro: ${neighborhood}`);
        }
      } catch (error) {
        console.error(`Erro ao buscar API do Google para ${neighborhood}:`, error);
      }
    };

    fetchCoords();
  }, [neighborhood, coords]);

  if (!coords) return null;

  return (
    <CircleMarker
      center={coords}
      radius={8}
      pathOptions={{
        color: '#fff',
        fillColor: 'var(--primary)',
        fillOpacity: 1,
        weight: 3
      }}
    >
      <Tooltip direction="top" offset={[0, -8]} opacity={1} permanent>
        <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--primary-dark)', textAlign: 'center' }}>
          {neighborhood}
          <div style={{ fontSize: '0.65rem', fontWeight: 500, color: 'var(--text-muted)' }}>
            {visitorsCount} {visitorsCount === 1 ? 'visitante' : 'visitantes'}
          </div>
        </div>
      </Tooltip>
      <Popup>
        <div style={{ padding: '0.25rem' }}>
          <strong style={{ display: 'block', marginBottom: '0.25rem' }}>{neighborhood}</strong>
          <div style={{ fontSize: '0.8rem' }}>
            Coordenador: <strong>{leaderName}</strong>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600 }}>
            {visitorsCount} visitantes nesta área
          </div>
        </div>
      </Popup>
    </CircleMarker>
  );
};

/* ── Janela do marcador (visual escuro do site) ─────────────────────────────
   Conteúdo curto: zona, coordenador(es), total em destaque, até 8 bairros e botão
   para a tela de Visitantes já filtrada. A lista de nomes fica na tela de Visitantes. */
const POPUP_MAX_BAIRROS = 8;
const fmtNum = (n) => Number(n || 0).toLocaleString('pt-BR');

// Bairros ordenados pelos que têm mais visitantes
const topNeighborhoods = (visitorList) => {
  const count = {};
  visitorList.forEach(v => {
    const nb = v.neighborhood?.trim();
    if (nb) count[nb] = (count[nb] || 0) + 1;
  });
  return Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b, 'pt-BR'));
};

const ZonePopupContent = ({ zoneName, color, zoneVisitors, leaders, neighborhoods, onOpenVisitors }) => {
  const shown = neighborhoods.slice(0, POPUP_MAX_BAIRROS);
  const rest = neighborhoods.length - shown.length;
  const single = leaders.length === 1 ? leaders[0] : null;

  return (
    <div>
      <div className="mp-head">
        <span className="mp-dot" style={{ background: color }} />
        <span className="mp-title">{zoneName}</span>
      </div>

      <div className="mp-stat">
        <span className="mp-stat-num">{fmtNum(zoneVisitors)}</span>
        <span className="mp-stat-label">{zoneVisitors === 1 ? 'visitante nesta zona' : 'visitantes nesta zona'}</span>
      </div>

      {single && (
        <div className="mp-section">
          <div className="mp-label">Coordenador</div>
          <div className="mp-leader-name">{single.name}</div>
          <div className="mp-leader-sub">{fmtNum(single.visitorsCount)} visitantes no total</div>
        </div>
      )}

      {shown.length > 0 && (
        <div className="mp-section">
          <div className="mp-label">Bairros atendidos</div>
          <div className="mp-chips">
            {shown.map(nb => <span key={nb} className="mp-chip" title={nb}>{nb}</span>)}
            {rest > 0 && <span className="mp-chip mp-chip-more">+{rest}</span>}
          </div>
        </div>
      )}

      {leaders.length > 1 && (
        <div className="mp-section">
          <div className="mp-label">Coordenadores ({leaders.length})</div>
          <div className="mp-list">
            {leaders.map(l => (
              <div key={l.id} className="mp-row">
                <div className="mp-row-info">
                  <div className="mp-leader-name" title={l.name}>{l.name}</div>
                  <div className="mp-leader-sub">
                    {fmtNum(l.zoneVisitors)} nesta zona{l.visitorsCount !== l.zoneVisitors ? ` · ${fmtNum(l.visitorsCount)} no total` : ''}
                  </div>
                </div>
                <button type="button" className="mp-btn-small" onClick={() => onOpenVisitors(l.id)}>
                  Ver visitantes
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {single && (
        <button type="button" className="ts-btn-primary mp-btn" onClick={() => onOpenVisitors(single.id)}>
          Ver {single.visitorsCount === 1 ? 'o visitante' : `os ${fmtNum(single.visitorsCount)} visitantes`}
        </button>
      )}
      {leaders.length === 0 && (
        <button type="button" className="ts-btn-primary mp-btn" onClick={() => onOpenVisitors(null)}>
          Ver visitantes sem coordenador
        </button>
      )}
    </div>
  );
};

const POPUP_PROPS = { className: 'map-popup', minWidth: 260, maxWidth: 320, autoPanPadding: [12, 12] };

const ManausMap = ({ leadersPerformance = [], allowedZones = null }) => {
  const navigate = useNavigate();
  // Abre a tela de Visitantes filtrada pelo coordenador (ou só os que estão sem coordenador)
  const openVisitors = (leaderId) => navigate(
    leaderId ? `/visitors?coordenador=${encodeURIComponent(leaderId)}` : '/visitors?semCoordenador=1'
  );
  const [selectedZone, setSelectedZone] = useState('Todas');
  const [search, setSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Controles do mapa
  const [map, setMap] = useState(null);
  const [mapTheme, setMapTheme] = useState(readMapTheme);
  const [canDrag, setCanDrag] = useState(true);
  const look = MAP_LOOKS[mapTheme];
  const toggleMapTheme = () => {
    const next = mapTheme === 'escuro' ? 'colorido' : 'escuro';
    setMapTheme(next);
    try { localStorage.setItem(MAP_THEME_KEY, next); } catch { /* sem armazenamento: só não lembra */ }
  };
  const toggleDrag = () => {
    if (!map) return;
    const next = !canDrag;
    if (next) map.dragging.enable(); else map.dragging.disable();
    setCanDrag(next);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [selectedLeaderId, setSelectedLeaderId] = useState(null);

  // Determina quais líderes aparecem no mapa (baseado em pesquisa ou seleção)
  const mapLeaders = useMemo(() => {
    let list = leadersPerformance;
    if (search.trim()) {
      list = list.filter(l => l.name.toLowerCase().includes(search.toLowerCase()));
    }
    if (selectedLeaderId) {
      list = list.filter(l => l.id === selectedLeaderId);
    }
    return list;
  }, [leadersPerformance, search, selectedLeaderId]);

  const zoneData = useMemo(() => {
    const data = {};

    mapLeaders.forEach(leader => {
      // 1. Pegar zonas dos bairros oficiais do líder
      const leaderNbs = leader.neighborhoods ? leader.neighborhoods.split(', ') : [];
      const officialZones = leaderNbs.map(nb => MANAUS_NEIGHBORHOODS_TO_ZONES[nb]).filter(Boolean);

      // 2. Pegar zonas onde o líder REALMENTE tem visitantes
      const visitorZones = (leader.visitorsDetail || [])
        .map(v => MANAUS_NEIGHBORHOODS_TO_ZONES[v.neighborhood])
        .filter(Boolean);

      // União de todas as zonas relevantes para este líder
      const allLeaderZones = [...new Set([...officialZones, ...visitorZones])];

      allLeaderZones.forEach(zone => {
        if (!data[zone]) {
          data[zone] = {
            name: zone,
            coords: ZONES_COORDS[zone] || ZONES_COORDS["Zona Centro-Sul"],
            visitors: 0,
            leaders: []
          };
        }

        // Adiciona o líder à zona com estatísticas específicas daquela zona
        if (!data[zone].leaders.find(l => l.id === leader.id)) {
          const zoneVisitorsCount = (leader.visitorsDetail || [])
            .filter(v => MANAUS_NEIGHBORHOODS_TO_ZONES[v.neighborhood] === zone)
            .length;

          data[zone].leaders.push({
            ...leader,
            zoneVisitors: zoneVisitorsCount
          });
        }
      });

      // 3. Contabilizar visitantes globais da zona (para o total da bolha)
      if (leader.visitorsDetail && leader.visitorsDetail.length > 0) {
        leader.visitorsDetail.forEach(visitor => {
          if (!visitor.neighborhood) return;
          const visitorZone = MANAUS_NEIGHBORHOODS_TO_ZONES[visitor.neighborhood] || null;
          if (visitorZone && data[visitorZone]) {
            data[visitorZone].visitors += 1;
          }
        });
      }
    });

    return data;
  }, [mapLeaders]);

  const filteredLeaders = useMemo(() => {
    let list = leadersPerformance;
    if (selectedZone !== 'Todas') {
      list = list.filter(leader => {
        const nbs = leader.neighborhoods ? leader.neighborhoods.split(', ') : [];
        return nbs.some(nb => MANAUS_NEIGHBORHOODS_TO_ZONES[nb] === selectedZone);
      });
    }
    if (search.trim()) {
      list = list.filter(l => l.name.toLowerCase().includes(search.toLowerCase()));
    }
    return list;
  }, [selectedZone, search, leadersPerformance]);

  const activeBounds = useMemo(() => {
    if (!selectedLeaderId) return null;
    const leader = leadersPerformance.find(l => l.id === selectedLeaderId);
    if (!leader) return null;

    const coords = [];
    
    // 1. Tenta pegar as coordenadas dos visitantes
    if (leader.visitorsDetail) {
      leader.visitorsDetail.forEach(v => {
        const c = neighborhoodCoordsData[v.neighborhood];
        if (c) coords.push(c);
      });
    }

    // 2. Fallback: Se não achar coordenadas de visitantes, usa as coordenadas das zonas onde ele atua
    if (coords.length === 0 && leader.neighborhoods) {
      const zones = new Set();
      leader.neighborhoods.split(', ').forEach(nb => {
        const zone = MANAUS_NEIGHBORHOODS_TO_ZONES[nb.trim()];
        if (zone) zones.add(zone);
      });
      
      zones.forEach(zone => {
        const c = ZONES_COORDS[zone];
        if (c) coords.push(c);
      });
    }

    if (coords.length === 0) return null;
    return coords;
  }, [selectedLeaderId, leadersPerformance]);

  const activeCenter = useMemo(() => {
    if (selectedLeaderId && !activeBounds) {
      const leader = leadersPerformance.find(l => l.id === selectedLeaderId);
      if (leader && leader.neighborhoods) {
        const nbs = leader.neighborhoods.split(', ');
        if (nbs.length > 0) {
          const firstNb = nbs[0].trim();
          const coords = neighborhoodCoordsData[firstNb];
          if (coords) return coords;
        }
      }
    }
    
    if (selectedZone !== 'Todas' && ZONES_COORDS[selectedZone]) {
      return ZONES_COORDS[selectedZone];
    }
    return [-3.050, -59.980];
  }, [selectedZone, selectedLeaderId, leadersPerformance, activeBounds]);

  const activeZoom = useMemo(() => {
    if (selectedLeaderId) return 12; 
    if (selectedZone !== 'Todas') return 12.5;
    return 11;
  }, [selectedZone, selectedLeaderId]);

  return (
    <div className="card flex-card map-card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'row', height: '100%', borderRadius: '16px', background: MAP_UI.surface, border: `1px solid ${MAP_UI.border}`, boxShadow: 'none' }}>
      {/* Sidebar do Mapa */}
      <div style={{ width: '300px', minWidth: '260px', background: MAP_UI.surface, borderRight: `1px solid ${MAP_UI.line}`, display: 'flex', flexDirection: 'column', flexShrink: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.85rem 0.85rem 0.7rem', borderBottom: `1px solid ${MAP_UI.line}` }}>
          <h3 style={{ margin: '0 0 0.65rem 0', fontSize: '1rem', fontWeight: 700, color: MAP_UI.text, letterSpacing: '-0.01em' }}>Zonas & Coordenadores</h3>

          <div style={{ position: 'relative', marginBottom: '0.5rem' }} ref={dropdownRef}>
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '0.55rem 0.8rem', background: MAP_UI.field,
                border: `1px solid ${dropdownOpen ? '#ffffff' : MAP_UI.border}`,
                borderRadius: '12px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, fontFamily: 'inherit',
                color: MAP_UI.text,
                boxShadow: dropdownOpen ? '0 0 0 3px rgba(255,255,255,0.12)' : 'none',
                transition: 'all 0.2s', outline: 'none'
              }}
            >
              <span>{selectedZone === 'Todas' ? 'Todas as Zonas' : selectedZone}</span>
              <ChevronDown size={18} style={{
                color: dropdownOpen ? '#ffffff' : MAP_UI.muted,
                transition: 'transform 0.2s',
                transform: dropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)'
              }} />
            </button>

            {dropdownOpen && (
              <div style={{
                position: 'absolute', top: 'calc(100% + 6px)', left: 0, width: '100%', zIndex: 1000,
                background: MAP_UI.surface, border: `1px solid ${MAP_UI.border}`, borderRadius: '12px',
                boxShadow: '0 12px 32px rgba(0,0,0,0.6)', padding: '0.3rem',
                maxHeight: '240px', overflowY: 'auto', animation: 'fadeIn 0.15s ease-out'
              }}>
                {['Todas', ...(allowedZones ?? Object.keys(ZONES_COORDS))].map(z => (
                  <div key={z}
                    onClick={() => { setSelectedZone(z); setDropdownOpen(false); }}
                    onMouseOver={e => { if (selectedZone !== z) e.currentTarget.style.background = '#1f1f1f'; }}
                    onMouseOut={e => { if (selectedZone !== z) e.currentTarget.style.background = 'transparent'; }}
                    style={{
                      padding: '0.55rem 0.75rem', cursor: 'pointer', borderRadius: '8px', fontSize: '0.85rem',
                      fontWeight: selectedZone === z ? 700 : 500,
                      background: selectedZone === z ? 'rgba(255,255,255,0.10)' : 'transparent',
                      color: selectedZone === z ? '#ffffff' : MAP_UI.soft,
                      transition: 'background 0.15s'
                    }}
                  >
                    {z === 'Todas' ? 'Todas as Zonas' : z}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', color: MAP_UI.muted, pointerEvents: 'none' }} />
            <input
              type="text"
              className="map-search"
              placeholder="Buscar coordenador..."
              style={{
                width: '100%', padding: '0.55rem 0.8rem 0.55rem 2.2rem', borderRadius: '12px',
                border: `1px solid ${MAP_UI.border}`, background: MAP_UI.field, fontSize: '0.85rem', fontFamily: 'inherit',
                color: MAP_UI.text, transition: 'all 0.2s', outline: 'none'
              }}
              onFocus={e => { e.target.style.borderColor = '#ffffff'; e.target.style.boxShadow = '0 0 0 3px rgba(255,255,255,0.12)'; }}
              onBlur={e => { e.target.style.borderColor = MAP_UI.border; e.target.style.boxShadow = 'none'; }}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="map-sidebar-scroll" style={{
          flex: 1,
          overflowY: 'auto',
          padding: '0.5rem',
          backgroundColor: MAP_UI.surface,
          minHeight: 0
        }}>
          {filteredLeaders.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {filteredLeaders.map(l => {
                const isSelected = selectedLeaderId === l.id;
                return (
                  <div
                    key={l.id}
                    className={`map-leader${isSelected ? ' selected' : ''}`}
                    onClick={() => setSelectedLeaderId(isSelected ? null : l.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.15rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, color: MAP_UI.text, minWidth: 0 }}>
                        <Shield size={12} style={{ color: isSelected ? '#ffffff' : MAP_UI.muted, flexShrink: 0 }} />
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.82rem' }}>{l.name}</span>
                      </div>
                      <span style={{ background: 'rgba(255,255,255,0.08)', color: MAP_UI.soft, padding: '0.1rem 0.45rem', borderRadius: '99px', fontSize: '0.68rem', fontWeight: 600, flexShrink: 0, marginLeft: '0.5rem' }}>
                        {l.visitorsCount} vis.
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.7rem', color: MAP_UI.muted }}>
                      <MapPin size={10} style={{ flexShrink: 0 }} />
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {l.neighborhoods || 'Geral'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ textAlign: 'center', color: MAP_UI.muted, fontSize: '0.85rem', marginTop: '2rem' }}>
              Nenhum coordenador encontrado nesta zona.
            </div>
          )}
        </div>
      </div>

      {/* Container do Mapa */}
      <div className={`${look.className}${canDrag ? '' : ' no-drag'}`} style={{ flex: 1, position: 'relative', minHeight: '100%' }}>
        {/* Botões no canto do mapa */}
        <div className="map-ctl">
          <div className="map-ctl-group">
            <MapButton onClick={() => map?.zoomIn()} title="Aproximar (zoom +)"><Plus size={17} /></MapButton>
            <MapButton onClick={() => map?.zoomOut()} title="Afastar (zoom −)"><Minus size={17} /></MapButton>
          </div>
          <MapButton onClick={toggleDrag} active={canDrag} title={canDrag ? 'Arrastar o mapa: ligado (toque para travar)' : 'Arrastar o mapa: travado (toque para liberar)'}>
            <Hand size={17} />
          </MapButton>
          <MapButton onClick={toggleMapTheme} title={mapTheme === 'escuro' ? 'Mudar para o mapa normal' : 'Mudar para o mapa escuro'}>
            {mapTheme === 'escuro' ? <Sun size={17} /> : <Moon size={17} />}
          </MapButton>
        </div>
        <MapContainer
          ref={setMap}
          center={[-3.070, -59.980]}
          zoom={11}
          style={{ width: '100%', height: '100%', background: look.background }}
          zoomControl={false}
          attributionControl={false}
        >
          <MapController center={activeCenter} zoom={activeZoom} bounds={activeBounds} />

          {/* Base do mapa - Google Maps (no tema escuro, o fundo é escurecido pelo CSS lá embaixo) */}
          <TileLayer
            attribution="&copy; Google Maps"
            url={MAP_TILES_URL}
            subdomains={['mt0', 'mt1', 'mt2', 'mt3']}
          />

          {/* 1. VISÃO POR ZONAS (Polígonos do GeoJSON) */}
          <GeoJSON 
            key={`geojson-${selectedZone}-${selectedLeaderId}-${mapTheme}`}
            data={zonesData} 
            style={(feature) => {
              const zoneName = formatZoneName(feature.properties?.ZONAS);
              
              // Filtro por Zona no dropdown
              const matchesZone = selectedZone === 'Todas' || selectedZone === zoneName;
              
              // Checa se o líder selecionado atua nesta zona
              let leaderInZone = false;
              if (selectedLeaderId && zoneData[zoneName]) {
                leaderInZone = !!zoneData[zoneName].leaders.find(l => l.id === selectedLeaderId);
              }

              if (!matchesZone || (selectedLeaderId && !leaderInZone)) {
                return { opacity: 0, fillOpacity: 0, weight: 0 };
              }

              const color = ZONE_COLORS[zoneName] || '#64748b';
              return { ...look.zone, fillColor: color };
            }}
          />

          {/* Marcadores de Contagem Geral das Zonas */}
          {Object.entries(zoneData).map(([zoneName, data]) => {
            const matchesZone = selectedZone === 'Todas' || selectedZone === zoneName;
            if (!matchesZone || data.leaders.length === 0) return null;

            if (selectedLeaderId) {
              const leaderInZone = data.leaders.find(l => l.id === selectedLeaderId);
              if (!leaderInZone) return null;
            }

            const color = ZONE_COLORS[zoneName] || '#64748b';

            return (
              <React.Fragment key={`marker-${zoneName}`}>
                
                {/* Só mostra a bolha de contagem geral se não tiver líder selecionado */}
                {!selectedLeaderId && (
                  <CircleMarker
                    center={data.coords}
                    radius={12}
                    pathOptions={{ 
                      color: '#fff', 
                      fillColor: color, 
                      fillOpacity: 0.9, 
                      weight: 2 
                    }}
                  >
                    <Tooltip className="map-tip" direction="top" offset={[0, -10]} opacity={1} permanent={search.trim() !== ''}>
                      <div className="mt-head"><span className="mt-dot" style={{ background: color }} />{zoneName}</div>
                      <div className="mt-sub">{data.visitors} {data.visitors === 1 ? 'visitante' : 'visitantes'}</div>
                    </Tooltip>
                    <Popup {...POPUP_PROPS}>
                      <ZonePopupContent
                        zoneName={zoneName}
                        color={color}
                        zoneVisitors={data.visitors}
                        leaders={[...data.leaders].sort((a, b) => b.zoneVisitors - a.zoneVisitors)}
                        neighborhoods={topNeighborhoods(
                          data.leaders.flatMap(l => (l.visitorsDetail || []).filter(v => v.neighborhood && MANAUS_NEIGHBORHOODS_TO_ZONES[v.neighborhood] === zoneName))
                        )}
                        onOpenVisitors={openVisitors}
                      />
                    </Popup>
                  </CircleMarker>
                )}
              </React.Fragment>
            );
          })}

          {/* 2. VISÃO CONSOLIDADA POR ZONA (Pino único por zona para o Coordenador) */}
          {selectedLeaderId && (() => {
            const leader = leadersPerformance.find(l => l.id === selectedLeaderId);
            if (!leader || !leader.visitorsDetail) return null;
            
            // Agrupar TUDO por ZONA
            const dataByZone = {};
            
            leader.visitorsDetail.forEach(vis => {
              const nb = vis.neighborhood?.trim();
              if (!nb) return;
              
              const zone = MANAUS_NEIGHBORHOODS_TO_ZONES[nb] || "Zona Centro-Sul";
              
              // RESPEITA O FILTRO DE ZONA DO DROPDOWN
              if (selectedZone !== 'Todas' && zone !== selectedZone) return;

              if (!dataByZone[zone]) {
                dataByZone[zone] = {
                  neighborhoods: new Set(),
                  visitors: [],
                  coords: ZONES_COORDS[zone] || [-3.100, -60.000]
                };
              }
              
              dataByZone[zone].neighborhoods.add(nb);
              dataByZone[zone].visitors.push(vis);
            });

            return Object.entries(dataByZone).map(([zoneName, zoneData]) => {
              const color = ZONE_COLORS[zoneName] || 'var(--primary)';

              return (
                <CircleMarker
                  key={`${leader.id}-${zoneName}`}
                  center={zoneData.coords}
                  radius={12}
                  pathOptions={{
                    color: '#fff',
                    fillColor: color,
                    fillOpacity: 1,
                    weight: 3
                  }}
                >
                  <Tooltip className="map-tip" direction="top" offset={[0, -12]} opacity={1} permanent>
                    <div className="mt-head"><span className="mt-dot" style={{ background: color }} />{zoneName}</div>
                  </Tooltip>
                  <Popup {...POPUP_PROPS}>
                    <ZonePopupContent
                      zoneName={zoneName}
                      color={color}
                      zoneVisitors={zoneData.visitors.length}
                      leaders={[{ ...leader, zoneVisitors: zoneData.visitors.length }]}
                      neighborhoods={topNeighborhoods(zoneData.visitors)}
                      onOpenVisitors={openVisitors}
                    />
                  </Popup>
                </CircleMarker>
              );
            });
          })()}
        </MapContainer>
      </div>
      
      {/* Mobile Override CSS to handle flex-direction correctly on small screens */}
      <style>{`
        .map-sidebar-scroll {
          flex: 1;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
        }
        .map-sidebar-scroll::-webkit-scrollbar {
          width: 4px;
        }
        .map-sidebar-scroll { scrollbar-width: thin; scrollbar-color: #2e2e2e transparent; }
        .map-sidebar-scroll::-webkit-scrollbar-thumb {
          background: #2e2e2e;
          border-radius: 4px;
        }
        .map-search::placeholder { color: #6b6b6b; }
        .map-leader {
          background: #1c1c1c; padding: 0.45rem 0.65rem; border-radius: 12px;
          border: 1px solid #262626; cursor: pointer; transition: border-color 0.15s, background-color 0.15s;
        }
        .map-leader:hover { border-color: #404040; }
        .map-leader.selected { background: #262626; border-color: #ffffff; }

        /* Caixinha que aparece ao passar o mouse no marcador (visual do sistema) */
        .leaflet-container .leaflet-tooltip.map-tip {
          background: #141414; color: #ffffff; border: 1px solid #2e2e2e; border-radius: 10px;
          box-shadow: 0 8px 24px rgba(0,0,0,0.55); padding: 6px 10px;
          font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif; text-align: center; white-space: nowrap;
        }
        .leaflet-container .leaflet-tooltip.map-tip.leaflet-tooltip-top::before { border-top-color: #2e2e2e; }
        .leaflet-container .leaflet-tooltip.map-tip.leaflet-tooltip-bottom::before { border-bottom-color: #2e2e2e; }
        .map-tip .mt-head { display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 12.5px; font-weight: 700; letter-spacing: -0.01em; }
        .map-tip .mt-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
        .map-tip .mt-sub { font-size: 11.5px; color: #a3a3a3; margin-top: 1px; font-weight: 500; }

        /* Botões no canto do mapa (zoom, mãozinha, escuro/normal) */
        .map-ctl {
          position: absolute; top: 12px; right: 12px; z-index: 680;
          display: flex; flex-direction: column; gap: 8px;
        }
        .map-ctl-group { display: flex; flex-direction: column; }
        .map-ctl-btn {
          width: 38px; height: 38px; display: grid; place-items: center; padding: 0;
          background: #141414; color: #ffffff; border: 1px solid #2e2e2e; border-radius: 10px;
          box-shadow: 0 6px 18px rgba(0,0,0,0.45); cursor: pointer; transition: background-color 0.15s, border-color 0.15s;
        }
        .map-ctl-btn:hover { background: #262626; }
        .map-ctl-btn:focus-visible { outline: 2px solid #ffffff; outline-offset: 2px; }
        .map-ctl-btn.is-active { background: #ffffff; color: #000000; border-color: #ffffff; }
        .map-ctl-group .map-ctl-btn:first-child { border-radius: 10px 10px 0 0; border-bottom-color: #262626; }
        .map-ctl-group .map-ctl-btn:last-child { border-radius: 0 0 10px 10px; border-top: none; }
        .manaus-map .leaflet-grab { cursor: grab; }
        .manaus-map .leaflet-dragging .leaflet-grab { cursor: grabbing; }
        .manaus-map.no-drag .leaflet-container { cursor: default; }

        /* Mapa escuro: escurece só o fundo do Google (ruas, rios, nomes).
           As zonas e os marcadores ficam em outra camada e mantêm as cores. */
        .manaus-map.is-dark .leaflet-tile-pane {
          filter: invert(1) hue-rotate(180deg) saturate(0.35) brightness(0.8) contrast(1.05);
        }

        /* Janela do marcador no visual do site */
        .leaflet-container .map-popup .leaflet-popup-content-wrapper {
          background: #141414; color: #ffffff; border: 1px solid #2e2e2e; border-radius: 16px;
          box-shadow: 0 16px 40px rgba(0,0,0,0.6); padding: 0;
        }
        .leaflet-container .map-popup .leaflet-popup-content {
          margin: 0; padding: 16px 16px 14px; min-height: 0;
          font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif; font-size: 13px; line-height: 1.4;
        }
        .leaflet-container .map-popup .leaflet-popup-tip {
          background: #141414; border-right: 1px solid #2e2e2e; border-bottom: 1px solid #2e2e2e; box-shadow: none;
        }
        .leaflet-container .map-popup a.leaflet-popup-close-button {
          top: 10px; right: 10px; width: 28px; height: 28px; border-radius: 8px;
          font: 400 20px/27px system-ui, sans-serif; color: #d4d4d4; transition: background-color 0.15s, color 0.15s;
        }
        .leaflet-container .map-popup a.leaflet-popup-close-button:hover { background: #262626; color: #ffffff; }
        .map-popup .mp-head { display: flex; align-items: center; gap: 8px; padding-right: 30px; min-height: 28px; }
        .map-popup .mp-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; box-shadow: 0 0 0 3px rgba(255,255,255,0.10); }
        .map-popup .mp-title { font-size: 15px; font-weight: 700; color: #ffffff; letter-spacing: -0.01em; }
        .map-popup .mp-stat { display: flex; align-items: baseline; gap: 6px; margin-top: 8px; }
        .map-popup .mp-stat-num { font-size: 26px; font-weight: 700; color: #ffffff; letter-spacing: -0.02em; line-height: 1.1; }
        .map-popup .mp-stat-label { font-size: 12px; color: #a3a3a3; }
        .map-popup .mp-section { margin-top: 14px; }
        .map-popup .mp-label { font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #a3a3a3; margin-bottom: 6px; }
        .map-popup .mp-leader-name { font-size: 13.5px; font-weight: 600; color: #ffffff; }
        .map-popup .mp-leader-sub { font-size: 11.5px; color: #a3a3a3; margin-top: 1px; }
        .map-popup .mp-chips { display: flex; flex-wrap: wrap; gap: 5px; }
        .map-popup .mp-chip {
          background: #1c1c1c; border: 1px solid #2e2e2e; color: #d4d4d4; border-radius: 999px;
          padding: 2px 9px; font-size: 11.5px; font-weight: 500; white-space: nowrap;
          max-width: 100%; overflow: hidden; text-overflow: ellipsis;
        }
        .map-popup .mp-chip-more { color: #a3a3a3; font-weight: 700; }
        .map-popup .mp-list {
          display: flex; flex-direction: column; gap: 6px; max-height: 172px; overflow-y: auto;
          scrollbar-width: thin; scrollbar-color: #2e2e2e transparent; padding-right: 2px;
        }
        .map-popup .mp-row { display: flex; align-items: center; gap: 8px; background: #1c1c1c; border: 1px solid #262626; border-radius: 12px; padding: 7px 8px 7px 10px; }
        .map-popup .mp-row-info { flex: 1; min-width: 0; }
        .map-popup .mp-row-info .mp-leader-name { font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .map-popup .mp-row-info .mp-leader-sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .map-popup .mp-btn-small {
          flex-shrink: 0; border: 1px solid #2e2e2e; background: #262626; color: #ffffff; border-radius: 10px;
          padding: 5px 9px; font-family: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer; transition: background-color 0.15s;
        }
        .map-popup .mp-btn-small:hover { background: #333333; }
        .map-popup .mp-btn { width: 100%; margin-top: 16px; padding: 10px 12px; font-size: 13px; }
        @media (max-width: 900px) {
          .card.flex-card {
            flex-direction: column !important;
            height: auto !important;
          }
          .card.flex-card > div:first-child {
            width: 100% !important;
            min-width: unset !important;
            border-right: none !important;
            border-bottom: 1px solid #262626;
            max-height: 300px;
          }
          .leaflet-container {
            min-height: 380px !important;
          }
        }
      `}</style>
    </div>
  );
};

export default ManausMap;
