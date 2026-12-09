const mongoose = require('mongoose');

const parentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true },
    address: { type: String, default: '' },
    occupation: { type: String, default: '' },
    photo: { type: String, default: '' },
    childrenIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Student' }],
    messages: [
      {
        senderRole: String,
        senderName: String,
        teacherName: String,
        message: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Parent', parentSchema);
