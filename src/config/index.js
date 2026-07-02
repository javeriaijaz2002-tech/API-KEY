require('dotenv').config();

module.exports = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL,
  sessionJwtSecret: process.env.SESSION_JWT_SECRET,
  defaultKeyEnvironment: process.env.DEFAULT_KEY_ENVIRONMENT === 'live' ? 'live' : 'test',
};
