const mongoose = require('mongoose');

const staffSchema = new mongoose.Schema(
  {
    employeeId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    roleType: {
      type: String,
      enum: ['Peon', 'Chowkidar', 'Cleaner', 'Driver', 'Other'],
      default: 'Peon',
    },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    address: { type: String, default: '' },
    photo: { type: String, default: '' },
    joiningDate: { type: Date, default: Date.now },
    shift: { type: String, default: 'Morning (07:00 AM - 03:00 PM)' },
    dutyArea: { type: String, default: 'Main Block' },
    duties: [
      {
        title: String,
        schedule: String,
        status: { type: String, enum: ['Pending', 'In Progress', 'Completed'], default: 'Pending' },
        completedAt: Date,
        remarks: String,
      },
    ],
    salaryConfig: {
      basicSalary: { type: Number, default: 15000 },
      allowances: { type: Number, default: 2000 },
      deductions: { type: Number, default: 500 },
    },
    performanceRating: { type: Number, default: 4.2 },
    documents: [{ title: String, url: String, uploadedAt: { type: Date, default: Date.now } }],
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Staff', staffSchema);
