'use strict';
const crypto = require('crypto');
const db = require('./db');

const SESSION_COOKIE = 'pb_sid';
const SESSION_DAYS = 14;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  try {
    const [algo, salt, hash] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const candidate = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

function createSession(userId) {
  const id = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').run(id, userId, expires);
  return { id, expires };
}

function destroySession(id) {
  if (id) db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
}

// Wczytanie uzytkownika z sesji - podstawa kontroli uprawnien po stronie serwera (pkt 2)
function loadUser(req, res, next) {
  req.user = null;
  const sid = req.cookies ? req.cookies[SESSION_COOKIE] : null;
  if (sid) {
    const row = db
      .prepare(
        `SELECT u.*, s.id AS sid FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.id = ? AND s.expires_at > datetime('now')
           AND u.deleted_at IS NULL AND u.is_blocked = 0`
      )
      .get(sid);
    if (row) req.user = row;
    else destroySession(sid);
  }
  res.locals.user = req.user;
  next();
}

function requireLogin(req, res, next) {
  if (!req.user) return res.redirect('/logowanie?next=' + encodeURIComponent(req.originalUrl));
  next();
}

// Jedno konto = jedna rola. Kazda operacja sprawdzana na serwerze, takze przy wejsciu z linku.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.redirect('/logowanie?next=' + encodeURIComponent(req.originalUrl));
    if (!roles.includes(req.user.role)) {
      return res.status(403).render('error', {
        title: 'Brak dostepu',
        code: 403,
        message: 'To konto nie ma uprawnien do tej sekcji. Jedno konto obsluguje jedna role.',
      });
    }
    next();
  };
}

module.exports = {
  SESSION_COOKIE,
  hashPassword,
  verifyPassword,
  createSession,
  destroySession,
  loadUser,
  requireLogin,
  requireRole,
};
