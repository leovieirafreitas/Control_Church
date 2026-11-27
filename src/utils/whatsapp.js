/**
 * Utilitários para integração com WhatsApp via Evolution API
 *
 * O navegador NÃO fala mais direto com a Evolution: tudo passa pela função
 * 'whatsapp' do Supabase, que guarda a chave no servidor e só atende usuário logado.
 */
import { supabase } from '../lib/supabase';

export const DEFAULT_INSTANCE = import.meta.env.VITE_EVOLUTION_INSTANCE || 'Control_Church';

/**
 * Chama uma ação da função 'whatsapp'.
 * Sempre devolve { ok, status, data } (status/data = o que a Evolution respondeu).
 */
export const callWhatsApp = async (action, params = {}) => {
  try {
    const { data, error } = await supabase.functions.invoke('whatsapp', {
      body: { action, ...params }
    });

    if (error) {
      // Erro da própria função (ex.: 401 sessão expirada, 400 dado inválido)
      const status = error.context?.status || 0;
      let details = null;
      try {
        details = await error.context?.json();
      } catch {
        details = null;
      }
      return { ok: false, status, data: details, error };
    }

    if (data && typeof data === 'object' && 'ok' in data) return data;
    return { ok: false, status: 0, data };
  } catch (err) {
    console.error(`Erro ao chamar a função de WhatsApp (${action}):`, err);
    return { ok: false, status: 0, data: null, error: err };
  }
};

/**
 * Obtém o número de telefone do dono da instância conectada
 * (o segundo parâmetro existe só por compatibilidade e é ignorado: a chave fica no servidor)
 */
// eslint-disable-next-line no-unused-vars
export const getConnectedNumber = async (instanceName = DEFAULT_INSTANCE, _apiKey) => {
  try {
    const result = await callWhatsApp('fetch_instances', { instance: instanceName });
    const data = result.data;

    // Busca a instância correta pelo nome
    const instance = Array.isArray(data) ? data.find(i => i.name === instanceName) : null;

    if (instance && instance.connectionStatus === 'open' && instance.ownerJid) {
      // O ownerJid vem no formato 5592xxxxxxxx@s.whatsapp.net
      return instance.ownerJid.split('@')[0];
    }
  } catch (error) {
    console.error('Erro ao buscar número conectado:', error);
  }
  return null;
};

/**
 * Envia uma mensagem de texto via WhatsApp
 * (o quarto parâmetro existe só por compatibilidade e é ignorado: a chave fica no servidor)
 */
// eslint-disable-next-line no-unused-vars
export const sendWhatsAppMessage = async (number, text, instanceName = DEFAULT_INSTANCE, _apiKey) => {
  try {
    if (!number) return false;

    const formattedNumber = number.replace(/\D/g, '');
    const finalNumber = formattedNumber.startsWith('55') ? formattedNumber : `55${formattedNumber}`;

    const result = await callWhatsApp('send_text', {
      instance: instanceName,
      number: finalNumber,
      text: text
    });
    return result.ok;
  } catch (error) {
    console.error('Erro ao enviar mensagem WhatsApp:', error);
    return false;
  }
};

/**
 * Avisa no WhatsApp da igreja que chegou um visitante sem coordenador.
 * O servidor só envia uma vez por visitante (e só nos primeiros 30 minutos).
 */
export const sendVisitorAlert = async (visitorId) => {
  if (!visitorId) return false;
  const result = await callWhatsApp('visitor_alert', { visitor_id: visitorId });
  return Boolean(result.ok && result.data?.sent);
};
