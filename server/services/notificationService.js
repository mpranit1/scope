const { Notification } = require('../models/Notification');

let ioInstance = null;

const setSocketIO = (io) => {
  ioInstance = io;
};

/**
 * Persists notifications for one or more users and broadcasts over Socket.IO if connected.
 */
const notifyUsers = async ({
  userIds = [],
  projectId = null,
  relatedEntityType = '',
  relatedEntityId = null,
  message,
  type = 'SYSTEM',
  excludeUserId = null
}) => {
  const uniqueIds = [...new Set(userIds.filter(Boolean).map((id) => String(id)))].filter(
    (id) => !excludeUserId || id !== String(excludeUserId)
  );

  if (uniqueIds.length === 0) return [];

  const docs = uniqueIds.map((uid) => ({
    userId: uid,
    projectId,
    relatedEntityType,
    relatedEntityId,
    message,
    type,
    isRead: false
  }));

  const created = await Notification.insertMany(docs);

  if (ioInstance) {
    for (const notif of created) {
      ioInstance.to(`user:${notif.userId}`).emit('notification:new', notif);
    }
  }

  return created;
};

module.exports = { setSocketIO, notifyUsers };
