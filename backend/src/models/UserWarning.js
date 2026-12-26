const { createTursoModel } = require('../db/createTursoModel');

const UserWarning = createTursoModel('user_warnings', {
  beforeSave: async (doc) => {
    if (!doc.severity) doc.severity = 'warning';
    if (!doc.muteHours) doc.muteHours = 0;
  }
});

module.exports = UserWarning;
