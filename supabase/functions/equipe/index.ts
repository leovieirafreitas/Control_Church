// Função "equipe": administradores do sistema (quem entra no sistema de gestão).
// Publicar com verify_jwt = false: a própria função confere quem está chamando.
//
// Só quem já está logado no sistema usa. Ações (POST JSON { action, ... }):
//   list                         -> { users: [{ id, email, name, created_at, last_sign_in_at, invited_by, invited_at, me }] }
//   invite  { email, name }      -> cria a conta JÁ APROVADA e manda o e-mail de convite (link abre o login com o e-mail)
//   resend  { email }            -> manda o e-mail de convite de novo
//   remove  { user_id }          -> remove o acesso (não dá para remover a si mesmo nem o último administrador)
// O e-mail sai pelo Resend, pela função do banco equipe_email_convite (chave no cofre).

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const fail = (status: number, error: string) => json({ error }, status);

// deno-lint-ignore no-explicit-any
type Admin = any;

function adminClient(): Admin {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function currentUser(req: Request) {
  const m = (req.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.getUser(m[1].trim());
  if (error || !data?.user || (data.user as { is_anonymous?: boolean }).is_anonymous) return null;
  return data.user;
}

async function allUsers(admin: Admin) {
  const users: Array<Record<string, unknown>> = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    users.push(...(data?.users || []));
    if (!data?.users || data.users.length < 200) break;
  }
  return users;
}

async function sendInvite(admin: Admin, email: string, name: string, by: string) {
  const { data, error } = await admin.rpc("equipe_email_convite", { p_email: email, p_nome: name, p_por: by });
  if (error) console.error("[equipe] erro ao mandar convite:", error);
  return !error && data === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return fail(405, "Método não permitido");

  const me = await currentUser(req);
  if (!me) return fail(401, "Não autorizado. Entre no sistema novamente.");

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail(400, "Pedido inválido");
  }
  const admin = adminClient();
  const myName = String((me.user_metadata as Record<string, unknown> | undefined)?.name || me.email || "");

  try {
    switch (body.action) {
      case "list": {
        const users = await allUsers(admin);
        return json({
          users: users
            .filter((u) => !u.is_anonymous)
            .map((u) => {
              const meta = (u.user_metadata || {}) as Record<string, unknown>;
              return {
                id: u.id,
                email: u.email,
                name: typeof meta.name === "string" ? meta.name : "",
                created_at: u.created_at,
                last_sign_in_at: u.last_sign_in_at || null,
                invited_by: typeof meta.invited_by === "string" ? meta.invited_by : null,
                invited_at: typeof meta.invited_at === "string" ? meta.invited_at : null,
                me: u.id === me.id,
              };
            })
            .sort((a, b) => String(a.email).localeCompare(String(b.email))),
        });
      }

      case "invite": {
        const email = String(body.email || "").trim().toLowerCase();
        const name = String(body.name || "").trim().replace(/\s+/g, " ").slice(0, 120);
        if (!EMAIL_RE.test(email) || email.length > 254) return fail(400, "Confira o e-mail.");
        const users = await allUsers(admin);
        const exists = users.find((u) => String(u.email || "").toLowerCase() === email);
        if (exists) {
          const sent = await sendInvite(admin, email, name, myName);
          return json({ ok: true, already: true, sent });
        }
        const { error } = await admin.auth.admin.createUser({
          email,
          email_confirm: true, // já aprovado: entra com o código por e-mail
          user_metadata: { name, invited_by: myName, invited_at: new Date().toISOString() },
        });
        if (error) {
          console.error("[equipe] erro ao criar conta:", error);
          return fail(500, "Não foi possível criar o acesso.");
        }
        const sent = await sendInvite(admin, email, name, myName);
        return json({ ok: true, sent });
      }

      case "resend": {
        const email = String(body.email || "").trim().toLowerCase();
        if (!EMAIL_RE.test(email)) return fail(400, "Confira o e-mail.");
        const users = await allUsers(admin);
        const u = users.find((x) => String(x.email || "").toLowerCase() === email);
        if (!u) return fail(404, "Esse e-mail não tem acesso ao sistema.");
        const meta = (u.user_metadata || {}) as Record<string, unknown>;
        const sent = await sendInvite(admin, email, typeof meta.name === "string" ? meta.name : "", myName);
        return json({ ok: true, sent });
      }

      case "remove": {
        const id = String(body.user_id || "");
        if (!UUID_RE.test(id)) return fail(400, "Pedido inválido");
        if (id === me.id) return fail(400, "Você não pode remover o seu próprio acesso.");
        const users = await allUsers(admin);
        if (!users.some((u) => u.id === id)) return fail(404, "Administrador não encontrado.");
        if (users.filter((u) => !u.is_anonymous).length <= 1) return fail(400, "O sistema precisa de pelo menos um administrador.");
        const { error } = await admin.auth.admin.deleteUser(id);
        if (error) {
          console.error("[equipe] erro ao remover:", error);
          return fail(500, "Não foi possível remover o acesso.");
        }
        return json({ ok: true });
      }

      default:
        return fail(400, "Ação desconhecida");
    }
  } catch (e) {
    console.error("[equipe] erro inesperado:", e);
    return fail(500, "Erro no servidor. Tente de novo.");
  }
});
