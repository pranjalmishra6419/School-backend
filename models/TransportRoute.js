const mongoose = require('mongoose');

const transportRouteSchema = new mongoose.Schema(
  {
    routeName: { type: String, required: true, trim: true },
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', default: null },
    stops: [
      {
        stopName: String,
        pickupTime: String,
        dropTime: String,
        monthlyFee: { type: Number, default: 800 },
      },
    ],
    assignedStudents: [
      {
        studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
        stopName: String,
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('TransportRoute', transportRouteSchema);
