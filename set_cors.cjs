const { S3Client, PutBucketCorsCommand } = require('@aws-sdk/client-s3');

// As chaves do R2 NÃO ficam mais no código. Rode assim:
//   R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... node set_cors.cjs
function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta a variável de ambiente ${name}. Exemplo: ${name}=... node set_cors.cjs`);
    process.exit(1);
  }
  return value;
}

const accountId = requireEnv('R2_ACCOUNT_ID');
const accessKeyId = requireEnv('R2_ACCESS_KEY_ID');
const secretAccessKey = requireEnv('R2_SECRET_ACCESS_KEY');
const bucketName = process.env.R2_BUCKET_NAME || 'controlchurch';

const s3Client = new S3Client({
  region: 'auto',
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId,
    secretAccessKey,
  },
});

async function setCors() {
  try {
    const params = {
      Bucket: bucketName,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedHeaders: ['*'],
            AllowedMethods: ['GET', 'HEAD', 'PUT', 'POST', 'DELETE'],
            AllowedOrigins: ['*'],
            ExposeHeaders: ['ETag', 'Content-Length'],
            MaxAgeSeconds: 3000
          }
        ]
      }
    };

    const command = new PutBucketCorsCommand(params);
    const response = await s3Client.send(command);
    console.log('CORS set successfully:', response);
  } catch (err) {
    console.error('Error setting CORS:', err);
  }
}

setCors();
