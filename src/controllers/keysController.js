const apiKeyService = require('../services/apiKeyService');
const config = require('../config');

function serializeKey(key) {
  // Never include key_hash. plaintextKey is only present right after
  // creation/rotation and is intentionally passed through here once.
  return {
    id: key.id,
    name: key.name,
    environment: key.environment,
    tier: key.tier,
    keyPrefix: key.key_prefix,
    status: key.status,
    lastUsedAt: key.last_used_at,
    requestCount: Number(key.request_count),
    createdAt: key.created_at,
    revokedAt: key.revoked_at,
    rotatedFromId: key.rotated_from_id,
    ...(key.plaintextKey ? { key: key.plaintextKey } : {}),
  };
}

async function create(req, res) {
  const { name, tier, environment } = req.body || {};
  try {
    const key = await apiKeyService.createKey(req.accountId, {
      name,
      tier,
      environment: environment || config.defaultKeyEnvironment,
    });
    res.status(201).json({
      key: serializeKey(key),
      warning: 'This is the only time the full key is shown. Store it securely.',
    });
  } catch (err) {
    if (err instanceof apiKeyService.ValidationError) {
      return res.status(400).json({ error: err.message });
    }
    throw err;
  }
}

async function list(req, res) {
  const keys = await apiKeyService.listKeys(req.accountId);
  res.json({ keys: keys.map(serializeKey) });
}

async function revoke(req, res) {
  try {
    const key = await apiKeyService.revokeKey(req.accountId, req.params.id);
    res.json({ key: serializeKey(key) });
  } catch (err) {
    if (err instanceof apiKeyService.NotFoundError) {
      return res.status(404).json({ error: err.message });
    }
    throw err;
  }
}

async function rotate(req, res) {
  try {
    const key = await apiKeyService.rotateKey(req.accountId, req.params.id);
    res.status(201).json({
      key: serializeKey(key),
      warning: 'This is the only time the full key is shown. Store it securely.',
    });
  } catch (err) {
    if (err instanceof apiKeyService.NotFoundError) {
      return res.status(404).json({ error: err.message });
    }
    throw err;
  }
}

module.exports = { create, list, revoke, rotate };
