#!/usr/bin/env node
/**
 * Mono FIELD — Cloudflare D1 / SQLite Backup, Restore & Integrity Verification Tool
 *
 * Commands:
 *   node scripts/d1-backup-restore.mjs backup [--db <path>] [--out <file.sql>]
 *   node scripts/d1-backup-restore.mjs restore --in <file.sql> --out-db <target.sqlite>
 *   node scripts/d1-backup-restore.mjs verify-restore [--db <path>]
 *
 * Uses Node.js built-in crypto (SHA-256) and sqlite3 CLI (or python3 sqlite3 fallback)
 * to create a deterministic logical SQL backup, restore it into a clean database,
 * and verify exact per-table row counts + full-content SHA-256 checksum match.
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_LOCAL_D1_DIR = path.resolve(
  process.cwd(),
  ".wrangler/state/v3/d1/miniflare-D1DatabaseObject"
);

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

function findLocalD1Sqlite() {
  if (!fs.existsSync(DEFAULT_LOCAL_D1_DIR)) {
    throw new Error(`Local D1 directory not found: ${DEFAULT_LOCAL_D1_DIR}`);
  }
  const files = fs
    .readdirSync(DEFAULT_LOCAL_D1_DIR)
    .filter((f) => f.endsWith(".sqlite"))
    .map((f) => path.join(DEFAULT_LOCAL_D1_DIR, f))
    .sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
  if (files.length === 0) {
    throw new Error(`No .sqlite file found in ${DEFAULT_LOCAL_D1_DIR}`);
  }
  return files[0];
}

function runPythonSqlite(script, pyArgs) {
  return execFileSync("python3", ["-c", script, ...pyArgs], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

function dumpSqliteToSql(dbPath, outSqlPath) {
  const script = `
import sqlite3, sys
db_path, out_path = sys.argv[1], sys.argv[2]
conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
with open(out_path, "w", encoding="utf-8") as f:
    for line in conn.iterdump():
        f.write(line + "\\n")
conn.close()
`;
  runPythonSqlite(script, [dbPath, outSqlPath]);
}

function restoreSqlToSqlite(sqlPath, targetDbPath) {
  if (fs.existsSync(targetDbPath)) fs.unlinkSync(targetDbPath);
  const script = `
import sqlite3, sys
sql_path, target_db = sys.argv[1], sys.argv[2]
with open(sql_path, "r", encoding="utf-8") as f:
    sql = f.read()
conn = sqlite3.connect(target_db)
conn.executescript(sql)
conn.commit()
conn.close()
`;
  runPythonSqlite(script, [sqlPath, targetDbPath]);
}

function computeDbFingerprint(dbPath) {
  const script = `
import hashlib, json, sqlite3, sys
db_path = sys.argv[1]
conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
cur = conn.cursor()
tables = [
    r[0] for r in cur.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC"
    ).fetchall()
]
summary = []
overall = hashlib.sha256()
total_rows = 0
for t in tables:
    cols = [c[1] for c in cur.execute(f'PRAGMA table_info("{t}")').fetchall()]
    rows = cur.execute(f'SELECT * FROM "{t}"').fetchall()
    canonical_rows = sorted(json.dumps(list(r), ensure_ascii=False, separators=(",", ":")) for r in rows)
    h = hashlib.sha256()
    h.update(json.dumps({"table": t, "columns": cols}, ensure_ascii=False).encode("utf-8"))
    for cr in canonical_rows:
        h.update(b"\\n")
        h.update(cr.encode("utf-8"))
    digest = h.hexdigest()
    overall.update(f"{t}:{len(rows)}:{digest}\\n".encode("utf-8"))
    total_rows += len(rows)
    summary.append({"table": t, "rows": len(rows), "sha256": digest})
conn.close()
print(json.dumps({
    "tableCount": len(tables),
    "totalRows": total_rows,
    "overallSha256": overall.hexdigest(),
    "tables": summary,
}, ensure_ascii=False))
`;
  const out = runPythonSqlite(script, [dbPath]);
  return JSON.parse(out);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0] || "verify-restore";

  if (cmd === "backup") {
    const dbPath = args.db ? path.resolve(args.db) : findLocalD1Sqlite();
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const outPath = args.out
      ? path.resolve(args.out)
      : path.resolve(process.cwd(), "backups", `mono-field-backup-${ts}.sql`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    dumpSqliteToSql(dbPath, outPath);
    const sqlBytes = fs.readFileSync(outPath);
    const fileSha = crypto.createHash("sha256").update(sqlBytes).digest("hex");
    fs.writeFileSync(`${outPath}.sha256`, `${fileSha}  ${path.basename(outPath)}\n`, "utf8");
    const fp = computeDbFingerprint(dbPath);
    console.log(
      JSON.stringify(
        {
          ok: true,
          command: "backup",
          sourceDb: dbPath,
          backupSql: outPath,
          backupBytes: sqlBytes.byteLength,
          backupFileSha256: fileSha,
          tableCount: fp.tableCount,
          totalRows: fp.totalRows,
          dbContentSha256: fp.overallSha256,
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === "restore") {
    if (!args.in || !args["out-db"]) {
      throw new Error("Usage: restore --in <backup.sql> --out-db <target.sqlite>");
    }
    const inPath = path.resolve(args.in);
    const outDb = path.resolve(args["out-db"]);
    restoreSqlToSqlite(inPath, outDb);
    const fp = computeDbFingerprint(outDb);
    console.log(
      JSON.stringify(
        {
          ok: true,
          command: "restore",
          backupSql: inPath,
          restoredDb: outDb,
          tableCount: fp.tableCount,
          totalRows: fp.totalRows,
          dbContentSha256: fp.overallSha256,
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === "verify-restore") {
    const dbPath = args.db ? path.resolve(args.db) : findLocalD1Sqlite();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "monofield-dr-drill-"));
    const dumpSql = path.join(tmpDir, "dump.sql");
    const restoredDb = path.join(tmpDir, "restored.sqlite");

    try {
      const beforeFp = computeDbFingerprint(dbPath);
      dumpSqliteToSql(dbPath, dumpSql);
      const sqlSize = fs.statSync(dumpSql).size;
      restoreSqlToSqlite(dumpSql, restoredDb);
      const afterFp = computeDbFingerprint(restoredDb);

      const mismatches = [];
      if (beforeFp.tableCount !== afterFp.tableCount) {
        mismatches.push(`tableCount mismatch: ${beforeFp.tableCount} !== ${afterFp.tableCount}`);
      }
      if (beforeFp.totalRows !== afterFp.totalRows) {
        mismatches.push(`totalRows mismatch: ${beforeFp.totalRows} !== ${afterFp.totalRows}`);
      }
      if (beforeFp.overallSha256 !== afterFp.overallSha256) {
        mismatches.push(`overallSha256 mismatch: ${beforeFp.overallSha256} !== ${afterFp.overallSha256}`);
      }
      const afterMap = new Map(afterFp.tables.map((t) => [t.table, t]));
      for (const bt of beforeFp.tables) {
        const at = afterMap.get(bt.table);
        if (!at || at.rows !== bt.rows || at.sha256 !== bt.sha256) {
          mismatches.push(`table ${bt.table} mismatch`);
        }
      }

      const result = {
        ok: mismatches.length === 0,
        command: "verify-restore",
        verifiedAt: new Date().toISOString(),
        sourceDb: dbPath,
        dumpSqlBytes: sqlSize,
        tableCount: afterFp.tableCount,
        totalRows: afterFp.totalRows,
        beforeSha256: beforeFp.overallSha256,
        afterSha256: afterFp.overallSha256,
        mismatches,
      };
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exit(1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
    return;
  }

  throw new Error(`Unknown command: ${cmd}. Use backup | restore | verify-restore`);
}

main();
