import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Trash2, Upload, Video } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useChurch } from '../context/ChurchContext';
import { supabase } from '../lib/supabase';
import Dropdown from './Dropdown';

/**
 * Bloco "Vídeo de boas-vindas": a biblioteca de vídeos do R2 (listar, enviar, escolher, apagar)
 * e o vídeo que vai junto da mensagem de boas-vindas (church_settings.visitor_video_url).
 * Mesma lógica que existia na aba Configurações de Visitantes.
 */

const MESSAGE_MS = 5000;

// Arquivos do R2 (vídeos) pela função 'r2' do Supabase: as chaves do R2 ficam só no servidor.
// Sempre devolve { ok, status, data }.
const callR2 = async (action, params = {}) => {
  try {
    const { data, error } = await supabase.functions.invoke('r2', { body: { action, ...params } });
    if (error) {
      let details = null;
      try { details = await error.context?.json(); } catch { details = null; }
      return { ok: false, status: error.context?.status || 0, data: details, error };
    }
    return data || { ok: false, status: 0, data: null };
  } catch (err) {
    return { ok: false, status: 0, data: null, error: err };
  }
};

// Salva campos de church_settings da igreja ativa (e mantém o AppContext em dia quando dá)
const saveChurchSettings = async ({ fields, activeChurch, churchSettings, updateChurchSettings }) => {
  const payload = { ...fields, updated_at: new Date().toISOString() };
  if (churchSettings?.id && churchSettings.church_id === activeChurch.id && updateChurchSettings) {
    const { error } = await updateChurchSettings(payload);
    return { error };
  }
  const { error } = await supabase
    .from('church_settings')
    .upsert({ church_id: activeChurch.id, ...payload }, { onConflict: 'church_id' });
  return { error };
};

const fileNameFromUrl = (url) => {
  try {
    return decodeURIComponent(String(url).split('?')[0].split('/').pop() || '') || 'Vídeo atual';
  } catch {
    return 'Vídeo atual';
  }
};

// Padrão do site da igreja: cartão escuro, borda fina, raio 16
const card = {
  background: '#141414', borderRadius: '16px', padding: '1.5rem', boxShadow: 'none',
  border: '1px solid #2e2e2e', display: 'flex', flexDirection: 'column', gap: '1.1rem', minWidth: 0
};
const label = { margin: 0, fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#a3a3a3', letterSpacing: '0.05em' };
const spin = { animation: 'spin 0.9s linear infinite' };

const WelcomeVideo = () => {
  const { churchSettings, updateChurchSettings } = useApp();
  const { activeChurch } = useChurch();
  const churchId = activeChurch?.id;
  const settings = churchSettings && churchSettings.church_id === churchId ? churchSettings : null;

  const [videos, setVideos] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [choice, setChoice] = useState(null); // { churchId, url }: escolhido e ainda não salvo
  const [lastSaved, setLastSaved] = useState(null); // { churchId, url }: o que acabou de ser salvo
  const [message, setMessage] = useState(null); // { type: 'success' | 'error', text }

  const fileInputRef = useRef(null);
  const aliveRef = useRef(true);
  const messageTimerRef = useRef(null);

  const savedUrl = lastSaved && lastSaved.churchId === churchId ? lastSaved.url : (settings?.visitor_video_url || '');
  const selectedUrl = choice && choice.churchId === churchId ? choice.url : savedUrl;
  const dirty = selectedUrl !== savedUrl;
  const selectedInLibrary = Boolean(selectedUrl && videos.some(v => v.url === selectedUrl));

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      clearTimeout(messageTimerRef.current);
    };
  }, []);

  const showMessage = useCallback((type, text) => {
    clearTimeout(messageTimerRef.current);
    setMessage({ type, text });
    messageTimerRef.current = setTimeout(() => {
      if (aliveRef.current) setMessage(null);
    }, MESSAGE_MS);
  }, []);

  const fetchVideos = useCallback(async () => {
    try {
      const response = await callR2('list');
      if (!aliveRef.current) return;
      if (!response.ok) {
        console.error('Erro ao listar vídeos R2:', response.status, response.data);
        return;
      }
      const objects = response.data?.objects || [];
      const list = objects
        .filter(file => file.key.match(/\.(mp4|mov|avi|wmv|flv|mkv)$/i))
        .map(v => ({ name: v.key, url: v.url }));
      setVideos(list);
    } catch (e) {
      console.error('Erro ao listar vídeos R2:', e);
    } finally {
      if (aliveRef.current) setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    fetchVideos();
  }, [fetchVideos]);

  const handleVideoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      // O servidor cria o nome do arquivo e devolve um endereço de envio que vale 1 hora
      // (alguns navegadores deixam o tipo vazio em certos vídeos; o campo só aceita vídeo)
      const contentType = file.type || 'video/mp4';
      const presign = await callR2('presign_put', { filename: file.name, contentType });

      if (!presign.ok || !presign.data?.uploadUrl) {
        throw new Error(presign.data?.error || 'Não foi possível preparar o envio do vídeo.');
      }

      // PUT direto para o R2 com o mesmo tipo que o servidor assinou
      const uploadResponse = await fetch(presign.data.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': presign.data.contentType || contentType }
      });

      if (!uploadResponse.ok) {
        throw new Error(`Falha no upload: ${uploadResponse.statusText}`);
      }

      await fetchVideos();
      if (aliveRef.current) showMessage('success', 'Vídeo enviado! Escolha ele na lista e clique em Salvar.');
    } catch (err) {
      if (aliveRef.current) showMessage('error', err.message);
    } finally {
      if (aliveRef.current) setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteVideo = async (urlToDelete) => {
    if (!window.confirm('Tem certeza que deseja apagar este vídeo permanentemente?')) return;

    try {
      const response = await callR2('delete', { url: urlToDelete });
      if (!response.ok) {
        throw new Error(response.data?.error || `Falha ao apagar (${response.status})`);
      }
      if (!aliveRef.current) return;

      if (selectedUrl === urlToDelete) {
        setChoice({ churchId, url: '' });
      }

      await fetchVideos();
      if (aliveRef.current) {
        showMessage('success', urlToDelete === savedUrl
          ? 'Vídeo apagado. Clique em Salvar para as boas-vindas irem sem ele (ou escolha outro vídeo).'
          : 'Vídeo apagado com sucesso!');
      }
    } catch (e) {
      console.error(e);
      if (aliveRef.current) showMessage('error', 'Erro ao apagar vídeo.');
    }
  };

  const handleSave = async () => {
    if (!churchId || saving) return;
    setSaving(true);
    const url = selectedUrl;
    const { error } = await saveChurchSettings({
      fields: { visitor_video_url: url },
      activeChurch, churchSettings, updateChurchSettings
    });
    if (!aliveRef.current) return;
    setSaving(false);
    if (error) {
      console.error('Erro ao salvar o vídeo de boas-vindas:', error);
      showMessage('error', 'Não foi possível salvar. Tente de novo.');
      return;
    }
    setLastSaved({ churchId, url });
    setChoice(null);
    showMessage('success', url ? 'Vídeo de boas-vindas salvo!' : 'Salvo: as boas-vindas vão só com o texto.');
  };

  const options = [
    { id: '', name: 'Apenas Texto' },
    ...videos.map(v => ({ id: v.url, name: v.name }))
  ];
  const valueLabel = !selectedUrl
    ? 'Apenas Texto'
    : (videos.find(v => v.url === selectedUrl)?.name || (loadingList ? 'Carregando…' : fileNameFromUrl(selectedUrl)));

  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div style={{ width: 40, height: 40, borderRadius: 12, background: '#262626', color: '#ffffff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <Video size={20} />
        </div>
        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#ffffff' }}>Vídeo de boas-vindas</h3>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <p style={label}>Vídeo enviado com a mensagem</p>
        {/* Nome de arquivo comprido: corta com reticências em vez de passar da borda (celular) */}
        <style>{'.wv-dd > div > button > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }'}</style>
        <div className="wv-dd" style={{ minWidth: 0 }}>
          <Dropdown
            options={options}
            value={selectedUrl}
            valueLabel={valueLabel}
            onSelect={(v) => setChoice({ churchId, url: v.id })}
            placeholder="Selecione um vídeo"
          />
        </div>
      </div>

      {selectedUrl && (
        <div style={{ width: '100%', maxWidth: '360px', aspectRatio: '16 / 9', borderRadius: '12px', overflow: 'hidden', background: '#000000', border: '1px solid #2e2e2e', boxShadow: 'none', position: 'relative' }}>
          <video key={selectedUrl} src={`${selectedUrl}#t=0.1`} muted playsInline preload="metadata" controls style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          {selectedInLibrary && (
            <button
              type="button"
              onClick={() => handleDeleteVideo(selectedUrl)}
              title="Apagar vídeo"
              aria-label="Apagar vídeo"
              style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(239, 68, 68, 0.9)', border: 'none', borderRadius: 8, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'white' }}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={uploading}
        style={{
          width: '100%', minHeight: '104px', borderRadius: '14px', border: '1.5px dashed #2e2e2e', background: '#0a0a0a',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.55rem',
          cursor: uploading ? 'default' : 'pointer', transition: '0.2s', padding: '1.1rem', fontFamily: 'inherit'
        }}
        onMouseEnter={e => { if (!uploading) { e.currentTarget.style.borderColor = '#ffffff'; e.currentTarget.style.background = '#141414'; } }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = '#2e2e2e'; e.currentTarget.style.background = '#0a0a0a'; }}
      >
        {uploading ? (
          <>
            <Loader2 size={28} style={{ ...spin, color: '#ffffff' }} />
            <span style={{ fontSize: '0.8rem', color: '#a3a3a3' }}>Enviando o vídeo…</span>
          </>
        ) : (
          <>
            <div style={{ width: 42, height: 42, borderRadius: '50%', background: '#262626', display: 'grid', placeItems: 'center', boxShadow: 'none', color: '#ffffff' }}>
              <Upload size={19} />
            </div>
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontWeight: 700, display: 'block', fontSize: '0.9rem', color: '#ffffff' }}>Enviar vídeo novo</span>
              <span style={{ fontSize: '0.75rem', color: '#a3a3a3' }}>Clique para escolher o arquivo</span>
            </div>
          </>
        )}
      </button>
      <input type="file" ref={fileInputRef} onChange={handleVideoUpload} accept="video/*" style={{ display: 'none' }} />

      {message && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.83rem', fontWeight: 600, lineHeight: 1.45, color: message.type === 'error' ? '#fca5a5' : '#86efac' }}
        >
          {message.type === 'error'
            ? <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            : <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />}
          <span>{message.text}</span>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.78rem', color: dirty ? '#fcd34d' : '#a3a3a3', fontWeight: dirty ? 700 : 400 }}>
          {dirty ? 'Escolha ainda não salva.' : 'Depois de escolher o vídeo, clique em Salvar.'}
        </span>
        <button
          type="button"
          onClick={handleSave}
          disabled={!dirty || saving || !churchId}
          className="ts-btn-primary"
          style={{ height: '42px', padding: '0 2rem', borderRadius: '12px', fontWeight: 700, fontSize: '0.9rem', boxShadow: 'none', opacity: !dirty || saving ? 0.55 : 1, cursor: !dirty || saving ? 'default' : 'pointer' }}
        >
          {saving ? <Loader2 size={16} style={spin} /> : null}
          {saving ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </div>
  );
};

export default WelcomeVideo;
