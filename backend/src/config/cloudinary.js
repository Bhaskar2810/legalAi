import path from 'path';
import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';
import { ApiError } from '../utils/ApiError.js';

export const isCloudinaryConfigured = () => {
  return Boolean(
    env.cloudinary.cloudName &&
      env.cloudinary.apiKey &&
      env.cloudinary.apiSecret
  );
};

export const ensureCloudinaryConfigured = () => {
  if (!isCloudinaryConfigured()) {
    throw new ApiError(
      500,
      'Cloudinary credentials are not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env.'
    );
  }

  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
};

export const uploadBufferToCloudinary = (buffer, originalName, caseId) => {
  ensureCloudinaryConfigured();

  const ext = path.extname(originalName).replace('.', '').toLowerCase() || 'pdf';
  const baseName = path
    .basename(originalName, path.extname(originalName))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 60);
  const publicId = `legalflow/cases/${caseId}/${Date.now()}-${baseName}.${ext}`;

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: 'raw',
        type: 'authenticated',
        public_id: publicId,
        overwrite: false,
      },
      (error, result) => {
        if (error) {
          return reject(new ApiError(502, `Cloudinary upload failed: ${error.message}`));
        }
        return resolve(result);
      }
    );

    uploadStream.end(buffer);
  });
};

export const generateSignedDocumentUrl = (publicId, fileName, resourceType = 'raw') => {
  ensureCloudinaryConfigured();
  const ext = path.extname(fileName).replace('.', '').toLowerCase() || 'pdf';
  const expiresAt = Math.floor(Date.now() / 1000) + 15 * 60;

  return cloudinary.utils.private_download_url(publicId, ext, {
    resource_type: resourceType,
    type: 'authenticated',
    expires_at: expiresAt,
  });
};

export const deleteFromCloudinary = async (publicId, resourceType = 'raw') => {
  if (!isCloudinaryConfigured() || !publicId) return null;
  ensureCloudinaryConfigured();
  return cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    type: 'authenticated',
  });
};
