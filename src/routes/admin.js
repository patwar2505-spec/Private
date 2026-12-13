'use strict';
const express = require('express');
const db = require('../lib/db');
const { requireRole } = require('../lib/auth');
const repo = require('../lib/repo');

const router = express.Router();
router.use(requireRole('admin'));

router.get('/', (_req, res) => {
  res.render('admin/dashboard', {
    title: 'Panel administratora',
    stats: {
      clients: db.prepare("SELECT COUNT(*) c FROM users WHERE role='client' AND deleted_at IS NULL").get().c,
      contractors: db.prepare("SELECT COUNT(*) c FROM users WHERE role='contractor' AND deleted_at IS NULL").get().c,
      wholesalers: db.prepare("SELECT COUNT(*) c FROM users WHERE role='wholesaler' AND deleted_at IS NULL").get().c,
      listings: db.prepare('SELECT COUNT(*) c FROM listings').get().c,
      open: db.prepare("SELECT COUNT(*) c FROM listings WHERE status='open'").get().c,
      offers: db.prepare('SELECT COUNT(*) c FROM offers').get().c,
      accepted: db.prepare("SELECT COUNT(*) c FROM offers WHERE status='accepted'").get().c,
      reviews: db.prepare('SELECT COUNT(*) c FROM reviews').get().c,
      reports: db.prepare("SELECT COUNT(*) c FROM reports WHERE status='open'").get().c,
    },
    recentListings: db
      .prepare('SELECT l.*, u.email FROM listings l JOIN users u ON u.id = l.client_id ORDER BY l.id DESC LIMIT 10')
      .all().map((l) => ({ ...l, category_path: repo.categoryPath(l.category_id) })),
  });
});

// ---------- Kategorie (pkt 2, 3) ----------
router.get('/kategorie', (req, res) => {
  res.render('admin/categories', {
    title: 'Kategorie',
    work: repo.categoryTree('work'),
    material: repo.categoryTree('material'),
    all: db.prepare('SELECT * FROM categories ORDER BY kind, sort, name').all(),
  });
});

router.post('/kategorie', (req, res) => {
  const name = (req.body.name || '').trim();
  if (name.length < 2) return res.redirect('/admin/kategorie?err=' + encodeURIComponent('Podaj nazwę kategorii.'));
  const slugBase = name.toLowerCase()
    .replace(/[ąĄ]/g, 'a').replace(/[ćĆ]/g, 'c').replace(/[ęĘ]/g, 'e').replace(/[łŁ]/g, 'l')
    .replace(/[ńŃ]/g, 'n').replace(/[óÓ]/g, 'o').replace(/[śŚ]/g, 's').replace(/[żźŻŹ]/g, 'z')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  let slug = slugBase || `kategoria-${Date.now()}`;
  if (db.prepare('SELECT 1 FROM categories WHERE slug = ?').get(slug)) slug = `${slug}-${Date.now().toString().slice(-4)}`;

  db.prepare('INSERT INTO categories (parent_id, kind, name, slug, sort) VALUES (?, ?, ?, ?, ?)')
    .run(req.body.parent_id ? Number(req.body.parent_id) : null, req.body.kind === 'material' ? 'material' : 'work', name, slug, Number(req.body.sort) || 0);
  res.redirect('/admin/kategorie?ok=' + encodeURIComponent('Kategoria dodana.'));
});

router.post('/kategorie/:id', (req, res) => {
  const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  if (!cat) return res.redirect('/admin/kategorie');
  if (req.body.action === 'toggle') {
    db.prepare('UPDATE categories SET is_active = ? WHERE id = ?').run(cat.is_active ? 0 : 1, cat.id);
  } else if (req.body.action === 'rename' && (req.body.name || '').trim()) {
    db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(req.body.name.trim(), cat.id);
  }
  res.redirect('/admin/kategorie?ok=' + encodeURIComponent('Zapisano.'));
});

// ---------- Podpowiedzi dla klientów przy wystawianiu zlecenia ----------
const TIP_TYPES = {
  measure: 'Zmierz i podaj',
  photo: 'Zrób zdjęcia',
  question: 'Wykonawcy zapytają o to',
  warning: 'Na co uważać przy ofertach',
  template: 'Wzór opisu',
};

router.get('/podpowiedzi', (req, res) => {
  const categoryId = req.query.kategoria ? Number(req.query.kategoria) : null;
  const category = categoryId ? db.prepare('SELECT * FROM categories WHERE id = ?').get(categoryId) : null;
  res.render('admin/tips', {
    title: 'Podpowiedzi dla klientów',
    tree: repo.categoryTree('work'),
    category,
    tipTypes: TIP_TYPES,
    own: category
      ? db.prepare('SELECT * FROM category_tips WHERE category_id = ? ORDER BY tip_type, sort, id').all(category.id)
      : [],
    effective: category ? repo.tipsFor(category.id) : null,
    counts: db
      .prepare('SELECT category_id, COUNT(*) c FROM category_tips GROUP BY category_id')
      .all()
      .reduce((acc, r) => { acc[r.category_id] = r.c; return acc; }, {}),
  });
});

router.post('/podpowiedzi', (req, res) => {
  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.body.category_id);
  const text = (req.body.text || '').trim();
  if (!category || !TIP_TYPES[req.body.tip_type] || text.length < 3) {
    return res.redirect('/admin/podpowiedzi?err=' + encodeURIComponent('Wybierz kategorię, rodzaj i wpisz treść.'));
  }
  const next = db
    .prepare('SELECT COALESCE(MAX(sort), -1) + 1 AS s FROM category_tips WHERE category_id = ? AND tip_type = ?')
    .get(category.id, req.body.tip_type).s;
  db.prepare('INSERT INTO category_tips (category_id, tip_type, text, sort) VALUES (?, ?, ?, ?)')
    .run(category.id, req.body.tip_type, text, next);
  res.redirect(`/admin/podpowiedzi?kategoria=${category.id}&ok=` + encodeURIComponent('Podpowiedź dodana.'));
});

router.post('/podpowiedzi/:id/usun', (req, res) => {
  const tip = db.prepare('SELECT * FROM category_tips WHERE id = ?').get(req.params.id);
  if (tip) db.prepare('DELETE FROM category_tips WHERE id = ?').run(tip.id);
  res.redirect(`/admin/podpowiedzi?kategoria=${tip ? tip.category_id : ''}&ok=` + encodeURIComponent('Usunięto.'));
});

// ---------- Konta ----------
router.get('/konta', (req, res) => {
  const rows = db
    .prepare(
      `SELECT u.*, p.display_name, p.city, p.radius_km,
         (SELECT COUNT(*) FROM listings l WHERE l.client_id = u.id) AS listings,
         (SELECT COUNT(*) FROM offers o WHERE o.offerer_id = u.id) AS offers
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id
       ORDER BY u.role, u.id`
    )
    .all();
  res.render('admin/accounts', { title: 'Konta', rows });
});

router.post('/konta/:id', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user || user.role === 'admin') return res.redirect('/admin/konta?err=' + encodeURIComponent('Nie można zmienić tego konta.'));
  if (req.body.action === 'block') db.prepare('UPDATE users SET is_blocked = ? WHERE id = ?').run(user.is_blocked ? 0 : 1, user.id);
  if (req.body.action === 'delete') {
    // Usunięcie konta: dane logowania anonimizowane, historia wycen zostaje dla drugiej strony
    db.prepare("UPDATE users SET deleted_at = datetime('now'), email = 'usuniete-' || id || '@platforma.test', full_name = 'Konto usunięte', phone = NULL WHERE id = ?").run(user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
  }
  res.redirect('/admin/konta?ok=' + encodeURIComponent('Zapisano.'));
});

// ---------- Moderacja (pkt 2, 10) ----------
router.get('/moderacja', (req, res) => {
  res.render('admin/moderation', {
    title: 'Moderacja',
    reports: db
      .prepare(
        `SELECT r.*, u.full_name AS reporter, u.email AS reporter_email
           FROM reports r LEFT JOIN users u ON u.id = r.reporter_id
          WHERE r.status = 'open' ORDER BY r.id DESC`
      )
      .all(),
    reviews: db.prepare(
      `SELECT r.*, a.full_name AS author, t.full_name AS target, o.number
       FROM reviews r JOIN users a ON a.id = r.author_id JOIN users t ON t.id = r.target_id
       JOIN offers o ON o.id = r.offer_id ORDER BY r.id DESC LIMIT 50`
    ).all(),
    listings: db.prepare('SELECT l.*, u.email FROM listings l JOIN users u ON u.id = l.client_id ORDER BY l.id DESC LIMIT 30').all(),
  });
});

router.post('/moderacja/opinia/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM reviews WHERE id = ?').get(req.params.id);
  if (r) db.prepare('UPDATE reviews SET is_hidden = ? WHERE id = ?').run(r.is_hidden ? 0 : 1, r.id);
  res.redirect('/admin/moderacja?ok=' + encodeURIComponent('Zapisano.'));
});

router.post('/moderacja/ogloszenie/:id', (req, res) => {
  const l = db.prepare('SELECT * FROM listings WHERE id = ?').get(req.params.id);
  if (l) db.prepare("UPDATE listings SET status = CASE WHEN status='cancelled' THEN 'open' ELSE 'cancelled' END WHERE id = ?").run(l.id);
  res.redirect('/admin/moderacja?ok=' + encodeURIComponent('Zapisano.'));
});

// Zgloszenie zalatwione albo odrzucone - znika z listy otwartych.
router.post('/moderacja/zgloszenie/:id', (req, res) => {
  const status = req.body.decyzja === 'odrzuc' ? 'rejected' : 'resolved';
  db.prepare("UPDATE reports SET status = ? WHERE id = ? AND status = 'open'").run(status, req.params.id);
  res.redirect(
    '/admin/moderacja?ok=' +
      encodeURIComponent(status === 'resolved' ? 'Zgłoszenie oznaczone jako załatwione.' : 'Zgłoszenie odrzucone.')
  );
});

module.exports = router;
