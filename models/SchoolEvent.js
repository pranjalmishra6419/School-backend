const mongoose = require('mongoose');

const schoolEventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'Annual Function',
        'Sports Day',
        'Cultural Program',
        'PTM',
        'Holiday',
        'Academic',
        'Other',
      ],
      default: 'Academic',
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    venue: { type: String, default: 'School Auditorium' },
    description: { type: String, default: '' },
    bannerImage: { type: String, default: '' },
    registrationRequired: { type: Boolean, default: false },
    showOnWebsite: { type: Boolean, default: true },
    registeredParticipants: [
      {
        name: String,
        role: String,
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        registeredAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('SchoolEvent', schoolEventSchema);
