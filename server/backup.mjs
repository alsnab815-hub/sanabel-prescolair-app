import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const TABLES_IN_ORDER = [
  'schema_meta',
  'institution_settings',
  'alert_settings',
  'school_years',
  'periods',
  'levels',
  'classes',
  'users',
  'sessions',
  'children',
  'teacher_assignments',
  'parent_child_relationships',
  'assessment_domains',
  'assessment_subdomains',
  'skills',
  'assessments',
  'assessment_results',
  'activity_logs',
  'parent_feedback',
];

export function exportSqliteSnapshot(db) {
  const existingTables = new Set(
    db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((r) => r.name)
  );

  const tables = {};
  const counts = {};
  for (const name of TABLES_IN_ORDER) {
    if (!existingTables.has(name)) continue;
    const rows = db.prepare(`SELECT * FROM "${name}"`).all();
    tables[name] = rows;
    counts[name] = rows.length;
  }

  return {
    exportedAt: new Date().toISOString(),
    source: 'sqlite',
    counts,
    tables,
  };
}

export function createFullLocalBackup(
  dbPath = path.resolve(process.cwd(), 'data', 'sanabel.sqlite'),
  backupDir = path.resolve(process.cwd(), 'backups')
) {
  if (!fs.existsSync(dbPath)) {
    throw new Error(`ملف قاعدة البيانات غير موجود: ${dbPath}`);
  }
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const sqliteCopyPath = path.join(backupDir, `sanabel-backup-${stamp}.sqlite`);
  const jsonCopyPath = path.join(backupDir, `sanabel-backup-${stamp}.json`);

  const db = new DatabaseSync(dbPath, { readOnly: false });
  try {
    // نسخة SQLite نظيفة ومتكاملة تدمج معاملات WAL دون المساس بالملف الأصلي
    const escapedTarget = sqliteCopyPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedTarget}'`);

    const snapshot = exportSqliteSnapshot(db);
    const jsonRaw = JSON.stringify(snapshot, null, 2);
    const sha256 = crypto.createHash('sha256').update(jsonRaw).digest('hex');
    fs.writeFileSync(
      jsonCopyPath,
      JSON.stringify({ ...snapshot, sha256 }, null, 2),
      'utf8'
    );

    // التحقق الفوري من سلامة النسخة الاحتياطية ومطابقة عدد السجلات 100%
    const verifyDb = new DatabaseSync(sqliteCopyPath, { readOnly: true });
    try {
      const integrity = verifyDb.prepare('PRAGMA integrity_check').get();
      if (integrity?.integrity_check !== 'ok') {
        throw new Error(`فشل فحص سلامة النسخة الاحتياطية: ${JSON.stringify(integrity)}`);
      }
      const verifySnap = exportSqliteSnapshot(verifyDb);
      for (const [tbl, cnt] of Object.entries(snapshot.counts)) {
        if (verifySnap.counts[tbl] !== cnt) {
          throw new Error(
            `عدم تطابق عدد السجلات في جدول ${tbl}: الأصل=${cnt}، النسخة=${verifySnap.counts[tbl]}`
          );
        }
      }
    } finally {
      verifyDb.close();
    }

    return {
      sqliteCopyPath,
      jsonCopyPath,
      counts: snapshot.counts,
      sha256,
    };
  } finally {
    db.close();
  }
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const res = createFullLocalBackup();
  console.log('BACKUP_VERIFIED_OK');
  console.log(JSON.stringify(res, null, 2));
}
