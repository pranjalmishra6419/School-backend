const express = require('express');
const Student = require('../models/Student');
const ClassRoom = require('../models/ClassRoom');
const { protect, authorizeModule } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');
const { notifyAsync } = require('../utils/mailer');

const router = express.Router();
router.use(protect);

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
    await logAudit(req, {
      action: 'CREATE',
      module: 'students',
      targetId: student._id,
      summary: `Admitted student ${student.firstName} ${student.lastName} (${student.admissionNo})`,
    });
    notifyAsync({
      to: [student.email, student.parentDetails?.email],
      subject: `Admission Confirmed — ${student.firstName} ${student.lastName}`,
      title: 'Student Admission Registered',
      bodyHtml: `<p>Dear Parent / Student,</p><p><strong>${student.firstName} ${student.lastName}</strong> has been enrolled with Admission No. <strong>${student.admissionNo}</strong>.</p>`,
    });
    res.status(201).json(student);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/:id', authorizeModule('students', 'edit'), async (req, res) => {
  try {
    const student = await Student.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    }).populate('classId', 'name');
    if (!student) return res.status(404).json({ message: 'Student not found' });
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
    await logAudit(req, {
      action: 'DELETE',
      module: 'students',
      targetId: req.params.id,
      summary: `Deleted student ${student.firstName} ${student.lastName}`,
    });
    res.json({ message: 'Student deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
