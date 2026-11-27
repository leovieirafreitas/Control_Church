const https = require('https');

// A chave do Google NÃO fica mais no código. Rode assim:
//   GOOGLE_MAPS_API_KEY=... node scratch/test_google_api.cjs
const API_KEY = process.env.GOOGLE_MAPS_API_KEY;
if (!API_KEY) {
  console.error('Falta a variável de ambiente GOOGLE_MAPS_API_KEY. Exemplo: GOOGLE_MAPS_API_KEY=... node scratch/test_google_api.cjs');
  process.exit(1);
}
const neighborhood = 'Cidade Nova, Manaus, Amazonas';
const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(neighborhood)}&key=${API_KEY}`;

console.log(`Testing Google Maps Geocoding API for: ${neighborhood}...`);

https.get(url, (res) => {
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => {
    const json = JSON.parse(data);
    if (json.status === 'OK') {
      console.log('✅ API is WORKING!');
      console.log('Result:', json.results[0].formatted_address);
      console.log('Location:', json.results[0].geometry.location);
    } else {
      console.log('❌ API Error:', json.status);
      if (json.error_message) console.log('Message:', json.error_message);
    }
  });
}).on('error', (err) => {
  console.log('Error:', err.message);
});
