const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    author: { type: String, required: true, trim: true },
    isbn: { type: String, default: '' },
    bookCode: { type: String, required: true, unique: true, trim: true },
    category: { type: String, default: 'General' },
    totalCopies: { type: Number, default: 1 },
    availableCopies: { type: Number, default: 1 },
    shelfLocation: { type: String, default: '' },
    price: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Book', bookSchema);
