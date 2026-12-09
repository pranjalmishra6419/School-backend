const express = require('express');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const { protect, authorizeModule } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');

const router = express.Router();
router.use(protect);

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
    const doc = await Attendance.findByIdAndUpdate(
      req.params.id,
      {
        correctionRequest: {
          requestedStatus: req.body.requestedStatus,
          reason: req.body.reason || '',
          status: 'Pending',
        },
      },
      { new: true }
    );
    if (!doc) return res.status(404).json({ message: 'Attendance record not found' });
    res.json(doc);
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
    const leaves = await LeaveRequest.find().sort({ createdAt: -1 });
    res.json(leaves);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/leaves', async (req, res) => {
  try {
    const leave = await LeaveRequest.create(req.body);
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
      { new: true }
    );
    res.json(leave);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
