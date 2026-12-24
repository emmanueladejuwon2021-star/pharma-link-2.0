const { createTursoModel } = require('../db/createTursoModel');

const AcademicSession = createTursoModel('academic_sessions', {
  beforeSave: async (doc) => {
    if (doc.isCurrent) {
      const others = await AcademicSession.find({ isCurrent: true });
      for (const s of others) {
        if (String(s._id) !== String(doc._id)) {
          await AcademicSession.findByIdAndUpdate(s._id, { isCurrent: false });
        }
      }
    }
  }
});

module.exports = AcademicSession;
