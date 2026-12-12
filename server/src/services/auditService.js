const AuditLog = require('../models/AuditLog');

async function recordAudit({
  actorId = null,
  actorRole = 'system',
  actorName = 'System',
  action,
  targetType = '',
  targetId = '',
  details = {},
  ipAddress = '',
}) {
  try {
    return await AuditLog.create({
      actorId,
      actorRole,
      actorName,
      action,
      targetType,
      targetId: targetId ? String(targetId) : '',
      details,
      ipAddress,
    });
  } catch (err) {
    console.error('[AuditLog] Failed to record audit log:', err.message);
    return null;
  }
}

module.exports = { recordAudit };
