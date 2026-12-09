const express = require('express');
const FeeStructure = require('../models/FeeStructure');
const FeeRecord = require('../models/FeeRecord');
const Student = require('../models/Student');
const Parent = require('../models/Parent');
const AccountTransaction = require('../models/AccountTransaction');
const { protect, authorizeModule } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');
const { notifyAsync } = require('../utils/mailer');

const router = express.Router();
router.use(protect);

// --- Fee Structures ---
router.get('/structures', authorizeModule('fees', 'view'), async (req, res) => {
  try {
    const items = await FeeStructure.find().populate('classId', 'name').sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/structures', authorizeModule('fees', 'create'), async (req, res) => {
  try {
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

    // Role isolation: Students & Parents only see their own fee records
    if (req.user.role === 'Student' && req.user.linkedProfileId) {
      filter.studentId = req.user.linkedProfileId;
    } else if (req.user.role === 'Parent') {
      const parentDoc = req.user.linkedProfileId
        ? await Parent.findById(req.user.linkedProfileId).lean()
        : await Parent.findOne({ email: req.user.email }).lean();
      filter.studentId = { $in: parentDoc?.childrenIds || [] };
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
    const { amount, method = 'Cash', transactionId = '', remarks = '' } = req.body;
    const record = await FeeRecord.findById(req.params.id).populate('studentId', 'firstName lastName email parentDetails');
    if (!record) return res.status(404).json({ message: 'Fee invoice not found' });

    const payAmt = Number(amount);
    if (!payAmt || payAmt <= 0) {
      return res.status(400).json({ message: 'Payment amount must be greater than 0' });
    }
    const receiptNo = `RCP-${Date.now().toString().slice(-6)}`;
    record.payments.push({
      receiptNo,
      amount: payAmt,
      method,
      transactionId: transactionId || (method === 'Online Gateway' ? `PG-${Date.now()}` : ''),
      paidAt: new Date(),
      collectedBy: req.user.name,
      remarks,
    });
    record.paidAmount += payAmt;
    record.pendingAmount = Math.max(0, record.netAmount - record.paidAmount);
    record.status = record.pendingAmount === 0 ? 'Paid' : 'Partial';
    await record.save();

    await AccountTransaction.create({
      type: 'Income',
      category: 'Fee Income',
      title: `Fee Receipt ${receiptNo} - ${record.studentId?.firstName || 'Student'}`,
      amount: payAmt,
      referenceNo: receiptNo,
      recordedBy: req.user.name,
    });

    await logAudit(req, {
      action: 'CREATE',
      module: 'fees',
      targetId: record._id,
      summary: `Collected ₹${payAmt} (${method}) Receipt ${receiptNo}`,
    });
    notifyAsync({
      to: [record.studentId?.email, record.studentId?.parentDetails?.email],
      subject: `Fee Receipt ${receiptNo} — ₹${payAmt} Paid`,
      title: 'Fee Payment Received',
      bodyHtml: `<p>Dear Parent / ${record.studentId?.firstName || 'Student'},</p><p>We received <strong>₹${payAmt}</strong> via <strong>${method}</strong> for <strong>${record.title}</strong>.</p><p><strong>Receipt No:</strong> ${receiptNo}<br/><strong>Status:</strong> ${record.status}<br/><strong>Remaining Balance:</strong> ₹${record.pendingAmount}</p>`,
    });
    res.json(record);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get('/defaulters', authorizeModule('fees', 'view'), async (req, res) => {
  try {
    const now = new Date();
    const defaulters = await FeeRecord.find({
      pendingAmount: { $gt: 0 },
      dueDate: { $lt: now },
    })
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
