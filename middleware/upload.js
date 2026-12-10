const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');

const uploadDir = path.join(__dirname, '..', 'uploads');

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: 4 * 1024 * 1024 },
});

const saveUploadedFile = async (file, folder = 'school-erp') => {
  if (!file) return null;

  if (isCloudinaryConfigured()) {
    try {
      const base64 = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
      const result = await cloudinary.uploader.upload(base64, {
        folder,
        resource_type: 'auto',
      });
      return {
        url: result.secure_url,
        publicId: result.public_id,
        storage: 'cloudinary',
      };
    } catch (cloudErr) {
      if (process.env.VERCEL) {
        throw new Error(`Cloudinary upload failed: ${cloudErr.message}`);
      }
      console.warn('Cloudinary upload fallback to local storage:', cloudErr.message);
    }
  }

  if (process.env.VERCEL) {
    throw new Error(
      'Cloudinary environment variables (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are required for photo uploads on Vercel.'
    );
  }

  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  const ext = path.extname(file.originalname) || '.bin';
  const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
  const fullPath = path.join(uploadDir, safeName);
  fs.writeFileSync(fullPath, file.buffer);
  return {
    url: `/uploads/${safeName}`,
    publicId: safeName,
    storage: 'local',
  };
};

module.exports = { upload, saveUploadedFile };
