import { AsyncLocalStorage } from 'node:async_hooks';
import { convertSqlitePlaceholdersToPg, withPgUserContext } from './pgAdapter.mjs';

/**
 * قراءة حقل JSON بأمان سواء كان نصاً (SQLite TEXT) أو مصفوفة/كائناً (PostgreSQL JSONB).
 */
export function parseJsonArray(val, fallback = []) {
  if (Array.isArray(val)) return val;
  if (val === null || val === undefined || val === '') return fallback;
  try {
    const parsed = JSON.parse(String(val));
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function parseJsonObject(val, fallback = {}) {
  if (val && typeof val === 'object' && !Array.isArray(val)) return val;
  if (val === null || val === undefined || val === '') return fallback;
  try {
    const parsed = JSON.parse(String(val));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : fallback;
  } catch {
    return fallback;
  }
}

function normalizePgRow(row) {
  if (!row || typeof row !== 'object') return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (v instanceof Date) {
      out[k] = v.toISOString();
    } else {
      out[k] = v;
    }
  }
  return out;
}

function normalizeSqliteParams(params) {
  return params.map((p) => {
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

/**
 * تغليف قاعدة SQLite بواجهة غير متزامنة (async) مطابقة تماماً لواجهة PostgreSQL.
 */
export function createSqliteClient(sqliteDb) {
  let txDepth = 0;
  const client = {
    driver: 'sqlite',
    raw: sqliteDb,
    async get(sql, ...params) {
      return sqliteDb.prepare(sql).get(...normalizeSqliteParams(params));
    },
    async all(sql, ...params) {
      return sqliteDb.prepare(sql).all(...normalizeSqliteParams(params));
    },
    async run(sql, ...params) {
      const info = sqliteDb.prepare(sql).run(...normalizeSqliteParams(params));
      return { changes: Number(info?.changes ?? 0) };
    },
    async transaction(fn) {
      const isNested = txDepth > 0;
      const sp = isNested ? `sp_${txDepth}_${Date.now()}` : null;
      if (isNested) {
        sqliteDb.exec(`SAVEPOINT ${sp}`);
      } else {
        sqliteDb.exec('BEGIN IMMEDIATE');
      }
      txDepth++;
      try {
        const res = await fn(client);
        txDepth--;
        if (isNested) {
          sqliteDb.exec(`RELEASE SAVEPOINT ${sp}`);
        } else {
          sqliteDb.exec('COMMIT');
        }
        return res;
      } catch (err) {
        txDepth--;
        try {
          if (isNested) {
            sqliteDb.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
          } else {
            sqliteDb.exec('ROLLBACK');
          }
        } catch {
          // ignore
        }
        throw err;
      }
    },
    async withUserContext(_ctx, fn) {
      return fn(client);
    },
    async close() {
      sqliteDb.close();
    },
  };
  return client;
}

/**
 * تغليف مجمع اتصالات PostgreSQL بواجهة غير متزامنة (async) مطابقة لـ SQLite،
 * مع تمرير المعاملة وسياق المستخدم RLS تلقائياً عبر AsyncLocalStorage لكل الاستعلامات المتداخلة.
 */
export function createPostgresClient(pgPool) {
  const txStore = new AsyncLocalStorage();

  const getQueryable = () => txStore.getStore() || pgPool;

  const client = {
    driver: 'postgres',
    raw: pgPool,
    async get(sql, ...params) {
      const pgSql = convertSqlitePlaceholdersToPg(sql);
      const res = await getQueryable().query(pgSql, params);
      return res.rows[0] ? normalizePgRow(res.rows[0]) : undefined;
    },
    async all(sql, ...params) {
      const pgSql = convertSqlitePlaceholdersToPg(sql);
      const res = await getQueryable().query(pgSql, params);
      return res.rows.map(normalizePgRow);
    },
    async run(sql, ...params) {
      const pgSql = convertSqlitePlaceholdersToPg(sql);
      const res = await getQueryable().query(pgSql, params);
      return { changes: Number(res.rowCount ?? 0) };
    },
    async transaction(fn) {
      const existing = txStore.getStore();
      if (existing) {
        const sp = `sp_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
        await existing.query(`SAVEPOINT ${sp}`);
        try {
          const res = await fn(client);
          await existing.query(`RELEASE SAVEPOINT ${sp}`);
          return res;
        } catch (err) {
          try {
            await existing.query(`ROLLBACK TO SAVEPOINT ${sp}`);
          } catch {
            // ignore
          }
          throw err;
        }
      }

      const pgClient = await pgPool.connect();
      try {
        await pgClient.query('BEGIN');
        const res = await txStore.run(pgClient, () => fn(client));
        await pgClient.query('COMMIT');
        return res;
      } catch (err) {
        try {
          await pgClient.query('ROLLBACK');
        } catch {
          // ignore
        }
        throw err;
      } finally {
        pgClient.release();
      }
    },
    async withUserContext({ userId, role }, fn) {
      return withPgUserContext(pgPool, { userId, role }, (pgClient) =>
        txStore.run(pgClient, () => fn(client))
      );
    },
    async close() {
      await pgPool.end();
    },
  };
  return client;
}

/**
 * ضمان الحصول على واجهة DB موحّدة سواء مرّر المستدعي عميلاً موحّداً أو DatabaseSync خاماً.
 */
export function ensureDbClient(dbOrRaw) {
  if (
    dbOrRaw &&
    typeof dbOrRaw.get === 'function' &&
    typeof dbOrRaw.all === 'function' &&
    typeof dbOrRaw.run === 'function' &&
    typeof dbOrRaw.transaction === 'function'
  ) {
    return dbOrRaw;
  }
  if (dbOrRaw && typeof dbOrRaw.prepare === 'function') {
    return createSqliteClient(dbOrRaw);
  }
  throw new Error('كائن قاعدة البيانات غير صالح: يتطلب واجهة dbClient أو DatabaseSync.');
}
