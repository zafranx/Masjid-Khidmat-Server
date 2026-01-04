const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Current Sadar schema for quick access
const currentSadarSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  name: String,
  phone: String,
  tenureStart: Date,
  tenureEnd: Date,
  tenureDuration: {
    type: String,
    enum: ['1_year', '2_years', '5_years']
  }
}, { _id: false });

const committeeSchema = new mongoose.Schema({
  position: {
    type: String,
    enum: ['imam', 'sadar', 'secretary', 'treasurer', 'member'],
    required: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  name: {
    type: String,
    required: true
  },
  phone: String,
  startDate: Date,
  endDate: Date
}, { _id: true });

const prayerTimesSchema = new mongoose.Schema({
  fajr: String,
  zuhr: String,
  asr: String,
  maghrib: String,
  isha: String,
  juma: String,
  jumaKhutba: String
}, { _id: false });

const masjidSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Masjid name is required'],
    trim: true,
    maxlength: [200, 'Name cannot exceed 200 characters']
  },
  code: {
    type: String,
    unique: true,
    uppercase: true,
    maxlength: 10
  },
  address: {
    street: String,
    city: {
      type: String,
      required: true
    },
    state: String,
    pincode: String,
    country: {
      type: String,
      default: 'India'
    }
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      default: [0, 0]
    }
  },
  admin: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false // Made optional - admin is created on first masjid login
  },
  // Masjid login credentials
  loginEmail: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    lowercase: true
  },
  loginPassword: {
    type: String,
    select: false
  },
  // Current Sadar for quick access
  currentSadar: currentSadarSchema,
  // QR Code for masjid
  qrCode: {
    type: String,
    default: null
  },
  committee: [committeeSchema],
  prayerTimes: prayerTimesSchema,
  whatsappGroupLink: String,
  description: {
    type: String,
    maxlength: 1000
  },
  images: [{
    url: String,
    caption: String
  }],
  settings: {
    allowPublicDonations: {
      type: Boolean,
      default: true
    },
    requireDonorPhone: {
      type: Boolean,
      default: false
    },
    defaultReceiptLanguage: {
      type: String,
      enum: ['en', 'hi', 'ur', 'ar'],
      default: 'hi'
    }
  },
  stats: {
    totalMembers: { type: Number, default: 0 },
    totalDonations: { type: Number, default: 0 },
    totalExpenses: { type: Number, default: 0 },
    balance: { type: Number, default: 0 }
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isVerified: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Geospatial index for location-based queries
masjidSchema.index({ location: '2dsphere' });
masjidSchema.index({ 'address.city': 1 });
masjidSchema.index({ code: 1 });
masjidSchema.index({ admin: 1 });
masjidSchema.index({ isActive: 1, isVerified: 1 });
masjidSchema.index({ loginEmail: 1 });

// Generate unique code before saving
masjidSchema.pre('save', async function(next) {
  if (!this.code) {
    const cityCode = this.address.city.substring(0, 3).toUpperCase();
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    this.code = `${cityCode}${randomNum}`;
  }

  // Hash password if modified
  if (this.isModified('loginPassword') && this.loginPassword) {
    this.loginPassword = await bcrypt.hash(this.loginPassword, 12);
  }

  next();
});

// Compare password for masjid login
masjidSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.loginPassword);
};

// Virtual for getting full address
masjidSchema.virtual('fullAddress').get(function() {
  const parts = [
    this.address.street,
    this.address.city,
    this.address.state,
    this.address.pincode
  ].filter(Boolean);
  return parts.join(', ');
});

module.exports = mongoose.model('Masjid', masjidSchema);
