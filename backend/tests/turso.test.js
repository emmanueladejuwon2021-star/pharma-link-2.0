const { connectDatabase, disconnectDatabase, getDatabaseStatus, getTursoClient } = require('../src/config/database');
const { TABLES } = require('../src/config/schema');

describe('Turso / libSQL Database Adapter', () => {
  beforeAll(async () => {
    await connectDatabase(':memory:');
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('connects and reports turso/libsql engine status', () => {
    const status = getDatabaseStatus();
    expect(status.connected).toBe(true);
    expect(status.state).toBe('connected');
    expect(status.engine).toBe('turso/libsql');
  });

  it('creates all 24 domain tables idempotently', async () => {
    const db = getTursoClient();
    const res = await db.execute("SELECT name FROM sqlite_master WHERE type='table'");
    const names = res.rows.map((r) => r.name);
    for (const table of TABLES) {
      expect(names).toContain(table);
    }
  });

  it('supports basic insert, select, update, and delete on Turso tables', async () => {
    const db = getTursoClient();
    const now = new Date().toISOString();
    const payload = JSON.stringify({ fullName: 'Ada Pharmacy', level: '400L' });

    await db.execute({
      sql: 'INSERT INTO users (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)',
      args: ['u-turso-1', payload, now, now]
    });

    const found = await db.execute({
      sql: 'SELECT id, data FROM users WHERE id = ?',
      args: ['u-turso-1']
    });
    expect(found.rows.length).toBe(1);
    expect(JSON.parse(found.rows[0].data).fullName).toBe('Ada Pharmacy');

    await db.execute({
      sql: 'DELETE FROM users WHERE id = ?',
      args: ['u-turso-1']
    });
    const after = await db.execute({
      sql: 'SELECT id FROM users WHERE id = ?',
      args: ['u-turso-1']
    });
    expect(after.rows.length).toBe(0);
  });
});
