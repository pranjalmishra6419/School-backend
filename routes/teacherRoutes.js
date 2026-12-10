const express = require('express');
const crypto = require('crypto');
const Teacher = require('../models/Teacher');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const SalaryRecord = require('../models/SalaryRecord');
const ClassRoom = require('../models/ClassRoom');
const Subject = require('../models/Subject');
const { protect, authorizeModule } = require('../middleware/auth');
const { canManageRole } = require('../config/permissions');
const logAudit = require('../utils/auditLogger');
const { notifyAsync } = require('../utils/mailer');

const router = express.Router();
router.use(protect);

// Allow a logged-in teacher to view & update their own payment QR / UPI details
router.get('/my-payment-qr', async (req, res) => {
  try {
    let teacher = null;
    if (req.user.linkedModel === 'Teacher' && req.user.linkedProfileId) {
      teacher = await Teacher.findById(req.user.linkedProfileId).lean();
    }
    if (!teacher) {
      teacher = await Teacher.findOne({ email: req.user.email.toLowerCase() }).lean();
    }
    if (!teacher) {
      return res.status(404).json({ message: 'No linked teacher profile found for this account' });
    }
    res.json({
      _id: teacher._id,
      name: teacher.name,
      employeeId: teacher.employeeId,
      email: teacher.email,
      paymentDetails: teacher.paymentDetails || {},
      salaryConfig: teacher.salaryConfig || {},
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/my-payment-qr', async (req, res) => {
  try {
    let teacher = null;
    if (req.user.linkedModel === 'Teacher' && req.user.linkedProfileId) {
      teacher = await Teacher.findById(req.user.linkedProfileId);
    }
    if (!teacher) {
      teacher = await Teacher.findOne({ email: req.user.email.toLowerCase() });
    }
    if (!teacher) {
      return res.status(404).json({ message: 'No linked teacher profile found for this account' });
    }
    teacher.paymentDetails = {
      ...(teacher.paymentDetails || {}),
      upiId: req.body.upiId ?? teacher.paymentDetails?.upiId ?? '',
      qrCodeUrl: req.body.qrCodeUrl ?? teacher.paymentDetails?.qrCodeUrl ?? '',
      qrPayload: req.body.qrPayload ?? teacher.paymentDetails?.qrPayload ?? '',
      accountHolderName: req.body.accountHolderName ?? teacher.paymentDetails?.accountHolderName ?? '',
      bankName: req.body.bankName ?? teacher.paymentDetails?.bankName ?? '',
      accountNumber: req.body.accountNumber ?? teacher.paymentDetails?.accountNumber ?? '',
      ifsc: req.body.ifsc ?? teacher.paymentDetails?.ifsc ?? '',
    };
    await teacher.save();
    await logAudit(req, {
      action: 'UPDATE',
      module: 'teachers',
      targetId: teacher._id,
      summary: `Teacher ${teacher.name} updated payment QR / UPI details`,
    });
    notifyAsync({
      to: teacher.email,
      subject: 'Payment QR / UPI Updated — School ERP',
      title: 'Salary Payment QR Updated',
      bodyHtml: `<p>Hello <strong>${teacher.name}</strong>,</p><p>Your salary payment UPI ID (<strong>${teacher.paymentDetails?.upiId || 'QR Image'}</strong>) was updated successfully.</p>`,
    });
    res.json(teacher);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get('/', authorizeModule('teachers', 'view'), async (req, res) => {
  try {
    const { search, status } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { name: new RegExp(search, 'i') },
        { employeeId: new RegExp(search, 'i') },
        { specialization: new RegExp(search, 'i') },
      ];
    }
    const teachers = await Teacher.find(filter)
      .populate('assignedClasses.classId', 'name')
      .populate('assignedSubjects', 'name code')
      .populate('classTeacherOf.classId', 'name')
      .sort({ createdAt: -1 });
    res.json(teachers);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/', authorizeModule('teachers', 'create'), async (req, res) => {
  try {
    if (!canManageRole(req.user.role, 'Teacher')) {
      return res.status(403).json({
        message: `Access denied: ${req.user.role} cannot create Teacher accounts.`,
      });
    }
    const payload = { ...req.body };
    if (!payload.employeeId) {
      payload.employeeId = `TCH-${Date.now().toString().slice(-5)}`;
    }
    const teacher = await Teacher.create(payload);

    const cleanEmail = (teacher.email || '').toLowerCase().trim();
    let generatedPassword = '';
    if (cleanEmail) {
      const existingUser = await User.findOne({ email: cleanEmail });
      if (!existingUser) {
        generatedPassword = `Tch@${crypto.randomInt(100000, 999999)}`;
        await User.create({
          name: teacher.name,
          email: cleanEmail,
          phone: teacher.phone || '',
          password: generatedPassword,
          role: 'Teacher',
          status: teacher.status === 'Active' ? 'Active' : 'Blocked',
          linkedProfileId: teacher._id,
          linkedModel: 'Teacher',
        });
      }
    }

    await logAudit(req, {
      action: 'CREATE',
      module: 'teachers',
      targetId: teacher._id,
      summary: `Added teacher ${teacher.name} (${teacher.employeeId})`,
    });
    const credHtml = generatedPassword
      ? `<p><strong>Portal Login Email:</strong> ${cleanEmail}<br/><strong>Auto-Generated Password:</strong> <code>${generatedPassword}</code></p>`
      : '';
    notifyAsync({
      to: teacher.email,
      subject: `Welcome to Faculty — ${teacher.name}`,
      title: 'Teacher Profile Created',
      bodyHtml: `<p>Hello <strong>${teacher.name}</strong>,</p><p>Your faculty profile (ID: <strong>${teacher.employeeId}</strong>) has been added to School ERP.</p>${credHtml}`,
    });
    res.status(201).json(teacher);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/:id', authorizeModule('teachers', 'edit'), async (req, res) => {
  try {
    const teacher = await Teacher.findByIdAndUpdate(req.params.id, req.body, {
      returnDocument: 'after',
      runValidators: true,
    })
      .populate('assignedClasses.classId', 'name')
      .populate('assignedSubjects', 'name code')
      .populate('classTeacherOf.classId', 'name');
    if (!teacher) return res.status(404).json({ message: 'Teacher not found' });

    const cleanEmail = (teacher.email || '').toLowerCase().trim();
    const linkedUser = await User.findOne({ linkedProfileId: teacher._id, linkedModel: 'Teacher' });
    if (linkedUser) {
      linkedUser.name = teacher.name;
      if (cleanEmail) linkedUser.email = cleanEmail;
      linkedUser.phone = teacher.phone || '';
      linkedUser.status = teacher.status === 'Active' ? 'Active' : 'Blocked';
      await linkedUser.save();
    }
    await Promise.all([
      Attendance.updateMany({ targetType: 'Teacher', targetId: teacher._id }, { $set: { targetName: teacher.name } }),
      SalaryRecord.updateMany(
        { employeeType: 'Teacher', employeeId: teacher._id },
        { $set: { employeeName: teacher.name } }
      ),
    ]);

    await logAudit(req, {
      action: 'UPDATE',
      module: 'teachers',
      targetId: teacher._id,
      summary: `Updated teacher ${teacher.name}`,
    });
    notifyAsync({
      to: teacher.email,
      subject: `Faculty Profile Updated — ${teacher.name}`,
      title: 'Teacher Profile Updated',
      bodyHtml: `<p>Hello <strong>${teacher.name}</strong>,</p><p>Your faculty profile was updated by ${req.user.name}.</p>`,
    });
    res.json(teacher);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/:id', authorizeModule('teachers', 'delete'), async (req, res) => {
  try {
    const teacher = await Teacher.findByIdAndDelete(req.params.id);
    if (!teacher) return res.status(404).json({ message: 'Teacher not found' });

    const cleanEmail = (teacher.email || '').toLowerCase().trim();
    await Promise.all([
      User.deleteMany({
        $or: [
          { linkedProfileId: teacher._id, linkedModel: 'Teacher' },
          ...(cleanEmail ? [{ email: cleanEmail, role: 'Teacher' }] : []),
        ],
      }),
      Attendance.deleteMany({ targetType: 'Teacher', targetId: teacher._id }),
      Subject.updateMany({}, { $pull: { teacherIds: teacher._id } }),
      ClassRoom.updateMany(
        { 'sections.classTeacherId': teacher._id },
        { $set: { 'sections.$[elem].classTeacherId': null } },
        { arrayFilters: [{ 'elem.classTeacherId': teacher._id }] }
      ),
    ]);

    await logAudit(req, {
      action: 'DELETE',
      module: 'teachers',
      targetId: req.params.id,
      summary: `Deleted teacher ${teacher.name} & cleaned linked records`,
    });
    res.json({ message: 'Teacher deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
