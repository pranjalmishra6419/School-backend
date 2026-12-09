const mongoose = require('mongoose');

const accountTransactionSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Income', 'Expense'], required: true },
    category: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    amount: { type: Number, required: true },
    date: { type: Date, default: Date.now },
    description: { type: String, default: '' },
    referenceNo: { type: String, default: '' },
    recordedBy: { type: String, default: 'Admin' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AccountTransaction', accountTransactionSchema);
