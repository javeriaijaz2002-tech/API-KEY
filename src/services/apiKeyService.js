const pool = require('../db/pool');
const { generateApiKey, hashApiKey, PREFIX_DISPLAY_LEN } = require('../utils/apiKey');
const { DEFAULT_TIER, isValidTier } = require('../config/tiers');

const KEY_COLUMNS_PUBLIC = `
  id, name, environment, tier, key_prefix, status,
  last_used_at, request_count, created_at, revoked_at, rotated_from_id
`;

class NotFoundError extends Error {}
class ValidationError extends Error {}

async function createKey(accountId, { name, tier, environment } = {}) {
  const resolvedTier = tier || DEFAULT_TIER;
  const resolvedEnvironment = environment || 'test';

  if (!isValidTier(resolvedTier)) {
    throw new ValidationError(`Invalid tier: ${resolvedTier}`);
  }
  if (resolvedEnvironment !== 'live' && resolvedEnvironment !== 'test') {
    throw new ValidationError(`Invalid environment: ${resolvedEnvironment}`);
  }

  const { plaintextKey, keyPrefix, keyHash } = generateApiKey(resolvedEnvironment);

  const { rows } = await pool.query(
    `INSERT INTO api_keys (account_id, name, environment, tier, key_prefix, key_hash)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${KEY_COLUMNS_PUBLIC}`,
    [accountId, name || 'Default key', resolvedEnvironment, resolvedTier, keyPrefix, keyHash]
  );

  return { ...rows[0], plaintextKey };
}

async function listKeys(accountId) {
  const { rows } = await pool.query(
    `SELECT ${KEY_COLUMNS_PUBLIC} FROM api_keys
     WHERE account_id = $1
     ORDER BY created_at DESC`,
    [accountId]
  );
  return rows;
}

async function revokeKey(accountId, keyId) {
  const { rows } = await pool.query(
    `UPDATE api_keys
     SET status = 'revoked', revoked_at = now()
     WHERE id = $1 AND account_id = $2 AND status = 'active'
     RETURNING ${KEY_COLUMNS_PUBLIC}`,
    [keyId, accountId]
  );
  if (rows.length === 0) {
    throw new NotFoundError('Active key not found for this account');
  }
  return rows[0];
}

async function rotateKey(accountId, keyId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: existingRows } = await client.query(
      `SELECT * FROM api_keys WHERE id = $1 AND account_id = $2 AND status = 'active' FOR UPDATE`,
      [keyId, accountId]
    );
    if (existingRows.length === 0) {
      throw new NotFoundError('Active key not found for this account');
    }
    const existing = existingRows[0];

    await client.query(
      `UPDATE api_keys SET status = 'revoked', revoked_at = now() WHERE id = $1`,
      [existing.id]
    );

    const { plaintextKey, keyPrefix, keyHash } = generateApiKey(existing.environment);

    const { rows: newRows } = await client.query(
      `INSERT INTO api_keys (account_id, name, environment, tier, key_prefix, key_hash, rotated_from_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${KEY_COLUMNS_PUBLIC}`,
      [accountId, existing.name, existing.environment, existing.tier, keyPrefix, keyHash, existing.id]
    );

    await client.query('COMMIT');
    return { ...newRows[0], plaintextKey };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Looks up an active key by its full plaintext value (as presented by a
 * caller in an Authorization header). Uses the non-secret prefix to narrow
 * to a single candidate row, then compares the SHA-256 hash of the full key.
 */
async function findActiveKeyByPlaintext(plaintextKey) {
  const match = typeof plaintextKey === 'string' && plaintextKey.match(/^sck_(live|test)_/);
  if (!match) return null;

  const keyPrefix = plaintextKey.slice(0, match[0].length + PREFIX_DISPLAY_LEN);
  const keyHash = hashApiKey(plaintextKey);

  const { rows } = await pool.query(
    `SELECT * FROM api_keys WHERE key_prefix = $1 AND status = 'active'`,
    [keyPrefix]
  );
  if (rows.length === 0) return null;

  const candidate = rows[0];
  return candidate.key_hash === keyHash ? candidate : null;
}

async function recordUsage(keyId) {
  await pool.query(
    `UPDATE api_keys
     SET last_used_at = now(), request_count = request_count + 1
     WHERE id = $1`,
    [keyId]
  );
  await pool.query(
    `INSERT INTO api_key_usage_daily (api_key_id, usage_date, request_count)
     VALUES ($1, CURRENT_DATE, 1)
     ON CONFLICT (api_key_id, usage_date)
     DO UPDATE SET request_count = api_key_usage_daily.request_count + 1`,
    [keyId]
  );
}

module.exports = {
  createKey,
  listKeys,
  revokeKey,
  rotateKey,
  findActiveKeyByPlaintext,
  recordUsage,
  NotFoundError,
  ValidationError,
};
