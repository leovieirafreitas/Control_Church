const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const fs = require('fs');
const path = require('path');

// As chaves do R2 NÃO ficam mais no código. Rode assim:
//   R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... node upload_to_flashfill_r2.cjs
function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta a variável de ambiente ${name}. Exemplo: ${name}=... node upload_to_flashfill_r2.cjs`);
    process.exit(1);
  }
  return value;
}

const R2_ACCOUNT_ID = requireEnv('R2_ACCOUNT_ID');
const R2_ACCESS_KEY_ID = requireEnv('R2_ACCESS_KEY_ID');
const R2_SECRET_ACCESS_KEY = requireEnv('R2_SECRET_ACCESS_KEY');
const R2_BUCKET_NAME = 'flashfill';

const r2Client = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  },
});

const videosDir = 'c:\\Users\\FELIPE BARROSO\\Documents\\SDKAFTERGRADIENTE\\VIDEOS';

async function uploadVideos() {
  try {
    const files = fs.readdirSync(videosDir);
    for (const file of files) {
      if (!file.match(/\.(mp4|mov|avi|wmv|flv|mkv)$/i)) continue;
      
      const filePath = path.join(videosDir, file);
      const fileStream = fs.createReadStream(filePath);
      
      console.log(`Uploading ${file} to bucket ${R2_BUCKET_NAME}...`);
      
      const command = new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: file,
        Body: fileStream,
        ContentType: 'video/mp4',
      });
      
      await r2Client.send(command);
      console.log(`Successfully uploaded ${file}!`);
    }
    console.log('All videos uploaded successfully.');
  } catch (error) {
    console.error('Error uploading videos:', error);
  }
}

uploadVideos();
