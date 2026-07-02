const bcrypt = require('bcryptjs');
const pool = require('../db/pool');

const SALT_ROUNDS = 10;

class ConflictError extends Error {}
class AuthError extends Error {}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

async function register(email, password) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail || !password || password.length < 8) {
    throw new AuthError('Email and a password of at least 8 characters are required');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    const { rows } = await pool.query(
      `INSERT INTO accounts (email, password_hash) VALUES ($1, $2)
       RETURNING id, email, created_at`,
      [normalizedEmail, passwordHash]
    );
    return rows[0];
  } catch (err) {
    if (err.code === '23505') {
      throw new ConflictError('An account with this email already exists');
    }
    throw err;
  }
}

async function authenticate(email, password) {
  const normalizedEmail = normalizeEmail(email);
  const { rows } = await pool.query(
    `SELECT id, email, password_hash FROM accounts WHERE email = $1`,
    [normalizedEmail]
  );
  if (rows.length === 0) {
    throw new AuthError('Invalid email or password');
  }

  const account = rows[0];
  const valid = await bcrypt.compare(password || '', account.password_hash);
  if (!valid) {
    throw new AuthError('Invalid email or password');
  }

  return { id: account.id, email: account.email };
}

module.exports = { register, authenticate, ConflictError, AuthError };
