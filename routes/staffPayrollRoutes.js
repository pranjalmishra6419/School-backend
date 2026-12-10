const express = require('express');
const Staff = require('../models/Staff');
const Teacher = require('../models/Teacher');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Vehicle = require('../models/Vehicle');
const SalaryRecord = require('../models/SalaryRecord');
const AccountTransaction = require('../models/AccountTransaction');
const { protect, authorizeModule } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');
const { notifyAsync } = require('../utils/mailer');
const { isManagementRole, getStaffForUser, getTeacherForUser } = require('../utils/roleScope');

const router = express.Router();
router.use(protect);

// --- Non-Teaching Staff ---
router.get('/staff', authorizeModule('staff', 'view'), async (req, res) => {
  try {
    const { roleType, search } = req.query;
    const filter = {};
    if (roleType) filter.roleType = roleType;
    if (search) {
      filter.$or = [
        { name: new RegExp(search, 'i') },
        { employeeId: new RegExp(search, 'i') },
      ];
    }
    if (req.user.role === 'Peon' || req.user.role === 'Chowkidar') {
      const own = await getStaffForUser(req.user);
      return res.json(own ? [own] : []);
    }
    const staff = await Staff.find(filter).sort({ createdAt: -1 });
    res.json(staff);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/staff', authorizeModule('staff', 'create'), async (req, res) => {
  try {
    const payload = { ...req.body };
    if (!payload.employeeId) payload.employeeId = `STF-${Date.now().toString().slice(-5)}`;
    const member = await Staff.create(payload);
    await logAudit(req, {
      action: 'CREATE',
      module: 'staff',
      targetId: member._id,
      summary: `Added staff ${member.name} (${member.roleType})`,
    });
    res.status(201).json(member);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/staff/:id', authorizeModule('staff', 'edit'), async (req, res) => {
  try {
    if (req.user.role === 'Peon' || req.user.role === 'Chowkidar') {
      const own = await getStaffForUser(req.user);
      if (!own || String(own._id) !== String(req.params.id)) {
        return res.status(403).json({ message: 'You can only update your own staff record' });
      }
    }
    const member = await Staff.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' });
    if (!member) return res.status(404).json({ message: 'Staff not found' });

    await Promise.all([
      User.updateMany(
        { linkedProfileId: member._id, linkedModel: 'Staff' },
        {
          $set: {
            name: member.name,
            phone: member.phone || '',
            status: member.status === 'Active' ? 'Active' : 'Blocked',
          },
        }
      ),
      Attendance.updateMany({ targetType: 'Staff', targetId: member._id }, { $set: { targetName: member.name } }),
      SalaryRecord.updateMany(
        { employeeType: 'Staff', employeeId: member._id },
        { $set: { employeeName: member.name } }
      ),
      Vehicle.updateMany(
        { driverId: member._id },
        { $set: { driverName: member.name, driverPhone: member.phone || '' } }
      ),
    ]);
    res.json(member);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/staff/:id/duties', authorizeModule('staff', 'edit'), async (req, res) => {
  try {
    const member = await Staff.findById(req.params.id);
    if (!member) return res.status(404).json({ message: 'Staff not found' });
    member.duties.push(req.body);
    await member.save();
    res.json(member);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/staff/:id/duties/:dutyId', authorizeModule('staff', 'edit'), async (req, res) => {
  try {
    const member = await Staff.findById(req.params.id);
    if (!member) return res.status(404).json({ message: 'Staff not found' });
    const duty = member.duties.id(req.params.dutyId);
    if (!duty) return res.status(404).json({ message: 'Duty not found' });
    duty.status = req.body.status || duty.status;
    duty.remarks = req.body.remarks ?? duty.remarks;
    if (duty.status === 'Completed') duty.completedAt = new Date();
    await member.save();
    res.json(member);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/staff/:id', authorizeModule('staff', 'delete'), async (req, res) => {
  try {
    const member = await Staff.findByIdAndDelete(req.params.id);
    if (member) {
      await Promise.all([
        User.deleteMany({ linkedProfileId: member._id, linkedModel: 'Staff' }),
        Attendance.deleteMany({ targetType: 'Staff', targetId: member._id }),
      ]);
    }
    res.json({ message: 'Staff deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- Salary & Payroll ---
router.get('/payroll', authorizeModule('payroll', 'view'), async (req, res) => {
  try {
    const { month, employeeType, status } = req.query;
    const filter = {};
    if (month) filter.month = month;
    if (employeeType) filter.employeeType = employeeType;
    if (status) filter.status = status;

    if (!isManagementRole(req.user.role) && req.user.role !== 'Accountant') {
      if (req.user.role === 'Teacher') {
        const t = await getTeacherForUser(req.user);
        if (!t) return res.json([]);
        filter.employeeType = 'Teacher';
        filter.employeeId = t._id;
      } else if (req.user.role === 'Peon' || req.user.role === 'Chowkidar') {
        const s = await getStaffForUser(req.user);
        if (!s) return res.json([]);
        filter.employeeType = 'Staff';
        filter.employeeId = s._id;
      } else {
        return res.json([]);
      }
    }
    const [records, teachers] = await Promise.all([
      SalaryRecord.find(filter).sort({ month: -1, employeeName: 1 }).lean(),
      Teacher.find().select('paymentDetails photo phone').lean(),
    ]);
    const teacherMap = new Map(teachers.map((t) => [String(t._id), t]));
    const enriched = records.map((r) => {
      const paidAmount = r.status === 'Paid' && !r.paidAmount ? r.netSalary : r.paidAmount || 0;
      const pendingAmount =
        r.status === 'Paid' ? 0 : Math.max(0, (r.netSalary || 0) - paidAmount);
      const tInfo = r.employeeType === 'Teacher' ? teacherMap.get(String(r.employeeId)) : null;
      return {
        ...r,
        paidAmount,
        pendingAmount,
        paymentDetails: tInfo?.paymentDetails || null,
      };
    });
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/payroll/generate', authorizeModule('payroll', 'create'), async (req, res) => {
  try {
    const { month } = req.body;
    if (!month) return res.status(400).json({ message: 'Month (YYYY-MM) is required' });

    const [teachers, staffList] = await Promise.all([
      Teacher.find({ status: 'Active' }).lean(),
      Staff.find({ status: 'Active' }).lean(),
    ]);

    const created = [];
    for (const t of teachers) {
      const basic = t.salaryConfig?.basicSalary || 30000;
      const allow = t.salaryConfig?.allowances || 5000;
      const ded = t.salaryConfig?.deductions || 1000;
      const net = Math.max(0, basic + allow - ded);
      const doc = await SalaryRecord.findOneAndUpdate(
        { employeeType: 'Teacher', employeeId: t._id, month },
        {
          $setOnInsert: {
            employeeType: 'Teacher',
            employeeId: t._id,
            employeeName: t.name,
            employeeCode: t.employeeId,
            designation: 'Teacher',
            month,
            basicSalary: basic,
            allowances: allow,
            bonus: 0,
            deductions: ded,
            advanceDeducted: 0,
            netSalary: net,
            paidAmount: 0,
            pendingAmount: net,
            status: 'Pending',
            slipNumber: `SLIP-T-${month.replace('-', '')}-${t.employeeId}`,
            payments: [],
          },
        },
        { upsert: true, returnDocument: 'after' }
      );
      created.push(doc);
    }

    for (const s of staffList) {
      const basic = s.salaryConfig?.basicSalary || 15000;
      const allow = s.salaryConfig?.allowances || 2000;
      const ded = s.salaryConfig?.deductions || 500;
      const net = Math.max(0, basic + allow - ded);
      const doc = await SalaryRecord.findOneAndUpdate(
        { employeeType: 'Staff', employeeId: s._id, month },
        {
          $setOnInsert: {
            employeeType: 'Staff',
            employeeId: s._id,
            employeeName: s.name,
            employeeCode: s.employeeId,
            designation: s.roleType,
            month,
            basicSalary: basic,
            allowances: allow,
            bonus: 0,
            deductions: ded,
            advanceDeducted: 0,
            netSalary: net,
            paidAmount: 0,
            pendingAmount: net,
            status: 'Pending',
            slipNumber: `SLIP-S-${month.replace('-', '')}-${s.employeeId}`,
            payments: [],
          },
        },
        { upsert: true, returnDocument: 'after' }
      );
      created.push(doc);
    }

    await logAudit(req, {
      action: 'CREATE',
      module: 'payroll',
      targetId: month,
      summary: `Generated monthly payroll for ${month} (${created.length} records)`,
    });
    res.json({ message: `Payroll ready for ${created.length} employees`, records: created });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/payroll/:id/pay', authorizeModule('payroll', 'edit'), async (req, res) => {
  try {
    const rec = await SalaryRecord.findById(req.params.id);
    if (!rec) return res.status(404).json({ message: 'Salary record not found' });

    const {
      bonus = rec.bonus,
      advanceDeducted = rec.advanceDeducted,
      paymentMethod = 'Teacher UPI QR',
      payAmount,
      transactionId = '',
      remarks = '',
    } = req.body;

    rec.bonus = Number(bonus);
    rec.advanceDeducted = Number(advanceDeducted);
    rec.netSalary = Math.max(
      0,
      rec.basicSalary + rec.allowances + rec.bonus - rec.deductions - rec.advanceDeducted
    );

    const alreadyPaid = rec.paidAmount || 0;
    const currentRemaining = Math.max(0, rec.netSalary - alreadyPaid);
    if (currentRemaining <= 0) {
      return res.status(400).json({ message: 'Salary is already fully paid' });
    }

    const amountToPay =
      payAmount !== undefined && payAmount !== null && payAmount !== ''
        ? Number(payAmount)
        : currentRemaining;

    if (!amountToPay || amountToPay <= 0) {
      return res.status(400).json({ message: 'Payment amount must be greater than 0' });
    }
    if (amountToPay > currentRemaining) {
      return res.status(400).json({
        message: `Payment amount ₹${amountToPay} exceeds remaining balance ₹${currentRemaining}`,
      });
    }

    const receiptNo = `SAL-${Date.now().toString().slice(-6)}`;
    rec.payments = rec.payments || [];
    rec.payments.push({
      receiptNo,
      amount: amountToPay,
      method: paymentMethod,
      transactionId: transactionId || `TXN-${Date.now().toString().slice(-8)}`,
      paidAt: new Date(),
      paidBy: req.user.name,
      remarks,
    });

    rec.paidAmount = alreadyPaid + amountToPay;
    rec.pendingAmount = Math.max(0, rec.netSalary - rec.paidAmount);
    rec.status = rec.pendingAmount === 0 ? 'Paid' : 'Partial';
    rec.paidAt = new Date();
    rec.paymentMethod = paymentMethod;
    await rec.save();

    await AccountTransaction.create({
      type: 'Expense',
      category: 'Salary Expenses',
      title: `Salary ${rec.month} (${rec.status}) - ${rec.employeeName} (${rec.designation})`,
      amount: amountToPay,
      referenceNo: receiptNo,
      recordedBy: req.user.name,
    });

    await logAudit(req, {
      action: 'UPDATE',
      module: 'payroll',
      targetId: rec._id,
      summary: `Paid ₹${amountToPay} (${paymentMethod}) to ${rec.employeeName} • Remaining: ₹${rec.pendingAmount}`,
    });

    if (rec.employeeType === 'Teacher') {
      const tDoc = await Teacher.findById(rec.employeeId).select('email').lean();
      if (tDoc?.email) {
        notifyAsync({
          to: tDoc.email,
          subject: `Salary Payout ₹${amountToPay} (${rec.status}) — ${rec.month}`,
          title: 'Salary Payment Credited',
          bodyHtml: `<p>Hello <strong>${rec.employeeName}</strong>,</p><p><strong>₹${amountToPay}</strong> has been paid towards your ${rec.month} salary via <strong>${paymentMethod}</strong>.</p><p><strong>Total Paid:</strong> ₹${rec.paidAmount}<br/><strong>Remaining Balance:</strong> ₹${rec.pendingAmount}<br/><strong>Status:</strong> ${rec.status}</p>`,
        });
      }
    }
    res.json(rec);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
