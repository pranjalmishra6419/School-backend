const mongoose = require('mongoose');

const complaintSchema = new mongoose.Schema(
  {
    submittedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    complainantName: { type: String, required: true },
    complainantRole: { type: String, default: 'Parent' },
    targetType: {
      type: String,
      enum: ['Teacher', 'Student', 'Staff', 'General'],
      default: 'General',
    },
    targetName: { type: String, default: '' },
    subject: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    assignedToUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedToName: { type: String, default: '' },
    status: { type: String, enum: ['Pending', 'In Progress', 'Resolved'], default: 'Pending' },
    adminReply: { type: String, default: '' },
    history: [
      {
        action: String,
        by: String,
        note: String,
        date: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Complaint', complaintSchema);
