const { findActiveKeyByPlaintext, recordUsage } = require('../services/apiKeyService');

// Authenticates requests to SafeCartKids' own filtered product API using an
// sck_ key issued via the /api/keys endpoints. This never forwards to
// Rainforest directly and never exposes the Rainforest credential to callers.
async function requireApiKey(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing API key. Use Authorization: Bearer sck_...' });
  }

  try {
    const apiKey = await findActiveKeyByPlaintext(token);
    if (!apiKey) {
      return res.status(401).json({ error: 'Invalid or revoked API key' });
    }

    req.apiKey = apiKey;
    recordUsage(apiKey.id).catch((err) => {
      // Usage tracking must never block or fail the caller's request.
      console.error('Failed to record API key usage', err);
    });

    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { requireApiKey };
