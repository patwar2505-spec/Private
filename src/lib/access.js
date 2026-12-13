'use strict';
// Jedno miejsce z regulami widocznosci danych (pkt 2, 6, 9 i warunki odbioru z pkt 14).
// Kazda funkcja dostaje pelny rekord z bazy i uzytkownika z sesji.
const db = require('./db');
const { distanceKm } = require('./geo');

function isAdmin(user) {
  return !!user && user.role === 'admin';
}

function ownsListing(user, listing) {
  return !!user && !!listing && user.role === 'client' && listing.client_id === user.id;
}

// Czy ogloszenie pasuje do kategorii i obszaru konta (wykonawca / hurtownia)
function matchesArea(user, listing) {
  if (!user || !listing) return false;
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id);
  if (!profile || profile.lat === null || profile.lon === null) return false;

  const cats = db
    .prepare('SELECT category_id FROM profile_categories WHERE user_id = ?')
    .all(user.id)
    .map((r) => r.category_id);
  if (cats.length === 0) return false;

  const d = distanceKm(profile.lat, profile.lon, listing.lat, listing.lon);
  if (d === null || d > profile.radius_km) return false;

  // Hurtownia ma kategorie materialowe, a ogloszenie kategorie prac - dopasowanie idzie
  // po obszarze dostaw i po tym, ze zapytanie w ogole dotyczy materialow (pkt 5, 8).
  if (user.role === 'wholesaler') return true;

  // Wykonawca: dopasowanie po kategorii prac lub jej kategorii nadrzednej
  const cat = db.prepare('SELECT id, parent_id FROM categories WHERE id = ?').get(listing.category_id);
  if (!cat) return false;
  return cats.includes(cat.id) || (cat.parent_id && cats.includes(cat.parent_id));
}

function invitedTo(user, listing) {
  if (!user || !listing) return false;
  return !!db
    .prepare('SELECT 1 FROM invitations WHERE listing_id = ? AND contractor_id = ?')
    .get(listing.id, user.id);
}

function hasOfferOn(user, listing) {
  if (!user || !listing) return false;
  return !!db
    .prepare('SELECT 1 FROM offers WHERE listing_id = ? AND offerer_id = ?')
    .get(listing.id, user.id);
}

/**
 * Czy konto moze otworzyc ogloszenie. Sprawdzane takze przy wejsciu z bezposredniego linku.
 *
 * Ogloszenie nie jest nigdzie wysylane - jest wystawione na platformie i widzi je KAZDY
 * zarejestrowany wykonawca, tak samo jak kazda zarejestrowana hurtownia widzi zapytanie
 * materialowe. Kategorie i promien dzialania sluza do dwoch rzeczy: ustawiaja domyslny
 * widok "dopasowane do mnie" i decyduja, kto dostanie powiadomienie (pkt 5).
 *
 * Bramka jest jedna: trzeba byc zalogowanym na koncie odpowiedniej roli.
 * Drugi klient nadal nie ma dostepu do cudzego zlecenia ani jego ofert (pkt 2 i 14).
 */
function canViewListing(user, listing) {
  if (!listing) return false;
  if (isAdmin(user)) return true;
  if (ownsListing(user, listing)) return true;
  if (!user) return false;              // niezalogowany nie zobaczy zadnego ogloszenia
  if (listing.status === 'draft') return false;  // szkic widzi tylko autor

  if (user.role === 'contractor') {
    if (listing.status === 'open') return true;
    // Zlecenie zamkniete widzi juz tylko ten, kto bral w nim udzial
    return invitedTo(user, listing) || hasOfferOn(user, listing);
  }
  if (user.role === 'wholesaler') {
    if (listing.wants_materials !== 1) return false;
    if (listing.material_status === 'open') return true;
    return hasOfferOn(user, listing);
  }
  return false; // inny klient
}

/** Oferty konkurencji widzi wylacznie klient, do ktorego zostaly skierowane (pkt 2). */
function canViewOffer(user, offer, listing) {
  if (!offer) return false;
  if (isAdmin(user)) return true;
  if (!user) return false;
  if (offer.offerer_id === user.id) return true;
  const l = listing || db.prepare('SELECT * FROM listings WHERE id = ?').get(offer.listing_id);
  return ownsListing(user, l);
}

/**
 * Dane kontaktowe i identyfikacyjne oferenta odslaniaja sie dopiero po akceptacji oferty (pkt 6, 9).
 * Wyjatek: oferta zlozona po zaproszeniu - klient zna juz firme, bo sam ja zaprosil.
 */
function canSeeOffererIdentity(user, offer) {
  if (isAdmin(user)) return true;
  if (!user || !offer) return false;
  if (offer.offerer_id === user.id) return true;
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(offer.listing_id);
  if (!ownsListing(user, listing)) return false;
  return offer.status === 'accepted' || offer.from_invitation === 1;
}

/** Kontakt (telefon, e-mail) tylko po akceptacji - w obie strony. */
function canSeeContact(user, offer) {
  if (isAdmin(user)) return true;
  if (!user || !offer) return false;
  if (offer.status !== 'accepted') return false;
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(offer.listing_id);
  return ownsListing(user, listing) || offer.offerer_id === user.id;
}

/** Zdjecia chronione: ogloszenia, zalaczniki ofert, galeria realizacji. */
function canViewPhoto(user, photo) {
  if (!photo) return false;
  if (isAdmin(user)) return true;
  if (photo.is_hidden) return false;
  if (photo.gallery_user) return true; // galeria realizacji jest jawna
  if (photo.listing_id) {
    const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(photo.listing_id);
    return canViewListing(user, listing);
  }
  if (photo.offer_id) {
    const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(photo.offer_id);
    return canViewOffer(user, offer);
  }
  return false;
}

/** Czy klient moze wystawic opinie: tylko do wlasnej zaakceptowanej oferty, jedna na oferte (pkt 10). */
function canReview(user, offer) {
  if (!user || user.role !== 'client' || !offer) return false;
  if (offer.status !== 'accepted') return false;
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(offer.listing_id);
  if (!ownsListing(user, listing)) return false;
  const existing = db.prepare('SELECT 1 FROM reviews WHERE offer_id = ?').get(offer.id);
  return !existing;
}

/** Widok oferty przyciety do uprawnien - uzywany na listach i w porownaniu. */
function presentOffer(user, offer) {
  const identity = canSeeOffererIdentity(user, offer);
  const contact = canSeeContact(user, offer);
  const offerer = db.prepare('SELECT u.*, p.* FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = ?').get(offer.offerer_id);
  return {
    ...offer,
    offerer_label: identity
      ? offerer.display_name || offerer.full_name
      : offer.offer_kind === 'material'
        ? 'Hurtownia (dane po akceptacji)'
        : 'Wykonawca (dane po akceptacji)',
    offerer_entity_type: offerer.entity_type || null,
    offerer_city: offerer.city || null,
    offerer_id_visible: identity,
    contact_visible: contact,
    offerer_phone: contact ? offerer.phone : null,
    offerer_email: contact ? offerer.email : null,
  };
}

module.exports = {
  isAdmin,
  ownsListing,
  matchesArea,
  invitedTo,
  hasOfferOn,
  canViewListing,
  canViewOffer,
  canSeeOffererIdentity,
  canSeeContact,
  canViewPhoto,
  canReview,
  presentOffer,
};
