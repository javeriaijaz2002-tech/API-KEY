const crypto = require('crypto');

const PREFIX_DISPLAY_LEN = 8; // non-secret chars shown/stored for lookup
const SECRET_BYTES = 24; // 24 random bytes -> 32 base64url chars of entropy

function randomToken(bytes = SECRET_BYTES) {
  return crypto.randomBytes(bytes).toString('base64url');
}

/**
 * Generates a new SafeCartKids API key.
 *
 * Format: sck_<environment>_<random>, e.g. sck_live_9fA3kQ2z...
 * Returns:
 *  - plaintextKey: shown to the caller exactly once, never persisted
 *  - keyPrefix: non-secret, stored + shown in list views (e.g. "sck_live_9fA3kQ2z")
 *  - keyHash: sha256 hex digest of the full plaintext key, persisted for lookup
 */
function generateApiKey(environment) {
  if (environment !== 'live' && environment !== 'test') {
    throw new Error(`Invalid key environment: ${environment}`);
  }

  const secret = randomToken();
  const plaintextKey = `sck_${environment}_${secret}`;
  const keyPrefix = plaintextKey.slice(0, `sck_${environment}_`.length + PREFIX_DISPLAY_LEN);
  const keyHash = hashApiKey(plaintextKey);

  return { plaintextKey, keyPrefix, keyHash };
}

function hashApiKey(plaintextKey) {
  return crypto.createHash('sha256').update(plaintextKey, 'utf8').digest('hex');
}

module.exports = { generateApiKey, hashApiKey, PREFIX_DISPLAY_LEN };
