const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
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
      console.warn('Cloudinary upload fallback to local storage:', cloudErr.message);
    }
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
