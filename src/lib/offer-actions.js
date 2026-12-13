'use strict';
const db = require('./db');
const repo = require('./repo');
const notify = require('./notify');

/**
 * Wycofanie własnej wyceny.
 *
 * Schemat od początku przewidywał status „withdrawn”, ale nie było jak go
 * nadać — a to zwyczajna sytuacja: wykonawcy wypadł termin, hurtowni skończył
 * się towar. Lepiej, żeby wycofał ofertę sam, niż żeby klient dzwonił do kogoś,
 * kto i tak nie przyjedzie.
 *
 * Wycofać można tylko wycenę czekającą na decyzję. Wyceny już zaakceptowanej
 * nie da się cofnąć jednym kliknięciem — tam w grę wchodzą ustalenia z klientem,
 * więc odsyłamy do rozmowy zamiast udawać, że platforma to załatwia.
 */
function withdrawOffer(user, offerId, reason) {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ? AND offerer_id = ?').get(offerId, user.id);
  if (!offer) return { ok: false, code: 404, message: 'Taka wycena nie istnieje albo nie jest Twoja.' };

  if (offer.status === 'accepted') {
    return {
      ok: false,
      offer,
      message: 'Tej wyceny nie wycofasz sam — klient już ją wybrał. Skontaktuj się z nim i ustalcie, co dalej.',
    };
  }
  if (offer.status !== 'pending') {
    return { ok: false, offer, message: 'Ta wycena nie czeka już na decyzję klienta.' };
  }

  const listing = repo.getListing(offer.listing_id);
  const why = (reason || '').trim().slice(0, 500) || null;

  db.prepare("UPDATE offers SET status='withdrawn', reject_reason=?, decided_at=datetime('now') WHERE id = ?")
    .run(why, offer.id);

  notify.notify(
    listing.client_id,
    'offer_withdrawn',
    'Wykonawca wycofał swoją wycenę',
    `${listing.title} — wycena ${offer.number}${why ? `. Powód: ${why}` : ''}`,
    `/klient/zlecenia/${listing.id}`
  );

  return { ok: true, offer, listing, message: 'Wycena wycofana. Klient dostał powiadomienie.' };
}

module.exports = { withdrawOffer };
