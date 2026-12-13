'use strict';
const path = require('path');
const express = require('express');
const db = require('./lib/db');
const { loadUser, SESSION_COOKIE } = require('./lib/auth');
const { unreadCount } = require('./lib/notify');
const plural = require('./lib/plural');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(express.json({ limit: '2mb' }));
// Naglowki bezpieczenstwa. Strona nie laduje niczego z zewnatrz i nie ma
// skryptow w atrybutach, wiec polityke mozna ustawic ostro: przegladarka
// wykona wylacznie nasze pliki .js, a strony nie da sie osadzic w ramce.
app.use((_req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",   // style w atrybutach zostaja
      "img-src 'self' data:",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      "object-src 'none'",
    ].join('; ')
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use('/static', express.static(path.join(__dirname, '..', 'public')));

// Lekki parser ciasteczek — jedno ciasteczko sesyjne, bez dodatkowej zależności.
app.use((req, _res, next) => {
  req.cookies = {};
  const header = req.headers.cookie;
  if (header) {
    for (const part of header.split(';')) {
      const i = part.indexOf('=');
      if (i > -1) req.cookies[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }
  }
  next();
});

app.use(loadUser);

// Dane wspólne dla wszystkich widoków
app.use((req, res, next) => {
  res.locals.path = req.path;
  res.locals.unread = req.user ? unreadCount(req.user.id) : 0;
  res.locals.flash = req.query.ok || null;
  res.locals.flashError = req.query.err || null;
  // Podpowiedz po fakcie: operacja sie udala, ale cos warto uzupelnic.
  res.locals.flashTip = req.query.tip || null;
  res.locals.fmtPrice = (v) =>
    v === null || v === undefined || v === '' ? '—'
      : new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', maximumFractionDigits: 0 }).format(v);
  // Brak ceny to dopuszczalny stan oferty ("przyjadę, zmierzę i podam"),
  // wiec nie pokazujemy myslnika, tylko czytelna informacje dla klienta.
  // Miejscowosc jest nieobowiazkowa przy wystawianiu zlecenia.
  res.locals.cityLabel = (c) => (c && String(c).trim() ? c : 'miejscowość nieokreślona');
  res.locals.priceOrTbd = (v) =>
    v === null || v === undefined || v === '' ? 'Cena do ustalenia' : res.locals.fmtPrice(v);
  res.locals.fmtNum = (v) =>
    v === null || v === undefined || v === '' ? '—' : new Intl.NumberFormat('pl-PL').format(v);
  res.locals.fmtDate = (v) => (v ? String(v).slice(0, 16).replace('T', ' ') : '—');
  res.locals.roleLabel = (r) =>
    ({ client: 'Klient', contractor: 'Wykonawca', wholesaler: 'Hurtownia', admin: 'Administrator' }[r] || r);
  // Odmiana liczebnikow - zeby nigdzie nie wyswietlilo sie "1 zdjec".
  res.locals.nPhotos = plural.photos;
  res.locals.nOffers = plural.offers;
  res.locals.nCategories = plural.categories;
  res.locals.nOpinions = plural.opinions;
  res.locals.plural = plural.plural;
  next();
});

app.use('/', require('./routes/public'));
app.use('/', require('./routes/auth'));
app.use('/', require('./routes/photos'));
app.use('/klient', require('./routes/client'));
app.use('/wykonawca', require('./routes/contractor'));
app.use('/hurtownia', require('./routes/wholesaler'));
app.use('/admin', require('./routes/admin'));

app.use((req, res) => {
  res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Taka strona nie istnieje.' });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).render('error', {
    title: 'Błąd serwera', code: 500,
    message: process.env.NODE_ENV === 'production' ? 'Coś poszło nie tak.' : String(err.message || err),
  });
});

app.listen(PORT, () => {
  console.log(`Platforma budowlana → http://localhost:${PORT}`);
});

module.exports = { app, db, SESSION_COOKIE };
