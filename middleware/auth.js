const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RolePermission = require('../models/RolePermission');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const Staff = require('../models/Staff');
const { DEFAULT_ROLE_PERMISSIONS, FEE_COLLECTOR_ROLES } = require('../config/permissions');

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Not authorized, token missing' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'school_erp_secret');
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({ message: 'User no longer exists' });
    }
    if (user.status === 'Blocked') {
      return res.status(403).json({ message: 'Your account is blocked. Contact administrator.' });
    }

    // Immediate revocation if a linked Student / Teacher / Staff profile was deleted or deactivated
    if (user.role === 'Student') {
      const student = user.linkedProfileId
        ? await Student.findById(user.linkedProfileId).select('status').lean()
        : await Student.findOne({ email: user.email.toLowerCase() }).select('status').lean();
      if (!student || student.status !== 'Active') {
        return res.status(403).json({
          message: 'Student account is no longer active or has been removed by administration.',
        });
      }
    } else if (user.role === 'Teacher' && user.linkedProfileId) {
      const teacher = await Teacher.findById(user.linkedProfileId).select('status').lean();
      if (!teacher || teacher.status !== 'Active') {
        return res.status(403).json({
          message: 'Teacher account is no longer active or has been removed by administration.',
        });
      }
    } else if ((user.role === 'Peon' || user.role === 'Chowkidar') && user.linkedProfileId) {
      const staff = await Staff.findById(user.linkedProfileId).select('status').lean();
      if (!staff || staff.status !== 'Active') {
        return res.status(403).json({
          message: 'Staff account is no longer active or has been removed by administration.',
        });
      }
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

const getEffectivePermissions = async (user) => {
  if (user.role === 'Super Admin') {
    return DEFAULT_ROLE_PERMISSIONS['Super Admin'];
  }
  let rawPerms = null;
  if (user.customPermissions && Object.keys(user.customPermissions).length > 0) {
    rawPerms = user.customPermissions;
  } else {
    const roleDoc = await RolePermission.findOne({ role: user.role }).lean();
    rawPerms = roleDoc?.permissions || DEFAULT_ROLE_PERMISSIONS[user.role] || {};
  }

  // Deep copy and enforce hard platform invariants regardless of older DB permission docs
  const perms = JSON.parse(JSON.stringify(rawPerms || {}));
  // 1. Settings is strictly Super Admin only
  perms.settings = { view: false, create: false, edit: false, delete: false };

  // 2. Fee collection is strictly restricted to Super Admin, Admin, Teacher, Manager
  if (!FEE_COLLECTOR_ROLES.includes(user.role)) {
    if (perms.fees) {
      perms.fees = { view: Boolean(perms.fees.view), create: false, edit: false, delete: false };
    }
  } else if (user.role === 'Teacher' && !perms.fees?.create) {
    perms.fees = {
      view: true,
      create: true,
      edit: Boolean(perms.fees?.edit),
      delete: Boolean(perms.fees?.delete),
    };
  }
  return perms;
};

const authorizeModule = (moduleName, action = 'view') => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      if (req.user.role === 'Super Admin') {
        return next();
      }
      const perms = await getEffectivePermissions(req.user);
      const modPerm = perms[moduleName];
      if (modPerm && modPerm[action]) {
        return next();
      }
      return res.status(403).json({
        message: `Access denied: missing '${action}' permission for '${moduleName}'`,
      });
    } catch (error) {
      return res.status(500).json({ message: 'Permission check failed' });
    }
  };
};

const requireAdminRole = (req, res, next) => {
  if (!req.user || !['Super Admin', 'Admin'].includes(req.user.role)) {
    return res.status(403).json({ message: 'Admin privileges required' });
  }
  next();
};

const requireSuperAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'Super Admin') {
    return res.status(403).json({ message: 'Super Admin access only' });
  }
  next();
};

module.exports = { protect, authorizeModule, requireAdminRole, requireSuperAdmin, getEffectivePermissions };
