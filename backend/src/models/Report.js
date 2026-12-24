const { createTursoModel } = require('../db/createTursoModel');

const Report = createTursoModel('reports', {
  beforeSave: async (doc) => {
    if (!doc.status) doc.status = 'pending';
    if (!doc.resolutionAction) doc.resolutionAction = 'none';
    if (doc.resolutionNotes === undefined) doc.resolutionNotes = '';
    if (doc.description === undefined) doc.description = '';
  },
  methods: {
    toSafeReport() {
      const obj = typeof this.toObject === 'function' ? this.toObject() : { ...this };
      for (const field of ['reporter', 'resolvedBy']) {
        if (obj[field] && typeof obj[field] === 'object') {
          const safe = { ...obj[field] };
          delete safe.password;
          delete safe.passwordResetToken;
          delete safe.passwordResetExpires;
          obj[field] = safe;
        }
      }
      return obj;
    }
  }
});

module.exports = Report;
