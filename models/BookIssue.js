const mongoose = require('mongoose');

const bookIssueSchema = new mongoose.Schema(
  {
    bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
    borrowerType: { type: String, enum: ['Student', 'Teacher'], required: true },
    borrowerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    borrowerName: { type: String, required: true },
    issueDate: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true },
    returnDate: { type: Date, default: null },
    status: { type: String, enum: ['Issued', 'Returned', 'Overdue', 'Lost'], default: 'Issued' },
    fineAmount: { type: Number, default: 0 },
    finePaid: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BookIssue', bookIssueSchema);
