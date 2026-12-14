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

/** Wszystkie sesje konta — „wyloguj mnie na wszystkich urządzeniach”. */
function destroyAllSessions(userId) {
  return db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId).changes;
}

/** Ile urządzeń ma dziś ważne logowanie do tego konta. */
function activeSessions(userId) {
  return db
    .prepare("SELECT COUNT(*) c FROM sessions WHERE user_id = ? AND expires_at > datetime('now')")
    .get(userId).c;
}

/**
 * Ciasteczko sesyjne. Flagę `Secure` dokładamy tylko po HTTPS, bo inaczej
 * przeglądarka odrzuciłaby ciasteczko przy pracy na localhost i nie dałoby się
 * zalogować. `req.secure` jest prawdziwe także za tunelem albo proxy — pod
 * warunkiem, że serwer ma włączone zaufanie do nagłówków proxy (ZA_PROXY=1).
 */
function cookieBits(req) {
  const parts = ['HttpOnly', 'SameSite=Lax', 'Path=/'];
  if (req && req.secure) parts.push('Secure');
  return parts.join('; ');
}

function setSessionCookie(req, res, session) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${session.id}; ${cookieBits(req)}; Max-Age=${SESSION_DAYS * 24 * 3600}`
  );
}

function clearSessionCookie(req, res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${cookieBits(req)}; Max-Age=0`);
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
  destroyAllSessions,
  activeSessions,
  setSessionCookie,
  clearSessionCookie,
  loadUser,
  requireLogin,
  requireRole,
};
