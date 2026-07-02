/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  // API keys issued by SafeCartKids to its own developer/customer accounts
  // for calling SafeCartKids' filtered product API. Distinct from the
  // Rainforest API credential SafeCartKids itself holds server-side to pull
  // Amazon data (that credential is never stored in this table and never
  // reaches this schema at all).
  pgm.createTable('api_keys', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    account_id: {
      type: 'uuid',
      notNull: true,
      references: 'accounts',
      onDelete: 'CASCADE',
    },
    name: { type: 'text', notNull: true, default: 'Default key' },
    // 'live' or 'test' - mirrors Rainforest/Stripe style key environments.
    environment: { type: 'text', notNull: true },
    // Rate-limit tier: free | developer | production (see src/config/tiers.js)
    tier: { type: 'text', notNull: true, default: 'free' },
    // Non-secret prefix shown to the user and used for fast candidate lookup,
    // e.g. "sck_live_9fA3kQ2z". The full key is never stored.
    key_prefix: { type: 'text', notNull: true, unique: true },
    // SHA-256 hex digest of the full plaintext key. Plaintext is shown to the
    // caller exactly once at creation/rotation time and never persisted.
    key_hash: { type: 'text', notNull: true, unique: true },
    status: { type: 'text', notNull: true, default: 'active' }, // active | revoked
    // Self-reference so a rotated key's history can be traced.
    rotated_from_id: {
      type: 'uuid',
      notNull: false,
      references: 'api_keys',
      onDelete: 'SET NULL',
    },
    last_used_at: { type: 'timestamptz', notNull: false },
    request_count: { type: 'bigint', notNull: true, default: 0 },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    revoked_at: { type: 'timestamptz', notNull: false },
  });

  pgm.createIndex('api_keys', 'account_id');
  pgm.addConstraint('api_keys', 'api_keys_environment_check', {
    check: "environment in ('live', 'test')",
  });
  pgm.addConstraint('api_keys', 'api_keys_status_check', {
    check: "status in ('active', 'revoked')",
  });
  pgm.addConstraint('api_keys', 'api_keys_tier_check', {
    check: "tier in ('free', 'developer', 'production')",
  });
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.down = (pgm) => {
  pgm.dropTable('api_keys');
};
