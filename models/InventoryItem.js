const mongoose = require('mongoose');

const inventoryItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'Furniture',
        'Computers',
        'Projectors',
        'Laboratory Equipment',
        'Sports Equipment',
        'Stationery',
        'Other',
      ],
      default: 'Furniture',
    },
    totalQty: { type: Number, default: 0 },
    availableQty: { type: Number, default: 0 },
    damagedQty: { type: Number, default: 0 },
    unitPrice: { type: Number, default: 0 },
    supplier: { type: String, default: '' },
    location: { type: String, default: 'Main Store' },
    transactions: [
      {
        type: { type: String, enum: ['In', 'Out', 'Damaged', 'Maintenance'], default: 'In' },
        qty: Number,
        note: String,
        by: String,
        date: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('InventoryItem', inventoryItemSchema);
