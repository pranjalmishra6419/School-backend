const mongoose = require('mongoose');

const leaveRequestSchema = new mongoose.Schema(
  {
    applicantType: { type: String, enum: ['Teacher', 'Staff', 'Student'], required: true },
    applicantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    applicantName: { type: String, required: true },
    fromDate: { type: Date, required: true },
    toDate: { type: Date, required: true },
    leaveType: { type: String, default: 'Casual Leave' },
    reason: { type: String, required: true },
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    approvedBy: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);
