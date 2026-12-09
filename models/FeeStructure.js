const mongoose = require('mongoose');

const feeStructureSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    feeType: {
      type: String,
      enum: ['Monthly', 'Admission', 'Examination', 'Transport', 'Library Fine', 'Other'],
      default: 'Monthly',
    },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom', default: null },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    amount: { type: Number, required: true },
    dueDate: { type: Date },
    lateFinePerDay: { type: Number, default: 20 },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FeeStructure', feeStructureSchema);
