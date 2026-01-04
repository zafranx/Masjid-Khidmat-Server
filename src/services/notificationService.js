const { Expo } = require('expo-server-sdk');
const { Notification, User } = require('../models');
const logger = require('../utils/logger');

// Initialize Expo SDK
const expo = new Expo({
  accessToken: process.env.EXPO_ACCESS_TOKEN
});

// Send push notification to single user
const sendPushNotification = async (pushToken, title, body, data = {}) => {
  if (!Expo.isExpoPushToken(pushToken)) {
    logger.warn(`Invalid Expo push token: ${pushToken}`);
    return null;
  }

  const message = {
    to: pushToken,
    sound: 'default',
    title,
    body,
    data
  };

  try {
    const [receipt] = await expo.sendPushNotificationsAsync([message]);
    logger.info(`Push notification sent: ${receipt.id || 'success'}`);
    return receipt;
  } catch (error) {
    logger.error('Error sending push notification:', error);
    return null;
  }
};

// Send push notifications to multiple users
const sendBulkPushNotifications = async (pushTokens, title, body, data = {}) => {
  const messages = pushTokens
    .filter(token => Expo.isExpoPushToken(token))
    .map(token => ({
      to: token,
      sound: 'default',
      title,
      body,
      data
    }));

  if (messages.length === 0) {
    return [];
  }

  const chunks = expo.chunkPushNotifications(messages);
  const receipts = [];

  for (const chunk of chunks) {
    try {
      const chunkReceipts = await expo.sendPushNotificationsAsync(chunk);
      receipts.push(...chunkReceipts);
    } catch (error) {
      logger.error('Error sending chunk of push notifications:', error);
    }
  }

  return receipts;
};

// Create and send notification
const createNotification = async ({
  userId,
  masjidId,
  type,
  title,
  body,
  data = {},
  sendPush = true
}) => {
  try {
    // Create notification in database
    const notification = await Notification.create({
      user: userId,
      masjid: masjidId,
      type,
      title,
      body,
      data,
      isPushSent: false
    });

    // Send push notification if enabled
    if (sendPush) {
      const user = await User.findById(userId).select('pushToken');
      if (user && user.pushToken) {
        const result = await sendPushNotification(user.pushToken, title, body, {
          notificationId: notification._id.toString(),
          ...data
        });
        if (result) {
          notification.isPushSent = true;
          await notification.save();
        }
      }
    }

    return notification;
  } catch (error) {
    logger.error('Error creating notification:', error);
    throw error;
  }
};

// Send notification to all masjid admins
const notifyMasjidAdmins = async (masjidId, type, title, body, data = {}) => {
  try {
    const admins = await User.find({
      'memberships.masjid': masjidId,
      'memberships.role': 'admin',
      'memberships.status': 'verified',
      pushToken: { $exists: true, $ne: null }
    }).select('_id pushToken');

    const notifications = [];
    const pushTokens = [];

    for (const admin of admins) {
      notifications.push({
        user: admin._id,
        masjid: masjidId,
        type,
        title,
        body,
        data
      });
      if (admin.pushToken) {
        pushTokens.push(admin.pushToken);
      }
    }

    // Bulk insert notifications
    if (notifications.length > 0) {
      await Notification.insertMany(notifications);
    }

    // Send bulk push notifications
    if (pushTokens.length > 0) {
      await sendBulkPushNotifications(pushTokens, title, body, data);
    }

    return notifications.length;
  } catch (error) {
    logger.error('Error notifying masjid admins:', error);
    throw error;
  }
};

// Send notification to all masjid members
const notifyMasjidMembers = async (masjidId, type, title, body, data = {}) => {
  try {
    const members = await User.find({
      'memberships.masjid': masjidId,
      'memberships.status': 'verified',
      pushToken: { $exists: true, $ne: null }
    }).select('_id pushToken');

    const notifications = members.map(member => ({
      user: member._id,
      masjid: masjidId,
      type,
      title,
      body,
      data
    }));

    const pushTokens = members
      .filter(m => m.pushToken)
      .map(m => m.pushToken);

    // Bulk insert notifications
    if (notifications.length > 0) {
      await Notification.insertMany(notifications);
    }

    // Send bulk push notifications
    if (pushTokens.length > 0) {
      await sendBulkPushNotifications(pushTokens, title, body, data);
    }

    return notifications.length;
  } catch (error) {
    logger.error('Error notifying masjid members:', error);
    throw error;
  }
};

// Mark notification as read
const markAsRead = async (notificationId, userId) => {
  return Notification.findOneAndUpdate(
    { _id: notificationId, user: userId },
    { isRead: true },
    { new: true }
  );
};

// Get user notifications
const getUserNotifications = async (userId, page = 1, limit = 20) => {
  const skip = (page - 1) * limit;

  const notifications = await Notification.find({ user: userId })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  const total = await Notification.countDocuments({ user: userId });
  const unreadCount = await Notification.countDocuments({ user: userId, isRead: false });

  return {
    notifications,
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  };
};

module.exports = {
  sendPushNotification,
  sendBulkPushNotifications,
  createNotification,
  notifyMasjidAdmins,
  notifyMasjidMembers,
  markAsRead,
  getUserNotifications
};
