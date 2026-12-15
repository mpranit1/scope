const { Notification } = require('../models/Notification');
const { ApiError, asyncHandler } = require('../utils/apiError');

exports.listNotifications = asyncHandler(async (req, res) => {
  const query = { userId: req.user._id };
  if (req.query.unreadOnly === 'true') {
    query.isRead = false;
  }

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(query)
      .populate('projectId', 'name code')
      .sort({ createdAt: -1 })
      .limit(60)
      .lean(),
    Notification.countDocuments({ userId: req.user._id, isRead: false })
  ]);

  res.json({
    success: true,
    data: notifications,
    unreadCount
  });
});

exports.markAsRead = asyncHandler(async (req, res) => {
  const notif = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { isRead: true },
    { new: true }
  );
  if (!notif) {
    throw new ApiError(404, 'Notification not found.');
  }
  res.json({ success: true, data: notif });
});

exports.markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ userId: req.user._id, isRead: false }, { isRead: true });
  res.json({ success: true, message: 'All notifications marked as read.' });
});
