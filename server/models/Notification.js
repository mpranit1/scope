const mongoose = require('mongoose');

const NOTIFICATION_TYPES = [
  'CHANGE_SUBMITTED',
  'CHANGE_ESTIMATED',
  'CHANGE_APPROVED',
  'CHANGE_REJECTED',
  'REQUIREMENT_UPDATED',
  'BASELINE_LOCKED',
  'TASK_ASSIGNED',
  'TASK_BLOCKED',
  'DEADLINE_APPROACHING',
  'HIGH_SCOPE_CREEP',
  'COMMENT_ADDED',
  'SYSTEM'
];

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true
    },
    relatedEntityType: {
      type: String,
      default: ''
    },
    relatedEntityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    message: {
      type: String,
      required: true,
      trim: true
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: 'SYSTEM'
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

module.exports = {
  Notification: mongoose.model('Notification', notificationSchema),
  NOTIFICATION_TYPES
};
