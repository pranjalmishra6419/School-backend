const express = require('express');
const User = require('../models/User');
const Settings = require('../models/Settings');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

// Strictly Super Admin ONLY
const requireSuperAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'Super Admin') {
    return res.status(403).json({ message: 'Only Super Admin can access this directory' });
  }
  next();
};

router.use(requireSuperAdmin);

router.get('/', async (req, res) => {
  try {
    const [settings, users] = await Promise.all([
      Settings.findOne().select('showCredentialsDirectory').lean(),
      User.find()
        .select('name email phone role status directoryPassword createdAt')
        .sort({ role: 1, name: 1 })
        .lean(),
    ]);
    res.json({
      enabled: settings?.showCredentialsDirectory !== false,
      users,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.patch('/toggle', async (req, res) => {
  try {
    let settings = await Settings.findOne();
    if (!settings) settings = await Settings.create({});
    const nextVal =
      req.body.enabled !== undefined ? Boolean(req.body.enabled) : !settings.showCredentialsDirectory;
    settings.showCredentialsDirectory = nextVal;
    await settings.save();
    res.json({ enabled: settings.showCredentialsDirectory });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete('/clear-passwords', async (req, res) => {
  try {
    await User.updateMany({}, { $set: { directoryPassword: '' } });
    res.json({ message: 'Cleared stored directory passwords' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
