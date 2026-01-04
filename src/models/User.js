const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// Bank details schema for Imam salary
const bankDetailsSchema = new mongoose.Schema({
  accountName: { type: String, trim: true },
  accountNumber: { type: String, trim: true },
  ifscCode: { type: String, trim: true },
  bankName: { type: String, trim: true }
}, { _id: false });

const membershipSchema = new mongoose.Schema({
  masjid: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Masjid',
    required: true
  },
  role: {
    type: String,
    enum: ['admin', 'sadar', 'imam', 'secretary', 'collector', 'inventory_manager', 'expense_manager', 'donation_manager', 'member'],
    default: 'member'
  },
  status: {
    type: String,
    enum: ['pending', 'verified', 'rejected'],
    default: 'pending'
  },
  isVoter: {
    type: Boolean,
    default: false
  },
  joinedAt: {
    type: Date,
    default: Date.now
  },
  // Sadar tenure fields
  tenureStart: {
    type: Date,
    default: null
  },
  tenureEnd: {
    type: Date,
    default: null
  },
  tenureDuration: {
    type: String,
    enum: ['1_year', '2_years', '5_years', null],
    default: null
  },
  // Imam salary fields
  salary: {
    type: Number,
    default: null
  },
  salaryPaymentDay: {
    type: Number,
    min: 1,
    max: 28,
    default: null
  },
  bankDetails: bankDetailsSchema
}, { _id: false });

const userSchema = new mongoose.Schema({
  phone: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    match: [/^\+?[1-9]\d{9,14}$/, 'Please provide a valid phone number']
  },
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [100, 'Name cannot exceed 100 characters']
  },
  email: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email']
  },
  password: {
    type: String,
    minlength: [8, 'Password must be at least 8 characters'],
    select: false  // Don't return password in queries by default
  },
  emailVerified: {
    type: Boolean,
    default: false
  },
  authMethod: {
    type: String,
    enum: ['otp', 'email', 'both'],
    default: 'otp'
  },
  avatar: {
    type: String,
    default: null
  },
  role: {
    type: String,
    enum: ['super_admin', 'user'],
    default: 'user'
  },
  accountType: {
    type: String,
    enum: ['masjid_admin', 'staff', 'user'],
    default: 'user'
  },
  primaryMasjid: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Masjid',
    default: null
  },
  languagePreference: {
    type: String,
    enum: ['en', 'hi', 'ur', 'ar'],
    default: 'hi'
  },
  memberships: [membershipSchema],
  pushToken: {
    type: String,
    default: null
  },
  otp: {
    code: String,
    expiresAt: Date
  },
  refreshToken: {
    type: String,
    default: null
  },
  passwordResetToken: String,
  passwordResetExpires: Date,
  passwordChangedAt: Date,
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

// Indexes for faster queries
userSchema.index({ phone: 1 });
userSchema.index({ email: 1 });
userSchema.index({ 'memberships.masjid': 1, 'memberships.status': 1 });
userSchema.index({ role: 1 });
userSchema.index({ createdAt: -1 });

// Pre-save hook to hash password
userSchema.pre('save', async function(next) {
  // Only hash if password is modified
  if (!this.isModified('password') || !this.password) {
    return next();
  }

  // Hash password with cost of 12
  this.password = await bcrypt.hash(this.password, 12);

  // Set passwordChangedAt
  if (!this.isNew) {
    this.passwordChangedAt = Date.now() - 1000; // Subtract 1 sec to ensure token is created after
  }

  next();
});

// Generate JWT Token
userSchema.methods.generateAuthToken = function() {
  return jwt.sign(
    { id: this._id, phone: this.phone, role: this.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE }
  );
};

// Generate Refresh Token
userSchema.methods.generateRefreshToken = function() {
  const refreshToken = jwt.sign(
    { id: this._id },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRE }
  );
  this.refreshToken = refreshToken;
  return refreshToken;
};

// Check if user is admin of a specific masjid
userSchema.methods.isAdminOf = function(masjidId) {
  const membership = this.memberships.find(
    m => m.masjid.toString() === masjidId.toString()
  );
  return membership && membership.role === 'admin' && membership.status === 'verified';
};

// Check if user is verified member of a masjid
userSchema.methods.isMemberOf = function(masjidId) {
  const membership = this.memberships.find(
    m => m.masjid.toString() === masjidId.toString()
  );
  return membership && membership.status === 'verified';
};

// Check if user can vote in a masjid
userSchema.methods.canVoteIn = function(masjidId) {
  const membership = this.memberships.find(
    m => m.masjid.toString() === masjidId.toString()
  );
  return membership && membership.status === 'verified' && membership.isVoter;
};

// Compare password for login
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Check if password was changed after token was issued
userSchema.methods.changedPasswordAfter = function(JWTTimestamp) {
  if (this.passwordChangedAt) {
    const changedTimestamp = parseInt(this.passwordChangedAt.getTime() / 1000, 10);
    return JWTTimestamp < changedTimestamp;
  }
  return false;
};

// Create password reset token
userSchema.methods.createPasswordResetToken = function() {
  const resetToken = crypto.randomBytes(32).toString('hex');

  this.passwordResetToken = crypto
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');

  this.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes

  return resetToken;
};

// Get user's role in a specific masjid
userSchema.methods.getRoleIn = function(masjidId) {
  const membership = this.memberships.find(
    m => m.masjid.toString() === masjidId.toString() && m.status === 'verified'
  );
  return membership ? membership.role : null;
};

// Check if user has specific permission in a masjid
userSchema.methods.hasPermissionIn = function(masjidId, permission) {
  const ROLE_PERMISSIONS = {
    admin: ['*'],
    sadar: ['*'], // Sadar has same permissions as admin
    imam: ['manage:prayer_times', 'view:donations', 'view:inventory', 'view:reports'],
    secretary: ['manage:members', 'view:donations', 'view:inventory', 'view:reports', 'manage:reports'],
    collector: ['collect:donations', 'view:donations', 'manage:donations'],
    inventory_manager: ['manage:inventory', 'view:inventory'],
    expense_manager: ['manage:expenses', 'view:expenses'],
    donation_manager: ['manage:donations', 'view:donations', 'view:reports'],
    member: ['view:donations', 'view:inventory', 'view:reports']
  };

  // Super admin has all permissions
  if (this.role === 'super_admin') return true;

  const role = this.getRoleIn(masjidId);
  if (!role) return false;

  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes('*') || permissions.includes(permission);
};

// Check if user is Sadar of a masjid
userSchema.methods.isSadarOf = function(masjidId) {
  const membership = this.memberships.find(
    m => m.masjid.toString() === masjidId.toString()
  );
  return membership && membership.role === 'sadar' && membership.status === 'verified';
};

// Generate temporary password for new members
userSchema.statics.generateTempPassword = function() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let password = '';
  for (let i = 0; i < 10; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
};

module.exports = mongoose.model('User', userSchema);
