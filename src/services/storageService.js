const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');

const isR2Configured = Boolean(
  process.env.R2_ACCOUNT_ID &&
  process.env.R2_ACCESS_KEY_ID &&
  process.env.R2_SECRET_ACCESS_KEY &&
  process.env.R2_BUCKET_NAME &&
  process.env.R2_PUBLIC_URL
);

const s3Client = isR2Configured
  ? new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    })
  : null;

const uploadFile = async (file, folder = 'general') => {
  const ext = path.extname(file.originalname).toLowerCase() || '.bin';
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const key = `${folder}/${uniqueName}`;

  if (isR2Configured) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
      })
    );
    const baseUrl = process.env.R2_PUBLIC_URL.replace(/\/$/, '');
    return `${baseUrl}/${key}`;
  }

  // Local dev fallback (until R2 keys are added to .env)
  const localDir = path.join(__dirname, '../../public/uploads', folder);
  fs.mkdirSync(localDir, { recursive: true });
  fs.writeFileSync(path.join(localDir, uniqueName), file.buffer);
  return `/uploads/${key}`;
};

module.exports = { uploadFile };