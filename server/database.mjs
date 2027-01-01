import { createPostgresClient, createSqliteClient } from './dbClient.mjs';
import {
  createPostgresPool,
  redactConnectionString,
  verifyPostgresConnectionAndSchema,
} from './pgAdapter.mjs';

/**
 * طبقة الاتصال المزدوجة الآمنة:
 * - الافتراضي محلياً: SQLite (data/sanabel.sqlite) دون أي تغيير.
 * - خيار PostgreSQL: يُفعّل فقط عند ضبط DB_DRIVER=postgres مع DATABASE_URL.
 * - ممنوع السقوط الصامت: إذا فشل اتصال PostgreSQL أو كانت القاعدة فارغة، يتوقف التشغيل برسالة واضحة.
 */
export async function openConfiguredDatabase(options = {}) {
  const driver = String(
    options.driver || process.env.DB_DRIVER || 'sqlite'
  )
    .trim()
    .toLowerCase();

  if (driver === 'sqlite') {
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.ALLOW_PRODUCTION_SQLITE !== 'true' &&
      !options.sqlitePath
    ) {
      throw new Error(
        'تم منع التشغيل بـ SQLite في بيئة الإنتاج (NODE_ENV=production). يرجى ضبط DB_DRIVER=postgres وDATABASE_URL للاتصال بقاعدة Supabase PostgreSQL.'
      );
    }
    const { openSanabelDatabase } = await import('./db.mjs');
    const sqlite = openSanabelDatabase(options.sqlitePath);
    const db = createSqliteClient(sqlite);
    return {
      driver: 'sqlite',
      db,
      sqlite,
      pgPool: null,
      close: async () => {
        await db.close();
      },
    };
  }

  if (driver === 'postgres' || driver === 'postgresql') {
    const databaseUrl = String(options.databaseUrl ?? process.env.DATABASE_URL ?? '').trim();
    if (!databaseUrl) {
      const err = new Error(
        'تم طلب التشغيل بقاعدة PostgreSQL (DB_DRIVER=postgres) لكن متغير DATABASE_URL غير مضبوط. لن يتم الانتقال تلقائياً إلى قاعدة أخرى.'
      );
      err.diagnosticCode = 'MISSING_DATABASE_URL';
      throw err;
    }

    const pgPool = createPostgresPool(databaseUrl, {
      connectionTimeoutMillis: options.connectionTimeoutMillis,
      max: options.pgPoolMax,
    });
    try {
      const check = await verifyPostgresConnectionAndSchema(pgPool, {
        requireTables: options.requireTables !== false,
      });
      const db = createPostgresClient(pgPool);
      return {
        driver: 'postgres',
        db,
        sqlite: null,
        pgPool,
        info: {
          ...check,
          connection: redactConnectionString(databaseUrl),
        },
        close: async () => {
          await db.close();
        },
      };
    } catch (err) {
      await pgPool.end().catch(() => {});
      throw err;
    }
  }

  throw new Error(
    `قيمة DB_DRIVER غير مدعومة: "${driver}". القيم المسموحة: sqlite أو postgres.`
  );
}
