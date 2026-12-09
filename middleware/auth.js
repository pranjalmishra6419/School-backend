const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RolePermission = require('../models/RolePermission');
const { DEFAULT_ROLE_PERMISSIONS } = require('../config/permissions');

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
  if (user.customPermissions && Object.keys(user.customPermissions).length > 0) {
    return user.customPermissions;
  }
  const roleDoc = await RolePermission.findOne({ role: user.role }).lean();
  if (roleDoc && roleDoc.permissions) {
    return roleDoc.permissions;
  }
  return DEFAULT_ROLE_PERMISSIONS[user.role] || {};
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

module.exports = { protect, authorizeModule, requireAdminRole, getEffectivePermissions };
