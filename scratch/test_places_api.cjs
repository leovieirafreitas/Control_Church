const https = require('https');

// A chave do Google NÃO fica mais no código. Rode assim:
//   GOOGLE_MAPS_API_KEY=... node scratch/test_places_api.cjs
const API_KEY = process.env.GOOGLE_MAPS_API_KEY;
if (!API_KEY) {
  console.error('Falta a variável de ambiente GOOGLE_MAPS_API_KEY. Exemplo: GOOGLE_MAPS_API_KEY=... node scratch/test_places_api.cjs');
  process.exit(1);
}
const query = 'Cidade Nova, Manaus';
const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&key=${API_KEY}`;

console.log(`Testing Google Places API for: ${query}...`);

https.get(url, (res) => {
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => {
    const json = JSON.parse(data);
    if (json.status === 'OK') {
      console.log('✅ Places API is WORKING!');
      console.log('Result:', json.results[0].formatted_address);
    } else {
      console.log('❌ API Error:', json.status);
      if (json.error_message) console.log('Message:', json.error_message);
    }
  });
}).on('error', (err) => {
  console.log('Error:', err.message);
});
