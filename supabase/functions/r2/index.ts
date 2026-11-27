// Edge Function "r2"
// Lista, envia e apaga arquivos (vídeos/imagens) do bucket R2 sem expor as chaves no navegador.
//
// Publicar com verify_jwt = false (a própria função confere o usuário logado):
//   supabase functions deploy r2 --no-verify-jwt
// Só usuário logado (Authorization: Bearer <access_token>) pode usar.
//
// IMPORTANTE: qualquer conta do Supabase Auth passa na checagem de "usuário logado". Por isso o
// cadastro de contas novas ("Allow new users to sign up") e o login anônimo precisam estar
// DESLIGADOS no painel do Supabase (Authentication). Reforço opcional: segredo STAFF_EMAILS.
//
// Segredos usados: SUPABASE_URL, SUPABASE_ANON_KEY, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
//                  R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL.
//                  STAFF_EMAILS (opcional): e-mails da equipe separados por vírgula. Se preenchido,
//                  só esses e-mails (ou contas com app_metadata.role "admin"/"staff") usam a função.
//
// Pedido: POST JSON { action, ...campos }
//   list                                  -> { objects: [{ key, size, lastModified, url }] }
//   presign_put { filename, contentType } -> { uploadUrl, publicUrl, key }  (PUT direto do navegador, vale 1 hora)
//   delete { key } ou { url }             -> resposta do R2
// Resposta: { ok, status, data }

import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1.0.20";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_BODY_BYTES = 16 * 1024;
const PRESIGN_EXPIRES_SECONDS = 3600;
const MAX_LIST_PAGES = 20;
const CONTENT_TYPE_RE = /^(video|image)\/[A-Za-z0-9.+-]{1,60}$/;

class InputError extends Error {}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function fail(status: number, error: string): Response {
  return json({ ok: false, status, data: null, error }, status);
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
  if ((data.user as { is_anonymous?: boolean }).is_anonymous) return null;
  if (!isStaff(data.user)) return null;
  return data.user;
}

// Reforço contra contas criadas por fora da tela de login (mesma regra da função "whatsapp"):
// com o segredo STAFF_EMAILS preenchido, só passam esses e-mails ou contas com
// app_metadata.role "admin"/"staff" (app_metadata só é alterado pelo painel ou pela service role).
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

type R2Config = {
  client: AwsClient;
  bucketUrl: string; // https://<conta>.r2.cloudflarestorage.com/<bucket>
  publicUrl: string; // https://cdn.chamachurch.com.br
};

function getR2Config(): R2Config | null {
  const accountId = (Deno.env.get("R2_ACCOUNT_ID") || "").trim();
  const accessKeyId = (Deno.env.get("R2_ACCESS_KEY_ID") || "").trim();
  const secretAccessKey = (Deno.env.get("R2_SECRET_ACCESS_KEY") || "").trim();
  const bucket = (Deno.env.get("R2_BUCKET_NAME") || "").trim();
  const publicUrl = (Deno.env.get("R2_PUBLIC_URL") || "").trim().replace(/\/+$/, "");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) return null;
  if (!/^[A-Za-z0-9]+$/.test(accountId) || !/^[a-z0-9][a-z0-9.-]{1,62}$/.test(bucket)) return null;

  return {
    client: new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" }),
    bucketUrl: `https://${accountId}.r2.cloudflarestorage.com/${bucket}`,
    publicUrl,
  };
}

// Mesma codificação usada pelo AWS SigV4 (cada parte do caminho).
function encodeKeyPath(key: string): string {
  return key
    .split("/")
    .map((part) => encodeURIComponent(part).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()))
    .join("/");
}

// Mesmo formato de endereço público que o sistema já usava (e que está salvo em visitor_video_url).
function publicUrlFor(cfg: R2Config, key: string): string {
  return `${cfg.publicUrl}/${encodeURIComponent(key)}`;
}

function validateKey(key: string): string {
  if (typeof key !== "string") throw new InputError("Arquivo inválido");
  const clean = key.trim();
  if (!clean || clean.length > 1024) throw new InputError("Arquivo inválido");
  if (clean.includes("..") || clean.startsWith("/") || clean.includes("\\")) throw new InputError("Arquivo inválido");
  // deno-lint-ignore no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(clean)) throw new InputError("Arquivo inválido");
  return clean;
}

function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_m, e: string) => {
    if (e === "amp") return "&";
    if (e === "lt") return "<";
    if (e === "gt") return ">";
    if (e === "quot") return '"';
    if (e === "apos") return "'";
    const code = e.startsWith("#x") ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    try {
      return String.fromCodePoint(code);
    } catch {
      return "";
    }
  });
}

function xmlTag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decodeXml(m[1]) : null;
}

async function readBody(res: Response): Promise<unknown> {
  const raw = await res.text();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    // Erros do R2 vêm em XML: devolve só o código e a mensagem.
    const code = xmlTag(raw, "Code");
    const message = xmlTag(raw, "Message");
    return code || message ? { code, message } : raw.slice(0, 500);
  }
}

async function listObjects(cfg: R2Config): Promise<Response> {
  const objects: Array<{ key: string; size: number; lastModified: string | null; url: string }> = [];
  let continuationToken: string | null = null;

  for (let page = 0; page < MAX_LIST_PAGES; page++) {
    const url = new URL(cfg.bucketUrl);
    url.searchParams.set("list-type", "2");
    url.searchParams.set("max-keys", "1000");
    if (continuationToken) url.searchParams.set("continuation-token", continuationToken);

    const res = await cfg.client.fetch(url.toString(), { method: "GET" });
    if (!res.ok) {
      const data = await readBody(res);
      console.error("[r2] Erro ao listar:", res.status, data);
      return json({ ok: false, status: res.status, data });
    }

    const xml = await res.text();
    const blocks = xml.match(/<Contents>[\s\S]*?<\/Contents>/g) || [];
    for (const block of blocks) {
      const key = xmlTag(block, "Key");
      if (!key) continue;
      objects.push({
        key,
        size: Number(xmlTag(block, "Size") || 0),
        lastModified: xmlTag(block, "LastModified"),
        url: publicUrlFor(cfg, key),
      });
    }

    const truncated = (xmlTag(xml, "IsTruncated") || "").trim() === "true";
    continuationToken = truncated ? xmlTag(xml, "NextContinuationToken") : null;
    if (!continuationToken) break;
  }

  return json({ ok: true, status: 200, data: { objects } });
}

async function presignPut(cfg: R2Config, body: Record<string, unknown>): Promise<Response> {
  const contentType = typeof body.contentType === "string" ? body.contentType.trim().toLowerCase() : "";
  if (!CONTENT_TYPE_RE.test(contentType)) {
    throw new InputError("Só é possível enviar vídeos ou imagens");
  }

  // Extensão: a do nome do arquivo (se for simples), senão a do tipo.
  const filename = typeof body.filename === "string" ? body.filename : "";
  let ext = filename.includes(".") ? filename.split(".").pop()!.toLowerCase() : "";
  if (!/^[a-z0-9]{1,8}$/.test(ext)) {
    ext = (contentType.split("/")[1] || "").replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
  }

  // Nome do arquivo criado no servidor (mesmo padrão de antes para vídeos).
  const prefix = contentType.startsWith("video/") ? "video_boas_vindas" : "imagem";
  const key = `${prefix}_${Date.now()}.${ext}`;

  const url = new URL(`${cfg.bucketUrl}/${encodeKeyPath(key)}`);
  url.searchParams.set("X-Amz-Expires", String(PRESIGN_EXPIRES_SECONDS));

  const signed = await cfg.client.sign(url.toString(), {
    method: "PUT",
    headers: { "Content-Type": contentType },
    aws: { signQuery: true, allHeaders: true },
  });

  return json({
    ok: true,
    status: 200,
    data: { uploadUrl: signed.url, publicUrl: publicUrlFor(cfg, key), key, contentType, expiresIn: PRESIGN_EXPIRES_SECONDS },
  });
}

async function deleteObject(cfg: R2Config, body: Record<string, unknown>): Promise<Response> {
  let key = "";
  if (typeof body.key === "string" && body.key) {
    key = body.key;
  } else if (typeof body.url === "string" && body.url) {
    const prefix = `${cfg.publicUrl}/`;
    if (!body.url.startsWith(prefix)) throw new InputError("Esse arquivo não é do sistema");
    const rest = body.url.slice(prefix.length).split(/[?#]/)[0];
    try {
      key = decodeURIComponent(rest);
    } catch {
      throw new InputError("Arquivo inválido");
    }
  } else {
    throw new InputError("Informe o arquivo a apagar");
  }

  key = validateKey(key);
  const res = await cfg.client.fetch(`${cfg.bucketUrl}/${encodeKeyPath(key)}`, { method: "DELETE" });
  const data = await readBody(res);
  if (!res.ok) console.error("[r2] Erro ao apagar:", res.status, data);
  return json({ ok: res.ok, status: res.status, data: data ?? { key } });
}

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return fail(405, "Método não permitido");
  }

  // Autenticação antes de ler o corpo: só usuário logado.
  const user = await getUserFromRequest(req);
  if (!user) return fail(401, "Não autorizado. Entre no sistema novamente.");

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

  const cfg = getR2Config();
  if (!cfg) return fail(500, "Armazenamento de arquivos não configurado no servidor");

  try {
    switch (body.action) {
      case "list":
        return await listObjects(cfg);
      case "presign_put":
        return await presignPut(cfg, body);
      case "delete":
        return await deleteObject(cfg, body);
      default:
        return fail(400, "Ação desconhecida");
    }
  } catch (e) {
    if (e instanceof InputError) return fail(400, e.message);
    console.error("[r2] Erro inesperado:", e);
    return fail(500, "Erro inesperado no servidor");
  }
}

// Qualquer erro fora do previsto também volta com os cabeçalhos de CORS.
Deno.serve(async (req: Request) => {
  try {
    return await handle(req);
  } catch (e) {
    console.error("[r2] Erro inesperado (fora das ações):", e);
    return fail(500, "Erro inesperado no servidor");
  }
});
