const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema(
  {
    admissionNo: { type: String, required: true, unique: true, trim: true },
    rollNo: { type: String, default: '' },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, default: '', trim: true },
    photo: { type: String, default: '' },
    gender: { type: String, enum: ['Male', 'Female', 'Other'], default: 'Male' },
    dob: { type: Date },
    bloodGroup: { type: String, default: '' },
    email: { type: String, default: '', lowercase: true, trim: true },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom', default: null },
    sectionName: { type: String, default: 'A' },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    status: {
      type: String,
      enum: ['Active', 'Inactive', 'Transferred', 'Graduated'],
      default: 'Active',
    },
    registrationDate: { type: Date, default: Date.now },
    admissionDate: { type: Date, default: Date.now },
    parentDetails: {
      fatherName: { type: String, default: '' },
      motherName: { type: String, default: '' },
      guardianName: { type: String, default: '' },
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      occupation: { type: String, default: '' },
      parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Parent', default: null },
    },
    emergencyContact: {
      name: { type: String, default: '' },
      relation: { type: String, default: '' },
      phone: { type: String, default: '' },
    },
    previousSchool: {
      schoolName: { type: String, default: '' },
      lastClass: { type: String, default: '' },
      tcNumber: { type: String, default: '' },
      marksPercent: { type: String, default: '' },
    },
    documents: [
      {
        title: String,
        url: String,
        docType: String,
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    tcDetails: {
      issued: { type: Boolean, default: false },
      tcNumber: { type: String, default: '' },
      issueDate: { type: Date },
      leavingReason: { type: String, default: '' },
      conduct: { type: String, default: 'Good' },
      remarks: { type: String, default: '' },
    },
    promotionHistory: [
      {
        fromClass: String,
        toClass: String,
        sessionName: String,
        promotedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Student', studentSchema);
