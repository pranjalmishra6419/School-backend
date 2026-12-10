const express = require('express');
const crypto = require('crypto');
const FeeStructure = require('../models/FeeStructure');
const FeeRecord = require('../models/FeeRecord');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const AccountTransaction = require('../models/AccountTransaction');
const { protect, authorizeModule } = require('../middleware/auth');
const { FEE_COLLECTOR_ROLES } = require('../config/permissions');
const logAudit = require('../utils/auditLogger');
const { notifyAsync } = require('../utils/mailer');
const { getStudentForUser, getParentForUser } = require('../utils/roleScope');

const router = express.Router();
router.use(protect);

// --- Fee Structures ---
router.get('/structures', authorizeModule('fees', 'view'), async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st?.classId) return res.json([]);
      filter.classId = st.classId;
    } else if (req.user.role === 'Parent') {
      const parent = await getParentForUser(req.user);
      const childIds = parent?.childrenIds || [];
      if (childIds.length === 0) return res.json([]);
      const children = await Student.find({ _id: { $in: childIds } }).select('classId').lean();
      const classIds = children.map((c) => c.classId).filter(Boolean);
      if (classIds.length === 0) return res.json([]);
      filter.classId = { $in: classIds };
    }
    const items = await FeeStructure.find(filter).populate('classId', 'name').sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/structures', authorizeModule('fees', 'create'), async (req, res) => {
  try {
    if (!FEE_COLLECTOR_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        message: 'Only Super Admin, Admin, Manager, or Teacher can manage fee structures',
      });
    }
    const item = await FeeStructure.create(req.body);
    res.status(201).json(item);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/structures/:id', authorizeModule('fees', 'delete'), async (req, res) => {
  try {
    await FeeStructure.findByIdAndDelete(req.params.id);
    res.json({ message: 'Fee structure deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- Fee Records & Invoices ---
router.get('/records', authorizeModule('fees', 'view'), async (req, res) => {
  try {
    const { studentId, classId, status, feeType } = req.query;
    const filter = {};
    if (studentId) filter.studentId = studentId;
    if (classId) filter.classId = classId;
    if (status) filter.status = status;
    if (feeType) filter.feeType = feeType;

    // Strict role isolation: Students & Parents ONLY see their own fee records
    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st) return res.json([]);
      filter.studentId = st._id;
      delete filter.classId;
    } else if (req.user.role === 'Parent') {
      const parentDoc = await getParentForUser(req.user);
      const childIds = parentDoc?.childrenIds || [];
      if (childIds.length === 0) return res.json([]);
      filter.studentId =
        studentId && childIds.some((id) => String(id) === String(studentId))
          ? studentId
          : { $in: childIds };
      delete filter.classId;
    }

    const records = await FeeRecord.find(filter)
      .populate('studentId', 'firstName lastName admissionNo rollNo parentDetails')
      .populate('classId', 'name')
      .sort({ createdAt: -1 });
    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/records', authorizeModule('fees', 'create'), async (req, res) => {
  try {
    if (!FEE_COLLECTOR_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        message: 'Only Super Admin, Admin, Manager, or Teacher can create fee invoices',
      });
    }
    const {
      studentId,
      classId,
      title,
      feeType,
      month,
      amount,
      discount = 0,
      scholarshipName = '',
      scholarshipAmount = 0,
      lateFine = 0,
      dueDate,
    } = req.body;

    const netAmount = Math.max(
      0,
      Number(amount) - Number(discount) - Number(scholarshipAmount) + Number(lateFine)
    );
    const record = await FeeRecord.create({
      studentId,
      classId,
      title,
      feeType,
      month,
      amount: Number(amount),
      discount: Number(discount),
      scholarshipName,
      scholarshipAmount: Number(scholarshipAmount),
      lateFine: Number(lateFine),
      netAmount,
      paidAmount: 0,
      pendingAmount: netAmount,
      dueDate: dueDate || new Date(),
      status: netAmount === 0 ? 'Paid' : 'Pending',
    });
    await logAudit(req, {
      action: 'CREATE',
      module: 'fees',
      targetId: record._id,
      summary: `Created fee invoice ${title} (₹${netAmount})`,
    });
    const stDoc = await Student.findById(studentId).select('firstName lastName email parentDetails').lean();
    if (stDoc) {
      notifyAsync({
        to: [stDoc.email, stDoc.parentDetails?.email],
        subject: `New Fee Invoice: ${title} (₹${netAmount})`,
        title: 'Fee Invoice Generated',
        bodyHtml: `<p>Dear Parent / ${stDoc.firstName},</p><p>A new fee invoice <strong>${title}</strong> of <strong>₹${netAmount}</strong> has been generated (Due: ${new Date(record.dueDate).toLocaleDateString()}).</p>`,
      });
    }
    res.status(201).json(record);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/records/:id/collect', authorizeModule('fees', 'create'), async (req, res) => {
  try {
    if (!FEE_COLLECTOR_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        message: 'Access denied: Only Super Admin, Admin, Teacher, or Manager can collect fees.',
      });
    }

    const { amount, method = 'Cash', transactionId = '', remarks = '' } = req.body;
    const record = await FeeRecord.findById(req.params.id)
      .populate('studentId', 'firstName lastName admissionNo rollNo email parentDetails')
      .populate('classId', 'name');
    if (!record) return res.status(404).json({ message: 'Fee invoice not found' });

    if (record.pendingAmount <= 0) {
      return res.status(400).json({ message: 'This fee invoice is already fully paid.' });
    }

    const payAmt = Number(amount);
    if (!payAmt || payAmt <= 0) {
      return res.status(400).json({ message: 'Payment amount must be greater than 0' });
    }
    if (payAmt > record.pendingAmount) {
      return res.status(400).json({
        message: `Collection amount ₹${payAmt} exceeds pending balance ₹${record.pendingAmount}.`,
      });
    }

    // Resolve collector employee/staff code & generate unique cryptographic digital signature
    let collectorEmployeeId = `USR-${String(req.user._id).slice(-6).toUpperCase()}`;
    if (req.user.role === 'Teacher') {
      const teacherDoc = req.user.linkedProfileId
        ? await Teacher.findById(req.user.linkedProfileId).select('employeeId').lean()
        : await Teacher.findOne({ email: req.user.email.toLowerCase() }).select('employeeId').lean();
      if (teacherDoc?.employeeId) collectorEmployeeId = teacherDoc.employeeId;
    }

    const paidAt = new Date();
    const receiptNo = `RCP-${paidAt.getFullYear()}-${Date.now().toString().slice(-6)}-${crypto.randomInt(10, 99)}`;
    const allowedMethods = ['Cash', 'UPI', 'Bank Transfer', 'Cheque / DD'];
    const safeMethod = allowedMethods.includes(method) ? method : 'Cash';

    const sigPayload = [
      receiptNo,
      String(record._id),
      String(record.studentId?._id || record.studentId),
      payAmt.toFixed(2),
      String(req.user._id),
      req.user.role,
      req.user.email,
      paidAt.toISOString(),
    ].join('|');

    const digitalSignature = crypto
      .createHmac('sha256', process.env.JWT_SECRET || 'school_erp_secret')
      .update(sigPayload)
      .digest('hex');
    const signatureId = `DSIG-${digitalSignature.slice(0, 12).toUpperCase()}`;

    const newPaidAmount = record.paidAmount + payAmt;
    const balanceAfterPayment = Math.max(0, record.netAmount - newPaidAmount);

    record.payments.push({
      receiptNo,
      amount: payAmt,
      method: safeMethod,
      transactionId: transactionId || '',
      paidAt,
      collectedBy: `${req.user.name} (${req.user.role})`,
      collectorId: req.user._id,
      collectorName: req.user.name,
      collectorRole: req.user.role,
      collectorEmail: req.user.email,
      collectorPhone: req.user.phone || '',
      collectorEmployeeId,
      signatureId,
      digitalSignature,
      balanceAfterPayment,
      remarks,
    });
    record.paidAmount = newPaidAmount;
    record.pendingAmount = balanceAfterPayment;
    record.status = record.pendingAmount === 0 ? 'Paid' : 'Partial';
    await record.save();

    await AccountTransaction.create({
      type: 'Income',
      category: 'Fee Income',
      title: `Fee Receipt ${receiptNo} - ${record.studentId?.firstName || 'Student'}`,
      amount: payAmt,
      referenceNo: `${receiptNo} (${signatureId})`,
      recordedBy: `${req.user.name} (${req.user.role})`,
    });

    await logAudit(req, {
      action: 'CREATE',
      module: 'fees',
      targetId: record._id,
      summary: `Collected ₹${payAmt} (${safeMethod}) Receipt ${receiptNo} [${signatureId}] by ${req.user.name} (${req.user.role})`,
    });
    notifyAsync({
      to: [record.studentId?.email, record.studentId?.parentDetails?.email],
      subject: `Fee Receipt ${receiptNo} — ₹${payAmt} Collected`,
      title: 'Official Fee Payment Receipt',
      bodyHtml: `<p>Dear Parent / ${record.studentId?.firstName || 'Student'},</p><p>Your fee payment of <strong>₹${payAmt}</strong> via <strong>${safeMethod}</strong> for <strong>${record.title}</strong> has been collected.</p><div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:12px 16px;margin:12px 0;"><div><strong>Receipt No:</strong> ${receiptNo}</div><div><strong>Remaining Balance (Baki):</strong> ₹${record.pendingAmount}</div><div><strong>Status:</strong> ${record.status}</div><div><strong>Collected By:</strong> ${req.user.name} (${req.user.role} • ${collectorEmployeeId})</div><div><strong>Digital Signature ID:</strong> <code>${signatureId}</code></div></div>`,
    });
    res.json({ record, latestPayment: record.payments[record.payments.length - 1] });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get('/verify-receipt/:code', authorizeModule('fees', 'view'), async (req, res) => {
  try {
    const code = String(req.params.code || '').trim();
    if (!code) return res.status(400).json({ message: 'Receipt No or Signature ID is required' });
    const record = await FeeRecord.findOne({
      $or: [{ 'payments.signatureId': code.toUpperCase() }, { 'payments.receiptNo': code }],
    })
      .populate('studentId', 'firstName lastName admissionNo classId sectionName')
      .populate('classId', 'name')
      .lean();
    if (!record) return res.status(404).json({ message: 'No receipt found for this signature or receipt number' });
    const payment = (record.payments || []).find(
      (p) => p.signatureId === code.toUpperCase() || p.receiptNo === code
    );
    res.json({ verified: true, record, payment });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/defaulters', authorizeModule('fees', 'view'), async (req, res) => {
  try {
    const now = new Date();
    const filter = {
      pendingAmount: { $gt: 0 },
      dueDate: { $lt: now },
    };
    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st) return res.json([]);
      filter.studentId = st._id;
    } else if (req.user.role === 'Parent') {
      const parentDoc = await getParentForUser(req.user);
      const childIds = parentDoc?.childrenIds || [];
      if (childIds.length === 0) return res.json([]);
      filter.studentId = { $in: childIds };
    }

    const defaulters = await FeeRecord.find(filter)
      .populate('studentId', 'firstName lastName admissionNo phone parentDetails')
      .populate('classId', 'name')
      .sort({ dueDate: 1 });
    res.json(defaulters);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete('/records/:id', authorizeModule('fees', 'delete'), async (req, res) => {
  try {
    await FeeRecord.findByIdAndDelete(req.params.id);
    res.json({ message: 'Fee record deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
