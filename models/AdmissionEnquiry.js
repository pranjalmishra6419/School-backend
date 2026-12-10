const mongoose = require('mongoose');

const admissionEnquirySchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Enquiry', 'Application'], default: 'Enquiry' },
    studentName: { type: String, required: true, trim: true },
    parentName: { type: String, required: true, trim: true },
    phone: { type: String, required: true },
    email: { type: String, default: '', lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    sessionName: { type: String, default: '' },
    applyingClass: { type: String, required: true },
    dob: { type: Date },
    previousSchool: { type: String, default: '' },
    address: { type: String, default: '' },
    documents: [{ title: String, url: String }],
    documentVerified: { type: Boolean, default: false },
    admissionFeePaid: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['New', 'Under Review', 'Approved', 'Rejected', 'Confirmed'],
      default: 'New',
    },
    notes: { type: String, default: '' },
    followUpDate: { type: Date },
    convertedStudentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AdmissionEnquiry', admissionEnquirySchema);
