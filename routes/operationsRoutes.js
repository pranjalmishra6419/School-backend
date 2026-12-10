const express = require('express');
const crypto = require('crypto');
const Complaint = require('../models/Complaint');
const Parent = require('../models/Parent');
const Homework = require('../models/Homework');
const Vehicle = require('../models/Vehicle');
const TransportRoute = require('../models/TransportRoute');
const AdmissionEnquiry = require('../models/AdmissionEnquiry');
const Notice = require('../models/Notice');
const InventoryItem = require('../models/InventoryItem');
const AccountTransaction = require('../models/AccountTransaction');
const SchoolEvent = require('../models/SchoolEvent');
const Settings = require('../models/Settings');
const SiteContent = require('../models/SiteContent');
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const Student = require('../models/Student');
const ClassRoom = require('../models/ClassRoom');
const AcademicSession = require('../models/AcademicSession');
const Teacher = require('../models/Teacher');
const Staff = require('../models/Staff');
const Book = require('../models/Book');
const FeeRecord = require('../models/FeeRecord');
const { protect, authorizeModule, requireSuperAdmin } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');
const { sendMail, notifyAsync } = require('../utils/mailer');
const { isManagementRole, getStudentForUser, getParentForUser } = require('../utils/roleScope');

const router = express.Router();
router.use(protect);

// ===================== COMPLAINTS =====================
router.get('/complaints', authorizeModule('complaints', 'view'), async (req, res) => {
  try {
    const filter = {};
    if (!isManagementRole(req.user.role) && req.user.role !== 'Receptionist') {
      filter.$or = [{ submittedByUserId: req.user._id }, { complainantName: req.user.name }];
    }
    const items = await Complaint.find(filter).sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/complaints', authorizeModule('complaints', 'create'), async (req, res) => {
  try {
    const item = await Complaint.create({
      ...req.body,
      submittedByUserId: req.user._id,
      complainantName: req.body.complainantName || req.user.name,
      complainantRole: req.body.complainantRole || req.user.role,
      history: [{ action: 'Submitted', by: req.user.name, note: req.body.subject }],
    });
    res.status(201).json(item);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/complaints/:id', authorizeModule('complaints', 'edit'), async (req, res) => {
  try {
    const doc = await Complaint.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Complaint not found' });
    Object.assign(doc, req.body);
    doc.history.push({
      action: req.body.status || 'Updated',
      by: req.user.name,
      note: req.body.adminReply || req.body.assignedToName || 'Status updated',
    });
    await doc.save();
    res.json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// ===================== PARENTS =====================
router.get('/parents', authorizeModule('parents', 'view'), async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === 'Parent') {
      const own = await getParentForUser(req.user);
      if (!own) return res.json([]);
      filter._id = own._id;
    }
    const parents = await Parent.find(filter)
      .populate({
        path: 'childrenIds',
        populate: { path: 'classId', select: 'name' },
      })
      .sort({ createdAt: -1 });
    res.json(parents);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/parents', authorizeModule('parents', 'create'), async (req, res) => {
  try {
    const parent = await Parent.create(req.body);
    res.status(201).json(parent);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/parents/:id', authorizeModule('parents', 'edit'), async (req, res) => {
  try {
    const parent = await Parent.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' }).populate(
      'childrenIds'
    );
    res.json(parent);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/parents/:id/messages', authorizeModule('parents', 'view'), async (req, res) => {
  try {
    if (req.user.role === 'Parent') {
      const own = await getParentForUser(req.user);
      if (!own || String(own._id) !== String(req.params.id)) {
        return res.status(403).json({ message: 'You can only send messages from your own parent account' });
      }
    }
    const parent = await Parent.findById(req.params.id);
    if (!parent) return res.status(404).json({ message: 'Parent not found' });
    parent.messages.push({
      senderRole: req.user.role,
      senderName: req.user.name,
      teacherName: req.body.teacherName || req.user.name,
      message: req.body.message,
    });
    await parent.save();
    res.json(parent);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// ===================== HOMEWORK =====================
router.get('/homework', authorizeModule('homework', 'view'), async (req, res) => {
  try {
    const { classId, subjectId } = req.query;
    const filter = {};
    if (classId) filter.classId = classId;
    if (subjectId) filter.subjectId = subjectId;

    let scopedStudentIds = null;
    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st?.classId) return res.json([]);
      filter.classId = st.classId;
      scopedStudentIds = new Set([String(st._id)]);
    } else if (req.user.role === 'Parent') {
      const p = await getParentForUser(req.user);
      const childIds = p?.childrenIds || [];
      if (childIds.length === 0) return res.json([]);
      const children = await Student.find({ _id: { $in: childIds } }).select('classId').lean();
      const classIds = children.map((c) => c.classId).filter(Boolean);
      if (classIds.length === 0) return res.json([]);
      filter.classId = { $in: classIds };
      scopedStudentIds = new Set(childIds.map((id) => String(id)));
    }

    let list = await Homework.find(filter)
      .populate('classId', 'name')
      .populate('subjectId', 'name code')
      .populate('teacherId', 'name')
      .sort({ createdAt: -1 })
      .lean();

    if (scopedStudentIds) {
      list = list.map((hw) => ({
        ...hw,
        submissions: (hw.submissions || []).filter((s) => scopedStudentIds.has(String(s.studentId))),
      }));
    }
    res.json(list);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/homework', authorizeModule('homework', 'create'), async (req, res) => {
  try {
    const hw = await Homework.create(req.body);
    res.status(201).json(hw);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/homework/:id/submit', authorizeModule('homework', 'view'), async (req, res) => {
  try {
    const hw = await Homework.findById(req.params.id);
    if (!hw) return res.status(404).json({ message: 'Homework not found' });
    let subStudentId = req.body.studentId;
    let subStudentName = req.body.studentName || req.user.name;
    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st) return res.status(403).json({ message: 'Student profile not found' });
      subStudentId = st._id;
      subStudentName = `${st.firstName} ${st.lastName}`.trim();
    }
    hw.submissions.push({
      studentId: subStudentId,
      studentName: subStudentName,
      fileUrl: req.body.fileUrl || '',
      notes: req.body.notes || '',
      status: 'Submitted',
    });
    await hw.save();
    res.json(hw);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/homework/:id/review/:subId', authorizeModule('homework', 'edit'), async (req, res) => {
  try {
    const hw = await Homework.findById(req.params.id);
    if (!hw) return res.status(404).json({ message: 'Homework not found' });
    const sub = hw.submissions.id(req.params.subId);
    if (!sub) return res.status(404).json({ message: 'Submission not found' });
    sub.status = 'Reviewed';
    sub.marks = req.body.marks;
    sub.teacherRemarks = req.body.teacherRemarks || '';
    await hw.save();
    res.json(hw);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/homework/:id', authorizeModule('homework', 'delete'), async (req, res) => {
  try {
    await Homework.findByIdAndDelete(req.params.id);
    res.json({ message: 'Homework deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ===================== TRANSPORT =====================
router.get('/transport/vehicles', authorizeModule('transport', 'view'), async (req, res) => {
  try {
    const list = await Vehicle.find().populate('driverId', 'name phone').sort({ createdAt: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/transport/vehicles', authorizeModule('transport', 'create'), async (req, res) => {
  try {
    const v = await Vehicle.create(req.body);
    res.status(201).json(v);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/transport/vehicles/:id', authorizeModule('transport', 'edit'), async (req, res) => {
  try {
    const v = await Vehicle.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' });
    res.json(v);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get('/transport/routes', authorizeModule('transport', 'view'), async (req, res) => {
  try {
    let scopedIds = null;
    const filter = {};
    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st) return res.json([]);
      scopedIds = new Set([String(st._id)]);
      filter['assignedStudents.studentId'] = st._id;
    } else if (req.user.role === 'Parent') {
      const p = await getParentForUser(req.user);
      const childIds = p?.childrenIds || [];
      if (childIds.length === 0) return res.json([]);
      scopedIds = new Set(childIds.map((id) => String(id)));
      filter['assignedStudents.studentId'] = { $in: childIds };
    }

    let routes = await TransportRoute.find(filter)
      .populate('vehicleId', 'vehicleNumber driverName driverPhone')
      .populate('assignedStudents.studentId', 'firstName lastName admissionNo')
      .lean();

    if (scopedIds) {
      routes = routes.map((r) => ({
        ...r,
        assignedStudents: (r.assignedStudents || []).filter((a) =>
          scopedIds.has(String(a.studentId?._id || a.studentId))
        ),
      }));
    }
    res.json(routes);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/transport/routes', authorizeModule('transport', 'create'), async (req, res) => {
  try {
    const route = await TransportRoute.create(req.body);
    res.status(201).json(route);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/transport/routes/:id', authorizeModule('transport', 'edit'), async (req, res) => {
  try {
    const route = await TransportRoute.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' });
    res.json(route);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// ===================== ADMISSIONS & ENQUIRIES =====================
router.get('/admissions', authorizeModule('admissions', 'view'), async (req, res) => {
  try {
    const list = await AdmissionEnquiry.find().sort({ createdAt: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/admissions', authorizeModule('admissions', 'create'), async (req, res) => {
  try {
    const item = await AdmissionEnquiry.create(req.body);
    res.status(201).json(item);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

const escapeRegex = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const generateStudentPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `Stu@${suffix}`;
};

const createStudentFromAdmission = async (item) => {
  const cleanEmail = (item.email || '').toLowerCase().trim();

  if (item.convertedStudentId) {
    const existingById = await Student.findById(item.convertedStudentId);
    if (existingById) return { student: existingById, created: false, userCreated: false, tempPassword: '' };
  }

  if (cleanEmail) {
    const existingByEmail = await Student.findOne({ email: cleanEmail });
    if (existingByEmail) {
      item.convertedStudentId = existingByEmail._id;
      await item.save();
      return { student: existingByEmail, created: false, userCreated: false, tempPassword: '' };
    }
  }

  const nameParts = String(item.studentName || '').trim().split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] || 'Student';
  const lastName = nameParts.slice(1).join(' ');

  let classDoc = null;
  if (item.applyingClass) {
    classDoc = await ClassRoom.findOne({
      name: new RegExp(`^${escapeRegex(item.applyingClass.trim())}$`, 'i'),
    });
  }
  if (!classDoc) {
    classDoc = await ClassRoom.findOne().sort({ numericOrder: 1 });
  }
  const sectionName = classDoc?.sections?.[0]?.name || 'A';

  let sessionDoc = null;
  if (item.sessionName) {
    sessionDoc = await AcademicSession.findOne({ name: item.sessionName.trim() });
    if (!sessionDoc) {
      sessionDoc = await AcademicSession.create({
        name: item.sessionName.trim(),
        isActive: false,
      });
    }
  } else {
    sessionDoc = await AcademicSession.findOne({ isActive: true });
    if (!sessionDoc) sessionDoc = await AcademicSession.findOne().sort({ createdAt: -1 });
  }

  const yr = new Date().getFullYear();
  let admissionNo = `ADM-${yr}-${String(Date.now()).slice(-5)}`;
  if (await Student.exists({ admissionNo })) {
    admissionNo = `ADM-${yr}-${String(Date.now()).slice(-4)}${crypto.randomInt(10, 99)}`;
  }

  const student = await Student.create({
    admissionNo,
    firstName,
    lastName,
    dob: item.dob || undefined,
    email: cleanEmail,
    phone: item.phone || '',
    address: item.address || '',
    classId: classDoc?._id || null,
    sectionName,
    sessionId: sessionDoc?._id || null,
    status: 'Active',
    parentDetails: {
      fatherName: item.parentName || '',
      guardianName: item.parentName || '',
      phone: item.phone || '',
      email: cleanEmail,
    },
    emergencyContact: {
      name: item.parentName || '',
      relation: 'Parent',
      phone: item.phone || '',
    },
    previousSchool: {
      schoolName: item.previousSchool || '',
    },
  });

  item.convertedStudentId = student._id;
  await item.save();

  let userCreated = false;
  let tempPassword = '';
  if (cleanEmail) {
    const existingUser = await User.findOne({ email: cleanEmail });
    if (!existingUser) {
      tempPassword = generateStudentPassword();
      await User.create({
        name: item.studentName,
        email: cleanEmail,
        phone: item.phone || '',
        password: tempPassword,
        role: 'Student',
        status: 'Active',
        linkedProfileId: student._id,
        linkedModel: 'Student',
      });
      userCreated = true;
    }
  }

  return { student, created: true, userCreated, tempPassword };
};

router.put('/admissions/:id', authorizeModule('admissions', 'edit'), async (req, res) => {
  try {
    const prev = await AdmissionEnquiry.findById(req.params.id).lean();
    if (!prev) return res.status(404).json({ message: 'Admission record not found' });

    const requestedAccept = req.body.status === 'Confirmed' || req.body.status === 'Approved';
    if (requestedAccept && req.user.role !== 'Super Admin') {
      return res.status(403).json({
        message: 'Only Super Admin can accept registration requests and activate student portal login.',
      });
    }

    const item = await AdmissionEnquiry.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' });

    let conversion = { student: null, created: false, userCreated: false, tempPassword: '' };
    const isAccepted = item.status === 'Confirmed' || item.status === 'Approved';
    if (isAccepted && !item.convertedStudentId) {
      conversion = await createStudentFromAdmission(item);
      if (conversion.created) {
        await logAudit(req, {
          action: 'CREATE',
          module: 'students',
          targetId: conversion.student._id,
          summary: `Auto-enrolled student ${conversion.student.firstName} ${conversion.student.lastName} (${conversion.student.admissionNo}) after Super Admin acceptance`,
        });
      }
    }

    let mailResult = { sent: false };
    const loginPortalUrl = process.env.ADMIN_URL ? `${process.env.ADMIN_URL}/login` : 'http://localhost:5173/login';

    if (item?.email && requestedAccept && (req.body.status !== prev.status || conversion.created)) {
      const admLine = conversion.student
        ? `<p><strong>Admission No:</strong> ${conversion.student.admissionNo} &bull; <strong>Section:</strong> ${conversion.student.sectionName}</p>`
        : '';
      const loginLine = conversion.userCreated
        ? `<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px 18px;margin:14px 0;"><div style="font-weight:800;color:#0B3B78;margin-bottom:6px;">Your ERP Portal Login Credentials</div><div><strong>Login Email:</strong> ${item.email}</div><div><strong>Auto-Generated Password:</strong> <code style="background:#e2e8f0;padding:2px 8px;border-radius:4px;font-weight:700;">${conversion.tempPassword}</code></div><div style="margin-top:6px;"><strong>Portal Link:</strong> <a href="${loginPortalUrl}">${loginPortalUrl}</a></div><div style="font-size:12px;color:#475569;margin-top:6px;">You can now log in using this email and password. We recommend updating your password after signing in.</div></div>`
        : '';
      try {
        mailResult = await sendMail({
          to: item.email,
          subject: `Registration Accepted — Login Credentials for ${item.studentName}`,
          title: 'Congratulations! Registration Accepted',
          bodyHtml: `<p>Dear <strong>${item.parentName}</strong>,</p><p>Your registration application for <strong>${item.studentName}</strong> (Class: <strong>${item.applyingClass}</strong>${item.sessionName ? `, Session: <strong>${item.sessionName}</strong>` : ''}) has been <strong>ACCEPTED</strong> by the Super Admin.</p>${admLine}${loginLine}<p>Welcome to our school family!</p>`,
        });
      } catch (mailErr) {
        console.error('Admission acceptance mail error:', mailErr.message);
        mailResult = { sent: false, reason: mailErr.message };
      }
    } else if (item?.email && req.body.status === 'Rejected' && req.body.status !== prev.status) {
      notifyAsync({
        to: item.email,
        subject: `Admission Registration Update — ${item.studentName}`,
        title: 'Registration Application Status: Rejected',
        bodyHtml: `<p>Dear <strong>${item.parentName}</strong>,</p><p>Thank you for applying for <strong>${item.studentName}</strong> (${item.applyingClass}). Unfortunately, your registration application could not be approved at this time.</p>${req.body.notes ? `<p><strong>Remarks:</strong> ${req.body.notes}</p>` : ''}`,
      });
    }

    await logAudit(req, {
      action: 'UPDATE',
      module: 'admissions',
      targetId: item._id,
      summary: `Updated admission ${item.studentName} status to ${item.status}`,
    });
    res.json({
      ...item.toObject(),
      createdStudent: conversion.created ? conversion.student : null,
      studentPortalCreated: conversion.userCreated,
      emailSent: mailResult.sent,
      mailReason: mailResult.sent ? undefined : mailResult.reason,
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// ===================== NOTICES =====================
router.get('/notices', authorizeModule('notices', 'view'), async (req, res) => {
  try {
    const role = req.user.role;
    const filter = {};
    if (role === 'Student') {
      let student = null;
      if (req.user.linkedProfileId) {
        student = await Student.findById(req.user.linkedProfileId).select('classId').lean();
      }
      const orConds = [{ audience: 'All' }, { audience: 'Student' }];
      if (student?.classId) {
        orConds.push({ audience: 'Class', targetClassId: student.classId });
      }
      filter.$or = orConds;
    } else if (role === 'Teacher') {
      filter.audience = { $in: ['All', 'Teacher'] };
    } else if (role === 'Parent') {
      filter.audience = { $in: ['All', 'Parent'] };
    } else if (['Peon', 'Chowkidar', 'Librarian', 'Receptionist'].includes(role)) {
      filter.audience = { $in: ['All', 'Staff'] };
    }

    const list = await Notice.find(filter).populate('targetClassId', 'name').sort({ createdAt: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/notices', authorizeModule('notices', 'create'), async (req, res) => {
  try {
    const notice = await Notice.create({ ...req.body, createdBy: req.user.name });
    await logAudit(req, {
      action: 'CREATE',
      module: 'notices',
      targetId: notice._id,
      summary: `Published notice: ${notice.title}`,
    });
    if (notice.channels?.email) {
      const userFilter = { status: 'Active' };
      if (['Student', 'Teacher', 'Parent', 'Staff'].includes(notice.audience)) {
        userFilter.role = notice.audience === 'Staff' ? { $in: ['Peon', 'Chowkidar', 'Librarian', 'Receptionist'] } : notice.audience;
      }
      const recipients = await User.find(userFilter).select('email').limit(100).lean();
      notifyAsync({
        to: recipients.map((u) => u.email),
        subject: `[${notice.category}] ${notice.title}`,
        title: notice.title,
        bodyHtml: `<p>${notice.message}</p><p style="font-size:12px;color:#64748b;">Audience: ${notice.audience} • Published by ${notice.createdBy}</p>`,
      });
    }
    res.status(201).json(notice);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/notices/:id', authorizeModule('notices', 'edit'), async (req, res) => {
  try {
    const notice = await Notice.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' });
    if (!notice) return res.status(404).json({ message: 'Notice not found' });
    await logAudit(req, {
      action: 'UPDATE',
      module: 'notices',
      targetId: notice._id,
      summary: `Updated notice: ${notice.title}`,
    });
    res.json(notice);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/notices/:id', authorizeModule('notices', 'delete'), async (req, res) => {
  try {
    await Notice.findByIdAndDelete(req.params.id);
    res.json({ message: 'Notice deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ===================== INVENTORY =====================
router.get('/inventory', authorizeModule('inventory', 'view'), async (req, res) => {
  try {
    const items = await InventoryItem.find().sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/inventory', authorizeModule('inventory', 'create'), async (req, res) => {
  try {
    const item = await InventoryItem.create(req.body);
    res.status(201).json(item);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/inventory/:id/transaction', authorizeModule('inventory', 'edit'), async (req, res) => {
  try {
    const item = await InventoryItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Inventory item not found' });
    const { type, qty, note } = req.body;
    const count = Number(qty || 0);
    if (type === 'In') {
      item.totalQty += count;
      item.availableQty += count;
    } else if (type === 'Out') {
      item.availableQty = Math.max(0, item.availableQty - count);
    } else if (type === 'Damaged') {
      item.damagedQty += count;
      item.availableQty = Math.max(0, item.availableQty - count);
    }
    item.transactions.push({ type, qty: count, note, by: req.user.name });
    await item.save();
    res.json(item);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// ===================== ACCOUNTS & EXPENSES =====================
router.get('/accounts', authorizeModule('accounts', 'view'), async (req, res) => {
  try {
    const { type, category } = req.query;
    const filter = {};
    if (type) filter.type = type;
    if (category) filter.category = category;
    const transactions = await AccountTransaction.find(filter).sort({ date: -1 });
    const totalIncome = transactions
      .filter((t) => t.type === 'Income')
      .reduce((s, t) => s + t.amount, 0);
    const totalExpense = transactions
      .filter((t) => t.type === 'Expense')
      .reduce((s, t) => s + t.amount, 0);
    res.json({
      transactions,
      summary: {
        totalIncome,
        totalExpense,
        netProfit: totalIncome - totalExpense,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/accounts', authorizeModule('accounts', 'create'), async (req, res) => {
  try {
    const tx = await AccountTransaction.create({ ...req.body, recordedBy: req.user.name });
    res.status(201).json(tx);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/accounts/:id', authorizeModule('accounts', 'delete'), async (req, res) => {
  try {
    await AccountTransaction.findByIdAndDelete(req.params.id);
    res.json({ message: 'Transaction deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ===================== EVENTS & HOLIDAYS =====================
router.get('/events', authorizeModule('events', 'view'), async (req, res) => {
  try {
    const events = await SchoolEvent.find().sort({ startDate: 1 });
    res.json(events);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/events', authorizeModule('events', 'create'), async (req, res) => {
  try {
    const ev = await SchoolEvent.create(req.body);
    res.status(201).json(ev);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/events/:id/register', async (req, res) => {
  try {
    const ev = await SchoolEvent.findById(req.params.id);
    if (!ev) return res.status(404).json({ message: 'Event not found' });
    ev.registeredParticipants.push({
      name: req.body.name || req.user.name,
      role: req.user.role,
      userId: req.user._id,
    });
    await ev.save();
    res.json(ev);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/events/:id', authorizeModule('events', 'edit'), async (req, res) => {
  try {
    const ev = await SchoolEvent.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' });
    if (!ev) return res.status(404).json({ message: 'Event not found' });
    res.json(ev);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/events/:id', authorizeModule('events', 'delete'), async (req, res) => {
  try {
    await SchoolEvent.findByIdAndDelete(req.params.id);
    res.json({ message: 'Event deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ===================== REPORTS & ANALYTICS =====================
router.get('/reports/overview', authorizeModule('reports', 'view'), async (req, res) => {
  try {
    const [students, teachers, staff, books, fees, accounts, admissions] = await Promise.all([
      Student.find().populate('classId', 'name').lean(),
      Teacher.find().lean(),
      Staff.find().lean(),
      Book.find().lean(),
      FeeRecord.find().populate('studentId', 'firstName lastName admissionNo').lean(),
      AccountTransaction.find().lean(),
      AdmissionEnquiry.find().lean(),
    ]);
    res.json({ students, teachers, staff, books, fees, accounts, admissions });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ===================== SETTINGS & BACKUP (SUPER ADMIN ONLY) =====================
router.get('/settings', requireSuperAdmin, async (req, res) => {
  try {
    let settings = await Settings.findOne();
    if (!settings) settings = await Settings.create({});
    res.json(settings);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/settings', requireSuperAdmin, async (req, res) => {
  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create(req.body);
    } else {
      Object.assign(settings, req.body);
      await settings.save();
    }
    if (req.body.activeSessionName) {
      const targetSession = await AcademicSession.findOne({ name: req.body.activeSessionName.trim() });
      if (targetSession) {
        await AcademicSession.updateMany({}, { isActive: false });
        targetSession.isActive = true;
        await targetSession.save();
      }
    }
    await logAudit(req, {
      action: 'UPDATE',
      module: 'settings',
      targetId: settings._id,
      summary: 'Updated school ERP settings',
    });
    res.json(settings);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get('/settings/backup', requireSuperAdmin, async (req, res) => {
  try {
    const [students, teachers, staff, fees, accounts, settings, siteContent] = await Promise.all([
      Student.find().lean(),
      Teacher.find().lean(),
      Staff.find().lean(),
      FeeRecord.find().lean(),
      AccountTransaction.find().lean(),
      Settings.findOne().lean(),
      SiteContent.findOne().lean(),
    ]);
    res.json({
      exportedAt: new Date(),
      students,
      teachers,
      staff,
      fees,
      accounts,
      settings,
      siteContent,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ===================== DYNAMIC WEBSITE CMS (ADMIN MANAGED) =====================
router.get('/website-content', authorizeModule('website', 'view'), async (req, res) => {
  try {
    let content = await SiteContent.findOne();
    if (!content) content = await SiteContent.create({});
    res.json(content);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/website-content', authorizeModule('website', 'edit'), async (req, res) => {
  try {
    let content = await SiteContent.findOne();
    if (!content) {
      content = await SiteContent.create(req.body);
    } else {
      Object.assign(content, req.body);
      await content.save();
    }
    await logAudit(req, {
      action: 'UPDATE',
      module: 'website',
      targetId: content._id,
      summary: 'Updated dynamic public website content & photos',
    });
    res.json(content);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// ===================== AUDIT LOGS =====================
router.get('/audit-logs', authorizeModule('audit', 'view'), async (req, res) => {
  try {
    const { action, module: mod, search } = req.query;
    const filter = {};
    if (action) filter.action = action;
    if (mod) filter.module = mod;
    if (search) {
      filter.$or = [
        { userName: new RegExp(search, 'i') },
        { userRole: new RegExp(search, 'i') },
        { summary: new RegExp(search, 'i') },
        { module: new RegExp(search, 'i') },
      ];
    }
    const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(500);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/audit-logs/users-activity', authorizeModule('audit', 'view'), async (req, res) => {
  try {
    const users = await User.find()
      .select('name email phone role status createdAt updatedAt lastLogin loginHistory')
      .sort({ lastLogin: -1, createdAt: -1 })
      .lean();
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
