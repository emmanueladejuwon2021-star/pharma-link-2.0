const TABLES = [
  'users',
  'verification_requests',
  'academic_sessions',
  'courses',
  'posts',
  'comments',
  'likes',
  'relinks',
  'bookmarks',
  'follows',
  'materials',
  'notifications',
  'announcements',
  'reports',
  'point_transactions',
  'user_badges',
  'quizzes',
  'quiz_attempts',
  'quiz_streaks',
  'quests',
  'quest_attempts',
  'faq_items',
  'feedback',
  'support_tickets',
  'audit_logs',
  'admin_invites',
  'post_views',
  'conversations',
  'messages',
  'push_subscriptions',
  'password_resets',
  'system_settings',
  'user_warnings'
];

async function dropLegacyIncompatibleTables(db) {
  const tablesToDrop = [];

  if (typeof db.batch === 'function') {
    const results = await db.batch(
      TABLES.map((table) => `PRAGMA table_info(${table})`),
      'read'
    );
    for (let i = 0; i < TABLES.length; i += 1) {
      const table = TABLES[i];
      const rows = results[i]?.rows || [];
      if (rows.length === 0) continue;
      const colNames = rows.map((r) => String(r.name ?? r[1] ?? '').toLowerCase());
      const hasRequiredCols =
        colNames.includes('id') &&
        colNames.includes('data') &&
        colNames.includes('created_at') &&
        colNames.includes('updated_at');
      if (!hasRequiredCols) {
        console.warn(
          `[Turso Schema] Resetting legacy incompatible table "${table}" (found columns: ${colNames.join(', ')})`
        );
        tablesToDrop.push(table);
      }
    }
  } else {
    for (const table of TABLES) {
      const info = await db.execute(`PRAGMA table_info(${table})`);
      const rows = info?.rows || [];
      if (rows.length === 0) continue;
      const colNames = rows.map((r) => String(r.name ?? r[1] ?? '').toLowerCase());
      const hasRequiredCols =
        colNames.includes('id') &&
        colNames.includes('data') &&
        colNames.includes('created_at') &&
        colNames.includes('updated_at');
      if (!hasRequiredCols) {
        console.warn(
          `[Turso Schema] Resetting legacy incompatible table "${table}" (found columns: ${colNames.join(', ')})`
        );
        tablesToDrop.push(table);
      }
    }
  }

  if (tablesToDrop.length === 0) return;

  const dropStatements = [
    'PRAGMA foreign_keys = OFF',
    ...tablesToDrop.map((table) => `DROP TABLE IF EXISTS ${table}`),
    'PRAGMA foreign_keys = ON'
  ];

  if (typeof db.batch === 'function') {
    await db.batch(dropStatements, 'write');
  } else {
    for (const sql of dropStatements) {
      await db.execute(sql);
    }
  }
}

async function initializeTursoSchema(db) {
  await dropLegacyIncompatibleTables(db);

  const statements = [];

  for (const table of TABLES) {
    statements.push(`
      CREATE TABLE IF NOT EXISTS ${table} (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);
    statements.push(`
      CREATE INDEX IF NOT EXISTS idx_${table}_created_at ON ${table} (created_at)
    `);
  }

  if (typeof db.batch === 'function') {
    await db.batch(statements, 'write');
    return;
  }

  for (const sql of statements) {
    await db.execute(sql);
  }
}

module.exports = {
  TABLES,
  initializeTursoSchema
};
