/**
 * QR Code Generation Service
 * Generates QR codes for masjids containing masjid code, name, sadar details
 *
 * NOTE: Install qrcode package: npm install qrcode
 */

const QRCode = require('qrcode');

/**
 * Generate QR code data URL for a masjid
 * @param {Object} masjidData - Masjid data to encode
 * @returns {Promise<string>} Base64 encoded QR code image
 */
const generateMasjidQRCode = async (masjidData) => {
  const {
    code,
    name,
    sadarName,
    sadarPhone,
    city,
    address
  } = masjidData;

  // Create QR code content
  const qrContent = JSON.stringify({
    type: 'MASJID_KHIDMAT',
    code,
    name,
    sadar: sadarName || null,
    phone: sadarPhone || null,
    city: city || null,
    address: address || null,
    timestamp: Date.now()
  });

  try {
    // Generate QR code as Data URL (Base64)
    const qrCodeDataUrl = await QRCode.toDataURL(qrContent, {
      errorCorrectionLevel: 'M',
      type: 'image/png',
      width: 400,
      margin: 2,
      color: {
        dark: '#10B981', // Primary green color
        light: '#FFFFFF'
      }
    });

    return qrCodeDataUrl;
  } catch (error) {
    console.error('Error generating QR code:', error);
    throw new Error('Failed to generate QR code');
  }
};

/**
 * Generate QR code as Buffer (for file storage)
 * @param {Object} masjidData - Masjid data to encode
 * @returns {Promise<Buffer>} QR code image buffer
 */
const generateMasjidQRCodeBuffer = async (masjidData) => {
  const {
    code,
    name,
    sadarName,
    sadarPhone,
    city
  } = masjidData;

  const qrContent = JSON.stringify({
    type: 'MASJID_KHIDMAT',
    code,
    name,
    sadar: sadarName || null,
    phone: sadarPhone || null,
    city: city || null,
    timestamp: Date.now()
  });

  try {
    const buffer = await QRCode.toBuffer(qrContent, {
      errorCorrectionLevel: 'M',
      type: 'png',
      width: 400,
      margin: 2,
      color: {
        dark: '#10B981',
        light: '#FFFFFF'
      }
    });

    return buffer;
  } catch (error) {
    console.error('Error generating QR code buffer:', error);
    throw new Error('Failed to generate QR code');
  }
};

/**
 * Generate simple text QR code (for linking/sharing)
 * @param {string} text - Text to encode
 * @returns {Promise<string>} Base64 encoded QR code
 */
const generateTextQRCode = async (text) => {
  try {
    const qrCodeDataUrl = await QRCode.toDataURL(text, {
      errorCorrectionLevel: 'M',
      type: 'image/png',
      width: 300,
      margin: 2,
      color: {
        dark: '#10B981',
        light: '#FFFFFF'
      }
    });

    return qrCodeDataUrl;
  } catch (error) {
    console.error('Error generating text QR code:', error);
    throw new Error('Failed to generate QR code');
  }
};

module.exports = {
  generateMasjidQRCode,
  generateMasjidQRCodeBuffer,
  generateTextQRCode
};
