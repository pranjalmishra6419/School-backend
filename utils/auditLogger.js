const AuditLog = require('../models/AuditLog');

const logAudit = async (req, { action, module, targetId = '', summary = '' }) => {
  try {
    await AuditLog.create({
      userId: req.user?._id,
      userName: req.user?.name || 'System',
      userRole: req.user?.role || 'System',
      action,
      module,
      targetId: String(targetId || ''),
      summary,
      ip: req.ip || req.headers['x-forwarded-for'] || 'unknown',
    });
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
};

module.exports = logAudit;
