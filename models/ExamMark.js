const mongoose = require('mongoose');

const examMarkSchema = new mongoose.Schema(
  {
    examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom', required: true },
    sectionName: { type: String, default: 'A' },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    marksObtained: { type: Number, default: 0 },
    maxMarks: { type: Number, default: 100 },
    passingMarks: { type: Number, default: 33 },
    isAbsent: { type: Boolean, default: false },
    remarks: { type: String, default: '' },
    enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

examMarkSchema.index({ examId: 1, studentId: 1, subjectId: 1 }, { unique: true });

module.exports = mongoose.model('ExamMark', examMarkSchema);
