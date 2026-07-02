const jwt = require('jsonwebtoken');
const config = require('../config');

// Authenticates a SafeCartKids *account* (the developer/customer managing
// their own sck_ API keys) via a session JWT issued at login. This is
// unrelated to the sck_ API keys themselves and to the Rainforest credential.
function requireSession(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header' });
  }

  try {
    const payload = jwt.verify(token, config.sessionJwtSecret);
    req.accountId = payload.sub;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

function issueSessionToken(account) {
  return jwt.sign({ sub: account.id, email: account.email }, config.sessionJwtSecret, {
    expiresIn: '12h',
  });
}

module.exports = { requireSession, issueSessionToken };
