const { createClient } = require('@supabase/supabase-js');

// Nenhuma chave fica no código. Rode assim:
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_KEY=... node scratch/update_settings.cjs
function requireEnv(names) {
  for (const name of names) {
    if (process.env[name]) return process.env[name];
  }
  console.error(`Falta a variável de ambiente ${names[0]}. Exemplo: ${names[0]}=... node scratch/update_settings.cjs`);
  process.exit(1);
}

const supabaseUrl = requireEnv(['SUPABASE_URL', 'VITE_SUPABASE_URL']);
const supabaseKey = requireEnv(['SUPABASE_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'VITE_SUPABASE_ANON_KEY']);

const supabase = createClient(supabaseUrl, supabaseKey);

async function updateSettings() {
  const settings = [
    {
      church_id: 'adb377c5-7d22-400e-b1bc-e8deb3fae0e1',
      evolution_instance: 'Control_Church',
      evolution_apikey: requireEnv(['EVOLUTION_API_KEY']),
      updated_at: new Date().toISOString()
    }
  ];

  const { error } = await supabase.from('church_settings').upsert(settings, { onConflict: 'church_id' });
  if (error) console.error('Erro:', error);
  else console.log('Configurações atualizadas para Cidade Nova!');
}

updateSettings();
