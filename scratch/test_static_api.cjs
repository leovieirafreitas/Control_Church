const https = require('https');

// A chave do Google NÃO fica mais no código. Rode assim:
//   GOOGLE_MAPS_API_KEY=... node scratch/test_static_api.cjs
const API_KEY = process.env.GOOGLE_MAPS_API_KEY;
if (!API_KEY) {
  console.error('Falta a variável de ambiente GOOGLE_MAPS_API_KEY. Exemplo: GOOGLE_MAPS_API_KEY=... node scratch/test_static_api.cjs');
  process.exit(1);
}
const url = `https://maps.googleapis.com/maps/api/staticmap?center=-3.100,-60.000&zoom=13&size=600x300&maptype=roadmap&key=${API_KEY}`;

console.log('Testing Google Maps Static API...');

https.get(url, (res) => {
  console.log('Status Code:', res.statusCode);
  console.log('Content-Type:', res.headers['content-type']);
  
  if (res.statusCode === 200) {
    console.log('✅ Static Maps API is WORKING!');
  } else {
    let data = '';
    res.on('data', (chunk) => data += chunk);
    res.on('end', () => {
      console.log('❌ API Error:', data);
    });
  }
}).on('error', (err) => {
  console.log('Error:', err.message);
});
