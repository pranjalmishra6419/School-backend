const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const Staff = require('../models/Staff');
const { protect, getEffectivePermissions } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');
const { sendMail, notifyAsync } = require('../utils/mailer');

const router = express.Router();

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET || 'school_erp_secret', {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    if (user.status === 'Blocked') {
      return res.status(403).json({ message: 'Account is blocked by administrator' });
    }

    if (user.role === 'Student') {
      const student = user.linkedProfileId
        ? await Student.findById(user.linkedProfileId).select('status').lean()
        : await Student.findOne({ email: user.email.toLowerCase() }).select('status').lean();
      if (!student || student.status !== 'Active') {
        return res.status(403).json({ message: 'Student account is inactive or removed by administration' });
      }
    } else if (user.role === 'Teacher' && user.linkedProfileId) {
      const teacher = await Teacher.findById(user.linkedProfileId).select('status').lean();
      if (!teacher || teacher.status !== 'Active') {
        return res.status(403).json({ message: 'Teacher account is inactive or removed by administration' });
      }
    } else if ((user.role === 'Peon' || user.role === 'Chowkidar') && user.linkedProfileId) {
      const staff = await Staff.findById(user.linkedProfileId).select('status').lean();
      if (!staff || staff.status !== 'Active') {
        return res.status(403).json({ message: 'Staff account is inactive or removed by administration' });
      }
    }

    user.lastLogin = new Date();
    user.loginHistory = [
      {
        ip: req.ip || '127.0.0.1',
        device: req.headers['user-agent'] || 'Browser',
        status: 'Success',
        loginAt: new Date(),
      },
      ...(user.loginHistory || []).slice(0, 49),
    ];
    await user.save();

    const permissions = await getEffectivePermissions(user);
    req.user = user;
    await logAudit(req, {
      action: 'LOGIN',
      module: 'auth',
      targetId: user._id,
      summary: `${user.name} (${user.role}) logged in`,
    });

    notifyAsync({
      to: user.email,
      subject: 'New Login Alert — School ERP',
      title: 'Sign-In Notification',
      bodyHtml: `<p>Hello <strong>${user.name}</strong>,</p><p>Your <strong>${user.role}</strong> account just signed in to School ERP at <strong>${new Date().toLocaleString()}</strong>.</p><p style="color:#64748b;font-size:12px;">IP: ${req.ip || '127.0.0.1'}</p>`,
    });

    res.json({
      token: generateToken(user._id),
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
        avatar: user.avatar,
        linkedProfileId: user.linkedProfileId,
        linkedModel: user.linkedModel,
        permissions,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/me', protect, async (req, res) => {
  try {
    const permissions = await getEffectivePermissions(req.user);
    res.json({
      user: {
        ...req.user.toObject(),
        permissions,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: 'Valid current and new password (min 6 chars) required' });
    }
    const user = await User.findById(req.user._id);
    if (!(await user.matchPassword(currentPassword))) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    user.password = newPassword;
    await user.save();
    await logAudit(req, {
      action: 'UPDATE',
      module: 'auth',
      targetId: user._id,
      summary: `${user.name} changed password`,
    });
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Forgot Password -> Step 1: Send 6-digit OTP to registered Gmail
router.post('/forgot-password', async (req, res) => {
  try {
    const email = (req.body.email || '').toLowerCase().trim();
    if (!email) return res.status(400).json({ message: 'Email address is required' });

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: 'No user account found with this email' });
    }
    if (user.status === 'Blocked') {
      return res.status(403).json({ message: 'Account is blocked by administrator' });
    }

    if (user.role === 'Student') {
      const student = user.linkedProfileId
        ? await Student.findById(user.linkedProfileId).select('status').lean()
        : await Student.findOne({ email: user.email.toLowerCase() }).select('status').lean();
      if (!student || student.status !== 'Active') {
        return res.status(403).json({ message: 'Student account is inactive or removed by administration' });
      }
    } else if (user.role === 'Teacher' && user.linkedProfileId) {
      const teacher = await Teacher.findById(user.linkedProfileId).select('status').lean();
      if (!teacher || teacher.status !== 'Active') {
        return res.status(403).json({ message: 'Teacher account is inactive or removed by administration' });
      }
    } else if ((user.role === 'Peon' || user.role === 'Chowkidar') && user.linkedProfileId) {
      const staff = await Staff.findById(user.linkedProfileId).select('status').lean();
      if (!staff || staff.status !== 'Active') {
        return res.status(403).json({ message: 'Staff account is inactive or removed by administration' });
      }
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    user.resetOtp = otp;
    user.resetOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
    user.resetOtpVerified = false;
    await user.save();

    let mailResult = { sent: false };
    try {
      mailResult = await sendMail({
        to: user.email,
        subject: 'Password Reset OTP — School ERP',
        title: 'Password Reset Verification OTP',
        bodyHtml: `<p>Hello <strong>${user.name}</strong>,</p><p>Use this 6-digit OTP to reset your password:</p><div style="font-size:28px;font-weight:bold;letter-spacing:6px;background:#f1f5f9;padding:14px 20px;text-align:center;border-radius:8px;color:#0B3B78;margin:16px 0;">${otp}</div><p style="font-size:12px;color:#64748b;">Expires in 10 minutes.</p>`,
      });
    } catch (mailErr) {
      console.error('Gmail OTP send failed:', mailErr.message);
      mailResult = { sent: false, reason: mailErr.message };
    }

    if (!mailResult.sent) {
      console.log(`[School ERP OTP] ${user.email} -> OTP: ${otp}`);
    }

    res.json({
      message: mailResult.sent
        ? `6-digit OTP sent to ${user.email}. Please check your Gmail inbox.`
        : `OTP generated for ${user.email} (${mailResult.reason || 'Gmail SMTP unavailable'} — preview OTP provided below).`,
      emailSent: mailResult.sent,
      mailError: mailResult.sent ? undefined : mailResult.reason,
      previewOtp: mailResult.sent ? undefined : otp,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Forgot Password -> Step 2: Verify OTP
router.post('/verify-reset-otp', async (req, res) => {
  try {
    const email = (req.body.email || '').toLowerCase().trim();
    const otp = String(req.body.otp || '').trim();
    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and OTP are required' });
    }
    const user = await User.findOne({ email });
    if (!user || !user.resetOtp || user.resetOtp !== otp) {
      return res.status(400).json({ message: 'Invalid OTP code' });
    }
    if (!user.resetOtpExpires || user.resetOtpExpires < new Date()) {
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
    }
    user.resetOtpVerified = true;
    await user.save();
    res.json({ verified: true, message: 'OTP verified successfully! Now enter your new password.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Forgot Password -> Step 3: Reset Password after OTP verification
router.post('/reset-password', async (req, res) => {
  try {
    const email = (req.body.email || '').toLowerCase().trim();
    const otp = String(req.body.otp || '').trim();
    const { newPassword } = req.body;
    if (!email || !otp || !newPassword || newPassword.length < 6) {
      return res
        .status(400)
        .json({ message: 'Email, verified OTP and new password (min 6 chars) are required' });
    }
    const user = await User.findOne({ email });
    if (!user || !user.resetOtpVerified || user.resetOtp !== otp) {
      return res.status(400).json({ message: 'Please verify your OTP first' });
    }
    if (!user.resetOtpExpires || user.resetOtpExpires < new Date()) {
      return res.status(400).json({ message: 'OTP expired. Please request a new OTP.' });
    }

    user.password = newPassword;
    user.resetOtp = '';
    user.resetOtpExpires = null;
    user.resetOtpVerified = false;
    await user.save();

    req.user = user;
    await logAudit(req, {
      action: 'UPDATE',
      module: 'auth',
      targetId: user._id,
      summary: `${user.name} reset password via Gmail OTP verification`,
    });

    notifyAsync({
      to: user.email,
      subject: 'Password Reset Successful — School ERP',
      title: 'Password Updated',
      bodyHtml: `<p>Hello <strong>${user.name}</strong>,</p><p>Your School ERP password was successfully reset via Gmail OTP verification at ${new Date().toLocaleString()}.</p>`,
    });

    res.json({ message: 'Password reset successfully! You can now sign in.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
