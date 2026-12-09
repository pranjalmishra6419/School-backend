const mongoose = require('mongoose');

const vehicleSchema = new mongoose.Schema(
  {
    vehicleNumber: { type: String, required: true, unique: true, trim: true },
    type: { type: String, default: 'School Bus' },
    capacity: { type: Number, default: 40 },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
    driverName: { type: String, default: '' },
    driverPhone: { type: String, default: '' },
    documents: [{ title: String, url: String, expiryDate: Date }],
    maintenanceLogs: [
      {
        date: { type: Date, default: Date.now },
        description: String,
        cost: Number,
        nextDue: Date,
      },
    ],
    status: { type: String, enum: ['Active', 'Maintenance', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Vehicle', vehicleSchema);
