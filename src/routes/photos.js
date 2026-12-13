'use strict';
// Serwowanie zdjęć przez kontroler, nigdy wprost z katalogu uploads.
// Bezpośredni link do chronionego zdjęcia respektuje uprawnienia konta (pkt 14).
const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('../lib/db');
const { canViewPhoto } = require('../lib/access');

const router = express.Router();
const UPLOADS = path.join(__dirname, '..', '..', 'uploads');

router.get('/zdjecie/:id', (req, res) => {
  const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(req.params.id);
  if (!photo) return res.status(404).send('Nie znaleziono');

  if (!canViewPhoto(req.user, photo)) {
    return res.status(403).render('error', {
      title: 'Brak dostępu', code: 403,
      message: 'To zdjęcie należy do zlecenia lub oferty, do których to konto nie ma dostępu.',
    });
  }

  const file = path.join(UPLOADS, path.basename(photo.stored_name));
  if (!fs.existsSync(file)) return res.status(404).send('Plik nie istnieje');
  res.type(photo.mime || 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, max-age=60');
  fs.createReadStream(file).pipe(res);
});

module.exports = router;
