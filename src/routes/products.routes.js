const express = require('express');
const { requireApiKey } = require('../middleware/apiKeyAuth');
const { rateLimitByTier } = require('../middleware/rateLimit');

const router = express.Router();

// Sample consumer-facing endpoint gated by an sck_ API key. This is where
// SafeCartKids' own filtered/affiliate-linked product data would be served
// to external callers. It must never proxy the caller's key to Rainforest
// and must never return the Rainforest credential or raw Amazon responses.
router.get('/', requireApiKey, rateLimitByTier, (req, res) => {
  res.json({
    products: [],
    note: 'Placeholder for SafeCartKids AI-filtered, affiliate-linked product results.',
    authenticatedAs: { keyId: req.apiKey.id, tier: req.apiKey.tier },
  });
});

module.exports = router;
