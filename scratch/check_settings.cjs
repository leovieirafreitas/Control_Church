const { createClient } = require('@supabase/supabase-js');

// Nenhuma chave fica no código. Rode assim:
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_KEY=... node scratch/check_settings.cjs
function requireEnv(names) {
  for (const name of names) {
    if (process.env[name]) return process.env[name];
  }
  console.error(`Falta a variável de ambiente ${names[0]}. Exemplo: ${names[0]}=... node scratch/check_settings.cjs`);
  process.exit(1);
}

const supabaseUrl = requireEnv(['SUPABASE_URL', 'VITE_SUPABASE_URL']);
const supabaseKey = requireEnv(['SUPABASE_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'VITE_SUPABASE_ANON_KEY']);

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkSettings() {
  const { data, error } = await supabase.from('church_settings').select('*');
  if (error) console.error(error);
  else console.log(JSON.stringify(data, null, 2));
}

checkSettings();
