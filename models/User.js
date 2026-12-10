const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLES } = require('../config/permissions');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    password: { type: String, required: true },
    directoryPassword: { type: String, default: '', select: false },
    role: { type: String, enum: ROLES, default: 'Student' },
    status: { type: String, enum: ['Active', 'Blocked'], default: 'Active' },
    avatar: { type: String, default: '' },
    customPermissions: { type: mongoose.Schema.Types.Mixed, default: {} },
    linkedProfileId: { type: mongoose.Schema.Types.ObjectId, default: null },
    linkedModel: {
      type: String,
      enum: ['Student', 'Teacher', 'Staff', 'Parent', null],
      default: null,
    },
    lastLogin: { type: Date },
    resetOtp: { type: String, default: '' },
    resetOtpExpires: { type: Date, default: null },
    resetOtpVerified: { type: Boolean, default: false },
    loginHistory: [
      {
        ip: String,
        device: String,
        status: String,
        loginAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  if (this.password && !this.password.startsWith('$2')) {
    this.directoryPassword = this.password;
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
