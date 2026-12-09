const mongoose = require('mongoose');

const timetableSchema = new mongoose.Schema(
  {
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom', required: true },
    sectionName: { type: String, default: 'A' },
    day: {
      type: String,
      enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      required: true,
    },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    periods: [
      {
        periodNo: Number,
        startTime: String,
        endTime: String,
        type: { type: String, enum: ['Class', 'Break', 'Lunch', 'Special'], default: 'Class' },
        subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
        teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null },
        room: { type: String, default: '' },
        label: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true }
);

timetableSchema.index({ classId: 1, sectionName: 1, day: 1 }, { unique: true });

module.exports = mongoose.model('Timetable', timetableSchema);
