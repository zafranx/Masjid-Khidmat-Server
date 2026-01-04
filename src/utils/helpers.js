const crypto = require('crypto');
const CryptoJS = require('crypto-js');

// Generate OTP
const generateOTP = (length = 6) => {
  const digits = '0123456789';
  let otp = '';
  for (let i = 0; i < length; i++) {
    otp += digits[Math.floor(Math.random() * 10)];
  }
  return otp;
};

// Generate unique receipt number
const generateReceiptNumber = (masjidCode) => {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${masjidCode}-${timestamp}-${random}`;
};

// Encrypt sensitive data
const encryptData = (data) => {
  return CryptoJS.AES.encrypt(
    JSON.stringify(data),
    process.env.ENCRYPTION_KEY
  ).toString();
};

// Decrypt sensitive data
const decryptData = (encryptedData) => {
  const bytes = CryptoJS.AES.decrypt(encryptedData, process.env.ENCRYPTION_KEY);
  return JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
};

// Calculate rent
const calculateRent = (startDate, endDate, pricePerDay) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffTime = Math.abs(end - start);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays * pricePerDay;
};

// Generate vote hash for verification
const generateVoteHash = (electionId, oderId, timestamp) => {
  const data = `${electionId}:${oderId}:${timestamp}:${process.env.JWT_SECRET}`;
  return crypto.createHash('sha256').update(data).digest('hex');
};

// Format currency for Indian Rupees
const formatCurrency = (amount) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0
  }).format(amount);
};

// Pagination helper
const getPagination = (page = 1, limit = 10) => {
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const skip = (pageNum - 1) * limitNum;
  return { skip, limit: limitNum, page: pageNum };
};

module.exports = {
  generateOTP,
  generateReceiptNumber,
  encryptData,
  decryptData,
  calculateRent,
  generateVoteHash,
  formatCurrency,
  getPagination
};
