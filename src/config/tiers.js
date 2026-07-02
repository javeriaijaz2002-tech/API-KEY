// Key tiers for SafeCartKids' own developer-facing API (issued to SafeCartKids'
// customers/integrators). Unrelated to the Rainforest API tier SafeCartKids
// itself is subscribed to for pulling Amazon product data.
const TIERS = {
  free: {
    label: 'Free',
    requestsPerMinute: 60,
    requestsPerDay: 1000,
  },
  developer: {
    label: 'Developer',
    requestsPerMinute: 300,
    requestsPerDay: 20000,
  },
  production: {
    label: 'Production',
    requestsPerMinute: 1200,
    requestsPerDay: 200000,
  },
};

const DEFAULT_TIER = 'free';

function isValidTier(tier) {
  return Object.prototype.hasOwnProperty.call(TIERS, tier);
}

module.exports = { TIERS, DEFAULT_TIER, isValidTier };
