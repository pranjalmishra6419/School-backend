const express = require('express');
const { protect } = require('../middleware/auth');
const { upload, saveUploadedFile } = require('../middleware/upload');

const router = express.Router();

router.post('/', protect, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }
    const folder = req.body.folder || 'school-erp';
    const result = await saveUploadedFile(req.file, folder);
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
