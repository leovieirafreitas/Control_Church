import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import logoImg from '../assets/chama-logo-branco.png';

// Identidade visual do site da igreja: fundo preto, cartão escuro, letra DM Sans, destaque branco
const pageStyles = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700;9..40,800&display=swap');
.vc-page {
  font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
  color: #fff;
  color-scheme: dark;
  background: #0a0a0a;
  min-height: 100dvh;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2.5rem 1rem;
  box-sizing: border-box;
  overflow-x: hidden;
}
.vc-card {
  width: 100%;
  max-width: 440px;
  background: #141414;
  border: 1px solid #2e2e2e;
  border-radius: 16px;
  padding: 2.25rem 2rem;
  text-align: center;
  box-sizing: border-box;
  animation: vcFadeIn 0.4s ease-out;
}
@keyframes vcFadeIn {
  from { opacity: 0; transform: translateY(14px); }
  to   { opacity: 1; transform: translateY(0); }
}
.vc-logo { display: flex; justify-content: center; margin-bottom: 1.75rem; }
.vc-logo img { height: 48px; width: auto; object-fit: contain; }
.vc-icon {
  width: 60px; height: 60px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  margin: 0 auto 1.25rem;
}
.vc-icon.ok { background: rgba(34,197,94,0.12); color: #4ade80; }
.vc-icon.bad { background: rgba(239,68,68,0.12); color: #f87171; }
.vc-title {
  font-size: 1.6rem; font-weight: 700; line-height: 1.2;
  letter-spacing: -0.01em; color: #fff; margin: 0 0 0.75rem;
}
.vc-text { color: #a3a3a3; font-size: 0.98rem; line-height: 1.6; margin: 0; }
.vc-question { color: #d4d4d4; font-size: 1.02rem; font-weight: 500; line-height: 1.5; margin: 1rem 0 0; }
.vc-question strong { color: #fff; font-weight: 700; }
.vc-actions { display: flex; flex-direction: column; gap: 0.75rem; margin-top: 1.75rem; }
.vc-btn {
  width: 100%; height: 50px; border-radius: 12px;
  font-family: inherit; font-size: 1rem; font-weight: 700; letter-spacing: 0.02em;
  cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.5rem;
  transition: background-color 0.2s, border-color 0.2s, transform 0.2s;
}
.vc-btn:active:not(:disabled) { transform: scale(0.98); }
.vc-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.vc-btn-primary { background: #fff; color: #000; border: none; }
.vc-btn-primary:hover:not(:disabled) { background: #e5e5e5; }
.vc-btn-secondary { background: transparent; color: #fff; border: 1.5px solid #2e2e2e; }
.vc-btn-secondary:hover:not(:disabled) { border-color: #fff; background: #1c1c1c; }
.vc-btn:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.vc-sign {
  margin: 1.75rem 0 0; padding-top: 1.25rem; border-top: 1px solid #262626;
  color: #737373; font-size: 0.78rem; font-weight: 600;
  letter-spacing: 0.08em; text-transform: uppercase;
}
.vc-spinner { color: #fff; animation: vcSpin 0.9s linear infinite; }
.vc-btn-primary .vc-spinner { color: #000; }
@keyframes vcSpin { to { transform: rotate(360deg); } }
@media (max-width: 500px) {
  .vc-page { padding: 1.5rem 0.75rem; }
  .vc-card { padding: 1.75rem 1.25rem; }
  .vc-title { font-size: 1.45rem; }
}
`;

const VisitorConfirmation = () => {
  const { visitorId } = useParams();
  const [visitor, setVisitor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchVisitor = async () => {
      try {
        // Só o mínimo: primeiro nome, nome do coordenador e se já respondeu
        const { data, error } = await supabase.rpc('pub_visitor_confirmation', { p_id: visitorId });

        if (error) throw error;
        if (!data?.ok) throw new Error(data?.error || 'nao_encontrado');
        setVisitor({
          name: data.first_name,
          coordinatorName: data.coordinator_name,
          followup_status: data.followup_status,
        });

        // Se já foi respondido, pula para tela de sucesso
        if (data.followup_status && data.followup_status !== 'pending') {
          setSubmitted(true);
        }
      } catch {
        setError('Link inválido ou expirado.');
      } finally {
        setLoading(false);
      }
    };
    fetchVisitor();
  }, [visitorId]);

  const handleResponse = async (response) => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('pub_visitor_confirm', {
        p_id: visitorId,
        p_answer: response === 'yes' ? 'yes' : 'no',
      });

      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || 'erro');
      setSubmitted(true);
    } catch {
      setError('Erro ao enviar resposta. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const logo = (
    <div className="vc-logo">
      <img src={logoImg} alt="Chama Church" />
    </div>
  );

  let content;
  if (loading && !visitor && !submitted) {
    content = <Loader2 className="vc-spinner" size={40} aria-label="Carregando" />;
  } else if (error) {
    content = (
      <div className="vc-card">
        {logo}
        <div className="vc-icon bad"><XCircle size={30} /></div>
        <h2 className="vc-title">Ops!</h2>
        <p className="vc-text">{error}</p>
      </div>
    );
  } else if (submitted) {
    content = (
      <div className="vc-card">
        {logo}
        <div className="vc-icon ok"><CheckCircle2 size={30} /></div>
        <h2 className="vc-title">Obrigado!</h2>
        <p className="vc-text">Sua resposta foi registrada com sucesso. Isso nos ajuda a cuidar melhor de você!</p>
        <p className="vc-sign">Equipe Chama Church agradece</p>
      </div>
    );
  } else {
    content = (
      <div className="vc-card">
        {logo}
        <h1 className="vc-title">Olá, {visitor.name}!</h1>
        <p className="vc-text">Vimos que você nos visitou recentemente e ficamos muito felizes!</p>
        <p className="vc-question">Alguém da nossa <strong>Equipe</strong> já entrou em contato com você?</p>

        <div className="vc-actions">
          <button type="button" className="vc-btn vc-btn-primary" onClick={() => handleResponse('yes')} disabled={loading}>
            {loading ? <Loader2 size={20} className="vc-spinner" /> : 'SIM'}
          </button>
          <button type="button" className="vc-btn vc-btn-secondary" onClick={() => handleResponse('no')} disabled={loading}>
            NÃO
          </button>
        </div>

        <p className="vc-sign">Equipe Chama Church agradece</p>
      </div>
    );
  }

  return (
    <div className="vc-page">
      <style>{pageStyles}</style>
      {content}
    </div>
  );
};

export default VisitorConfirmation;
