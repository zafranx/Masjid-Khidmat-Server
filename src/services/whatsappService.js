// WhatsApp message templates generator
// Note: This generates message text that the mobile app will use with Linking.openURL

const messageTemplates = {
  en: {
    donation: (donorName, amount, masjidName, date, receiptNo) =>
      `Donation received from ${donorName} of ₹${amount} for ${masjidName}. The committee thanks you deeply.\nReceipt No: ${receiptNo}\nDate: ${date}`,

    donorReceipt: (donorName, amount, masjidName, date, receiptNo) =>
      `Assalamu Alaikum ${donorName},\nYour donation of ₹${amount} for ${masjidName} has been received.\nReceipt No: ${receiptNo}\nDate: ${date}\nJazakAllah Khair.`,

    rentalBooking: (itemName, userName, days, amount) =>
      `Rental Booking Confirmed:\nItem: ${itemName}\nBooked by: ${userName}\nDuration: ${days} days\nEstimated Rent: ₹${amount}`,

    rentalReturn: (itemName, userName, amount) =>
      `Item Returned:\n${itemName} returned by ${userName}.\nTotal Rent: ₹${amount}`,

    electionStart: (title, masjidName) =>
      `Election Started!\n${title} for ${masjidName} is now open for voting.`,

    voteConfirmation: (electionTitle) =>
      `Your vote has been recorded successfully for ${electionTitle}.\nThank you for participating.`
  },

  hi: {
    donation: (donorName, amount, masjidName, date, receiptNo) =>
      `${donorName} के जानिब से ${masjidName} की तामीर के लिए प्राप्त चंदा ${amount} रुपए कमेटी इनका तहे दिल से शुक्रिया अदा करती है।\nरसीद नंबर: ${receiptNo}\nदिनांक: ${date}`,

    donorReceipt: (donorName, amount, masjidName, date, receiptNo) =>
      `अस्सलामु अलैकुम ${donorName},\n${masjidName} के लिए आपका ${amount} रुपए का चंदा प्राप्त हुआ।\nरसीद नंबर: ${receiptNo}\nदिनांक: ${date}\nजज़ाकअल्लाह खैर।`,

    rentalBooking: (itemName, userName, days, amount) =>
      `किराये की बुकिंग पक्की:\nसामान: ${itemName}\nलेने वाले: ${userName}\nअवधि: ${days} दिन\nअनुमानित किराया: ₹${amount}`,

    rentalReturn: (itemName, userName, amount) =>
      `सामान वापस:\n${itemName} ${userName} द्वारा वापस किया गया।\nकुल किराया: ₹${amount}`,

    electionStart: (title, masjidName) =>
      `चुनाव शुरू!\n${masjidName} के लिए ${title} का मतदान अब खुला है।`,

    voteConfirmation: (electionTitle) =>
      `${electionTitle} के लिए आपका वोट सफलतापूर्वक दर्ज हो गया।\nभाग लेने के लिए धन्यवाद।`
  },

  ur: {
    donation: (donorName, amount, masjidName, date, receiptNo) =>
      `${masjidName} کی تعمیر کے لیے ${donorName} کی جانب سے ${amount} روپے چندہ موصول ہوا۔ کمیٹی تہہ دل سے شکرگزار ہے۔\nرسید نمبر: ${receiptNo}\nتاریخ: ${date}`,

    donorReceipt: (donorName, amount, masjidName, date, receiptNo) =>
      `السلام علیکم ${donorName},\n${masjidName} کے لیے آپ کا ${amount} روپے کا چندہ موصول ہوا۔\nرسید نمبر: ${receiptNo}\nتاریخ: ${date}\nجزاک اللہ خیر۔`,

    rentalBooking: (itemName, userName, days, amount) =>
      `کرایے کی بکنگ:\nسامان: ${itemName}\nلینے والے: ${userName}\nمدت: ${days} دن\nتخمینی کرایہ: ${amount} روپے`,

    rentalReturn: (itemName, userName, amount) =>
      `سامان واپس:\n${itemName} ${userName} نے واپس کیا۔\nکل کرایہ: ${amount} روپے`,

    electionStart: (title, masjidName) =>
      `انتخابات شروع!\n${masjidName} کے لیے ${title} کا ووٹنگ اب کھلا ہے۔`,

    voteConfirmation: (electionTitle) =>
      `${electionTitle} کے لیے آپ کا ووٹ کامیابی سے درج ہو گیا۔\nشرکت کے لیے شکریہ۔`
  },

  ar: {
    donation: (donorName, amount, masjidName, date, receiptNo) =>
      `تم استلام تبرع من ${donorName} بمبلغ ${amount} روبية لصالح ${masjidName}. تشكر اللجنة من أعماق قلبها.\nرقم الإيصال: ${receiptNo}\nالتاريخ: ${date}`,

    donorReceipt: (donorName, amount, masjidName, date, receiptNo) =>
      `السلام عليكم ${donorName}،\nتم استلام تبرعكم بمبلغ ${amount} روبية لصالح ${masjidName}.\nرقم الإيصال: ${receiptNo}\nالتاريخ: ${date}\nجزاكم الله خيراً.`,

    rentalBooking: (itemName, userName, days, amount) =>
      `تأكيد حجز الإيجار:\nالمادة: ${itemName}\nالمستأجر: ${userName}\nالمدة: ${days} أيام\nالإيجار المقدر: ${amount} روبية`,

    rentalReturn: (itemName, userName, amount) =>
      `تم إرجاع المادة:\n${itemName} تم إرجاعها من قبل ${userName}.\nإجمالي الإيجار: ${amount} روبية`,

    electionStart: (title, masjidName) =>
      `بدأت الانتخابات!\n${title} لـ ${masjidName} مفتوح الآن للتصويت.`,

    voteConfirmation: (electionTitle) =>
      `تم تسجيل صوتك بنجاح لـ ${electionTitle}.\nشكراً لمشاركتك.`
  }
};

// Generate donation message
const generateDonationMessage = (language, donorName, amount, masjidName, date, receiptNo) => {
  const template = messageTemplates[language] || messageTemplates.hi;
  return {
    groupMessage: template.donation(donorName, amount, masjidName, date, receiptNo),
    donorMessage: template.donorReceipt(donorName, amount, masjidName, date, receiptNo)
  };
};

// Generate rental messages
const generateRentalMessage = (language, type, data) => {
  const template = messageTemplates[language] || messageTemplates.hi;

  if (type === 'booking') {
    return template.rentalBooking(data.itemName, data.userName, data.days, data.amount);
  }

  if (type === 'return') {
    return template.rentalReturn(data.itemName, data.userName, data.amount);
  }

  return '';
};

// Generate election messages
const generateElectionMessage = (language, type, data) => {
  const template = messageTemplates[language] || messageTemplates.hi;

  if (type === 'start') {
    return template.electionStart(data.title, data.masjidName);
  }

  if (type === 'voteConfirmation') {
    return template.voteConfirmation(data.electionTitle);
  }

  return '';
};

// Generate WhatsApp URL for manual sharing
const generateWhatsAppURL = (message, phone = null) => {
  const encodedMessage = encodeURIComponent(message);

  if (phone) {
    // Remove any non-numeric characters except +
    const cleanPhone = phone.replace(/[^\d+]/g, '');
    // Ensure it starts with country code
    const formattedPhone = cleanPhone.startsWith('+') ? cleanPhone.slice(1) : cleanPhone;
    return `whatsapp://send?phone=${formattedPhone}&text=${encodedMessage}`;
  }

  // For sharing to contacts/groups without specific number
  return `whatsapp://send?text=${encodedMessage}`;
};

// Format date for messages
const formatDate = (date, language = 'hi') => {
  const d = new Date(date);
  const options = { day: '2-digit', month: '2-digit', year: 'numeric' };

  if (language === 'ar') {
    return d.toLocaleDateString('ar-SA', options);
  }

  return d.toLocaleDateString('en-IN', options);
};

module.exports = {
  generateDonationMessage,
  generateRentalMessage,
  generateElectionMessage,
  generateWhatsAppURL,
  formatDate,
  messageTemplates
};
