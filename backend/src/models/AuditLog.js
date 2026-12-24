const { createTursoModel } = require('../db/createTursoModel');

const AuditLog = createTursoModel('audit_logs', {
  beforeSave: async (doc) => {
    if (!doc.action) doc.action = 'unknown';
    if (!doc.summary) doc.summary = '';
    if (!doc.meta || typeof doc.meta !== 'object') doc.meta = {};
  }
});

module.exports = AuditLog;
