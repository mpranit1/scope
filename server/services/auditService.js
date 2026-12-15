const { AuditLog } = require('../models/AuditLog');

/**
 * Append-only audit logger. Never throws out-of-band errors if non-critical,
 * though caller can await it to guarantee persistence.
 */
const recordAudit = async ({
  projectId = null,
  userId,
  action,
  entityType,
  entityId = null,
  previousValue = null,
  newValue = null,
  details = ''
}) => {
  if (!userId) return null;
  return AuditLog.create({
    projectId,
    userId,
    action,
    entityType,
    entityId,
    previousValue,
    newValue,
    details,
    timestamp: new Date()
  });
};

module.exports = { recordAudit };
