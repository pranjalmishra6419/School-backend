const mongoose = require('mongoose');
const { ROLES } = require('../config/permissions');

const rolePermissionSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ROLES, required: true, unique: true },
    description: { type: String, default: '' },
    permissions: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RolePermission', rolePermissionSchema);
