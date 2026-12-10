const express = require('express');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const { protect, authorizeModule } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');
const {
  isManagementRole,
  getStudentForUser,
  getParentForUser,
  getTeacherForUser,
  getStaffForUser,
} = require('../utils/roleScope');

const router = express.Router();
router.use(protect);

const applyAttendanceScope = async (user, filter) => {
  const role = user.role;
  if (isManagementRole(role)) return true;

  if (role === 'Student') {
    const st = await getStudentForUser(user);
    if (!st) return false;
    filter.targetType = 'Student';
    filter.targetId = st._id;
    delete filter.classId;
    delete filter.sectionName;
    return true;
  }

  if (role === 'Parent') {
    const parent = await getParentForUser(user);
    const childIds = parent?.childrenIds || [];
    if (childIds.length === 0) return false;
    filter.targetType = 'Student';
    filter.targetId =
      filter.targetId && childIds.some((id) => String(id) === String(filter.targetId))
        ? filter.targetId
        : { $in: childIds };
    delete filter.classId;
    delete filter.sectionName;
    return true;
  }

  if (role === 'Peon' || role === 'Chowkidar') {
    const staff = await getStaffForUser(user);
    if (!staff) return false;
    filter.targetType = 'Staff';
    filter.targetId = staff._id;
    return true;
  }

  if (role === 'Teacher') {
    const teacher = await getTeacherForUser(user);
    if (filter.targetType === 'Teacher') {
      if (!teacher) return false;
      filter.targetId = teacher._id;
      return true;
    }
    if (filter.targetType === 'Staff') {
      return false;
    }
    // Teachers can view Student attendance
    filter.targetType = 'Student';
    return true;
  }

  return false;
};

router.get('/', authorizeModule('attendance', 'view'), async (req, res) => {
  try {
    const { date, month, targetType, classId, sectionName, targetId } = req.query;
    const filter = {};
    if (date) filter.date = date;
    if (month) filter.date = new RegExp(`^${month}`);
    if (targetType) filter.targetType = targetType;
    if (classId) filter.classId = classId;
    if (sectionName) filter.sectionName = sectionName;
    if (targetId) filter.targetId = targetId;

    const allowed = await applyAttendanceScope(req.user, filter);
    if (!allowed) return res.json([]);

    const records = await Attendance.find(filter)
      .populate('classId', 'name')
      .sort({ date: -1, targetName: 1 });
    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/mark-bulk', authorizeModule('attendance', 'create'), async (req, res) => {
  try {
    const { date, targetType, records, source = 'Manual' } = req.body;
    if (req.user.role === 'Teacher' && targetType !== 'Student') {
      return res.status(403).json({ message: 'Teachers can only mark student attendance' });
    }
    const ops = (records || []).map((r) => ({
      updateOne: {
        filter: { date, targetType, targetId: r.targetId },
        update: {
          $set: {
            date,
            targetType,
            targetId: r.targetId,
            targetName: r.targetName || '',
            classId: r.classId || null,
            sectionName: r.sectionName || '',
            status: r.status || 'Present',
            lateTime: r.lateTime || '',
            remarks: r.remarks || '',
            source,
            markedBy: req.user._id,
          },
        },
        upsert: true,
      },
    }));
    if (ops.length > 0) {
      await Attendance.bulkWrite(ops);
    }
    await logAudit(req, {
      action: 'CREATE',
      module: 'attendance',
      targetId: date,
      summary: `Marked ${ops.length} ${targetType} attendance (${source}) for ${date}`,
    });
    res.json({ message: `Saved ${ops.length} attendance records`, count: ops.length });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.post('/:id/correction-request', authorizeModule('attendance', 'view'), async (req, res) => {
  try {
    const existing = await Attendance.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Attendance record not found' });

    if (!isManagementRole(req.user.role)) {
      let allowed = false;
      if (req.user.role === 'Student') {
        const st = await getStudentForUser(req.user);
        allowed = st && String(existing.targetId) === String(st._id);
      } else if (req.user.role === 'Parent') {
        const p = await getParentForUser(req.user);
        allowed = (p?.childrenIds || []).some((id) => String(id) === String(existing.targetId));
      } else if (req.user.role === 'Teacher') {
        const t = await getTeacherForUser(req.user);
        allowed = (t && String(existing.targetId) === String(t._id)) || existing.targetType === 'Student';
      } else if (req.user.role === 'Peon' || req.user.role === 'Chowkidar') {
        const s = await getStaffForUser(req.user);
        allowed = s && String(existing.targetId) === String(s._id);
      }
      if (!allowed) {
        return res.status(403).json({ message: 'You can only request corrections for your own attendance' });
      }
    }

    existing.correctionRequest = {
      requestedStatus: req.body.requestedStatus,
      reason: req.body.reason || '',
      status: 'Pending',
    };
    await existing.save();
    res.json(existing);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/:id/correction-review', authorizeModule('attendance', 'edit'), async (req, res) => {
  try {
    const { decision } = req.body; // 'Approved' | 'Rejected'
    const doc = await Attendance.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Record not found' });
    if (decision === 'Approved' && doc.correctionRequest?.requestedStatus) {
      doc.status = doc.correctionRequest.requestedStatus;
    }
    doc.correctionRequest.status = decision;
    doc.correctionRequest.reviewedBy = req.user.name;
    await doc.save();
    await logAudit(req, {
      action: 'APPROVE',
      module: 'attendance',
      targetId: doc._id,
      summary: `${decision} attendance correction for ${doc.targetName} (${doc.date})`,
    });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get('/summary', authorizeModule('attendance', 'view'), async (req, res) => {
  try {
    const { month, targetType = 'Student' } = req.query;
    const filter = { targetType };
    if (month) filter.date = new RegExp(`^${month}`);

    const allowed = await applyAttendanceScope(req.user, filter);
    if (!allowed) return res.json([]);

    const records = await Attendance.find(filter).lean();

    const byTarget = {};
    for (const r of records) {
      const id = String(r.targetId);
      if (!byTarget[id]) {
        byTarget[id] = {
          targetId: id,
          targetName: r.targetName,
          present: 0,
          absent: 0,
          leave: 0,
          late: 0,
          total: 0,
        };
      }
      byTarget[id].total += 1;
      if (r.status === 'Present') byTarget[id].present += 1;
      else if (r.status === 'Absent') byTarget[id].absent += 1;
      else if (r.status === 'Leave') byTarget[id].leave += 1;
      else if (r.status === 'Late') {
        byTarget[id].late += 1;
        byTarget[id].present += 1;
      }
    }
    const summary = Object.values(byTarget).map((s) => ({
      ...s,
      percentage: s.total > 0 ? Math.round((s.present / s.total) * 100) : 0,
    }));
    res.json(summary);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- Leave Requests ---
router.get('/leaves', authorizeModule('attendance', 'view'), async (req, res) => {
  try {
    const filter = {};
    if (!isManagementRole(req.user.role)) {
      if (req.user.role === 'Student') {
        const st = await getStudentForUser(req.user);
        filter.applicantId = st?._id || null;
      } else if (req.user.role === 'Parent') {
        const p = await getParentForUser(req.user);
        filter.applicantId = { $in: p?.childrenIds || [] };
      } else if (req.user.role === 'Teacher') {
        const t = await getTeacherForUser(req.user);
        filter.$or = [{ applicantId: t?._id }, { applicantType: 'Student' }];
      } else if (req.user.role === 'Peon' || req.user.role === 'Chowkidar') {
        const s = await getStaffForUser(req.user);
        filter.applicantId = s?._id || null;
      }
    }
    const leaves = await LeaveRequest.find(filter).sort({ createdAt: -1 });
    res.json(leaves);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/leaves', async (req, res) => {
  try {
    const payload = { ...req.body };
    if (!isManagementRole(req.user.role)) {
      if (req.user.role === 'Student') {
        const st = await getStudentForUser(req.user);
        payload.applicantType = 'Student';
        payload.applicantId = st?._id || req.user.linkedProfileId;
        payload.applicantName = st ? `${st.firstName} ${st.lastName}`.trim() : req.user.name;
      } else if (req.user.role === 'Teacher') {
        const t = await getTeacherForUser(req.user);
        payload.applicantType = 'Teacher';
        payload.applicantId = t?._id || req.user.linkedProfileId;
        payload.applicantName = t?.name || req.user.name;
      } else if (req.user.role === 'Peon' || req.user.role === 'Chowkidar') {
        const s = await getStaffForUser(req.user);
        payload.applicantType = 'Staff';
        payload.applicantId = s?._id || req.user.linkedProfileId;
        payload.applicantName = s?.name || req.user.name;
      } else {
        payload.applicantName = payload.applicantName || req.user.name;
      }
    }
    const leave = await LeaveRequest.create(payload);
    res.status(201).json(leave);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/leaves/:id', authorizeModule('attendance', 'edit'), async (req, res) => {
  try {
    const leave = await LeaveRequest.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status, approvedBy: req.user.name },
      { returnDocument: 'after' }
    );
    res.json(leave);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
