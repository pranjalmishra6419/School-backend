const mongoose = require('mongoose');

const teacherSchema = new mongoose.Schema(
  {
    employeeId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    photo: { type: String, default: '' },
    gender: { type: String, enum: ['Male', 'Female', 'Other'], default: 'Female' },
    dob: { type: Date },
    address: { type: String, default: '' },
    qualification: { type: String, default: '' },
    experienceYears: { type: Number, default: 0 },
    specialization: { type: String, default: '' },
    joiningDate: { type: Date, default: Date.now },
    assignedClasses: [
      {
        classId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom' },
        sectionName: String,
      },
    ],
    assignedSubjects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Subject' }],
    classTeacherOf: {
      classId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom', default: null },
      sectionName: { type: String, default: '' },
    },
    salaryConfig: {
      basicSalary: { type: Number, default: 30000 },
      allowances: { type: Number, default: 5000 },
      deductions: { type: Number, default: 1000 },
    },
    paymentDetails: {
      upiId: { type: String, default: '' },
      qrCodeUrl: { type: String, default: '' },
      qrPayload: { type: String, default: '' },
      accountHolderName: { type: String, default: '' },
      bankName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      ifsc: { type: String, default: '' },
    },
    workloadHoursPerWeek: { type: Number, default: 24 },
    performanceRating: { type: Number, default: 4.5 },
    performanceNotes: { type: String, default: '' },
    documents: [
      {
        title: String,
        url: String,
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Teacher', teacherSchema);
