const express = require('express');
const AcademicSession = require('../models/AcademicSession');
const ClassRoom = require('../models/ClassRoom');
const Subject = require('../models/Subject');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const Settings = require('../models/Settings');
const { protect, authorizeModule } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');

const router = express.Router();
router.use(protect);

// --- Academic Sessions ---
router.get('/sessions', async (req, res) => {
  try {
    const sessions = await AcademicSession.find().sort({ createdAt: -1 });
    res.json(sessions);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/sessions', authorizeModule('classes', 'create'), async (req, res) => {
  try {
    if (req.body.isActive) {
      await AcademicSession.updateMany({}, { isActive: false });
      await Settings.updateMany({}, { $set: { activeSessionName: req.body.name } });
    }
    const session = await AcademicSession.create(req.body);
    res.status(201).json(session);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/sessions/:id/activate', authorizeModule('classes', 'edit'), async (req, res) => {
  try {
    await AcademicSession.updateMany({}, { isActive: false });
    const session = await AcademicSession.findByIdAndUpdate(
      req.params.id,
      { isActive: true },
      { returnDocument: 'after' }
    );
    if (session?.name) {
      await Settings.updateMany({}, { $set: { activeSessionName: session.name } });
    }
    res.json(session);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// --- Classes & Sections ---
router.get('/classes', authorizeModule('classes', 'view'), async (req, res) => {
  try {
    const classes = await ClassRoom.find()
      .populate('sections.classTeacherId', 'name employeeId')
      .populate('sessionId', 'name')
      .sort({ numericOrder: 1, name: 1 })
      .lean();

    const studentCounts = await Student.aggregate([
      { $match: { status: 'Active', classId: { $ne: null } } },
      { $group: { _id: { classId: '$classId', sectionName: '$sectionName' }, count: { $sum: 1 } } },
    ]);

    const enriched = classes.map((cls) => {
      let totalStrength = 0;
      let totalCapacity = 0;
      const sections = (cls.sections || []).map((sec) => {
        const match = studentCounts.find(
          (s) => String(s._id.classId) === String(cls._id) && s._id.sectionName === sec.name
        );
        const strength = match ? match.count : 0;
        const capacity = sec.capacity || 40;
        totalStrength += strength;
        totalCapacity += capacity;
        return {
          ...sec,
          strength,
          availableSeats: Math.max(0, capacity - strength),
        };
      });
      return {
        ...cls,
        sections,
        totalStrength,
        totalCapacity,
        availableSeats: Math.max(0, totalCapacity - totalStrength),
        isEmpty: totalStrength === 0,
      };
    });

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/classes', authorizeModule('classes', 'create'), async (req, res) => {
  try {
    const cls = await ClassRoom.create(req.body);
    await logAudit(req, {
      action: 'CREATE',
      module: 'classes',
      targetId: cls._id,
      summary: `Created class ${cls.name}`,
    });
    res.status(201).json(cls);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/classes/:id', authorizeModule('classes', 'edit'), async (req, res) => {
  try {
    const cls = await ClassRoom.findByIdAndUpdate(req.params.id, req.body, {
      returnDocument: 'after',
      runValidators: true,
    });
    if (!cls) return res.status(404).json({ message: 'Class not found' });
    await logAudit(req, {
      action: 'UPDATE',
      module: 'classes',
      targetId: cls._id,
      summary: `Updated class ${cls.name}`,
    });
    res.json(cls);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/classes/:id', authorizeModule('classes', 'delete'), async (req, res) => {
  try {
    const cls = await ClassRoom.findByIdAndDelete(req.params.id);
    if (!cls) return res.status(404).json({ message: 'Class not found' });
    await Subject.updateMany({}, { $pull: { classIds: cls._id } });
    await logAudit(req, {
      action: 'DELETE',
      module: 'classes',
      targetId: req.params.id,
      summary: `Deleted class ${cls.name}`,
    });
    res.json({ message: 'Class deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- Subjects ---
router.get('/subjects', authorizeModule('subjects', 'view'), async (req, res) => {
  try {
    const { classId } = req.query;
    const filter = {};
    if (classId) filter.classIds = classId;
    const subjects = await Subject.find(filter)
      .populate('classIds', 'name')
      .populate('teacherIds', 'name employeeId')
      .sort({ name: 1 });
    res.json(subjects);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/subjects', authorizeModule('subjects', 'create'), async (req, res) => {
  try {
    const subject = await Subject.create(req.body);
    await logAudit(req, {
      action: 'CREATE',
      module: 'subjects',
      targetId: subject._id,
      summary: `Added subject ${subject.name} (${subject.code})`,
    });
    res.status(201).json(subject);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/subjects/:id', authorizeModule('subjects', 'edit'), async (req, res) => {
  try {
    const subject = await Subject.findByIdAndUpdate(req.params.id, req.body, {
      returnDocument: 'after',
      runValidators: true,
    })
      .populate('classIds', 'name')
      .populate('teacherIds', 'name employeeId');
    if (!subject) return res.status(404).json({ message: 'Subject not found' });
    await logAudit(req, {
      action: 'UPDATE',
      module: 'subjects',
      targetId: subject._id,
      summary: `Updated subject ${subject.name}`,
    });
    res.json(subject);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/subjects/:id', authorizeModule('subjects', 'delete'), async (req, res) => {
  try {
    const subject = await Subject.findByIdAndDelete(req.params.id);
    if (!subject) return res.status(404).json({ message: 'Subject not found' });
    await Teacher.updateMany({}, { $pull: { assignedSubjects: subject._id } });
    await logAudit(req, {
      action: 'DELETE',
      module: 'subjects',
      targetId: req.params.id,
      summary: `Deleted subject ${subject.name}`,
    });
    res.json({ message: 'Subject deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
