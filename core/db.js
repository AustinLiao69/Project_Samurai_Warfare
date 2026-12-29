'use strict';
// Postgres 連線與環境隔離（比照 repeat：程式只讀 DATABASE_URL，dev/正式 DB 分開）。
// - 連線字串由 Replit 環境提供（dev 用 development DB、publish 後用 production DB），
//   絕不寫死在程式碼、絕不 log 連線字串的值。
// - 環境判定：NODE_ENV=production 或 REPLIT_DEPLOYMENT=1 → 正式區（production），其餘 dev。
// - 護欄：meta.environment 記錄此 DB 首次連線的環境；之後環境不符（dev 程式連到
//   正式 DB、或正式程式連到 dev DB）一律拒絕，避免 dev/正式資料混用。

const SCHEMA_VERSION = '1';

// 純函式：由環境變數判定目前環境（可測，不碰 DB）。
function detectEnvironment(env = process.env) {
  if (env.NODE_ENV === 'production' || env.REPLIT_DEPLOYMENT === '1') return 'production';
  return 'dev';
}

// 純函式：決定存檔後端（可測）。
// 有 DATABASE_URL → Postgres；無 → dev 可 fallback 本機 JSON 檔（本機測試用），
// 正式區無 DATABASE_URL 直接報錯，絕不 fallback（避免正式資料寫進檔案或 dev）。
function resolveBackend(env = process.env) {
  const environment = detectEnvironment(env);
  if (env.DATABASE_URL) return { backend: 'postgres', environment };
  if (environment === 'production') {
    throw new Error('正式區未設定 DATABASE_URL，拒絕啟動存檔系統（不 fallback 本機檔案，避免正式資料寫錯地方）');
  }
  return { backend: 'file', environment };
}

// 純函式：環境護欄檢查（可測）。stored 為 DB 內 meta.environment（首次連線寫入）。
function assertEnvironmentMatch(stored, current) {
  if (stored && stored !== current) {
    throw new Error(
      `DB 環境不符：此資料庫屬於「${stored}」環境，目前程式環境是「${current}」，拒絕連線寫入（dev 與正式區 DB 必須分開）`);
  }
  return true;
}

let pool = null;
function getPool(env = process.env) {
  if (!pool) {
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      ssl: env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : false,
    });
  }
  return pool;
}

// Idempotent migration：建表＋記錄 schema_version 與 environment，並執行護欄檢查。
async function migrate(pgPool, environment) {
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS save_slots (
      slot int PRIMARY KEY CHECK (slot >= 0 AND slot <= 10),
      name text,
      year int,
      month int,
      faction text,
      game_data jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS meta (
      key text PRIMARY KEY,
      value text
    )`);
  await pgPool.query(
    `INSERT INTO meta (key, value) VALUES ('schema_version', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [SCHEMA_VERSION]);
  // environment 只在首次連線寫入，之後不覆寫，作為護欄依據。
  await pgPool.query(
    `INSERT INTO meta (key, value) VALUES ('environment', $1)
     ON CONFLICT (key) DO NOTHING`, [environment]);
  const { rows } = await pgPool.query(`SELECT value FROM meta WHERE key = 'environment'`);
  assertEnvironmentMatch(rows.length ? rows[0].value : null, environment);
  return { environment, schemaVersion: SCHEMA_VERSION };
}

module.exports = { detectEnvironment, resolveBackend, assertEnvironmentMatch, getPool, migrate, SCHEMA_VERSION };
