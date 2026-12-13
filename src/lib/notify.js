'use strict';
// Powiadomienia w panelu (pkt 5). E-mail i push to osobny etap — tu jest jeden punkt wejścia,
// żeby później dołożyć kanały bez zmian w logice biznesowej.
const db = require('./db');
const { distanceKm } = require('./geo');

function notify(userId, type, title, body, link) {
  if (!userId) return;
  db.prepare(
    'INSERT INTO notifications (user_id, type, title, body, link) VALUES (?, ?, ?, ?, ?)'
  ).run(userId, type, title, body || null, link || null);
}

function unreadCount(userId) {
  if (!userId) return 0;
  return db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND is_read = 0').get(userId).c;
}

/** Konta danej roli, których obszar i kategorie pasują do ogłoszenia. */
function matchingAccounts(listing, role) {
  const cat = db.prepare('SELECT id, parent_id FROM categories WHERE id = ?').get(listing.category_id);
  if (!cat) return [];
  const rows = db
    .prepare(
      `SELECT u.id, u.full_name, p.city, p.lat, p.lon, p.radius_km, p.alerts_on, p.display_name
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       WHERE u.role = ? AND u.is_blocked = 0 AND u.deleted_at IS NULL`
    )
    .all(role);

  return rows.filter((r) => {
    if (r.lat === null || r.lon === null) return false;
    const d = distanceKm(r.lat, r.lon, listing.lat, listing.lon);
    if (d === null || d > r.radius_km) return false;
    const cats = db
      .prepare('SELECT category_id FROM profile_categories WHERE user_id = ?')
      .all(r.id)
      .map((x) => x.category_id);
    if (role === 'wholesaler') {
      // Hurtownia dopasowuje się po kategoriach materiałowych — mapowanie z kategorii prac
      return cats.length > 0;
    }
    return cats.includes(cat.id) || (cat.parent_id && cats.includes(cat.parent_id));
  });
}

/** Powiadomienie o nowym pasującym zleceniu prac. */
function notifyNewListing(listing) {
  const targets = matchingAccounts(listing, 'contractor').filter((t) => t.alerts_on);
  for (const t of targets) {
    notify(
      t.id,
      'new_listing',
      'Nowe zlecenie w Twoim obszarze',
      `${listing.title} — ${listing.city}`,
      `/wykonawca/zlecenia/${listing.id}`
    );
  }
  return targets.length;
}

/** Powiadomienie o nowym pasującym zapytaniu materiałowym. */
function notifyNewMaterialRequest(listing) {
  if (listing.wants_materials !== 1) return 0;
  const targets = matchingAccounts(listing, 'wholesaler').filter((t) => t.alerts_on);
  for (const t of targets) {
    notify(
      t.id,
      'new_material_request',
      'Nowe zapytanie materiałowe',
      `${listing.title} — ${listing.city}`,
      `/hurtownia/zapytania/${listing.id}`
    );
  }
  return targets.length;
}

module.exports = { notify, unreadCount, matchingAccounts, notifyNewListing, notifyNewMaterialRequest };
