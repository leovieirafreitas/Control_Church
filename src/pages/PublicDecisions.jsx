import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Heart, Loader2, Sparkles, UserCheck, Shield, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/ChurchContext';
import { useAuth } from '../context/AuthContext';
import logoImg from '../assets/chama-logo-branco.png';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Identidade visual do site da igreja: fundo preto, cartões escuros, letra DM Sans, destaque branco
const pageStyles = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700;9..40,800&display=swap');
.pd-page {
  font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
  color: #fff;
  color-scheme: dark;
  background: #0a0a0a;
  min-height: 100dvh;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 2.5rem 1rem;
  box-sizing: border-box;
  overflow-x: hidden;
}
.pd-page.center { justify-content: center; }
.pd-card {
  width: 100%;
  max-width: 440px;
  background: #141414;
  border: 1px solid #2e2e2e;
  border-radius: 16px;
  padding: 2.25rem 2rem;
  text-align: center;
  box-sizing: border-box;
  animation: pdFadeIn 0.4s ease-out;
}
@keyframes pdFadeIn {
  from { opacity: 0; transform: translateY(14px); }
  to   { opacity: 1; transform: translateY(0); }
}
.pd-logo { display: flex; justify-content: center; margin-bottom: 1.75rem; }
.pd-logo img { height: 48px; width: auto; object-fit: contain; }
.pd-icon {
  width: 52px; height: 52px; border-radius: 14px;
  background: #262626; color: #fff;
  display: flex; align-items: center; justify-content: center;
  margin: 0 auto 1.1rem;
}
.pd-title {
  font-size: 1.5rem; font-weight: 700; line-height: 1.2;
  letter-spacing: -0.01em; color: #fff; margin: 0 0 0.6rem;
}
.pd-text { color: #a3a3a3; font-size: 0.95rem; line-height: 1.6; margin: 0; }
.pd-text strong { color: #d4d4d4; font-weight: 600; }
.pd-btn {
  width: 100%; height: 50px; margin-top: 1.5rem;
  border-radius: 12px; border: none;
  background: #fff; color: #000;
  font-family: inherit; font-size: 1rem; font-weight: 700;
  cursor: pointer; transition: background-color 0.2s, transform 0.2s;
}
.pd-btn:hover { background: #e5e5e5; }
.pd-btn:active { transform: scale(0.98); }
.pd-btn:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }

.pd-loading { display: flex; flex-direction: column; align-items: center; gap: 1rem; color: #a3a3a3; font-weight: 500; }
.pd-spin { animation: pdSpin 0.9s linear infinite; }
@keyframes pdSpin { to { transform: rotate(360deg); } }

.pd-wrap { width: 100%; max-width: 600px; margin: 0 auto; }
.pd-header { text-align: center; margin-bottom: 2rem; }
.pd-header .pd-logo { margin-bottom: 1.5rem; }
.pd-header .pd-title { font-size: 1.85rem; }
.pd-chip {
  display: inline-flex; align-items: center; gap: 0.5rem;
  margin-top: 1rem; padding: 0.4rem 0.9rem;
  border-radius: 999px; border: 1px solid #2e2e2e; background: #1c1c1c;
  color: #d4d4d4; font-size: 0.8rem; font-weight: 600;
}

.pd-search { position: relative; margin-bottom: 1.25rem; }
.pd-search-icon {
  position: absolute; left: 1rem; top: 50%; transform: translateY(-50%);
  color: #a3a3a3; pointer-events: none; display: flex;
}
.pd-input {
  width: 100%; height: 50px; box-sizing: border-box;
  padding: 0 1rem 0 2.85rem;
  border-radius: 12px; border: 1.5px solid #2e2e2e;
  background: #0a0a0a; color: #fff;
  font-family: inherit; font-size: 16px;
  outline: none; transition: border-color 0.2s, box-shadow 0.2s;
}
.pd-input::placeholder { color: #6b6b6b; }
.pd-input:focus { border-color: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }

.pd-list { display: flex; flex-direction: column; gap: 0.75rem; }
.pd-empty {
  text-align: center; padding: 2.75rem 1.5rem;
  background: #141414; border: 1px solid #2e2e2e; border-radius: 16px;
}
.pd-empty .pd-icon { color: #a3a3a3; }
.pd-empty h3 { font-size: 1.15rem; font-weight: 700; color: #fff; margin: 0 0 0.4rem; }

.pd-row {
  display: flex; align-items: center; justify-content: space-between; gap: 1rem;
  background: #141414; border: 1px solid #2e2e2e; border-radius: 16px;
  padding: 1rem 1rem 1rem 1.25rem;
  transition: border-color 0.25s, background-color 0.25s;
}
.pd-row.accepted { border-color: #6a6a6a; background: #1c1c1c; }
.pd-name {
  margin: 0; font-size: 1.05rem; font-weight: 700; color: #fff;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.pd-time { display: block; margin-top: 0.25rem; font-size: 0.8rem; font-weight: 500; color: #a3a3a3; }

.pd-toggle {
  flex-shrink: 0; height: 46px; min-width: 60px; padding: 0 1rem;
  border-radius: 12px; border: 1.5px solid #2e2e2e;
  background: #0a0a0a; color: #a3a3a3;
  font-family: inherit; font-size: 0.88rem; font-weight: 700;
  display: flex; align-items: center; justify-content: center; gap: 0.4rem;
  cursor: pointer; transition: background-color 0.2s, border-color 0.2s, color 0.2s;
}
.pd-toggle:hover:not(:disabled) { border-color: #fff; color: #fff; }
.pd-toggle.on { background: #fff; border-color: #fff; color: #000; min-width: 130px; }
.pd-toggle.on:hover:not(:disabled) { background: #e5e5e5; border-color: #e5e5e5; color: #000; }
.pd-toggle:disabled { cursor: not-allowed; opacity: 0.7; }
.pd-toggle:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }

@media (max-width: 500px) {
  .pd-page { padding: 1.5rem 0.75rem; }
  .pd-card { padding: 1.75rem 1.25rem; }
  .pd-header .pd-title { font-size: 1.55rem; }
  .pd-row { padding: 0.85rem 0.85rem 0.85rem 1rem; }
  .pd-toggle.on { min-width: 112px; padding: 0 0.75rem; }
}
`;

const PublicDecisions = () => {
  const [searchParams] = useSearchParams();
  const rawUrlChurchId = searchParams.get('church') || '';
  const { churches } = useChurch();
  // Esta tela mostra nomes de visitantes: só a equipe logada usa
  const { user } = useAuth();
  const navigate = useNavigate();

  const [churchId, setChurchId] = useState(rawUrlChurchId);
  const [visitors, setVisitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(null);
  const [searchName, setSearchName] = useState('');

  // Resolver ID da igreja pelo slug na URL
  useEffect(() => {
    if (rawUrlChurchId && rawUrlChurchId.length < 30 && churches && churches.length > 0) {
      const slugStr = rawUrlChurchId.toLowerCase().replace(/-/g, ' ');
      const matched = churches.find(c => c.name.toLowerCase().includes(slugStr));
      if (matched && churchId !== matched.id) {
        setChurchId(matched.id);
      }
    } else if (rawUrlChurchId && rawUrlChurchId.length >= 30 && churchId !== rawUrlChurchId) {
      setChurchId(rawUrlChurchId);
    }
  }, [rawUrlChurchId, churches]);

  // Buscar visitantes do dia (só com login)
  useEffect(() => {
    if (!user) {
      setVisitors([]);
      setLoading(false);
      return;
    }
    fetchTodayVisitors();
    // Refresh a cada 30 segundos
    const inv = setInterval(fetchTodayVisitors, 30000);
    return () => clearInterval(inv);
  }, [churchId, user?.id]);

  const fetchTodayVisitors = async () => {
    // Enquanto o nome da unidade na URL ainda não virou o ID, não busca
    if (churchId && !UUID_RE.test(churchId)) {
      setLoading(false);
      return;
    }
    try {
      // Visitantes cadastrados hoje (horário de Manaus): só id, nome, decisão e hora
      const { data, error } = await supabase.rpc('pub_decisions_today', {
        p_church: churchId || null,
      });
      if (error) throw error;
      setVisitors(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Erro ao buscar visitantes:', e);
    } finally {
      setLoading(false);
    }
  };

  const toggleDecision = async (visitorId, currentStatus) => {
    setUpdating(visitorId);
    try {
      const newStatus = !currentStatus;
      const { data, error } = await supabase.rpc('pub_decision_set', {
        p_id: visitorId,
        p_value: newStatus,
      });

      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || 'erro');

      // Update local state
      setVisitors(prev => prev.map(v =>
        v.id === visitorId ? { ...v, accepted_jesus: newStatus } : v
      ));
    } catch (e) {
      console.error('Erro ao atualizar decisão:', e);
      alert('Erro ao salvar informação.');
    } finally {
      setUpdating(null);
    }
  };

  if (!user) {
    return (
      <div className="pd-page center">
        <style>{pageStyles}</style>
        <div className="pd-card">
          <div className="pd-logo">
            <img src={logoImg} alt="Chama Church" />
          </div>
          <div className="pd-icon"><Shield size={24} /></div>
          <h2 className="pd-title">Página da equipe</h2>
          <p className="pd-text">
            Para confirmar as decisões de hoje, entre no sistema e depois clique em <strong>"Confirmar Decisões"</strong> na tela de Visitantes.
          </p>
          <button type="button" className="pd-btn" onClick={() => navigate('/login')}>
            Entrar no sistema
          </button>
        </div>
      </div>
    );
  }

  if (loading && visitors.length === 0) {
    return (
      <div className="pd-page center">
        <style>{pageStyles}</style>
        <div className="pd-loading">
          <Loader2 className="pd-spin" size={40} color="#fff" />
          <p style={{ margin: 0 }}>Buscando registros de hoje...</p>
        </div>
      </div>
    );
  }

  const activeChurchData = churches?.find(c => c.id === churchId);
  const filteredVisitors = visitors.filter(v => v.name.toLowerCase().includes(searchName.toLowerCase()));

  return (
    <div className="pd-page">
      <style>{pageStyles}</style>
      <div className="pd-wrap">

        {/* Cabeçalho */}
        <header className="pd-header">
          <div className="pd-logo">
            <img src={logoImg} alt="Chama Church" />
          </div>
          <h1 className="pd-title">Decisões de Hoje</h1>
          <p className="pd-text">
            Confirme os visitantes que aceitaram a Jesus nos cultos de hoje.
          </p>
          {activeChurchData && (
            <div className="pd-chip">{activeChurchData.name}</div>
          )}
        </header>

        {/* Busca */}
        <div className="pd-search">
          <span className="pd-search-icon"><Search size={18} /></span>
          <input
            type="text"
            className="pd-input"
            placeholder="Buscar visitante pelo nome..."
            value={searchName}
            onChange={(e) => setSearchName(e.target.value)}
          />
        </div>

        {/* Lista de visitantes */}
        <div className="pd-list">
          {filteredVisitors.length === 0 ? (
            <div className="pd-empty">
              <div className="pd-icon"><UserCheck size={24} /></div>
              <h3>Nenhum visitante encontrado</h3>
              <p className="pd-text">{visitors.length === 0 ? 'Os registros de hoje aparecerão aqui automaticamente.' : 'Tente buscar com outro nome.'}</p>
            </div>
          ) : (
            filteredVisitors.map(v => (
              <div key={v.id} className={`pd-row${v.accepted_jesus ? ' accepted' : ''}`}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h4 className="pd-name">{v.name}</h4>
                  <span className="pd-time">
                    {new Date(v.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => toggleDecision(v.id, v.accepted_jesus)}
                  disabled={updating === v.id}
                  className={`pd-toggle${v.accepted_jesus ? ' on' : ''}`}
                  aria-pressed={!!v.accepted_jesus}
                  aria-label={v.accepted_jesus ? `${v.name} aceitou a Jesus (toque para desfazer)` : `Marcar que ${v.name} aceitou a Jesus`}
                >
                  {updating === v.id ? (
                    <Loader2 size={20} className="pd-spin" />
                  ) : v.accepted_jesus ? (
                    <>
                      <Sparkles size={16} /> Aceitou!
                    </>
                  ) : (
                    <Heart size={22} />
                  )}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default PublicDecisions;
