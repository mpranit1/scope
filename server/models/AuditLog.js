const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    action: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    previousValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    details: {
      type: String,
      default: ''
    },
    timestamp: {
      type: Date,
      default: Date.now,
      immutable: true,
      index: true
    }
  },
  {
    timestamps: false
  }
);

auditLogSchema.index({ projectId: 1, timestamp: -1 });

// Critical PRD Rule: Audit logs are append-only; users must not be able to rewrite history.
const blockAuditMutation = function blockAuditMutation(next) {
  next(new Error('Audit logs are append-only and cannot be modified or deleted.'));
};

auditLogSchema.pre('updateOne', blockAuditMutation);
auditLogSchema.pre('updateMany', blockAuditMutation);
auditLogSchema.pre('findOneAndUpdate', blockAuditMutation);
auditLogSchema.pre('findOneAndDelete', blockAuditMutation);
auditLogSchema.pre('deleteOne', blockAuditMutation);
auditLogSchema.pre('deleteMany', blockAuditMutation);

module.exports = {
  AuditLog: mongoose.model('AuditLog', auditLogSchema)
};
