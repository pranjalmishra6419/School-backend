const express = require('express');
const Exam = require('../models/Exam');
const ExamMark = require('../models/ExamMark');
const Student = require('../models/Student');
const Settings = require('../models/Settings');
const { protect, authorizeModule } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');
const { getStudentForUser, getParentForUser } = require('../utils/roleScope');

const router = express.Router();
router.use(protect);

const computeGrade = (percent, scale) => {
  for (const rule of scale) {
    if (percent >= rule.minPercent && percent <= rule.maxPercent) {
      return rule.grade;
    }
  }
  return percent >= 33 ? 'D' : 'F';
};

router.get('/', authorizeModule('exams', 'view'), async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st) return res.json([]);
      filter.$or = [{ classIds: { $size: 0 } }, ...(st.classId ? [{ classIds: st.classId }] : [])];
      filter.published = true;
    } else if (req.user.role === 'Parent') {
      const p = await getParentForUser(req.user);
      const children = await Student.find({ _id: { $in: p?.childrenIds || [] } }).select('classId').lean();
      const classIds = children.map((c) => c.classId).filter(Boolean);
      filter.$or = [{ classIds: { $size: 0 } }, ...(classIds.length ? [{ classIds: { $in: classIds } }] : [])];
      filter.published = true;
    }

    const exams = await Exam.find(filter)
      .populate('classIds', 'name')
      .populate('schedule.classId', 'name')
      .populate('schedule.subjectId', 'name code')
      .sort({ startDate: -1 });
    res.json(exams);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/', authorizeModule('exams', 'create'), async (req, res) => {
  try {
    const exam = await Exam.create(req.body);
    await logAudit(req, {
      action: 'CREATE',
      module: 'exams',
      targetId: exam._id,
      summary: `Created exam ${exam.name} (${exam.examType})`,
    });
    res.status(201).json(exam);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/:id', authorizeModule('exams', 'edit'), async (req, res) => {
  try {
    const exam = await Exam.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' });
    res.json(exam);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/:id', authorizeModule('exams', 'delete'), async (req, res) => {
  try {
    await Exam.findByIdAndDelete(req.params.id);
    await ExamMark.deleteMany({ examId: req.params.id });
    res.json({ message: 'Exam deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- Marks Entry & Results ---
router.get('/marks', authorizeModule('exams', 'view'), async (req, res) => {
  try {
    const { examId, classId, studentId, subjectId } = req.query;
    const filter = {};
    if (examId) filter.examId = examId;
    if (classId) filter.classId = classId;
    if (studentId) filter.studentId = studentId;
    if (subjectId) filter.subjectId = subjectId;

    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st) return res.json([]);
      filter.studentId = st._id;
      delete filter.classId;
    } else if (req.user.role === 'Parent') {
      const p = await getParentForUser(req.user);
      const childIds = p?.childrenIds || [];
      if (childIds.length === 0) return res.json([]);
      filter.studentId =
        studentId && childIds.some((id) => String(id) === String(studentId))
          ? studentId
          : { $in: childIds };
      delete filter.classId;
    }

    const marks = await ExamMark.find(filter)
      .populate('studentId', 'firstName lastName admissionNo rollNo photo')
      .populate('subjectId', 'name code')
      .populate('classId', 'name')
      .populate('examId', 'name examType');
    res.json(marks);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/marks/bulk', authorizeModule('exams', 'create'), async (req, res) => {
  try {
    const { examId, classId, sectionName, subjectId, maxMarks = 100, passingMarks = 33, entries } = req.body;
    const ops = (entries || []).map((e) => ({
      updateOne: {
        filter: { examId, studentId: e.studentId, subjectId },
        update: {
          $set: {
            examId,
            studentId: e.studentId,
            classId,
            sectionName: sectionName || 'A',
            subjectId,
            marksObtained: Number(e.marksObtained || 0),
            maxMarks: Number(maxMarks),
            passingMarks: Number(passingMarks),
            isAbsent: Boolean(e.isAbsent),
            remarks: e.remarks || '',
            enteredBy: req.user._id,
          },
        },
        upsert: true,
      },
    }));
    if (ops.length > 0) await ExamMark.bulkWrite(ops);
    await logAudit(req, {
      action: 'UPDATE',
      module: 'exams',
      targetId: examId,
      summary: `Entered marks for ${ops.length} students`,
    });
    res.json({ message: `Saved ${ops.length} mark entries` });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get('/results/:examId', authorizeModule('exams', 'view'), async (req, res) => {
  try {
    const { classId } = req.query;
    const filter = { examId: req.params.examId };
    if (classId) filter.classId = classId;

    let scopedIds = null;
    if (req.user.role === 'Student') {
      const st = await getStudentForUser(req.user);
      if (!st) return res.json([]);
      scopedIds = new Set([String(st._id)]);
      filter.studentId = st._id;
      delete filter.classId;
    } else if (req.user.role === 'Parent') {
      const p = await getParentForUser(req.user);
      const childIds = p?.childrenIds || [];
      if (childIds.length === 0) return res.json([]);
      scopedIds = new Set(childIds.map((id) => String(id)));
      filter.studentId = { $in: childIds };
      delete filter.classId;
    }

    const [marks, settings] = await Promise.all([
      ExamMark.find(filter)
        .populate('studentId', 'firstName lastName admissionNo rollNo photo parentDetails')
        .populate('subjectId', 'name code')
        .populate('classId', 'name')
        .lean(),
      Settings.findOne().lean(),
    ]);

    const scale = settings?.examSettings?.gradingScale || [
      { grade: 'A+', minPercent: 90, maxPercent: 100 },
      { grade: 'A', minPercent: 80, maxPercent: 89.99 },
      { grade: 'B+', minPercent: 70, maxPercent: 79.99 },
      { grade: 'B', minPercent: 60, maxPercent: 69.99 },
      { grade: 'C', minPercent: 50, maxPercent: 59.99 },
      { grade: 'D', minPercent: 33, maxPercent: 49.99 },
      { grade: 'F', minPercent: 0, maxPercent: 32.99 },
    ];

    const byStudent = {};
    for (const m of marks) {
      if (!m.studentId) continue;
      const sid = String(m.studentId._id);
      if (scopedIds && !scopedIds.has(sid)) continue;
      if (!byStudent[sid]) {
        byStudent[sid] = {
          student: m.studentId,
          className: m.classId?.name || '',
          sectionName: m.sectionName,
          subjects: [],
          totalObtained: 0,
          totalMax: 0,
          failedCount: 0,
        };
      }
      const passed = !m.isAbsent && m.marksObtained >= (m.passingMarks || 33);
      if (!passed) byStudent[sid].failedCount += 1;
      byStudent[sid].totalObtained += m.isAbsent ? 0 : m.marksObtained;
      byStudent[sid].totalMax += m.maxMarks || 100;
      byStudent[sid].subjects.push({
        subjectName: m.subjectId?.name || 'Subject',
        subjectCode: m.subjectId?.code || '',
        marksObtained: m.marksObtained,
        maxMarks: m.maxMarks,
        passingMarks: m.passingMarks,
        isAbsent: m.isAbsent,
        passed,
      });
    }

    const ranked = Object.values(byStudent)
      .map((r) => {
        const percentage = r.totalMax > 0 ? Number(((r.totalObtained / r.totalMax) * 100).toFixed(2)) : 0;
        const grade = computeGrade(percentage, scale);
        return {
          ...r,
          percentage,
          grade,
          resultStatus: r.failedCount === 0 ? 'PASS' : 'FAIL',
        };
      })
      .sort((a, b) => b.percentage - a.percentage)
      .map((r, idx) => ({ ...r, rank: idx + 1 }));

    res.json(ranked);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
