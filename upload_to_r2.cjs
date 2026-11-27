const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const fs = require('fs');
const path = require('path');

// As chaves do R2 NÃO ficam mais no código. Rode assim:
//   R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... node upload_to_r2.cjs "caminho/do/video.mp4"
function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta a variável de ambiente ${name}. Exemplo: ${name}=... node upload_to_r2.cjs "video.mp4"`);
    process.exit(1);
  }
  return value;
}

const accountId = requireEnv('R2_ACCOUNT_ID');
const accessKeyId = requireEnv('R2_ACCESS_KEY_ID');
const secretAccessKey = requireEnv('R2_SECRET_ACCESS_KEY');
const bucketName = process.env.R2_BUCKET_NAME || 'controlchurch';
const videoFilePath = process.argv[2] || process.env.VIDEO_FILE || 'c:\\Users\\FELIPE BARROSO\\Documents\\Control_Churh\\VIDEO_\\WhatsApp Video 2026-05-28 at 12.23.59.mp4';

const s3Client = new S3Client({
  region: 'auto',
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId,
    secretAccessKey,
  },
});

async function uploadVideo() {
  try {
    const fileStream = fs.createReadStream(videoFilePath);
    const fileName = path.basename(videoFilePath);

    console.log(`Uploading ${fileName} to bucket ${bucketName}...`);

    const uploadParams = {
      Bucket: bucketName,
      Key: fileName,
      Body: fileStream,
      ContentType: 'video/mp4',
    };

    const command = new PutObjectCommand(uploadParams);
    const response = await s3Client.send(command);
    
    console.log('Upload successful!', response);
  } catch (err) {
    console.error('Error uploading file:', err);
  }
}

uploadVideo();
