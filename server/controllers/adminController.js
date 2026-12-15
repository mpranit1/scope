const { SystemSetting } = require('../models/SystemSetting');
const { User } = require('../models/User');
const { Project } = require('../models/Project');
const { AuditLog } = require('../models/AuditLog');
const { asyncHandler } = require('../utils/apiError');
const { recordAudit } = require('../services/auditService');

exports.getSystemSettings = asyncHandler(async (_req, res) => {
  let settings = await SystemSetting.findOne({ key: 'global' }).lean();
  if (!settings) {
    settings = await SystemSetting.create({
      key: 'global',
      defaultHourlyRate: Number(process.env.DEFAULT_HOURLY_RATE || 85),
      highScopeCreepThresholdPct: Number(process.env.HIGH_SCOPE_CREEP_THRESHOLD_PCT || 25),
      allowSelfRegistration: true,
      organizationName: 'ScopeGuard Enterprise'
    });
  }

  const [userCount, projectCount, auditCount] = await Promise.all([
    User.countDocuments(),
    Project.countDocuments(),
    AuditLog.countDocuments()
  ]);

  res.json({
    success: true,
    data: {
      settings,
      systemStats: { userCount, projectCount, auditCount },
      aiConfig: {
        provider: process.env.AI_PROVIDER || 'none',
        externalConfigured:
          (process.env.AI_PROVIDER === 'openai' && Boolean(process.env.OPENAI_API_KEY)) ||
          (process.env.AI_PROVIDER === 'gemini' && Boolean(process.env.GEMINI_API_KEY))
      }
    }
  });
});

exports.updateSystemSettings = asyncHandler(async (req, res) => {
  let settings = await SystemSetting.findOne({ key: 'global' });
  if (!settings) {
    settings = new SystemSetting({ key: 'global' });
  }

  const previousValue = {
    defaultHourlyRate: settings.defaultHourlyRate,
    highScopeCreepThresholdPct: settings.highScopeCreepThresholdPct,
    allowSelfRegistration: settings.allowSelfRegistration,
    organizationName: settings.organizationName
  };

  if (req.body.defaultHourlyRate !== undefined) {
    settings.defaultHourlyRate = Math.max(1, Number(req.body.defaultHourlyRate));
  }
  if (req.body.highScopeCreepThresholdPct !== undefined) {
    settings.highScopeCreepThresholdPct = Math.max(1, Number(req.body.highScopeCreepThresholdPct));
  }
  if (typeof req.body.allowSelfRegistration === 'boolean') {
    settings.allowSelfRegistration = req.body.allowSelfRegistration;
  }
  if (req.body.organizationName) {
    settings.organizationName = req.body.organizationName;
  }
  settings.updatedBy = req.user._id;
  await settings.save();

  await recordAudit({
    userId: req.user._id,
    action: 'SYSTEM_SETTINGS_UPDATED',
    entityType: 'SystemSetting',
    entityId: settings._id,
    previousValue,
    newValue: {
      defaultHourlyRate: settings.defaultHourlyRate,
      highScopeCreepThresholdPct: settings.highScopeCreepThresholdPct,
      allowSelfRegistration: settings.allowSelfRegistration,
      organizationName: settings.organizationName
    },
    details: 'Admin updated global system configuration'
  });

  res.json({ success: true, data: settings });
});
