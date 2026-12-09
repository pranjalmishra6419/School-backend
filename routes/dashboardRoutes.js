const express = require('express');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const Staff = require('../models/Staff');
const Parent = require('../models/Parent');
const ClassRoom = require('../models/ClassRoom');
const Subject = require('../models/Subject');
const Attendance = require('../models/Attendance');
const FeeRecord = require('../models/FeeRecord');
const AccountTransaction = require('../models/AccountTransaction');
const SchoolEvent = require('../models/SchoolEvent');
const Exam = require('../models/Exam');
const ExamMark = require('../models/ExamMark');
const Homework = require('../models/Homework');
const Book = require('../models/Book');
const BookIssue = require('../models/BookIssue');
const AdmissionEnquiry = require('../models/AdmissionEnquiry');
const Notice = require('../models/Notice');
const Complaint = require('../models/Complaint');
const AuditLog = require('../models/AuditLog');
const { protect, authorizeModule } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

router.get('/', authorizeModule('dashboard', 'view'), async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const role = req.user.role;

    // 1. STUDENT PERSONAL DASHBOARD
    if (role === 'Student') {
      const student = req.user.linkedProfileId
        ? await Student.findById(req.user.linkedProfileId).populate('classId', 'name').lean()
        : await Student.findOne({ email: req.user.email.toLowerCase() }).populate('classId', 'name').lean();

      const studentId = student?._id;
      const classId = student?.classId?._id || student?.classId || null;

      const noticeFilter = {
        $or: [
          { audience: 'All' },
          { audience: 'Student' },
          ...(classId ? [{ audience: 'Class', targetClassId: classId }] : []),
        ],
      };

      const [attDocs, feeDocs, hwDocs, examDocs, markDocs, bookIssues, notices, upcomingEvents] =
        await Promise.all([
          studentId ? Attendance.find({ targetType: 'Student', targetId: studentId }).sort({ date: -1 }).limit(30).lean() : [],
          studentId ? FeeRecord.find({ studentId }).sort({ dueDate: 1 }).lean() : [],
          classId ? Homework.find({ classId }).populate('subjectId', 'name').sort({ dueDate: 1 }).limit(8).lean() : [],
          Exam.find({ endDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
          studentId ? ExamMark.find({ studentId }).populate('examId', 'name').populate('subjectId', 'name').sort({ createdAt: -1 }).limit(10).lean() : [],
          studentId ? BookIssue.find({ borrowerId: studentId, status: { $in: ['Issued', 'Overdue'] } }).populate('bookId', 'title author').lean() : [],
          Notice.find(noticeFilter).sort({ createdAt: -1 }).limit(10).lean(),
          SchoolEvent.find({ startDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
        ]);

      const present = attDocs.filter((a) => a.status === 'Present' || a.status === 'Late').length;
      const absent = attDocs.filter((a) => a.status === 'Absent').length;
      const attPct = attDocs.length > 0 ? Math.round((present / attDocs.length) * 100) : 0;

      return res.json({
        roleView: 'Student',
        profile: student,
        stats: {
          attendancePercentage: attPct,
          presentDays: present,
          absentDays: absent,
          totalPaidFees: feeDocs.reduce((s, f) => s + (f.paidAmount || 0), 0),
          pendingFees: feeDocs.reduce((s, f) => s + (f.pendingAmount || 0), 0),
          homeworkCount: hwDocs.length,
          issuedBooksCount: bookIssues.length,
        },
        myFees: feeDocs,
        myHomework: hwDocs,
        myMarks: markDocs,
        myBooks: bookIssues,
        upcomingExams: examDocs,
        upcomingEvents,
        notices,
      });
    }

    // 2. PEON / CHOWKIDAR (SUPPORT STAFF) DASHBOARD
    if (role === 'Peon' || role === 'Chowkidar') {
      const staff = req.user.linkedProfileId
        ? await Staff.findById(req.user.linkedProfileId).lean()
        : await Staff.findOne({ name: req.user.name }).lean();

      const [attDocs, notices, upcomingEvents] = await Promise.all([
        staff ? Attendance.find({ targetType: 'Staff', targetId: staff._id }).sort({ date: -1 }).limit(30).lean() : [],
        Notice.find({ audience: { $in: ['All', 'Staff'] } }).sort({ createdAt: -1 }).limit(10).lean(),
        SchoolEvent.find({ startDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
      ]);

      const duties = staff?.duties || [];
      const present = attDocs.filter((a) => a.status === 'Present' || a.status === 'Late').length;
      const absent = attDocs.filter((a) => a.status === 'Absent').length;

      return res.json({
        roleView: 'Staff',
        profile: staff,
        stats: {
          totalDuties: duties.length,
          completedDuties: duties.filter((d) => d.status === 'Completed').length,
          pendingDuties: duties.filter((d) => d.status !== 'Completed').length,
          presentDays: present,
          absentDays: absent,
        },
        myDuties: duties,
        myAttendance: attDocs.slice(0, 10),
        notices,
        upcomingEvents,
      });
    }

    // 3. TEACHER DASHBOARD
    if (role === 'Teacher') {
      const teacher = req.user.linkedProfileId
        ? await Teacher.findById(req.user.linkedProfileId)
            .populate('assignedSubjects', 'name code')
            .populate('assignedClasses.classId', 'name')
            .lean()
        : await Teacher.findOne({ email: req.user.email.toLowerCase() })
            .populate('assignedSubjects', 'name code')
            .populate('assignedClasses.classId', 'name')
            .lean();

      const [totalStudents, todayAtt, hwDocs, upcomingExams, upcomingEvents, notices] = await Promise.all([
        Student.countDocuments({ status: 'Active' }),
        Attendance.find({ date: today, targetType: 'Student' }).lean(),
        teacher ? Homework.find({ teacherId: teacher._id }).populate('classId', 'name').populate('subjectId', 'name').sort({ createdAt: -1 }).limit(6).lean() : [],
        Exam.find({ endDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
        SchoolEvent.find({ startDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
        Notice.find({ audience: { $in: ['All', 'Teacher'] } }).sort({ createdAt: -1 }).limit(8).lean(),
      ]);

      return res.json({
        roleView: 'Teacher',
        profile: teacher,
        stats: {
          assignedClassesCount: (teacher?.assignedClasses || []).length,
          assignedSubjectsCount: (teacher?.assignedSubjects || []).length,
          activeStudents: totalStudents,
          todayPresent: todayAtt.filter((a) => a.status === 'Present' || a.status === 'Late').length,
          todayAbsent: todayAtt.filter((a) => a.status === 'Absent').length,
          homeworkAssigned: hwDocs.length,
          hasPaymentQr: Boolean(teacher?.paymentDetails?.upiId || teacher?.paymentDetails?.qrCodeUrl),
        },
        myHomework: hwDocs,
        upcomingExams,
        upcomingEvents,
        notices,
      });
    }

    // 4. PARENT DASHBOARD
    if (role === 'Parent') {
      const parent = req.user.linkedProfileId
        ? await Parent.findById(req.user.linkedProfileId).populate({ path: 'childrenIds', populate: { path: 'classId', select: 'name' } }).lean()
        : await Parent.findOne({ email: req.user.email.toLowerCase() }).populate({ path: 'childrenIds', populate: { path: 'classId', select: 'name' } }).lean();

      const childIds = (parent?.childrenIds || []).map((c) => c._id);
      const [feeDocs, attDocs, upcomingExams, upcomingEvents, notices] = await Promise.all([
        FeeRecord.find({ studentId: { $in: childIds } }).populate('studentId', 'firstName lastName').lean(),
        Attendance.find({ targetType: 'Student', targetId: { $in: childIds } }).sort({ date: -1 }).limit(30).lean(),
        Exam.find({ endDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
        SchoolEvent.find({ startDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
        Notice.find({ audience: { $in: ['All', 'Parent'] } }).sort({ createdAt: -1 }).limit(8).lean(),
      ]);

      return res.json({
        roleView: 'Parent',
        profile: parent,
        children: parent?.childrenIds || [],
        stats: {
          childrenCount: childIds.length,
          totalPaidFees: feeDocs.reduce((s, f) => s + (f.paidAmount || 0), 0),
          pendingFees: feeDocs.reduce((s, f) => s + (f.pendingAmount || 0), 0),
          recentPresent: attDocs.filter((a) => a.status === 'Present' || a.status === 'Late').length,
        },
        myFees: feeDocs,
        upcomingExams,
        upcomingEvents,
        notices,
      });
    }

    // 5. LIBRARIAN DASHBOARD
    if (role === 'Librarian') {
      const [books, recentIssues, notices, upcomingEvents] = await Promise.all([
        Book.find().lean(),
        BookIssue.find().populate('bookId', 'title').sort({ createdAt: -1 }).limit(8).lean(),
        Notice.find({ audience: { $in: ['All', 'Staff'] } }).sort({ createdAt: -1 }).limit(6).lean(),
        SchoolEvent.find({ startDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
      ]);
      return res.json({
        roleView: 'Librarian',
        stats: {
          totalTitles: books.length,
          totalCopies: books.reduce((s, b) => s + (b.totalCopies || 0), 0),
          availableCopies: books.reduce((s, b) => s + (b.availableCopies || 0), 0),
          issuedCount: recentIssues.filter((i) => i.status === 'Issued' || i.status === 'Overdue').length,
        },
        recentIssues,
        notices,
        upcomingEvents,
      });
    }

    // 6. RECEPTIONIST DASHBOARD
    if (role === 'Receptionist') {
      const [enquiries, complaints, notices, upcomingEvents] = await Promise.all([
        AdmissionEnquiry.find().sort({ createdAt: -1 }).limit(8).lean(),
        Complaint.find().sort({ createdAt: -1 }).limit(6).lean(),
        Notice.find({ audience: { $in: ['All', 'Staff'] } }).sort({ createdAt: -1 }).limit(6).lean(),
        SchoolEvent.find({ startDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
      ]);
      return res.json({
        roleView: 'Receptionist',
        stats: {
          totalEnquiries: enquiries.length,
          newEnquiries: enquiries.filter((e) => e.status === 'New').length,
          pendingComplaints: complaints.filter((c) => c.status !== 'Resolved').length,
        },
        recentEnquiries: enquiries,
        recentComplaints: complaints,
        notices,
        upcomingEvents,
      });
    }

    // 7. ACCOUNTANT DASHBOARD (Finance focused, no audit trail dump)
    if (role === 'Accountant') {
      const [feeRecords, expenseDocs, notices] = await Promise.all([
        FeeRecord.find().populate('studentId', 'firstName lastName admissionNo').sort({ createdAt: -1 }).lean(),
        AccountTransaction.find().sort({ date: -1 }).lean(),
        Notice.find().sort({ createdAt: -1 }).limit(6).lean(),
      ]);

      const totalFeeCollection = feeRecords.reduce((sum, f) => sum + (f.paidAmount || 0), 0);
      const pendingFees = feeRecords.reduce((sum, f) => sum + (f.pendingAmount || 0), 0);
      const totalExpenses = expenseDocs.filter((e) => e.type === 'Expense').reduce((sum, e) => sum + (e.amount || 0), 0);
      const totalIncome = expenseDocs.filter((e) => e.type === 'Income').reduce((sum, e) => sum + (e.amount || 0), 0);

      const months = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleString('en-US', { month: 'short' });
        months.push({ key, label, feeIncome: 0, expenses: 0 });
      }
      for (const f of feeRecords) {
        for (const p of f.payments || []) {
          const pd = new Date(p.paidAt || f.updatedAt);
          const key = `${pd.getFullYear()}-${String(pd.getMonth() + 1).padStart(2, '0')}`;
          const m = months.find((x) => x.key === key);
          if (m) m.feeIncome += p.amount || 0;
        }
      }
      for (const e of expenseDocs.filter((x) => x.type === 'Expense')) {
        const ed = new Date(e.date || e.createdAt);
        const key = `${ed.getFullYear()}-${String(ed.getMonth() + 1).padStart(2, '0')}`;
        const m = months.find((x) => x.key === key);
        if (m) m.expenses += e.amount || 0;
      }

      return res.json({
        roleView: 'Accountant',
        stats: {
          totalFeeCollection,
          pendingFees,
          totalExpenses,
          netSurplus: totalIncome - totalExpenses,
        },
        pendingFeeList: feeRecords.filter((f) => f.pendingAmount > 0).slice(0, 8),
        charts: { financeTrend: months },
        notices,
      });
    }

    // 8. SUPER ADMIN / ADMIN / MANAGER EXECUTIVE DASHBOARD
    const isFullExecutive = role === 'Super Admin' || role === 'Admin';
    const [
      totalStudents,
      totalActiveStudents,
      totalTeachers,
      totalStaff,
      classes,
      totalSubjects,
      todayAttendanceDocs,
      feeRecords,
      expenseDocs,
      upcomingEvents,
      upcomingExams,
      recentComplaints,
      recentActivities,
      notices,
    ] = await Promise.all([
      Student.countDocuments(),
      Student.countDocuments({ status: 'Active' }),
      Teacher.countDocuments({ status: 'Active' }),
      Staff.countDocuments({ status: 'Active' }),
      ClassRoom.find().sort({ numericOrder: 1 }).lean(),
      Subject.countDocuments(),
      Attendance.find({ date: today, targetType: 'Student' }).lean(),
      isFullExecutive ? FeeRecord.find().lean() : Promise.resolve([]),
      isFullExecutive ? AccountTransaction.find({ type: 'Expense' }).lean() : Promise.resolve([]),
      SchoolEvent.find({ startDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
      Exam.find({ endDate: { $gte: new Date(today) } }).sort({ startDate: 1 }).limit(5).lean(),
      Complaint.find().sort({ createdAt: -1 }).limit(5).lean(),
      isFullExecutive ? AuditLog.find().sort({ createdAt: -1 }).limit(8).lean() : Promise.resolve([]),
      Notice.find().sort({ createdAt: -1 }).limit(6).lean(),
    ]);

    const todayPresent = todayAttendanceDocs.filter(
      (a) => a.status === 'Present' || a.status === 'Late'
    ).length;
    const todayAbsent = todayAttendanceDocs.filter((a) => a.status === 'Absent').length;
    const totalFeeCollection = feeRecords.reduce((sum, f) => sum + (f.paidAmount || 0), 0);
    const pendingFees = feeRecords.reduce((sum, f) => sum + (f.pendingAmount || 0), 0);
    const totalExpenses = expenseDocs.reduce((sum, e) => sum + (e.amount || 0), 0);

    const studentsByClass = await Student.aggregate([
      { $match: { status: 'Active', classId: { $ne: null } } },
      { $group: { _id: '$classId', count: { $sum: 1 } } },
    ]);
    const classChart = classes.map((c) => {
      const found = studentsByClass.find((s) => String(s._id) === String(c._id));
      const capacity = (c.sections || []).reduce((acc, s) => acc + (s.capacity || 40), 0);
      return { name: c.name, students: found ? found.count : 0, capacity };
    });

    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short' });
      months.push({ key, label, feeIncome: 0, expenses: 0 });
    }
    for (const f of feeRecords) {
      for (const p of f.payments || []) {
        const pd = new Date(p.paidAt || f.updatedAt);
        const key = `${pd.getFullYear()}-${String(pd.getMonth() + 1).padStart(2, '0')}`;
        const m = months.find((x) => x.key === key);
        if (m) m.feeIncome += p.amount || 0;
      }
    }
    for (const e of expenseDocs) {
      const ed = new Date(e.date || e.createdAt);
      const key = `${ed.getFullYear()}-${String(ed.getMonth() + 1).padStart(2, '0')}`;
      const m = months.find((x) => x.key === key);
      if (m) m.expenses += e.amount || 0;
    }

    const last7Dates = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      last7Dates.push(d.toISOString().split('T')[0]);
    }
    const att7 = await Attendance.find({
      date: { $in: last7Dates },
      targetType: 'Student',
    }).lean();
    const attendanceTrend = last7Dates.map((dt) => {
      const docs = att7.filter((a) => a.date === dt);
      return {
        date: dt.slice(5),
        present: docs.filter((a) => a.status === 'Present' || a.status === 'Late').length,
        absent: docs.filter((a) => a.status === 'Absent').length,
        leave: docs.filter((a) => a.status === 'Leave').length,
      };
    });

    res.json({
      roleView: isFullExecutive ? 'Executive' : 'Manager',
      stats: {
        totalStudents,
        totalTeachers,
        totalStaff,
        totalClasses: classes.length,
        totalSubjects,
        totalActiveStudents,
        todayAttendance: todayPresent,
        todayAbsentStudents: todayAbsent,
        ...(isFullExecutive ? { totalFeeCollection, pendingFees, totalExpenses } : {}),
      },
      upcomingEvents,
      upcomingExams,
      recentComplaints,
      recentActivities,
      notices,
      charts: {
        classChart,
        financeTrend: isFullExecutive ? months : [],
        attendanceTrend,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
