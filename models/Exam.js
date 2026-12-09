const mongoose = require('mongoose');

const examSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    examType: {
      type: String,
      enum: ['Unit Test', 'Half Yearly', 'Annual', 'Practical'],
      default: 'Unit Test',
    },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    classIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom' }],
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    schedule: [
      {
        classId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom' },
        subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject' },
        date: Date,
        startTime: String,
        endTime: String,
        room: String,
        maxMarks: { type: Number, default: 100 },
        passingMarks: { type: Number, default: 33 },
      },
    ],
    published: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Exam', examSchema);
