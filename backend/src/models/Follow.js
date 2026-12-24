const { createTursoModel } = require('../db/createTursoModel');

const Follow = createTursoModel('follows', {
  beforeSave: async (doc) => {
    if (String(doc.follower) === String(doc.following)) {
      const err = new Error('A student cannot follow themselves.');
      err.name = 'ValidationError';
      throw err;
    }
    const existing = await Follow.findOne({ follower: doc.follower, following: doc.following });
    if (existing && String(existing._id) !== String(doc._id)) {
      const err = new Error('Already following this user.');
      err.code = 11000;
      throw err;
    }
  }
});

module.exports = Follow;
