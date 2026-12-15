const mongoose = require('mongoose');

const systemSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: 'global'
    },
    defaultHourlyRate: {
      type: Number,
      default: 85,
      min: 1
    },
    highScopeCreepThresholdPct: {
      type: Number,
      default: 25,
      min: 1,
      max: 500
    },
    allowSelfRegistration: {
      type: Boolean,
      default: true
    },
    organizationName: {
      type: String,
      default: 'ScopeGuard Enterprise'
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: { createdAt: false, updatedAt: true }
  }
);

module.exports = {
  SystemSetting: mongoose.model('SystemSetting', systemSettingSchema)
};
