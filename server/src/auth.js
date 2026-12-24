const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { query } = require('./db');
const { AppError, wrap } = require('./util');

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 24) {
  throw new Error('JWT_SECRET must be set (at least 24 characters).');
}

// Fingerprint of the password hash: changing or resetting the password invalidates older tokens.
const stamp = (hash) => crypto.createHash('sha256').update(String(hash)).digest('hex').slice(0, 16);

const sign = (u) => jwt.sign(
  { id: u.id, role: u.role, name: u.name, entity_id: u.entity_id || null, pv: stamp(u.password) },
  SECRET, { expiresIn: '12h' }
);

/**
 * Require a valid token. Optional role list restricts access further.
 * The user is re-checked in the database so deactivated accounts lose access immediately.
 */
const auth = (...roles) => wrap(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) throw new AppError('Please log in.', 401, 'NO_TOKEN');
  let decoded;
  try { decoded = jwt.verify(token, SECRET); }
  catch { throw new AppError('Your session has expired. Please log in again.', 401, 'BAD_TOKEN'); }

  const { rows: [u] } = await query(
    `SELECT id, username, name, role, entity_id, must_change_password, password FROM users WHERE id = $1 AND is_active`, [decoded.id]);
  if (!u) throw new AppError('Account not found or disabled.', 401, 'NO_USER');
  if (decoded.pv !== stamp(u.password)) throw new AppError('Your session has expired. Please log in again.', 401, 'BAD_TOKEN');
  delete u.password;
  if (roles.length && !roles.includes(u.role)) throw new AppError('You do not have permission to do this.', 403, 'FORBIDDEN');
  if (u.must_change_password && !req.originalUrl.startsWith('/api/auth/')) {
    throw new AppError('Please change your temporary password first.', 403, 'PASSWORD_CHANGE_REQUIRED');
  }
  req.user = u;
  next();
});

module.exports = { auth, sign };
