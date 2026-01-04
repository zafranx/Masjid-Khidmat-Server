const axios = require('axios');
const logger = require('../utils/logger');

const ALADHAN_API_URL = process.env.ALADHAN_API_URL || 'https://api.aladhan.com/v1';

// Cache for prayer times (in-memory, refreshes every 24 hours)
const cache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Generate cache key from coordinates
 */
const getCacheKey = (latitude, longitude, date) => {
  const lat = parseFloat(latitude).toFixed(2);
  const lng = parseFloat(longitude).toFixed(2);
  return `${lat}_${lng}_${date}`;
};

/**
 * Get prayer times from Aladhan API
 * @param {number} latitude - Latitude
 * @param {number} longitude - Longitude
 * @param {Date} date - Date for prayer times (defaults to today)
 * @param {number} method - Calculation method (default: 1 = University of Islamic Sciences, Karachi)
 * @returns {Object} Prayer times and Islamic date
 */
const getPrayerTimes = async (latitude, longitude, date = new Date(), method = 1) => {
  try {
    const dateStr = `${date.getDate()}-${date.getMonth() + 1}-${date.getFullYear()}`;
    const cacheKey = getCacheKey(latitude, longitude, dateStr);

    // Check cache first
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return cached.data;
    }

    // Fetch from Aladhan API
    const response = await axios.get(`${ALADHAN_API_URL}/timings/${dateStr}`, {
      params: {
        latitude,
        longitude,
        method,
        school: 1, // Hanafi school for Asr calculation
      },
      timeout: 10000,
    });

    if (response.data.code !== 200) {
      throw new Error('Failed to fetch prayer times');
    }

    const { timings, date: hijriDate } = response.data.data;

    const prayerTimes = {
      fajr: timings.Fajr,
      sunrise: timings.Sunrise,
      dhuhr: timings.Dhuhr,
      asr: timings.Asr,
      maghrib: timings.Maghrib,
      isha: timings.Isha,
      // Additional times
      imsak: timings.Imsak,
      midnight: timings.Midnight,
      firstthird: timings.Firstthird,
      lastthird: timings.Lastthird,
    };

    const islamicDate = {
      day: hijriDate.hijri.day,
      month: hijriDate.hijri.month.en,
      monthAr: hijriDate.hijri.month.ar,
      monthNumber: hijriDate.hijri.month.number,
      year: hijriDate.hijri.year,
      designation: hijriDate.hijri.designation.abbreviated,
      weekday: hijriDate.hijri.weekday.en,
      weekdayAr: hijriDate.hijri.weekday.ar,
      formatted: `${hijriDate.hijri.day} ${hijriDate.hijri.month.en} ${hijriDate.hijri.year}`,
    };

    const gregorianDate = {
      day: hijriDate.gregorian.day,
      month: hijriDate.gregorian.month.en,
      monthNumber: hijriDate.gregorian.month.number,
      year: hijriDate.gregorian.year,
      weekday: hijriDate.gregorian.weekday,
      formatted: hijriDate.gregorian.date,
    };

    const result = {
      prayerTimes,
      islamicDate,
      gregorianDate,
      currentPrayer: getCurrentPrayer(prayerTimes),
      nextPrayer: getNextPrayer(prayerTimes),
      meta: {
        latitude,
        longitude,
        method,
        timezone: hijriDate.gregorian.designation.abbreviated,
      },
    };

    // Cache the result
    cache.set(cacheKey, {
      data: result,
      timestamp: Date.now(),
    });

    return result;
  } catch (error) {
    logger.error('Error fetching prayer times:', error.message);
    throw error;
  }
};

/**
 * Get current prayer based on times
 */
const getCurrentPrayer = (prayerTimes) => {
  const now = new Date();
  const currentTime = now.getHours() * 60 + now.getMinutes();

  const prayers = [
    { name: 'Fajr', time: prayerTimes.fajr },
    { name: 'Sunrise', time: prayerTimes.sunrise },
    { name: 'Dhuhr', time: prayerTimes.dhuhr },
    { name: 'Asr', time: prayerTimes.asr },
    { name: 'Maghrib', time: prayerTimes.maghrib },
    { name: 'Isha', time: prayerTimes.isha },
  ];

  // Convert prayer times to minutes from midnight
  const prayerMinutes = prayers.map((p) => {
    const [hours, minutes] = p.time.split(':').map(Number);
    return { ...p, minutes: hours * 60 + minutes };
  });

  // Find current prayer (the last prayer time that has passed)
  let currentPrayer = null;
  for (let i = prayerMinutes.length - 1; i >= 0; i--) {
    if (currentTime >= prayerMinutes[i].minutes) {
      // Skip sunrise as it's not a prayer
      if (prayerMinutes[i].name !== 'Sunrise') {
        currentPrayer = prayerMinutes[i];
        break;
      }
    }
  }

  // If no prayer has passed today (before Fajr), current is Isha from yesterday
  if (!currentPrayer) {
    currentPrayer = { name: 'Isha', time: prayerTimes.isha };
  }

  return {
    name: currentPrayer.name,
    time: currentPrayer.time,
  };
};

/**
 * Get next prayer based on times
 */
const getNextPrayer = (prayerTimes) => {
  const now = new Date();
  const currentTime = now.getHours() * 60 + now.getMinutes();

  const prayers = [
    { name: 'Fajr', time: prayerTimes.fajr },
    { name: 'Dhuhr', time: prayerTimes.dhuhr },
    { name: 'Asr', time: prayerTimes.asr },
    { name: 'Maghrib', time: prayerTimes.maghrib },
    { name: 'Isha', time: prayerTimes.isha },
  ];

  // Convert prayer times to minutes from midnight
  const prayerMinutes = prayers.map((p) => {
    const [hours, minutes] = p.time.split(':').map(Number);
    return { ...p, minutes: hours * 60 + minutes };
  });

  // Find next prayer
  let nextPrayer = null;
  for (const prayer of prayerMinutes) {
    if (currentTime < prayer.minutes) {
      nextPrayer = prayer;
      break;
    }
  }

  // If all prayers have passed, next is Fajr tomorrow
  if (!nextPrayer) {
    nextPrayer = { name: 'Fajr', time: prayerTimes.fajr };
  }

  // Calculate time remaining
  let remainingMinutes = nextPrayer.minutes - currentTime;
  if (remainingMinutes < 0) {
    remainingMinutes += 24 * 60; // Add 24 hours if next day
  }

  const hours = Math.floor(remainingMinutes / 60);
  const minutes = remainingMinutes % 60;

  return {
    name: nextPrayer.name,
    time: nextPrayer.time,
    remaining: {
      hours,
      minutes,
      formatted: `${hours}h ${minutes}m`,
    },
  };
};

/**
 * Get monthly prayer times calendar
 */
const getMonthlyPrayerTimes = async (latitude, longitude, month, year, method = 1) => {
  try {
    const response = await axios.get(`${ALADHAN_API_URL}/calendar/${year}/${month}`, {
      params: {
        latitude,
        longitude,
        method,
        school: 1,
      },
      timeout: 15000,
    });

    if (response.data.code !== 200) {
      throw new Error('Failed to fetch monthly prayer times');
    }

    return response.data.data.map((day) => ({
      date: day.date.gregorian.date,
      hijriDate: `${day.date.hijri.day} ${day.date.hijri.month.en}`,
      timings: {
        fajr: day.timings.Fajr,
        sunrise: day.timings.Sunrise,
        dhuhr: day.timings.Dhuhr,
        asr: day.timings.Asr,
        maghrib: day.timings.Maghrib,
        isha: day.timings.Isha,
      },
    }));
  } catch (error) {
    logger.error('Error fetching monthly prayer times:', error.message);
    throw error;
  }
};

/**
 * Clear prayer times cache
 */
const clearCache = () => {
  cache.clear();
};

module.exports = {
  getPrayerTimes,
  getCurrentPrayer,
  getNextPrayer,
  getMonthlyPrayerTimes,
  clearCache,
};
