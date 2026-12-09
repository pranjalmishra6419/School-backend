const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ['Theory', 'Practical', 'Both'], default: 'Theory' },
    category: { type: String, enum: ['Compulsory', 'Optional'], default: 'Compulsory' },
    maxMarks: { type: Number, default: 100 },
    passingMarks: { type: Number, default: 33 },
    classIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ClassRoom' }],
    teacherIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Teacher' }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Subject', subjectSchema);
