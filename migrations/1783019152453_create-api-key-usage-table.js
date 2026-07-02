/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  // Daily rollup of requests per key. Supplements the lifetime
  // api_keys.request_count / last_used_at counters with a per-day breakdown
  // that later billing/analytics/throttling features can query without
  // scanning raw request logs.
  pgm.createTable('api_key_usage_daily', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    api_key_id: {
      type: 'uuid',
      notNull: true,
      references: 'api_keys',
      onDelete: 'CASCADE',
    },
    usage_date: { type: 'date', notNull: true },
    request_count: { type: 'bigint', notNull: true, default: 0 },
  });

  pgm.addConstraint('api_key_usage_daily', 'api_key_usage_daily_unique_day', {
    unique: ['api_key_id', 'usage_date'],
  });
  pgm.createIndex('api_key_usage_daily', 'api_key_id');
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.down = (pgm) => {
  pgm.dropTable('api_key_usage_daily');
};
