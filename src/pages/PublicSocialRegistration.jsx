import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Heart, Loader2, CheckCircle2, AlertCircle, AlertTriangle } from 'lucide-react';
import logoImg from '../assets/chama-logo-branco.png';

const maskCPF = (value) => {
  return value
    .replace(/\D/g, '')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})/, '$1-$2')
    .replace(/(-\d{2})\d+?$/, '$1');
};

const maskPhone = (value) => {
  return value
    .replace(/\D/g, '')
    .replace(/(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2')
    .replace(/(-\d{4})\d+?$/, '$1');
};

// Frases para quando o banco recusa algum campo (pub_social_register -> error 'dados')
const FIELD_ERRORS = {
  full_name: 'Confira o nome completo (use só letras, sem números ou links).',
  document_id: 'CPF inválido. Confira os números do CPF.',
  rg: 'Confira o RG (até 30 caracteres).',
  phone: 'Confira o telefone (WhatsApp) com DDD.',
  age: 'Confira a idade (mínimo 18 anos).',
  family_size: 'Confira a quantidade de pessoas na família (de 1 a 50).',
};

// Identidade visual do site da igreja: fundo preto, cartões escuros, letra DM Sans, destaque branco
const pageStyles = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700;9..40,800&display=swap');
.sr-page {
  font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
  color: #fff;
  color-scheme: dark;
  background: #0a0a0a;
  min-height: 100dvh;
  width: 100%;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow-x: hidden;
}
.sr-page.center { align-items: center; justify-content: center; padding: 2.5rem 1rem; }
.sr-header {
  position: sticky; top: 0; z-index: 10;
  display: flex; justify-content: center;
  padding: 1rem;
  background: rgba(10,10,10,0.92);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid #1c1c1c;
}
.sr-header img { height: 36px; width: auto; object-fit: contain; }
.sr-main { flex: 1; display: flex; flex-direction: column; align-items: center; padding: 2.5rem 1rem 3rem; }
.sr-wrap { width: 100%; max-width: 500px; animation: srFadeIn 0.4s ease-out; }
@keyframes srFadeIn {
  from { opacity: 0; transform: translateY(14px); }
  to   { opacity: 1; transform: translateY(0); }
}
.sr-intro { text-align: center; margin-bottom: 2rem; }
.sr-icon {
  width: 56px; height: 56px; border-radius: 14px;
  background: #1c1c1c; border: 1px solid #2e2e2e; color: #fff;
  display: flex; align-items: center; justify-content: center;
  margin: 0 auto 1.25rem;
}
.sr-title {
  font-size: 1.6rem; font-weight: 700; line-height: 1.25;
  letter-spacing: -0.01em; color: #fff; margin: 0 0 0.6rem;
  overflow-wrap: anywhere;
}
.sr-muted { color: #a3a3a3; font-size: 0.95rem; line-height: 1.6; margin: 0; }

.sr-card {
  width: 100%; box-sizing: border-box;
  background: #141414; border: 1px solid #2e2e2e; border-radius: 16px;
  padding: 2rem;
}
.sr-page.center .sr-card { max-width: 440px; animation: srFadeIn 0.4s ease-out; }
.sr-message { text-align: center; }
.sr-message-title { font-size: 1.45rem; font-weight: 700; color: #fff; margin: 0 0 0.5rem; }
.sr-logo { display: flex; justify-content: center; margin-bottom: 1.75rem; }
.sr-logo img { height: 48px; width: auto; object-fit: contain; }
.sr-round {
  width: 60px; height: 60px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  margin: 0 auto 1.25rem;
}
.sr-round.ok { background: rgba(34,197,94,0.12); color: #4ade80; }
.sr-round.bad { background: rgba(239,68,68,0.12); color: #f87171; }
.sr-round.warn { background: rgba(245,158,11,0.12); color: #fbbf24; }
.sr-pop { animation: srPop 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275); }
@keyframes srPop { from { opacity: 0; transform: scale(0.5); } to { opacity: 1; transform: scale(1); } }

.sr-form { display: flex; flex-direction: column; gap: 1.1rem; }
.sr-info {
  display: flex; align-items: center; gap: 0.6rem;
  padding: 0.85rem 1rem; border-radius: 12px;
  background: #1c1c1c; border: 1px solid #2e2e2e;
  color: #d4d4d4; font-size: 0.875rem; font-weight: 500; line-height: 1.45;
}
.sr-label {
  display: block; margin: 0 0 0.4rem 2px;
  font-size: 0.85rem; font-weight: 600; color: #d4d4d4;
}
.sr-input {
  width: 100%; height: 48px; box-sizing: border-box;
  padding: 0 1rem;
  border-radius: 12px; border: 1.5px solid #2e2e2e;
  background: #0a0a0a; color: #fff;
  font-family: inherit; font-size: 16px;
  outline: none; transition: border-color 0.2s, box-shadow 0.2s;
}
.sr-input::placeholder { color: #6b6b6b; }
.sr-input:focus { border-color: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12); }
.sr-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }

.sr-btn {
  width: 100%; height: 50px; margin-top: 0.5rem;
  border-radius: 12px; border: none;
  background: #fff; color: #000;
  font-family: inherit; font-size: 1rem; font-weight: 700;
  display: flex; align-items: center; justify-content: center; gap: 0.5rem;
  cursor: pointer; transition: background-color 0.2s, transform 0.2s;
}
.sr-btn:hover:not(:disabled) { background: #e5e5e5; }
.sr-btn:active:not(:disabled) { transform: scale(0.98); }
.sr-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.sr-btn:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }

.sr-loading { display: flex; flex-direction: column; align-items: center; gap: 1rem; color: #a3a3a3; font-weight: 500; }
.sr-spin { animation: srSpin 0.9s linear infinite; }
@keyframes srSpin { to { transform: rotate(360deg); } }

@media (max-width: 500px) {
  .sr-page.center { padding: 1.5rem 0.75rem; }
  .sr-main { padding: 1.75rem 0.75rem 2.5rem; }
  .sr-card { padding: 1.5rem 1.25rem; }
  .sr-title { font-size: 1.4rem; }
  .sr-grid { gap: 0.75rem; }
}
`;

const PublicSocialRegistration = () => {
  const { campaignId } = useParams();
  
  const [campaign, setCampaign] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isFull, setIsFull] = useState(false);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    full_name: '',
    document_id: '',
    rg: '',
    phone: '',
    age: '',
    family_size: ''
  });

  useEffect(() => {
    if (campaignId) {
      fetchCampaignDetails();
    } else {
      setError('Link inválido.');
      setLoading(false);
    }
  }, [campaignId]);

  const fetchCampaignDetails = async () => {
    try {
      // Detalhes públicos da campanha + quantos cadastros já existem (só o número)
      const { data, error: campError } = await supabase.rpc('pub_social_campaign', { p_campaign: campaignId });

      if (campError) throw campError;
      if (!data?.ok) throw new Error(data?.error || 'Campanha não encontrada.');

      setCampaign({
        id: data.id,
        title: data.title,
        description: data.description,
        max_capacity: data.max_capacity,
        active: data.active,
      });

      if (data.count >= data.max_capacity) {
        setIsFull(true);
      }
    } catch (err) {
      console.error('Erro:', err);
      setError(err?.message === 'encerrada'
        ? 'Esta campanha foi encerrada e não está mais recebendo cadastros.'
        : 'Não foi possível carregar as informações desta campanha.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    
    try {
      // O banco confere tudo de uma vez: campanha ativa, dados, CPF repetido
      // (Sem Penetra) e vagas, e só então grava.
      const { data, error: rpcError } = await supabase.rpc('pub_social_register', {
        p_campaign: campaignId,
        p: {
          full_name: formData.full_name,
          document_id: formData.document_id,
          rg: formData.rg,
          phone: formData.phone,
          age: formData.age,
          family_size: formData.family_size
        }
      });

      if (rpcError) throw rpcError;

      if (!data?.ok) {
        if (data?.error === 'duplicado') {
          alert('Este RG ou CPF já está cadastrado nesta campanha! Só é permitida uma cesta por pessoa/documento.');
        } else if (data?.error === 'esgotado') {
          setIsFull(true);
        } else if (data?.error === 'encerrada') {
          alert('Esta campanha foi encerrada e não está mais recebendo cadastros.');
        } else if (data?.error === 'limite') {
          alert('Muitos cadastros seguidos deste aparelho, desta rede ou deste telefone. Tente novamente mais tarde ou procure a equipe da igreja.');
        } else if (data?.error === 'dados') {
          alert(FIELD_ERRORS[data?.campo] || 'Confira os dados preenchidos.');
        } else {
          alert('Erro ao enviar os dados. Tente novamente.');
        }
        return;
      }

      setSuccess(true);
    } catch (err) {
      console.error('Erro ao salvar cadastro:', err);
      alert('Erro ao enviar os dados. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const page = (children, { center = false } = {}) => (
    <div className={`sr-page${center ? ' center' : ''}`}>
      <style>{pageStyles}</style>
      {children}
    </div>
  );

  if (loading) {
    return page(
      <div className="sr-loading">
        <Loader2 className="sr-spin" size={40} color="#fff" />
        <p style={{ margin: 0 }}>Carregando campanha...</p>
      </div>,
      { center: true }
    );
  }

  if (error) {
    return page(
      <div className="sr-card sr-message">
        <div className="sr-logo"><img src={logoImg} alt="Chama Church" /></div>
        <div className="sr-round bad"><AlertCircle size={30} /></div>
        <h2 className="sr-message-title">Ops!</h2>
        <p className="sr-muted">{error}</p>
      </div>,
      { center: true }
    );
  }

  if (success) {
    return page(
      <div className="sr-card sr-message">
        <div className="sr-logo"><img src={logoImg} alt="Chama Church" /></div>
        <div className="sr-round ok sr-pop"><CheckCircle2 size={30} /></div>
        <h2 className="sr-message-title">Cadastro Realizado!</h2>
        <p className="sr-muted">
          Seus dados foram recebidos com sucesso. Entraremos em contato em breve usando o telefone informado.
        </p>
      </div>,
      { center: true }
    );
  }

  return page(
    <>
      {/* Cabeçalho fixo com a logo */}
      <header className="sr-header">
        <img src={logoImg} alt="Chama Church" />
      </header>

      <main className="sr-main">
        <div className="sr-wrap">

          <div className="sr-intro">
            <div className="sr-icon"><Heart size={26} /></div>
            <h1 className="sr-title">{campaign.title}</h1>
            {campaign.description && (
              <p className="sr-muted">{campaign.description}</p>
            )}
          </div>

          {isFull ? (
            <div className="sr-card sr-message">
              <div className="sr-round warn"><AlertTriangle size={28} /></div>
              <h2 className="sr-message-title">Vagas Esgotadas!</h2>
              <p className="sr-muted">
                Infelizmente o limite de {campaign.max_capacity} cadastros para esta campanha já foi atingido.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="sr-card sr-form">

              <div className="sr-info">
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                Preencha os dados abaixo para reservar sua cesta básica.
              </div>

              <div>
                <label className="sr-label" htmlFor="sr-name">Nome Completo *</label>
                <input
                  id="sr-name"
                  className="sr-input"
                  type="text" required
                  placeholder="Seu nome completo"
                  autoComplete="name"
                  value={formData.full_name}
                  onChange={e => setFormData({...formData, full_name: e.target.value})}
                />
              </div>

              <div>
                <label className="sr-label" htmlFor="sr-cpf">CPF *</label>
                <input
                  id="sr-cpf"
                  className="sr-input"
                  type="text" required
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  value={formData.document_id}
                  onChange={e => setFormData({...formData, document_id: maskCPF(e.target.value)})}
                />
              </div>

              <div>
                <label className="sr-label" htmlFor="sr-rg">RG (Opcional)</label>
                <input
                  id="sr-rg"
                  className="sr-input"
                  type="text"
                  placeholder="Apenas números do RG"
                  value={formData.rg}
                  onChange={e => setFormData({...formData, rg: e.target.value})}
                />
              </div>

              <div>
                <label className="sr-label" htmlFor="sr-phone">Telefone (WhatsApp) *</label>
                <input
                  id="sr-phone"
                  className="sr-input"
                  type="tel" required
                  autoComplete="tel"
                  placeholder="(00) 00000-0000"
                  value={formData.phone}
                  onChange={e => setFormData({...formData, phone: maskPhone(e.target.value)})}
                />
              </div>

              <div className="sr-grid">
                <div>
                  <label className="sr-label" htmlFor="sr-age">Idade *</label>
                  <input
                    id="sr-age"
                    className="sr-input"
                    type="number" required min="18"
                    inputMode="numeric"
                    placeholder="Sua idade"
                    value={formData.age}
                    onChange={e => setFormData({...formData, age: e.target.value})}
                  />
                </div>
                <div>
                  <label className="sr-label" htmlFor="sr-family">Qtd. na Família *</label>
                  <input
                    id="sr-family"
                    className="sr-input"
                    type="number" required min="1"
                    inputMode="numeric"
                    placeholder="Incluindo você"
                    value={formData.family_size}
                    onChange={e => setFormData({...formData, family_size: e.target.value})}
                  />
                </div>
              </div>

              <button type="submit" className="sr-btn" disabled={submitting}>
                {submitting ? <Loader2 size={20} className="sr-spin" /> : 'Confirmar Cadastro'}
              </button>
            </form>
          )}
        </div>
      </main>
    </>
  );
};

export default PublicSocialRegistration;
