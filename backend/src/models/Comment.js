const { createTursoModel } = require('../db/createTursoModel');

const Comment = createTursoModel('comments', {
  beforeSave: async (doc) => {
    if (doc.likesCount === undefined) doc.likesCount = 0;
    if (doc.isEdited === undefined) doc.isEdited = false;
    if (doc.isDeleted === undefined) doc.isDeleted = false;
  },
  methods: {
    toSafeComment(currentUserId) {
      const obj = typeof this.toObject === 'function' ? this.toObject() : { ...this };
      const authorId = obj.author && typeof obj.author === 'object' ? obj.author._id : obj.author;
      if (obj.author && typeof obj.author === 'object') {
        const a = { ...obj.author };
        delete a.password;
        obj.author = a;
      }
      obj.isAuthor = Boolean(currentUserId && authorId && String(authorId) === String(currentUserId));
      return obj;
    }
  }
});

module.exports = Comment;
