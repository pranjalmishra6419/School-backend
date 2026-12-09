const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD
    targetType: { type: String, enum: ['Student', 'Teacher', 'Staff'], required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    targetName: { type: String, default: '' },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom', default: null },
    sectionName: { type: String, default: '' },
    status: { type: String, enum: ['Present', 'Absent', 'Leave', 'Late'], default: 'Present' },
    lateTime: { type: String, default: '' },
    remarks: { type: String, default: '' },
    source: { type: String, enum: ['Manual', 'Biometric'], default: 'Manual' },
    correctionRequest: {
      requestedStatus: { type: String, enum: ['Present', 'Absent', 'Leave', 'Late', null], default: null },
      reason: { type: String, default: '' },
      status: { type: String, enum: ['None', 'Pending', 'Approved', 'Rejected'], default: 'None' },
      reviewedBy: { type: String, default: '' },
    },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

attendanceSchema.index({ date: 1, targetType: 1, targetId: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);
