const mongoose = require('mongoose');

const inventorySchema = new mongoose.Schema({
  masjid: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Masjid',
    required: true
  },
  name: {
    type: String,
    required: [true, 'Item name is required'],
    trim: true
  },
  nameHindi: String,
  nameUrdu: String,
  description: String,
  category: {
    type: String,
    enum: ['cooking', 'event', 'funeral', 'cleaning', 'furniture', 'other'],
    default: 'other'
  },
  totalQuantity: {
    type: Number,
    required: true,
    min: 0
  },
  availableQuantity: {
    type: Number,
    required: true,
    min: 0
  },
  rentPerDay: {
    type: Number,
    default: 0,
    min: 0
  },
  isFreeService: {
    type: Boolean,
    default: false
  },
  deposit: {
    type: Number,
    default: 0
  },
  condition: {
    type: String,
    enum: ['excellent', 'good', 'fair', 'needs_repair'],
    default: 'good'
  },
  images: [String],
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes
inventorySchema.index({ masjid: 1, isActive: 1 });
inventorySchema.index({ masjid: 1, category: 1 });
inventorySchema.index({ name: 'text', nameHindi: 'text', nameUrdu: 'text' });

module.exports = mongoose.model('Inventory', inventorySchema);
