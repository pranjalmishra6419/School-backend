const express = require('express');
const crypto = require('crypto');
const Student = require('../models/Student');
const ClassRoom = require('../models/ClassRoom');
const User = require('../models/User');
const Parent = require('../models/Parent');
const Attendance = require('../models/Attendance');
const FeeRecord = require('../models/FeeRecord');
const ExamMark = require('../models/ExamMark');
const BookIssue = require('../models/BookIssue');
const LeaveRequest = require('../models/LeaveRequest');
const TransportRoute = require('../models/TransportRoute');
const Homework = require('../models/Homework');
const AdmissionEnquiry = require('../models/AdmissionEnquiry');
const { protect, authorizeModule } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');
const { notifyAsync } = require('../utils/mailer');
const { isManagementRole, getStudentForUser, getParentForUser } = require('../utils/roleScope');

const router = express.Router();
router.use(protect);

const syncParentLink = async (student) => {
  const parentEmail = (student.parentDetails?.email || '').toLowerCase().trim();
  if (!parentEmail) return;
  const parentDoc = await Parent.findOne({ email: parentEmail });
  if (parentDoc) {
    const exists = (parentDoc.childrenIds || []).some((id) => String(id) === String(student._id));
    if (!exists) {
      parentDoc.childrenIds.push(student._id);
      await parentDoc.save();
    }
  }
};

const syncStudentChanges = async (student) => {
  const fullName = `${student.firstName} ${student.lastName}`.trim();
  const cleanEmail = (student.email || '').toLowerCase().trim();

  // Sync linked User account (name, email, phone, Active/Blocked status)
  const linkedUser = await User.findOne({ linkedProfileId: student._id, linkedModel: 'Student' });
  if (linkedUser) {
    linkedUser.name = fullName;
    if (cleanEmail) linkedUser.email = cleanEmail;
    linkedUser.phone = student.phone || '';
    linkedUser.status = student.status === 'Active' ? 'Active' : 'Blocked';
    await linkedUser.save();
  }

  // Sync denormalized names/classes across Attendance & BookIssue
  await Promise.all([
    Attendance.updateMany(
      { targetType: 'Student', targetId: student._id },
      {
        $set: {
          targetName: fullName,
          ...(student.classId ? { classId: student.classId?._id || student.classId } : {}),
          ...(student.sectionName ? { sectionName: student.sectionName } : {}),
        },
      }
    ),
    BookIssue.updateMany(
      { borrowerType: 'Student', borrowerId: student._id },
      { $set: { borrowerName: fullName } }
    ),
    syncParentLink(student),
  ]);
};

router.get('/', authorizeModule('students', 'view'), async (req, res) => {
  try {
    const { classId, sectionName, status, search } = req.query;
    const filter = {};
    if (classId) filter.classId = classId;
    if (sectionName) filter.sectionName = sectionName;
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { firstName: new RegExp(search, 'i') },
        { lastName: new RegExp(search, 'i') },
        { admissionNo: new RegExp(search, 'i') },
        { rollNo: new RegExp(search, 'i') },
        { 'parentDetails.fatherName': new RegExp(search, 'i') },
        { 'parentDetails.phone': new RegExp(search, 'i') },
      ];
    }

    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st) return res.json([]);
      filter._id = st._id;
    } else if (req.user.role === 'Parent') {
      const parent = await getParentForUser(req.user);
      const childIds = parent?.childrenIds || [];
      if (childIds.length === 0) return res.json([]);
      filter._id = { $in: childIds };
    }

    const students = await Student.find(filter)
      .populate('classId', 'name')
      .populate('sessionId', 'name')
      .sort({ createdAt: -1 });
    res.json(students);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/leaving-records', authorizeModule('students', 'view'), async (req, res) => {
  try {
    if (!isManagementRole(req.user.role) && req.user.role !== 'Receptionist') {
      return res.json([]);
    }
    const records = await Student.find({
      $or: [{ status: 'Transferred' }, { status: 'Inactive' }, { 'tcDetails.issued': true }],
    })
      .populate('classId', 'name')
      .sort({ updatedAt: -1 });
    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/:id', authorizeModule('students', 'view'), async (req, res) => {
  try {
    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st || String(st._id) !== String(req.params.id)) {
        return res.status(403).json({ message: 'You can only view your own student profile' });
      }
    } else if (req.user.role === 'Parent') {
      const parent = await getParentForUser(req.user);
      const isChild = (parent?.childrenIds || []).some((id) => String(id) === String(req.params.id));
      if (!isChild) {
        return res.status(403).json({ message: 'You can only view your own children' });
      }
    }

    const student = await Student.findById(req.params.id)
      .populate('classId', 'name sections')
      .populate('sessionId', 'name');
    if (!student) return res.status(404).json({ message: 'Student not found' });
    res.json(student);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/', authorizeModule('students', 'create'), async (req, res) => {
  try {
    const payload = { ...req.body };
    if (!payload.admissionNo) {
      payload.admissionNo = `ADM-${Date.now().toString().slice(-6)}`;
    }
    const student = await Student.create(payload);

    // Automatically create Student portal User login if email provided & doesn't exist
    const cleanEmail = (student.email || '').toLowerCase().trim();
    let generatedPassword = '';
    if (cleanEmail) {
      const existingUser = await User.findOne({ email: cleanEmail });
      if (!existingUser) {
        generatedPassword = `Stu@${crypto.randomInt(100000, 999999)}`;
        await User.create({
          name: `${student.firstName} ${student.lastName}`.trim(),
          email: cleanEmail,
          phone: student.phone || '',
          password: generatedPassword,
          role: 'Student',
          status: student.status === 'Active' ? 'Active' : 'Blocked',
          linkedProfileId: student._id,
          linkedModel: 'Student',
        });
      }
    }
    await syncParentLink(student);

    await logAudit(req, {
      action: 'CREATE',
      module: 'students',
      targetId: student._id,
      summary: `Admitted student ${student.firstName} ${student.lastName} (${student.admissionNo})`,
    });
    const loginHtml = generatedPassword
      ? `<p><strong>Portal Login Email:</strong> ${cleanEmail}<br/><strong>Auto-Generated Password:</strong> <code>${generatedPassword}</code></p>`
      : '';
    notifyAsync({
      to: [student.email, student.parentDetails?.email],
      subject: `Admission Confirmed — ${student.firstName} ${student.lastName}`,
      title: 'Student Admission Registered',
      bodyHtml: `<p>Dear Parent / Student,</p><p><strong>${student.firstName} ${student.lastName}</strong> has been enrolled with Admission No. <strong>${student.admissionNo}</strong>.</p>${loginHtml}`,
    });
    res.status(201).json(student);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/:id', authorizeModule('students', 'edit'), async (req, res) => {
  try {
    const student = await Student.findByIdAndUpdate(req.params.id, req.body, {
      returnDocument: 'after',
      runValidators: true,
    }).populate('classId', 'name');
    if (!student) return res.status(404).json({ message: 'Student not found' });

    await syncStudentChanges(student);

    await logAudit(req, {
      action: 'UPDATE',
      module: 'students',
      targetId: student._id,
      summary: `Updated student ${student.firstName} ${student.lastName}`,
    });
    notifyAsync({
      to: [student.email, student.parentDetails?.email],
      subject: `Student Profile Updated — ${student.firstName} ${student.lastName}`,
      title: 'Student Record Updated',
      bodyHtml: `<p>Student record for <strong>${student.firstName} ${student.lastName}</strong> (${student.admissionNo}) was updated by ${req.user.name}.</p>`,
    });
    res.json(student);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/:id/documents', authorizeModule('students', 'edit'), async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ message: 'Student not found' });
    student.documents.push(req.body);
    await student.save();
    res.json(student);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/promote', authorizeModule('students', 'edit'), async (req, res) => {
  try {
    const { studentIds, toClassId, toSectionName, sessionName } = req.body;
    const targetClass = await ClassRoom.findById(toClassId);
    if (!targetClass) return res.status(404).json({ message: 'Target class not found' });

    const students = await Student.find({ _id: { $in: studentIds } }).populate('classId', 'name');
    for (const s of students) {
      s.promotionHistory.push({
        fromClass: s.classId?.name || 'N/A',
        toClass: targetClass.name,
        sessionName: sessionName || 'Next Session',
      });
      s.classId = toClassId;
      if (toSectionName) s.sectionName = toSectionName;
      await s.save();
      await Attendance.updateMany(
        { targetType: 'Student', targetId: s._id },
        { $set: { classId: toClassId, ...(toSectionName ? { sectionName: toSectionName } : {}) } }
      );
    }
    await logAudit(req, {
      action: 'UPDATE',
      module: 'students',
      targetId: toClassId,
      summary: `Promoted ${students.length} students to ${targetClass.name}`,
    });
    res.json({ message: `Promoted ${students.length} students`, count: students.length });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/:id/issue-tc', authorizeModule('students', 'edit'), async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ message: 'Student not found' });

    student.tcDetails = {
      issued: true,
      tcNumber: req.body.tcNumber || `TC-${Date.now().toString().slice(-6)}`,
      issueDate: req.body.issueDate || new Date(),
      leavingReason: req.body.leavingReason || 'Parent Transfer',
      conduct: req.body.conduct || 'Good',
      remarks: req.body.remarks || '',
    };
    student.status = 'Transferred';
    await student.save();

    // Immediately deactivate linked Student login account
    await User.updateMany(
      { linkedProfileId: student._id, linkedModel: 'Student' },
      { $set: { status: 'Blocked' } }
    );

    await logAudit(req, {
      action: 'UPDATE',
      module: 'students',
      targetId: student._id,
      summary: `Issued Transfer Certificate (${student.tcDetails.tcNumber}) to ${student.firstName}`,
    });
    notifyAsync({
      to: [student.email, student.parentDetails?.email],
      subject: `Transfer Certificate Issued — ${student.tcDetails.tcNumber}`,
      title: 'Transfer Certificate Notification',
      bodyHtml: `<p>Transfer Certificate <strong>${student.tcDetails.tcNumber}</strong> has been issued for <strong>${student.firstName} ${student.lastName}</strong>.</p>`,
    });
    res.json(student);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/:id', authorizeModule('students', 'delete'), async (req, res) => {
  try {
    const student = await Student.findByIdAndDelete(req.params.id);
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const cleanEmail = (student.email || '').toLowerCase().trim();
    await Promise.all([
      // Remove Student login account so nothing works for that student anymore
      User.deleteMany({
        $or: [
          { linkedProfileId: student._id, linkedModel: 'Student' },
          ...(cleanEmail ? [{ email: cleanEmail, role: 'Student' }] : []),
        ],
      }),
      Attendance.deleteMany({ targetType: 'Student', targetId: student._id }),
      FeeRecord.deleteMany({ studentId: student._id }),
      ExamMark.deleteMany({ studentId: student._id }),
      BookIssue.deleteMany({ borrowerType: 'Student', borrowerId: student._id }),
      LeaveRequest.deleteMany({ applicantId: student._id }),
      TransportRoute.updateMany({}, { $pull: { assignedStudents: { studentId: student._id } } }),
      Parent.updateMany({}, { $pull: { childrenIds: student._id } }),
      Homework.updateMany({}, { $pull: { submissions: { studentId: student._id } } }),
      AdmissionEnquiry.updateMany({ convertedStudentId: student._id }, { $set: { convertedStudentId: null } }),
    ]);

    await logAudit(req, {
      action: 'DELETE',
      module: 'students',
      targetId: req.params.id,
      summary: `Deleted student ${student.firstName} ${student.lastName} (${student.admissionNo}) & cascaded cleanup`,
    });
    res.json({ message: 'Student and all linked portal access/records deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
