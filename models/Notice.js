const mongoose = require('mongoose');

const noticeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    audience: {
      type: String,
      enum: ['All', 'Student', 'Teacher', 'Parent', 'Staff', 'Class'],
      default: 'All',
    },
    targetClassId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom', default: null },
    category: {
      type: String,
      enum: ['Notice', 'Holiday', 'Event', 'Urgent'],
      default: 'Notice',
    },
    channels: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: false },
      sms: { type: Boolean, default: false },
    },
    attachmentUrl: { type: String, default: '' },
    publishedOnWebsite: { type: Boolean, default: true },
    createdBy: { type: String, default: 'Admin' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notice', noticeSchema);
