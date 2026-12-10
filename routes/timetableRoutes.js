const express = require('express');
const Timetable = require('../models/Timetable');
const Student = require('../models/Student');
const { protect, authorizeModule } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');
const { getStudentForUser, getParentForUser } = require('../utils/roleScope');

const router = express.Router();
router.use(protect);

router.get('/', authorizeModule('timetable', 'view'), async (req, res) => {
  try {
    const { classId, sectionName, teacherId, subjectId } = req.query;
    const filter = {};
    if (classId) filter.classId = classId;
    if (sectionName) filter.sectionName = sectionName;

    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st?.classId) return res.json([]);
      filter.classId = st.classId;
      if (st.sectionName) filter.sectionName = st.sectionName;
    } else if (req.user.role === 'Parent') {
      const p = await getParentForUser(req.user);
      const children = await Student.find({ _id: { $in: p?.childrenIds || [] } }).select('classId').lean();
      const classIds = children.map((c) => c.classId).filter(Boolean);
      if (classIds.length === 0) return res.json([]);
      filter.classId = { $in: classIds };
    }

    let rows = await Timetable.find(filter)
      .populate('classId', 'name')
      .populate('periods.subjectId', 'name code')
      .populate('periods.teacherId', 'name employeeId')
      .lean();

    if (teacherId) {
      rows = rows.map((r) => ({
        ...r,
        periods: r.periods.filter((p) => String(p.teacherId?._id || p.teacherId) === teacherId),
      }));
    }
    if (subjectId) {
      rows = rows.map((r) => ({
        ...r,
        periods: r.periods.filter((p) => String(p.subjectId?._id || p.subjectId) === subjectId),
      }));
    }
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/', authorizeModule('timetable', 'create'), async (req, res) => {
  try {
    const { classId, sectionName, day, periods, sessionId } = req.body;
    const doc = await Timetable.findOneAndUpdate(
      { classId, sectionName: sectionName || 'A', day },
      { classId, sectionName: sectionName || 'A', day, periods, sessionId },
      { upsert: true, returnDocument: 'after' }
    )
      .populate('classId', 'name')
      .populate('periods.subjectId', 'name code')
      .populate('periods.teacherId', 'name employeeId');

    await logAudit(req, {
      action: 'UPDATE',
      module: 'timetable',
      targetId: doc._id,
      summary: `Saved timetable for ${day} (Section ${sectionName || 'A'})`,
    });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/:id', authorizeModule('timetable', 'delete'), async (req, res) => {
  try {
    await Timetable.findByIdAndDelete(req.params.id);
    res.json({ message: 'Timetable entry deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
