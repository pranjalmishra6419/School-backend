const mongoose = require('mongoose');

const homeworkSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom', required: true },
    sectionName: { type: String, default: 'A' },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null },
    dueDate: { type: Date, required: true },
    attachments: [{ title: String, url: String }],
    submissions: [
      {
        studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
        studentName: String,
        fileUrl: String,
        notes: String,
        submittedAt: { type: Date, default: Date.now },
        status: { type: String, enum: ['Pending', 'Submitted', 'Reviewed'], default: 'Submitted' },
        marks: Number,
        teacherRemarks: String,
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Homework', homeworkSchema);
