'use strict';
const express = require('express');
const db = require('../lib/db');
const { paginate, pageUrl } = require('../lib/paging');
const { categoryTree, ratingFor, reviewsFor, profileOf, profileCategoryIds } = require('../lib/repo');

const router = express.Router();

// ---------- Zgloszenie do moderacji (pkt 10) ----------
// Panel administratora od poczatku pokazywal zgloszenia, ale nikt nie mogl ich
// zlozyc. Zglaszac moze kazde zalogowane konto - jedno zgloszenie na obiekt,
// zeby nie dalo sie zasypac moderacji jednym klikaniem.
const REPORTABLE = ['listing', 'review', 'profile', 'photo'];

router.post('/zglos', (req, res) => {
  const back = typeof req.body.back === 'string' && req.body.back.startsWith('/') ? req.body.back : '/';
  if (!req.user) return res.redirect('/logowanie');

  const type = String(req.body.target_type || '');
  const id = Number(req.body.target_id);
  if (!REPORTABLE.includes(type) || !Number.isInteger(id) || id <= 0) {
    return res.redirect(back + (back.includes('?') ? '&' : '?') + 'err=' + encodeURIComponent('Nie wiemy, czego dotyczy zgłoszenie.'));
  }

  const already = db
    .prepare('SELECT 1 FROM reports WHERE target_type = ? AND target_id = ? AND reporter_id = ? AND status = ?')
    .get(type, id, req.user.id, 'open');

  if (!already) {
    db.prepare('INSERT INTO reports (target_type, target_id, reporter_id, reason) VALUES (?, ?, ?, ?)')
      .run(type, id, req.user.id, (req.body.reason || '').trim().slice(0, 1000) || null);
  }

  res.redirect(
    back + (back.includes('?') ? '&' : '?') + 'ok=' +
      encodeURIComponent(already ? 'To zgłoszenie już do nas trafiło — zajmiemy się nim.' : 'Dziękujemy. Administrator sprawdzi to zgłoszenie.')
  );
});

// ---------- Strona główna (pkt 11) ----------
router.get('/', (req, res) => {
  if (req.user) {
    const home = { client: '/klient', contractor: '/wykonawca', wholesaler: '/hurtownia', admin: '/admin' }[req.user.role];
    if (home && req.query.start !== '1') return res.redirect(home);
  }
  res.render('home', {
    title: 'Zlecenia budowlane i wyceny',
    cats: categoryTree('work'),
    stats: {
      contractors: db.prepare("SELECT COUNT(*) c FROM users WHERE role='contractor' AND is_blocked=0 AND deleted_at IS NULL").get().c,
      wholesalers: db.prepare("SELECT COUNT(*) c FROM users WHERE role='wholesaler' AND is_blocked=0 AND deleted_at IS NULL").get().c,
      listings: db.prepare("SELECT COUNT(*) c FROM listings WHERE status='open'").get().c,
    },
  });
});

router.get('/jak-to-dziala', (_req, res) => res.render('static/how', { title: 'Jak to działa' }));
router.get('/regulamin', (_req, res) => res.render('static/terms', { title: 'Regulamin' }));
router.get('/prywatnosc', (_req, res) => res.render('static/privacy', { title: 'Polityka prywatności' }));

// ---------- Katalog wykonawców (pkt 6, 11) ----------
router.get('/wykonawcy', (req, res) => {
  const { q = '', miasto = '', kategoria = '', typ = '' } = req.query;

  let sql = `SELECT u.id, u.full_name, p.*
             FROM users u JOIN profiles p ON p.user_id = u.id
             WHERE u.role = 'contractor' AND u.is_blocked = 0 AND u.deleted_at IS NULL`;
  const params = [];
  if (q) { sql += ' AND (p.display_name LIKE ? OR p.description LIKE ?)'; params.push(`%${q}%`, `%${q}%`); }
  if (miasto) { sql += ' AND p.city = ?'; params.push(miasto); }
  if (typ === 'company' || typ === 'person') { sql += ' AND p.entity_type = ?'; params.push(typ); }
  sql += ' ORDER BY p.display_name';

  let rows = db.prepare(sql).all(...params);

  if (kategoria) {
    const catId = Number(kategoria);
    const childIds = db.prepare('SELECT id FROM categories WHERE parent_id = ?').all(catId).map((r) => r.id);
    const wanted = new Set([catId, ...childIds]);
    rows = rows.filter((r) => profileCategoryIds(r.user_id).some((c) => wanted.has(c)));
  }

  // Dwudziestu wykonawcow na strone: karta kazdego to kilka zapytan o ocene,
  // specjalizacje i galerie, wiec stronicujemy PRZED ich policzeniem.
  const pager = paginate(rows, req.query.strona);

  const contractors = pager.rows.map((r) => ({
    ...r,
    rating: ratingFor(r.user_id),
    specializations: db
      .prepare('SELECT c.name FROM profile_categories pc JOIN categories c ON c.id = pc.category_id WHERE pc.user_id = ? ORDER BY c.sort LIMIT 6')
      .all(r.user_id).map((x) => x.name),
    gallery_count: db.prepare('SELECT COUNT(*) c FROM photos WHERE gallery_user = ? AND is_hidden = 0').get(r.user_id).c,
  }));

  // Lista zleceń klienta do zaproszenia wprost z katalogu.
  // Lista jest powtorzona w karcie KAZDEGO wykonawcy, wiec pokazujemy tylko
  // kilkanascie najnowszych zlecen. Bez tego limitu klient ze stu zleceniami
  // dostawal strone wazaca megabajty - a i tak zaprasza do tego, co wlasnie
  // wystawil. Do starszych zlecen zaprasza sie z samego ogloszenia.
  const INVITE_LIMIT = 15;
  const myListings = req.user && req.user.role === 'client'
    ? db
        .prepare("SELECT id, title FROM listings WHERE client_id = ? AND status = 'open' ORDER BY id DESC LIMIT ?")
        .all(req.user.id, INVITE_LIMIT)
    : [];
  const myListingsTotal = req.user && req.user.role === 'client'
    ? db.prepare("SELECT COUNT(*) c FROM listings WHERE client_id = ? AND status = 'open'").get(req.user.id).c
    : 0;

  res.render('catalog', {
    title: 'Katalog wykonawców',
    contractors,
    cities: db.prepare('SELECT DISTINCT city FROM profiles WHERE city IS NOT NULL ORDER BY city').all().map((c) => c.city),
    cats: categoryTree('work'),
    filters: { q, miasto, kategoria, typ },
    myListings,
    myListingsTotal,
    pager,
    pageHref: (n) => pageUrl('/wykonawcy', req.query, n),
  });
});

// ---------- Profil wykonawcy (pkt 6) ----------
router.get('/wykonawcy/:id', (req, res) => {
  const profile = profileOf(req.params.id);
  if (!profile || !profile.user_id) {
    return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Taki profil nie istnieje.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user || user.is_blocked || user.deleted_at || !['contractor', 'wholesaler'].includes(user.role)) {
    return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Taki profil nie istnieje.' });
  }

  const myListings = req.user && req.user.role === 'client'
    ? db.prepare(`SELECT l.id, l.title,
                    (SELECT COUNT(*) FROM invitations i WHERE i.listing_id = l.id AND i.contractor_id = ?) AS invited
                  FROM listings l WHERE l.client_id = ? AND l.status = 'open' ORDER BY l.id DESC`)
        .all(user.id, req.user.id)
    : [];

  res.render('profile', {
    title: profile.display_name || user.full_name,
    profile, owner: user,
    rating: ratingFor(user.id),
    reviews: reviewsFor(user.id),
    specializations: db
      .prepare('SELECT c.name, c.parent_id FROM profile_categories pc JOIN categories c ON c.id = pc.category_id WHERE pc.user_id = ? ORDER BY c.sort')
      .all(user.id),
    gallery: db.prepare('SELECT * FROM photos WHERE gallery_user = ? AND is_hidden = 0 ORDER BY id DESC').all(user.id),
    myListings,
    // Telefon i e-mail pojawiają się dopiero po zaakceptowaniu oferty (pkt 6)
    contactVisible: !!(req.user && (req.user.role === 'admin' || req.user.id === user.id)),
  });
});

module.exports = router;
