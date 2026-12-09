const mongoose = require('mongoose');

const sectionSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  capacity: { type: Number, default: 40 },
  roomNumber: { type: String, default: '' },
  classTeacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null },
});

const classRoomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    numericOrder: { type: Number, default: 1 },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    sections: [sectionSchema],
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ClassRoom', classRoomSchema);
