const express = require('express');
const User = require('../models/User');
const RolePermission = require('../models/RolePermission');
const { protect, authorizeModule } = require('../middleware/auth');
const {
  ROLES,
  MODULES,
  ROLE_RANK,
  canManageRole,
  DEFAULT_ROLE_PERMISSIONS,
} = require('../config/permissions');
const logAudit = require('../utils/auditLogger');
const { notifyAsync } = require('../utils/mailer');

const router = express.Router();
router.use(protect);

const sanitizePermissionsForRole = (perms = {}, targetRole) => {
  const clean = JSON.parse(JSON.stringify(perms || {}));
  if (targetRole !== 'Super Admin') {
    clean.settings = { view: false, create: false, edit: false, delete: false };
  }
  return clean;
};

router.get('/roles/matrix', authorizeModule('users', 'view'), async (req, res) => {
  try {
    const saved = await RolePermission.find().lean();
    const map = {};
    for (const r of ROLES) {
      const found = saved.find((s) => s.role === r);
      map[r] = sanitizePermissionsForRole(
        found ? found.permissions : DEFAULT_ROLE_PERMISSIONS[r],
        r
      );
    }
    const manageableRoles = ROLES.filter((r) => canManageRole(req.user.role, r));
    res.json({
      roles: ROLES,
      modules: MODULES,
      matrix: map,
      roleRank: ROLE_RANK,
      manageableRoles,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/roles/matrix/:role', authorizeModule('users', 'edit'), async (req, res) => {
  try {
    const { role } = req.params;
    if (!ROLES.includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }
    if (!canManageRole(req.user.role, role)) {
      return res.status(403).json({
        message: `Access denied: You (${req.user.role}) can only modify roles strictly below your own level.`,
      });
    }
    const sanitized = sanitizePermissionsForRole(req.body.permissions, role);
    const doc = await RolePermission.findOneAndUpdate(
      { role },
      { role, permissions: sanitized },
      { upsert: true, returnDocument: 'after' }
    );
    await logAudit(req, {
      action: 'UPDATE',
      module: 'users',
      targetId: role,
      summary: `Updated role permission matrix for ${role}`,
    });
    res.json(doc);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/', authorizeModule('users', 'view'), async (req, res) => {
  try {
    const { role, status, search } = req.query;
    const filter = {};
    if (role) filter.role = role;
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { name: new RegExp(search, 'i') },
        { email: new RegExp(search, 'i') },
      ];
    }
    const users = await User.find(filter).select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/', authorizeModule('users', 'create'), async (req, res) => {
  try {
    const { name, email, phone, password, role, status, avatar, customPermissions } = req.body;
    const targetRole = role || 'Student';
    if (!ROLES.includes(targetRole)) {
      return res.status(400).json({ message: 'Invalid role specified' });
    }
    if (!canManageRole(req.user.role, targetRole)) {
      return res.status(403).json({
        message: `Access denied: ${req.user.role} cannot create a ${targetRole}. You can only create roles strictly lower than yours.`,
      });
    }
    const exists = await User.findOne({ email: email.toLowerCase().trim() });
    if (exists) {
      return res.status(400).json({ message: 'Email already exists' });
    }
    const user = await User.create({
      name,
      email,
      phone,
      password: password || '123456',
      role: targetRole,
      status: status || 'Active',
      avatar: avatar || '',
      customPermissions: sanitizePermissionsForRole(customPermissions, targetRole),
    });
    await logAudit(req, {
      action: 'CREATE',
      module: 'users',
      targetId: user._id,
      summary: `Created user ${user.name} (${user.role})`,
    });
    notifyAsync({
      to: user.email,
      subject: `Welcome to School ERP — ${user.role} Account Created`,
      title: 'Account Registered Successfully',
      bodyHtml: `<p>Hello <strong>${user.name}</strong>,</p><p>Your <strong>${user.role}</strong> account has been created in School ERP.</p><p><strong>Login Email:</strong> ${user.email}</p>`,
    });
    const out = user.toObject();
    delete out.password;
    res.status(201).json(out);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/:id', authorizeModule('users', 'edit'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const isSelf = String(user._id) === String(req.user._id);
    if (!isSelf && !canManageRole(req.user.role, user.role)) {
      return res.status(403).json({
        message: `Access denied: ${req.user.role} cannot modify a ${user.role} account.`,
      });
    }

    const { name, email, phone, role, status, avatar, customPermissions, password } = req.body;
    if (role !== undefined && role !== user.role) {
      if (isSelf) {
        return res.status(403).json({ message: 'You cannot change your own role.' });
      }
      if (!canManageRole(req.user.role, role)) {
        return res.status(403).json({
          message: `Access denied: ${req.user.role} cannot assign the ${role} role.`,
        });
      }
    }
    if (isSelf && status === 'Blocked') {
      return res.status(400).json({ message: 'You cannot block your own account.' });
    }

    if (name !== undefined) user.name = name;
    if (email !== undefined) user.email = email;
    if (phone !== undefined) user.phone = phone;
    if (role !== undefined) user.role = role;
    if (status !== undefined) user.status = status;
    if (avatar !== undefined) user.avatar = avatar;
    if (customPermissions !== undefined) {
      user.customPermissions = sanitizePermissionsForRole(customPermissions, user.role);
    }
    if (password && password.trim().length >= 6) user.password = password;

    await user.save();
    await logAudit(req, {
      action: 'UPDATE',
      module: 'users',
      targetId: user._id,
      summary: `Updated user ${user.name} (${user.role})`,
    });
    notifyAsync({
      to: user.email,
      subject: 'Account Details Updated — School ERP',
      title: 'Profile & Role Update',
      bodyHtml: `<p>Hello <strong>${user.name}</strong>,</p><p>Your School ERP account (${user.role}) details or permissions were updated by <strong>${req.user.name}</strong>.</p>`,
    });
    const out = user.toObject();
    delete out.password;
    res.json(out);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.patch('/:id/toggle-status', authorizeModule('users', 'edit'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (String(user._id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot block or deactivate your own account.' });
    }
    if (!canManageRole(req.user.role, user.role)) {
      return res.status(403).json({
        message: `Access denied: ${req.user.role} cannot change status of a ${user.role} account.`,
      });
    }
    user.status = user.status === 'Active' ? 'Blocked' : 'Active';
    await user.save();
    await logAudit(req, {
      action: 'UPDATE',
      module: 'users',
      targetId: user._id,
      summary: `${user.status} user ${user.name}`,
    });
    notifyAsync({
      to: user.email,
      subject: `Account ${user.status} — School ERP`,
      title: `Account Status: ${user.status}`,
      bodyHtml: `<p>Hello <strong>${user.name}</strong>,</p><p>Your School ERP account status has been changed to <strong>${user.status}</strong> by ${req.user.name}.</p>`,
    });
    res.json({ _id: user._id, status: user.status });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete('/:id', authorizeModule('users', 'delete'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (String(user._id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot delete your own account.' });
    }
    if (!canManageRole(req.user.role, user.role)) {
      return res.status(403).json({
        message: `Access denied: ${req.user.role} cannot delete a ${user.role} account.`,
      });
    }
    await User.findByIdAndDelete(req.params.id);
    await logAudit(req, {
      action: 'DELETE',
      module: 'users',
      targetId: req.params.id,
      summary: `Deleted user ${user.name} (${user.role})`,
    });
    res.json({ message: 'User deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
