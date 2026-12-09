const mongoose = require('mongoose');

const feeRecordSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom', default: null },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    title: { type: String, required: true },
    feeType: {
      type: String,
      enum: ['Monthly', 'Admission', 'Examination', 'Transport', 'Library Fine', 'Other'],
      default: 'Monthly',
    },
    month: { type: String, default: '' },
    amount: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    scholarshipName: { type: String, default: '' },
    scholarshipAmount: { type: Number, default: 0 },
    lateFine: { type: Number, default: 0 },
    netAmount: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    pendingAmount: { type: Number, required: true },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: ['Pending', 'Partial', 'Paid'], default: 'Pending' },
    payments: [
      {
        receiptNo: String,
        amount: Number,
        method: {
          type: String,
          enum: ['Cash', 'UPI', 'Card', 'Online Gateway', 'Bank Transfer'],
          default: 'Cash',
        },
        transactionId: String,
        paidAt: { type: Date, default: Date.now },
        collectedBy: String,
        remarks: String,
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('FeeRecord', feeRecordSchema);
