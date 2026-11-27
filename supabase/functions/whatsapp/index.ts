// Edge Function "whatsapp"
// Faz a ponte entre o sistema e a Evolution API (WhatsApp) sem expor a chave no navegador.
//
// Publicar SEMPRE com verify_jwt = false (a própria função confere quem está chamando):
//   supabase functions deploy whatsapp --no-verify-jwt
//   (ou deploy_edge_function com verify_jwt: false). Com verify_jwt = true o aviso de visitante
//   feito pelo banco (só com x-internal-secret, sem Authorization) é barrado antes de chegar aqui.
//   - Usuário logado (Authorization: Bearer <access_token>) pode usar todas as ações.
//   - A ação "visitor_alert" também aceita o cabeçalho x-internal-secret (chamada feita pelo banco).
//
// IMPORTANTE: qualquer conta do Supabase Auth passa na checagem de "usuário logado". Por isso o
// cadastro de contas novas ("Allow new users to sign up") e o login anônimo precisam estar
// DESLIGADOS no painel do Supabase (Authentication). Reforço opcional: segredo STAFF_EMAILS.
//
// Segredos usados: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
//                  EVOLUTION_API_URL, EVOLUTION_API_KEY, INTERNAL_FN_SECRET.
//                  A chave salva em church_settings (se houver) é tentada primeiro; se a Evolution
//                  recusar (401), a função tenta de novo com EVOLUTION_API_KEY.
//                  STAFF_EMAILS (opcional): e-mails da equipe separados por vírgula. Se preenchido,
//                  só esses e-mails (ou contas com app_metadata.role "admin"/"staff") usam a função.
//
// Instâncias aceitas: "Control_Church", "Control_Church_<algo>" ou o nome salvo em
// church_settings.evolution_instance de alguma igreja. Outras instâncias do servidor da
// Evolution (de outros projetos) são recusadas.
//
// Pedido: POST JSON { action, ...campos }
// Resposta: { ok, status, data } — "status" e "data" são o que a Evolution respondeu
// (sem campos de chave/token), para o sistema manter a mesma lógica de antes.
// Exceções (envio em massa, mesmo formato que a tela já usava):
//   "bulk_start"  devolve { jobId, total, status }.
//   "bulk_status" devolve { id, status, total, sent, failed, cancelled, updated_at, error_message }.
//   "bulk_cancel" devolve { success: true }.

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const DEFAULT_INSTANCE = "Control_Church";
const INSTANCE_RE = /^[A-Za-z0-9_-]{1,64}$/;
// Nomes que o próprio sistema cria (Control_Church ou Control_Church_<igreja>).
const SYSTEM_INSTANCE_RE = /^Control_Church(_[A-Za-z0-9_-]+)?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// O envio em massa manda a lista inteira de uma vez (uma mensagem por pessoa), por isso o limite é maior.
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const MAX_TEXT_LENGTH = 20000;
const MAX_BULK_ITEMS = 3000;
const EVOLUTION_TIMEOUT_MS = 20000;
const ALERT_WINDOW_MS = 30 * 60 * 1000;

// Mesmo texto padrão usado hoje em AppContext.jsx (aviso de visitante sem coordenador).
const DEFAULT_ALERT_TEMPLATE =
  `*ALERTA DE CONTINGÊNCIA*\n\nNovo visitante em bairro *sem coordenador* mapeado!\n\nNome: *{{nome}}*\nTelefone: {{telefone}}\nBairro: {{bairro}}\nEstado Civil: {{estado_civil}}\nIdade: {{idade}}\nUnidade: {{unidade}}\n\nO contato foi salvo na "fila de espera" do sistema. Por favor, atribua um coordenador manualmente.`;

// deno-lint-ignore no-explicit-any
type Admin = any;

type EvolutionResult = { ok: boolean; status: number; data: unknown };

// Erro de pedido (dado inválido, instância não permitida...): vira resposta com o status indicado.
class InputError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function fail(status: number, error: string): Response {
  return json({ ok: false, status, data: null, error }, status);
}

// Comparação em tempo constante (não revela quantos caracteres batem).
function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ab.length ^ bb.length;
  const len = Math.max(ab.length, bb.length);
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

// Remove qualquer campo que pareça chave/token antes de devolver ao navegador.
function scrub(value: unknown, depth = 0): unknown {
  if (depth > 25) return null;
  if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === "hash" || /token|apikey|api_key|secret|password/i.test(k)) continue;
      out[k] = scrub(v, depth + 1);
    }
    return out;
  }
  return value;
}

function getInstance(body: Record<string, unknown>): string {
  const raw = body.instance ?? body.instanceName;
  const instance = typeof raw === "string" && raw.trim() ? raw.trim() : DEFAULT_INSTANCE;
  if (!INSTANCE_RE.test(instance)) throw new InputError("Nome de instância inválido");
  return instance;
}

// Só deixa usar instâncias do sistema: o padrão (Control_Church / Control_Church_<igreja>)
// ou um nome que alguma igreja salvou em church_settings.evolution_instance.
async function getAllowedInstance(admin: Admin, body: Record<string, unknown>): Promise<string> {
  const instance = getInstance(body);
  if (SYSTEM_INSTANCE_RE.test(instance)) return instance;

  const { data, error } = await admin
    .from("church_settings")
    .select("id")
    .eq("evolution_instance", instance)
    .limit(1);
  if (error) {
    console.error("[whatsapp] Erro ao conferir a instância:", error);
    throw new Error("Erro ao conferir a instância");
  }
  if (!data || data.length === 0) {
    throw new InputError("Essa instância do WhatsApp não está salva em nenhuma igreja do sistema", 403);
  }
  return instance;
}

function getNumber(body: Record<string, unknown>): string {
  const digits = String(body.number ?? "").replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) throw new InputError("Número de WhatsApp inválido");
  return digits;
}

function getText(value: unknown, field: string, required: boolean): string {
  const text = typeof value === "string" ? value : "";
  if (required && !text.trim()) throw new InputError(`Campo "${field}" vazio`);
  if (text.length > MAX_TEXT_LENGTH) throw new InputError(`Campo "${field}" muito grande`);
  return text;
}

async function getUserFromRequest(req: Request) {
  const auth = req.headers.get("Authorization") || "";
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  if (!token) return null;

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return null;

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return null;
  // Login anônimo (se um dia for ligado) não conta como equipe da igreja.
  if ((data.user as { is_anonymous?: boolean }).is_anonymous) return null;
  if (!isStaff(data.user)) return null;
  return data.user;
}

// Reforço contra contas criadas por fora da tela de login:
// com o segredo STAFF_EMAILS preenchido, só passam esses e-mails ou contas com
// app_metadata.role "admin"/"staff" (app_metadata só é alterado pelo painel ou pela service role).
// Sem STAFF_EMAILS, vale qualquer conta (por isso o cadastro de contas novas deve ficar desligado).
function isStaff(user: { email?: string; app_metadata?: Record<string, unknown> }): boolean {
  const allowed = (Deno.env.get("STAFF_EMAILS") || "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return true;
  const role = user.app_metadata?.role;
  if (role === "admin" || role === "staff") return true;
  return allowed.includes((user.email || "").trim().toLowerCase());
}

function getAdminClient(): Admin {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY não configurados");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

// Chaves da Evolution para tentar, em ordem: a salva em church_settings para essa instância
// (se houver) e depois a do servidor (EVOLUTION_API_KEY).
async function getEvolutionKeys(admin: Admin, instance: string): Promise<string[]> {
  const keys: string[] = [];
  try {
    const { data } = await admin
      .from("church_settings")
      .select("evolution_apikey")
      .eq("evolution_instance", instance)
      .not("evolution_apikey", "is", null)
      .limit(5);
    const rows = (data || []) as Array<{ evolution_apikey: string | null }>;
    const found = rows.map((r) => (r.evolution_apikey || "").trim()).find(Boolean);
    if (found) keys.push(found);
  } catch (e) {
    console.error("[whatsapp] Erro ao ler chave da igreja:", e);
  }
  const serverKey = (Deno.env.get("EVOLUTION_API_KEY") || "").trim();
  if (serverKey && !keys.includes(serverKey)) keys.push(serverKey);
  return keys;
}

// Chama a Evolution com a chave da instância. Se a chave salva for recusada (401, por exemplo
// depois de trocar a chave no servidor da Evolution), tenta de novo com EVOLUTION_API_KEY.
// Um 401 quer dizer que a Evolution não fez nada, então tentar de novo não duplica mensagens.
async function callEvolution(
  admin: Admin,
  baseUrl: string,
  instance: string,
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: unknown,
): Promise<EvolutionResult> {
  const keys = await getEvolutionKeys(admin, instance);
  if (keys.length === 0) {
    return { ok: false, status: 500, data: { message: "Chave do WhatsApp não configurada no servidor" } };
  }
  let res: EvolutionResult = { ok: false, status: 0, data: null };
  for (let i = 0; i < keys.length; i++) {
    res = await evolutionRequest(baseUrl, keys[i], method, path, body);
    if (res.status !== 401) return res;
    if (i < keys.length - 1) {
      console.warn(`[whatsapp] A chave salva da instância ${instance} foi recusada (401). Tentando a chave do servidor.`);
    }
  }
  return res;
}

async function evolutionRequest(
  baseUrl: string,
  apiKey: string,
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: unknown,
): Promise<EvolutionResult> {
  try {
    const headers: Record<string, string> = { apikey: apiKey };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(`${baseUrl}/${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(EVOLUTION_TIMEOUT_MS),
    });
    const raw = await res.text();
    let data: unknown = raw;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = raw.slice(0, 2000);
    }
    return { ok: res.ok, status: res.status, data: scrub(data) };
  } catch (e) {
    console.error(`[whatsapp] Falha ao chamar a Evolution (${path}):`, e);
    return { ok: false, status: 502, data: { message: "Não foi possível falar com o servidor do WhatsApp" } };
  }
}

type InstanceInfo = { name: unknown; connectionStatus: unknown; ownerJid: unknown; profileName: unknown; profilePicUrl: string | null };

// Busca as instâncias e devolve só a pedida, só com os campos que o sistema usa.
async function fetchInstanceInfo(admin: Admin, baseUrl: string, instance: string) {
  const res = await callEvolution(admin, baseUrl, instance, "GET", "instance/fetchInstances");
  if (!res.ok || !Array.isArray(res.data)) return { ...res, data: [] as InstanceInfo[] };
  const list = (res.data as Array<Record<string, unknown>>)
    .filter((i) => i && i.name === instance)
    .map((i) => ({
      name: i.name,
      connectionStatus: i.connectionStatus,
      ownerJid: i.ownerJid,
      profileName: i.profileName ?? null,
      // foto do perfil do WhatsApp conectado (endereço público da imagem; pode não existir)
      profilePicUrl: typeof i.profilePicUrl === "string" && /^https:\/\//.test(i.profilePicUrl) ? i.profilePicUrl : null,
    }));
  return { ok: res.ok, status: res.status, data: list };
}

// Mesma lógica de getConnectedNumber em src/utils/whatsapp.js.
async function getConnectedNumber(admin: Admin, baseUrl: string, instance: string): Promise<string | null> {
  const res = await fetchInstanceInfo(admin, baseUrl, instance);
  const found = res.data.find((i) => i.name === instance);
  if (found && found.connectionStatus === "open" && typeof found.ownerJid === "string" && found.ownerJid) {
    return found.ownerJid.split("@")[0];
  }
  return null;
}

async function handleVisitorAlert(admin: Admin, baseUrl: string, visitorId: string): Promise<Response> {
  if (!UUID_RE.test(visitorId)) return fail(400, "visitor_id inválido");

  const { data: visitor, error: readErr } = await admin
    .from("visitors")
    .select("id, name, phone, neighborhood, marital_status, age, church_id, assigned_leader_id, created_at, admin_alert_sent")
    .eq("id", visitorId)
    .maybeSingle();

  if (readErr) {
    console.error("[whatsapp] visitor_alert: erro ao ler visitante:", readErr);
    return fail(500, "Erro ao ler o visitante");
  }

  const skip = (reason: string) => json({ ok: true, status: 200, data: { sent: false, reason } });

  if (!visitor) return skip("visitante_nao_encontrado");
  if (visitor.assigned_leader_id) return skip("ja_tem_coordenador");
  if (visitor.admin_alert_sent) return skip("aviso_ja_enviado");

  const cutoff = new Date(Date.now() - ALERT_WINDOW_MS);
  const createdAt = visitor.created_at ? new Date(visitor.created_at) : null;
  if (!createdAt || isNaN(createdAt.getTime()) || createdAt < cutoff) return skip("cadastro_antigo");

  // Trava: só uma chamada consegue mudar de false para true.
  const { data: locked, error: lockErr } = await admin
    .from("visitors")
    .update({ admin_alert_sent: true })
    .eq("id", visitorId)
    .eq("admin_alert_sent", false)
    .is("assigned_leader_id", null)
    .gte("created_at", cutoff.toISOString())
    .select("id");

  if (lockErr) {
    console.error("[whatsapp] visitor_alert: erro ao marcar aviso:", lockErr);
    return fail(500, "Erro ao marcar o aviso");
  }
  if (!locked || locked.length === 0) return skip("aviso_ja_enviado");

  const revert = async () => {
    const { error } = await admin.from("visitors").update({ admin_alert_sent: false }).eq("id", visitorId);
    if (error) console.error("[whatsapp] visitor_alert: erro ao desfazer marcação:", error);
  };

  try {
    const { data: settingsRows } = await admin
      .from("church_settings")
      .select("evolution_instance")
      .eq("church_id", visitor.church_id)
      .limit(1);
    const instance = (settingsRows?.[0]?.evolution_instance || DEFAULT_INSTANCE).trim();

    if (!INSTANCE_RE.test(instance)) {
      await revert();
      return json({ ok: false, status: 400, data: { sent: false, reason: "instancia_invalida" } });
    }

    let churchName = "Chama Church";
    if (visitor.church_id) {
      const { data: church } = await admin.from("churches").select("name").eq("id", visitor.church_id).maybeSingle();
      if (church?.name) churchName = church.name;
    }

    const adminNumber = await getConnectedNumber(admin, baseUrl, instance);
    if (!adminNumber) {
      await revert();
      return json({ ok: false, status: 409, data: { sent: false, reason: "whatsapp_desconectado" } });
    }

    const text = DEFAULT_ALERT_TEMPLATE
      .replace(/{{nome}}/g, visitor.name || "")
      .replace(/{{telefone}}/g, visitor.phone || "")
      .replace(/{{bairro}}/g, visitor.neighborhood || "Não informado")
      .replace(/{{estado_civil}}/g, visitor.marital_status || "Não informado")
      .replace(/{{idade}}/g, visitor.age ? String(visitor.age) : "Não informado")
      .replace(/{{unidade}}/g, churchName);

    const number = adminNumber.startsWith("55") ? adminNumber : `55${adminNumber}`;
    const res = await callEvolution(admin, baseUrl, instance, "POST", `message/sendText/${instance}`, { number, text });

    if (!res.ok) {
      await revert();
      return json({ ok: false, status: res.status, data: { sent: false, reason: "falha_no_envio", evolution: res.data } });
    }
    return json({ ok: true, status: res.status, data: { sent: true } });
  } catch (e) {
    console.error("[whatsapp] visitor_alert: erro inesperado:", e);
    await revert();
    return fail(500, "Erro ao enviar o aviso");
  }
}

// ── Boas-vindas automáticas ─────────────────────────────────────────────────
// Cada visitante recebe a mensagem de boas-vindas (com o vídeo) 1 hora depois do cadastro:
// cadastrado às 12:01 -> recebe às 13:01; às 12:02 -> 13:02. O banco chama esta ação a cada
// minuto (pg_cron, com x-internal-secret). Cadastros com mais de 3 horas não recebem (assim,
// ligar a função não dispara mensagens para visitantes antigos). Se o WhatsApp da igreja estiver
// desconectado, ninguém é marcado e o envio acontece quando reconectar (dentro das 3 horas).
// Falha no envio (ex.: telefone errado): tenta de novo no minuto seguinte, até 3 vezes.
// dry_run: true só devolve o que seria enviado, sem enviar nem marcar nada.
const WELCOME_DELAY_MS = 60 * 60 * 1000;
const WELCOME_MAX_AGE_MS = 3 * 60 * 60 * 1000;
const WELCOME_MAX_ATTEMPTS = 3;
const WELCOME_BATCH = 15;
const WELCOME_PAUSE_MS = 1500;

function toWhatsAppNumber(phone: unknown): string | null {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) return null;
  return digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
}

async function handleWelcomeDue(admin: Admin, baseUrl: string, dryRun: boolean): Promise<Response> {
  const now = Date.now();
  const dueBefore = new Date(now - WELCOME_DELAY_MS).toISOString();
  const notOlderThan = new Date(now - WELCOME_MAX_AGE_MS).toISOString();
  const appUrl = (Deno.env.get("APP_URL") || "https://sistema.chamachurch.com.br").replace(/\/+$/, "");

  const { data: settingsList, error: settingsErr } = await admin
    .from("church_settings")
    .select("church_id, church_name, evolution_instance, visitor_welcome_msg, visitor_coord_msg, visitor_video_url")
    .eq("visitor_auto_send_enabled", true);
  if (settingsErr) {
    console.error("[whatsapp] welcome_due: erro ao ler configurações:", settingsErr);
    return fail(500, "Erro ao ler as configurações");
  }

  const results: Array<Record<string, unknown>> = [];
  for (const s of settingsList || []) {
    if (!s.church_id) continue;
    const instance = String(s.evolution_instance || DEFAULT_INSTANCE).trim();
    if (!INSTANCE_RE.test(instance)) continue;

    const { data: due, error: dueErr } = await admin
      .from("visitors")
      .select("id, name, phone, neighborhood, marital_status, age, welcome_attempts, created_at, coordenadores(name, phone, aprovado)")
      .eq("church_id", s.church_id)
      .eq("welcome_sent", false)
      .lte("created_at", dueBefore)
      .gte("created_at", notOlderThan)
      .lt("welcome_attempts", WELCOME_MAX_ATTEMPTS)
      .order("created_at", { ascending: true })
      .limit(WELCOME_BATCH);
    if (dueErr) {
      console.error("[whatsapp] welcome_due: erro ao ler visitantes:", dueErr);
      continue;
    }
    if (!due || due.length === 0) continue;

    let churchName = String(s.church_name || "").trim();
    if (!churchName) {
      const { data: church } = await admin.from("churches").select("name").eq("id", s.church_id).maybeSingle();
      churchName = church?.name || "Chama Church";
    }

    // WhatsApp da igreja desconectado: não marca ninguém; tenta no próximo minuto.
    if (!dryRun && !(await getConnectedNumber(admin, baseUrl, instance))) {
      results.push({ church_id: s.church_id, skipped: "whatsapp_desconectado", pending: due.length });
      continue;
    }

    for (const v of due) {
      const message = String(s.visitor_welcome_msg || "Olá, {{nome}}! Seja bem-vindo(a) à Chama Church!")
        .replace(/\\n/g, "\n")
        .replace(/{{nome}}/g, v.name || "Visitante")
        .replace(/{{feedback}}/g, `${appUrl}/pesquisa/${s.church_id}?visitor_id=${v.id}`)
        .replace(/{{video}}/g, s.visitor_video_url || "");
      const number = toWhatsAppNumber(v.phone);
      const coord = v.coordenadores && !Array.isArray(v.coordenadores) ? v.coordenadores : null;

      if (dryRun) {
        results.push({
          visitor_id: v.id,
          created_at: v.created_at,
          number_ok: Boolean(number),
          video: Boolean(s.visitor_video_url),
          coordinator: coord?.phone && coord.aprovado !== false ? coord.name : null,
          message,
        });
        continue;
      }

      const attempts = (Number(v.welcome_attempts) || 0) + 1;
      // Trava: só uma execução consegue pegar este visitante.
      const { data: locked, error: lockErr } = await admin
        .from("visitors")
        .update({ welcome_sent: true, welcome_attempts: attempts })
        .eq("id", v.id)
        .eq("welcome_sent", false)
        .select("id");
      if (lockErr || !locked || locked.length === 0) continue;

      if (!number) {
        await admin.from("visitors").update({ welcome_error: "telefone_invalido", welcome_attempts: WELCOME_MAX_ATTEMPTS }).eq("id", v.id);
        results.push({ visitor_id: v.id, sent: false, reason: "telefone_invalido" });
        continue;
      }

      const res = s.visitor_video_url
        ? await callEvolution(admin, baseUrl, instance, "POST", `message/sendMedia/${instance}`, {
          number, mediatype: "video", mimetype: "video/mp4", caption: message, media: s.visitor_video_url,
        })
        : await callEvolution(admin, baseUrl, instance, "POST", `message/sendText/${instance}`, { number, text: message });

      if (!res.ok) {
        // devolve para a fila (tenta de novo no próximo minuto) até o limite de tentativas
        await admin.from("visitors").update({
          welcome_sent: attempts >= WELCOME_MAX_ATTEMPTS,
          welcome_error: `falha_no_envio_${res.status}`,
        }).eq("id", v.id);
        results.push({ visitor_id: v.id, sent: false, reason: `falha_${res.status}` });
        continue;
      }
      await admin.from("visitors").update({ welcome_error: null, welcome_sent_at: new Date().toISOString() }).eq("id", v.id);

      // Aviso ao coordenador aprovado do bairro (mesmo texto configurado de antes)
      if (coord?.phone && coord.aprovado !== false && s.visitor_coord_msg) {
        const coordNumber = toWhatsAppNumber(coord.phone);
        if (coordNumber) {
          const coordText = String(s.visitor_coord_msg)
            .replace(/\\n/g, "\n")
            .replace(/{{nome}}/g, v.name || "")
            .replace(/{{telefone}}/g, v.phone || "")
            .replace(/{{bairro}}/g, v.neighborhood || "")
            .replace(/{{estado_civil}}/g, v.marital_status || "Não informado")
            .replace(/{{idade}}/g, v.age ? `${v.age} anos` : "Não informado")
            .replace(/{{unidade}}/g, churchName);
          await new Promise((r) => setTimeout(r, WELCOME_PAUSE_MS));
          await callEvolution(admin, baseUrl, instance, "POST", `message/sendText/${instance}`, { number: coordNumber, text: coordText });
        }
      }
      results.push({ visitor_id: v.id, sent: true });
      await new Promise((r) => setTimeout(r, WELCOME_PAUSE_MS));
    }
  }
  return json({ ok: true, status: 200, data: { dry_run: dryRun, results } });
}

// Texto curto opcional (nome, id...): aceita texto ou número, corta no tamanho máximo.
function shortText(value: unknown, max: number): string | undefined {
  if (typeof value === "string") return value.slice(0, max);
  if (typeof value === "number" && Number.isFinite(value)) return String(value).slice(0, max);
  return undefined;
}

// ── Envio em massa (voluntários) ───────────────────────────────────────────
// Roda aqui (antes era a função bulk-notify, que perdia a chave da igreja e às vezes parava no meio).
// Cada execução trabalha no máximo ~90 s e passa o resto para a próxima (chamada interna bulk_chunk).
// Cada mensagem fica registrada em whatsapp_envios (quem, qual modelo, quando, se deu certo), para a
// tela mostrar quem já recebeu hoje e continuar de onde parou. Com skip_already_sent, quem já recebeu
// o mesmo modelo hoje (meia-noite de Manaus) é pulado.
const BULK_CHUNK_BUDGET_S = 90;

// deno-lint-ignore no-explicit-any
const edgeRuntime = (globalThis as any).EdgeRuntime as { waitUntil?: (p: Promise<unknown>) => void } | undefined;
function runInBackground(p: Promise<unknown>): Promise<unknown> | null {
  if (edgeRuntime?.waitUntil) {
    edgeRuntime.waitUntil(p.catch((e) => console.error("[whatsapp] tarefa em segundo plano:", e)));
    return null;
  }
  return p; // fora do Supabase: espera terminar
}

function todayStartManausISO(): string {
  const manaus = new Date(Date.now() - 4 * 3600 * 1000); // Manaus = UTC-4, sem horário de verão
  return new Date(Date.UTC(manaus.getUTCFullYear(), manaus.getUTCMonth(), manaus.getUTCDate()) + 4 * 3600 * 1000).toISOString();
}

async function logEnvio(admin: Admin, row: Record<string, unknown>) {
  const { error } = await admin.from("whatsapp_envios").insert(row);
  if (error) console.error("[whatsapp] erro ao registrar envio:", error);
}

async function handleBulkStart(admin: Admin, body: Record<string, unknown>): Promise<Response> {
  const instance = await getAllowedInstance(admin, {
    instance: body.evolution_instance ?? body.instance ?? body.instanceName,
  });

  const list = body.volunteers;
  if (!Array.isArray(list) || list.length === 0) return fail(400, "Nenhum voluntário fornecido");
  if (list.length > MAX_BULK_ITEMS) {
    throw new InputError(`Lista grande demais (máximo ${MAX_BULK_ITEMS} pessoas por envio)`);
  }
  const volunteers = list.map((item, i) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new InputError(`Item ${i + 1} da lista é inválido`);
    }
    const v = item as Record<string, unknown>;
    const contact = String(v.contact ?? v.number ?? "").replace(/\D/g, "").slice(0, 20);
    const out: Record<string, unknown> = {
      id: shortText(v.id, 100) ?? null,
      contact,
      message: getText(v.message, "message", true),
    };
    const name = shortText(v.name, 200);
    if (name !== undefined) out.name = name;
    return out;
  });

  const intervalRaw = Number(body.sendInterval);
  const sendInterval = Number.isFinite(intervalRaw) ? Math.min(Math.max(Math.round(intervalRaw), 1), 600) : 5;
  const modelo = shortText(body.template_id ?? body.modelo, 80) ?? "";

  // igreja: a informada (precisa existir) ou a dona da instância
  let churchId: string | null = null;
  const askedChurch = typeof body.church_id === "string" && UUID_RE.test(body.church_id) ? body.church_id : null;
  if (askedChurch) {
    const { data: ch } = await admin.from("churches").select("id").eq("id", askedChurch).maybeSingle();
    churchId = ch?.id ?? null;
  }
  if (!churchId) {
    const { data: st } = await admin.from("church_settings").select("church_id").eq("evolution_instance", instance).limit(1);
    churchId = st?.[0]?.church_id ?? null;
  }

  const { data: job, error } = await admin
    .from("bulk_send_jobs")
    .insert({
      status: "running",
      total: volunteers.length,
      sent: 0,
      failed: 0,
      cancelled: false,
      template_text: getText(body.template_text, "template_text", false),
      filter_month: shortText(body.filterMonth, 10) ?? "",
      filter_year: shortText(body.filterYear, 10) ?? "",
      send_interval: sendInterval,
      volunteers,
      results: [],
      // só dados de controle (sem chave da Evolution)
      evolution_config: { instance, modelo, church_id: churchId, skip: body.skip_already_sent !== false, motor: "whatsapp" },
    })
    .select("id")
    .single();
  if (error || !job) {
    console.error("[whatsapp] bulk_start: erro ao criar o envio:", error);
    return fail(500, "Não foi possível iniciar o envio em massa");
  }

  const evolutionUrl = (Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/+$/, "");
  const pending = runInBackground(processBulk(admin, evolutionUrl, job.id, 0));
  if (pending) await pending;
  return json({ jobId: job.id, total: volunteers.length, status: "running" });
}

async function processBulk(admin: Admin, baseUrl: string, jobId: string, offset: number): Promise<void> {
  const { data: job } = await admin.from("bulk_send_jobs").select("*").eq("id", jobId).maybeSingle();
  if (!job || job.cancelled || job.status !== "running") return;

  const cfg = (job.evolution_config || {}) as Record<string, unknown>;
  const instance = String(cfg.instance || DEFAULT_INSTANCE);
  const modelo = String(cfg.modelo || "");
  const churchId = typeof cfg.church_id === "string" ? cfg.church_id : null;
  const skip = cfg.skip !== false && modelo !== "";
  const interval = Math.min(Math.max(Number(job.send_interval) || 5, 1), 600);
  const perChunk = Math.max(1, Math.floor(BULK_CHUNK_BUDGET_S / (interval + 1)));
  const list = (Array.isArray(job.volunteers) ? job.volunteers : []) as Array<Record<string, unknown>>;
  const chunk = list.slice(offset, offset + perChunk);
  const since = todayStartManausISO();
  let sent = Number(job.sent) || 0;
  let failed = Number(job.failed) || 0;
  const results = (Array.isArray(job.results) ? job.results : []) as Array<Record<string, unknown>>;

  for (let i = 0; i < chunk.length; i++) {
    const { data: check } = await admin.from("bulk_send_jobs").select("cancelled").eq("id", jobId).maybeSingle();
    if (check?.cancelled) return;

    const v = chunk[i];
    const volunteerId = typeof v.id === "string" && UUID_RE.test(v.id) ? v.id : null;
    const base = { church_id: churchId, volunteer_id: volunteerId, modelo, job_id: jobId };

    if (skip && volunteerId) {
      const { data: prev } = await admin
        .from("whatsapp_envios")
        .select("id")
        .eq("volunteer_id", volunteerId)
        .eq("modelo", modelo)
        .eq("status", "enviado")
        .gte("enviado_em", since)
        .limit(1);
      if (prev && prev.length > 0) {
        await logEnvio(admin, { ...base, status: "pulado", erro: "ja_recebeu_hoje" });
        results.push({ id: v.id, skipped: true });
        await admin.from("bulk_send_jobs").update({ results }).eq("id", jobId);
        continue;
      }
    }

    const number = toWhatsAppNumber(v.contact);
    let ok = false;
    let erro: string | null = null;
    if (!number) {
      erro = "telefone_invalido";
    } else {
      try {
        const res = await callEvolution(admin, baseUrl, instance, "POST", `message/sendText/${instance}`, {
          number, text: String(v.message || ""),
        });
        ok = res.ok;
        if (!ok) erro = `falha_${res.status}`;
      } catch (e) {
        erro = e instanceof Error ? e.message.slice(0, 200) : "erro";
      }
    }
    if (ok) sent++;
    else {
      failed++;
      results.push({ id: v.id, error: erro });
    }
    await logEnvio(admin, { ...base, numero: number, status: ok ? "enviado" : "falhou", erro });
    await admin.from("bulk_send_jobs").update({ sent, failed, results }).eq("id", jobId);

    const isLastOfAll = offset + i + 1 >= list.length;
    if (!isLastOfAll && number) await new Promise((r) => setTimeout(r, interval * 1000));
  }

  const next = offset + chunk.length;
  if (next >= list.length) {
    await admin.from("bulk_send_jobs").update({ status: "completed" }).eq("id", jobId).eq("status", "running");
    return;
  }

  // passa o resto adiante (outra execução da função, com o segredo interno)
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
  const secret = Deno.env.get("INTERNAL_FN_SECRET") || "";
  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/whatsapp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-secret": secret },
      body: JSON.stringify({ action: "bulk_chunk", jobId, offset: next }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`encadear lote: ${res.status}`);
  } catch (e) {
    console.error("[whatsapp] bulk: erro ao continuar o envio:", e);
    await admin.from("bulk_send_jobs").update({
      status: "error",
      error_message: `O envio parou em ${next} de ${list.length}. Abra o Envio em Massa e continue com "Selecionar os que faltam".`,
    }).eq("id", jobId);
  }
}

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return fail(405, "Método não permitido");
  }

  // ── Autenticação (antes de ler o corpo) ───────────────────────
  // Chamada interna (feita pelo banco): cabeçalho x-internal-secret igual ao segredo INTERNAL_FN_SECRET.
  // Se o segredo não estiver configurado no servidor, nenhuma chamada interna é aceita.
  let internalCall = false;
  const providedSecret = req.headers.get("x-internal-secret") || "";
  if (providedSecret) {
    const expected = Deno.env.get("INTERNAL_FN_SECRET") || "";
    internalCall = Boolean(expected) && safeEqual(providedSecret, expected);
  }
  if (!internalCall) {
    const user = await getUserFromRequest(req);
    if (!user) return fail(401, "Não autorizado. Entre no sistema novamente.");
  }

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > MAX_BODY_BYTES) return fail(413, "Pedido muito grande");

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return fail(413, "Pedido muito grande");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail(400, "Pedido inválido");
    body = parsed as Record<string, unknown>;
  } catch {
    return fail(400, "Pedido inválido");
  }

  const action = typeof body.action === "string" ? body.action : "";

  // A chamada interna (banco) só pode pedir o aviso de visitante e as boas-vindas automáticas.
  if (internalCall && !["visitor_alert", "welcome_due", "bulk_chunk"].includes(action)) {
    return fail(403, "Ação não permitida para chamada interna");
  }

  const evolutionUrl = (Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/+$/, "");
  if (!evolutionUrl) return fail(500, "WhatsApp não configurado no servidor (EVOLUTION_API_URL)");

  let admin: Admin;
  try {
    admin = getAdminClient();
  } catch (e) {
    console.error("[whatsapp]", e);
    return fail(500, "Servidor sem configuração do banco");
  }

  try {
    switch (action) {
      // POST /message/sendText/{instance}  { number, text }
      case "send_text": {
        const instance = await getAllowedInstance(admin, body);
        const number = getNumber(body);
        const text = getText(body.text, "text", true);
        const result = await callEvolution(admin, evolutionUrl, instance, "POST", `message/sendText/${instance}`, { number, text });
        // Envio individual da tela de voluntários: registra para mostrar "Enviado hoje"
        if (typeof body.volunteer_id === "string" && UUID_RE.test(body.volunteer_id)) {
          const churchId = typeof body.church_id === "string" && UUID_RE.test(body.church_id) ? body.church_id : null;
          await logEnvio(admin, {
            church_id: churchId, volunteer_id: body.volunteer_id, numero: number,
            modelo: shortText(body.modelo, 80) ?? "", status: result.ok ? "enviado" : "falhou",
            erro: result.ok ? null : `falha_${result.status}`,
          });
        }
        return json(result);
      }

      // POST /message/sendMedia/{instance}  { number, mediatype, mimetype, caption, media }
      case "send_media": {
        const instance = await getAllowedInstance(admin, body);
        const number = getNumber(body);
        const media = typeof body.media === "string" ? body.media.trim() : "";
        if (!/^https?:\/\//i.test(media) || media.length > 2048) throw new InputError("Endereço da mídia inválido");
        const mediatype = typeof body.mediatype === "string" ? body.mediatype : "video";
        if (!["video", "image", "document", "audio"].includes(mediatype)) throw new InputError("Tipo de mídia inválido");
        const mimetype = typeof body.mimetype === "string" && /^[\w.+-]+\/[\w.+-]+$/.test(body.mimetype)
          ? body.mimetype
          : "video/mp4";
        const caption = getText(body.caption, "caption", false);
        const payload: Record<string, unknown> = { number, mediatype, mimetype, caption, media };
        if (typeof body.fileName === "string" && body.fileName.length <= 200) payload.fileName = body.fileName;
        return json(await callEvolution(admin, evolutionUrl, instance, "POST", `message/sendMedia/${instance}`, payload));
      }

      // GET /instance/fetchInstances (devolve só a instância pedida, sem tokens)
      case "fetch_instances": {
        const instance = await getAllowedInstance(admin, body);
        return json(await fetchInstanceInfo(admin, evolutionUrl, instance));
      }

      // GET /instance/connectionState/{instance}
      case "connection_state": {
        const instance = await getAllowedInstance(admin, body);
        return json(await callEvolution(admin, evolutionUrl, instance, "GET", `instance/connectionState/${instance}`));
      }

      // GET /instance/connect/{instance}  (QR Code)
      case "connect": {
        const instance = await getAllowedInstance(admin, body);
        return json(await callEvolution(admin, evolutionUrl, instance, "GET", `instance/connect/${instance}`));
      }

      // POST /instance/create  { instanceName, qrcode: true }
      case "create_instance": {
        const instance = await getAllowedInstance(admin, body);
        const payload: Record<string, unknown> = { instanceName: instance, qrcode: true };
        if (typeof body.integration === "string" && /^[A-Z_-]{1,40}$/.test(body.integration)) {
          payload.integration = body.integration;
        }
        return json(await callEvolution(admin, evolutionUrl, instance, "POST", "instance/create", payload));
      }

      // DELETE /instance/logout/{instance}
      case "logout": {
        const instance = await getAllowedInstance(admin, body);
        return json(await callEvolution(admin, evolutionUrl, instance, "DELETE", `instance/logout/${instance}`));
      }

      // DELETE /instance/delete/{instance}
      case "delete_instance": {
        const instance = await getAllowedInstance(admin, body);
        return json(await callEvolution(admin, evolutionUrl, instance, "DELETE", `instance/delete/${instance}`));
      }

      // Diz se a igreja tem uma chave própria salva (sem mostrar a chave).
      case "key_status": {
        const churchId = typeof body.church_id === "string" ? body.church_id : "";
        if (!UUID_RE.test(churchId)) throw new InputError("church_id inválido");
        const { data, error } = await admin
          .from("church_settings")
          .select("evolution_apikey")
          .eq("church_id", churchId)
          .limit(1);
        if (error) return fail(500, "Erro ao ler configurações");
        const hasSavedKey = Boolean((data?.[0]?.evolution_apikey || "").trim());
        return json({ ok: true, status: 200, data: { has_saved_key: hasSavedKey } });
      }

      // Aviso ao WhatsApp da igreja: visitante novo sem coordenador.
      case "visitor_alert": {
        const visitorId = typeof body.visitor_id === "string" ? body.visitor_id : "";
        return await handleVisitorAlert(admin, evolutionUrl, visitorId);
      }

      // Boas-vindas 1 hora depois do cadastro (chamada pelo banco a cada minuto).
      // A equipe logada também pode chamar com dry_run para ver a fila.
      case "welcome_due": {
        const dryRun = body.dry_run === true;
        if (!internalCall && !dryRun) return fail(403, "Ação não permitida");
        return await handleWelcomeDue(admin, evolutionUrl, dryRun);
      }

      // Envio em massa (tela de Voluntários). Campos: volunteers[{ id, name, contact, message }],
      //   template_id, church_id, sendInterval, skip_already_sent, evolution_instance, filterMonth,
      //   filterYear, template_text. Cada mensagem fica registrada em whatsapp_envios.
      case "bulk_start": {
        return await handleBulkStart(admin, body);
      }

      // Continuação do envio em massa (só chamada interna, feita pela própria função).
      case "bulk_chunk": {
        if (!internalCall) return fail(403, "Ação não permitida");
        const jobId = typeof body.jobId === "string" ? body.jobId : "";
        const offset = Number(body.offset);
        if (!UUID_RE.test(jobId) || !Number.isInteger(offset) || offset < 0) throw new InputError("Pedido inválido");
        const pending = runInBackground(processBulk(admin, evolutionUrl, jobId, offset));
        if (pending) await pending;
        return json({ ok: true });
      }

      // Andamento do envio em massa: mesmos campos que o GET ?jobId= da bulk-notify devolve.
      case "bulk_status": {
        const jobId = typeof body.jobId === "string" ? body.jobId : "";
        if (!UUID_RE.test(jobId)) throw new InputError("jobId inválido");
        const { data, error } = await admin
          .from("bulk_send_jobs")
          .select("id, status, total, sent, failed, cancelled, updated_at, error_message")
          .eq("id", jobId)
          .maybeSingle();
        if (error) {
          console.error("[whatsapp] bulk_status: erro ao ler o job:", error);
          return fail(500, "Erro ao consultar o envio");
        }
        if (!data) return json({ error: "Job não encontrado" }, 404);
        return json(data);
      }

      // Cancela o envio em massa: o mesmo que o DELETE ?jobId= da bulk-notify faz
      // (a bulk-notify confere "cancelled" antes de cada mensagem).
      case "bulk_cancel": {
        const jobId = typeof body.jobId === "string" ? body.jobId : "";
        if (!UUID_RE.test(jobId)) throw new InputError("jobId inválido");
        const { error } = await admin
          .from("bulk_send_jobs")
          .update({ cancelled: true, status: "cancelled" })
          .eq("id", jobId);
        if (error) {
          console.error("[whatsapp] bulk_cancel: erro ao cancelar o job:", error);
          return fail(500, "Erro ao cancelar o envio");
        }
        return json({ success: true });
      }

      default:
        return fail(400, "Ação desconhecida");
    }
  } catch (e) {
    if (e instanceof InputError) return fail(e.status, e.message);
    console.error("[whatsapp] Erro inesperado:", e);
    return fail(500, "Erro inesperado no servidor");
  }
}

// Qualquer erro fora do previsto também volta com os cabeçalhos de CORS.
Deno.serve(async (req: Request) => {
  try {
    return await handle(req);
  } catch (e) {
    console.error("[whatsapp] Erro inesperado (fora das ações):", e);
    return fail(500, "Erro inesperado no servidor");
  }
});
