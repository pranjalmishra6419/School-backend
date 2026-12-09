const mongoose = require('mongoose');

const salaryRecordSchema = new mongoose.Schema(
  {
    employeeType: { type: String, enum: ['Teacher', 'Staff'], required: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeName: { type: String, required: true },
    employeeCode: { type: String, default: '' },
    designation: { type: String, default: '' },
    month: { type: String, required: true }, // e.g. "2026-12"
    basicSalary: { type: Number, default: 0 },
    allowances: { type: Number, default: 0 },
    bonus: { type: Number, default: 0 },
    deductions: { type: Number, default: 0 },
    advanceDeducted: { type: Number, default: 0 },
    netSalary: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    pendingAmount: { type: Number, default: 0 },
    status: { type: String, enum: ['Pending', 'Partial', 'Paid'], default: 'Pending' },
    paidAt: { type: Date, default: null },
    paymentMethod: { type: String, default: 'Bank Transfer' },
    slipNumber: { type: String, default: '' },
    payments: [
      {
        receiptNo: String,
        amount: Number,
        method: String,
        transactionId: String,
        paidAt: { type: Date, default: Date.now },
        paidBy: String,
        remarks: String,
      },
    ],
  },
  { timestamps: true }
);

salaryRecordSchema.index({ employeeType: 1, employeeId: 1, month: 1 }, { unique: true });

module.exports = mongoose.model('SalaryRecord', salaryRecordSchema);
