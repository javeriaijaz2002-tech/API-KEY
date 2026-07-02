const accountService = require('../services/accountService');
const { issueSessionToken } = require('../middleware/sessionAuth');

async function register(req, res) {
  const { email, password } = req.body || {};
  try {
    const account = await accountService.register(email, password);
    const token = issueSessionToken(account);
    res.status(201).json({ account, token });
  } catch (err) {
    if (err instanceof accountService.AuthError) {
      return res.status(400).json({ error: err.message });
    }
    if (err instanceof accountService.ConflictError) {
      return res.status(409).json({ error: err.message });
    }
    throw err;
  }
}

async function login(req, res) {
  const { email, password } = req.body || {};
  try {
    const account = await accountService.authenticate(email, password);
    const token = issueSessionToken(account);
    res.json({ account, token });
  } catch (err) {
    if (err instanceof accountService.AuthError) {
      return res.status(401).json({ error: err.message });
    }
    throw err;
  }
}

module.exports = { register, login };
