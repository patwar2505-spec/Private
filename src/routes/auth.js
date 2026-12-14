'use strict';
const express = require('express');
const db = require('../lib/db');
const { clip, LIMITS } = require('../lib/text');
const throttle = require('../lib/throttle');
const {
  hashPassword, verifyPassword, createSession, destroySession, destroyAllSessions,
  activeSessions, setSessionCookie, clearSessionCookie, requireLogin,
} = require('../lib/auth');
const { categoryTree } = require('../lib/repo');

const router = express.Router();

const ROLES = {
  client: 'Klient — chcę zlecić prace',
  contractor: 'Wykonawca — chcę składać wyceny',
  wholesaler: 'Hurtownia — chcę wyceniać materiały',
};

// ---------- Rejestracja wg roli (pkt 11) ----------
router.get('/rejestracja', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('auth/register', {
    title: 'Załóż konto',
    roles: ROLES,
    role: req.query.rola && ROLES[req.query.rola] ? req.query.rola : 'client',
    cities: db.prepare('SELECT * FROM cities ORDER BY name').all(),
    workCats: categoryTree('work'),
    materialCats: categoryTree('material'),
    values: {},
    error: null,
  });
});

router.post('/rejestracja', (req, res) => {
  const { role, email, password, password2, full_name, phone } = req.body;
  const rerender = (error, values) =>
    res.status(400).render('auth/register', {
      title: 'Załóż konto', roles: ROLES, role: ROLES[role] ? role : 'client',
      cities: db.prepare('SELECT * FROM cities ORDER BY name').all(),
      workCats: categoryTree('work'), materialCats: categoryTree('material'),
      values: values || req.body, error,
    });

  if (!ROLES[role]) return rerender('Wybierz rolę konta.');
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return rerender('Podaj poprawny adres e-mail.');
  if (!password || password.length < 8) return rerender('Hasło musi mieć co najmniej 8 znaków.');
  if (password !== password2) return rerender('Hasła nie są takie same.');
  if (!full_name || full_name.trim().length < 3) return rerender('Podaj imię i nazwisko lub nazwę osoby kontaktowej.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email.toLowerCase()))
    return rerender('Konto z tym adresem już istnieje. Jedno konto obsługuje jedną rolę — do innej roli załóż osobne konto.');

  const needsProfile = role === 'contractor' || role === 'wholesaler';
  let city = null;
  if (needsProfile) {
    if (!req.body.display_name || req.body.display_name.trim().length < 2)
      return rerender(role === 'contractor' ? 'Podaj nazwę firmy lub nazwę profilu.' : 'Podaj nazwę hurtowni.');
    city = db.prepare('SELECT * FROM cities WHERE name = ?').get(req.body.city);
    if (!city) return rerender('Wybierz miejscowość z listy.');
  }

  const result = db.transaction(() => {
    const info = db
      .prepare('INSERT INTO users (role, email, pass_hash, full_name, phone) VALUES (?, ?, ?, ?, ?)')
      .run(role, email.toLowerCase().trim(), hashPassword(password), clip(full_name, LIMITS.name) || '', clip(phone, LIMITS.term));
    const userId = info.lastInsertRowid;

    if (needsProfile) {
      const radius = Math.max(1, Math.min(500, parseInt(req.body.radius_km, 10) || 30));
      db.prepare(
        `INSERT INTO profiles (user_id, entity_type, display_name, nip, description, city, lat, lon, radius_km)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        userId,
        role === 'contractor' && req.body.entity_type === 'person' ? 'person' : 'company',
        req.body.display_name.trim(),
        clip(req.body.nip, LIMITS.term),
        clip(req.body.description, LIMITS.description),
        city.name, city.lat, city.lon, radius
      );
      const cats = [].concat(req.body.categories || []).map(Number).filter(Boolean);
      const ins = db.prepare('INSERT OR IGNORE INTO profile_categories (user_id, category_id) VALUES (?, ?)');
      cats.forEach((c) => ins.run(userId, c));
    }
    return userId;
  })();

  setSessionCookie(req, res, createSession(result));
  const home = { client: '/klient', contractor: '/wykonawca', wholesaler: '/hurtownia' }[role];
  res.redirect(home + '?ok=' + encodeURIComponent('Konto założone. Witamy na platformie.'));
});

// ---------- Logowanie ----------
router.get('/logowanie', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('auth/login', { title: 'Zaloguj się', error: null, next: req.query.next || '', email: '' });
});

router.post('/logowanie', (req, res) => {
  const { email, password } = req.body;
  const ip = req.ip || (req.socket && req.socket.remoteAddress) || '';

  // Seria pomylek pod rzad to albo zgadywanie hasla, albo ktos naprawde go nie
  // pamieta. W obu przypadkach minuta przerwy nikomu nie szkodzi.
  const gate = throttle.check(email, ip);
  if (!gate.allowed) {
    return res.status(429).render('auth/login', {
      title: 'Zaloguj się',
      error: `Za dużo nieudanych prób. Spróbuj ponownie za ${gate.secondsLeft} s — albo odzyskaj hasło.`,
      next: req.body.next || '', email: email || '',
    });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL').get(String(email || '').toLowerCase().trim());
  if (!user || !verifyPassword(password || '', user.pass_hash)) {
    throttle.fail(email, ip);
    return res.status(401).render('auth/login', {
      title: 'Zaloguj się', error: 'Nieprawidłowy e-mail lub hasło.', next: req.body.next || '', email: email || '',
    });
  }
  if (user.is_blocked) {
    return res.status(403).render('auth/login', {
      title: 'Zaloguj się', error: 'To konto zostało zablokowane przez administratora.', next: '', email: email || '',
    });
  }
  throttle.succeed(email, ip);
  setSessionCookie(req, res, createSession(user.id));
  const home = { client: '/klient', contractor: '/wykonawca', wholesaler: '/hurtownia', admin: '/admin' }[user.role];
  const target = req.body.next && req.body.next.startsWith('/') ? req.body.next : home;
  res.redirect(target);
});

router.post('/wyloguj', (req, res) => {
  if (req.user) destroySession(req.user.sid);
  clearSessionCookie(req, res);
  res.redirect('/');
});

// ---------- Bezpieczeństwo konta ----------
router.get('/konto', requireLogin, (req, res) => {
  res.render('account', {
    title: 'Bezpieczeństwo konta',
    devices: activeSessions(req.user.id),
    roleLabel: { client: 'Klient', contractor: 'Wykonawca', wholesaler: 'Hurtownia', admin: 'Administrator' }[req.user.role] || req.user.role,
  });
});

// Wylogowanie na wszystkich urządzeniach. Przy wchodzeniu na platformę
// z telefonu, z budowy i z domu łatwo zostawić gdzieś zalogowaną przeglądarkę
// — jeden przycisk unieważnia wszystkie sesje, także tę bieżącą.
router.post('/wyloguj-wszedzie', requireLogin, (req, res) => {
  const ile = destroyAllSessions(req.user.id);
  clearSessionCookie(req, res);
  res.redirect('/logowanie?ok=' + encodeURIComponent(
    ile > 1
      ? `Wylogowaliśmy Cię na wszystkich urządzeniach (${ile}). Zaloguj się ponownie.`
      : 'Wylogowaliśmy Cię. Zaloguj się ponownie.'
  ));
});

// ---------- Powiadomienia w panelu (pkt 5) ----------
router.get('/powiadomienia', requireLogin, (req, res) => {
  const items = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 100')
    .all(req.user.id);
  res.render('notifications', { title: 'Powiadomienia', items });
});

router.post('/powiadomienia/przeczytane', requireLogin, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.redirect('/powiadomienia');
});

router.get('/powiadomienia/:id', requireLogin, (req, res) => {
  const n = db.prepare('SELECT * FROM notifications WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!n) return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Nie ma takiego powiadomienia.' });
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(n.id);
  res.redirect(n.link || '/powiadomienia');
});

module.exports = router;
