const { createTursoModel } = require('../db/createTursoModel');

const Material = createTursoModel('materials', {
  beforeSave: async (doc) => {
    if (doc.viewsCount === undefined) doc.viewsCount = 0;
    if (doc.downloadsCount === undefined) doc.downloadsCount = 0;
    if (doc.isDeleted === undefined) doc.isDeleted = false;
    if (doc.isVerifiedOfficial === undefined) doc.isVerifiedOfficial = false;
    if (doc.sourceType !== 'official' && doc.sourceType !== 'unofficial') {
      doc.sourceType = doc.isVerifiedOfficial ? 'official' : 'unofficial';
    }
    if (doc.sourceAttribution === undefined || doc.sourceAttribution === null) {
      doc.sourceAttribution = '';
    }
  },
  methods: {
    toSafeMaterial(currentUserId) {
      const obj = typeof this.toObject === 'function' ? this.toObject() : { ...this };
      const uploaderId = obj.uploader && typeof obj.uploader === 'object' ? obj.uploader._id : obj.uploader;
      if (obj.uploader && typeof obj.uploader === 'object') {
        const u = { ...obj.uploader };
        delete u.password;
        obj.uploader = u;
      }
      obj.isUploader = Boolean(currentUserId && uploaderId && String(uploaderId) === String(currentUserId));
      return obj;
    }
  }
});

module.exports = Material;
