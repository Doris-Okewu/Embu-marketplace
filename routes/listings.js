// Create, read, update and delete produce listings.

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('../db/database');
const { requireFarmer } = require('../middleware/auth');
const { listingPayload, listingId, likeTerm, clean } = require('../lib/validate');

const router = express.Router();

// ---------- image upload setup ----------
const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_EXT = ['.jpg', '.jpeg', '.png', '.webp'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    // The extension is taken from the allow-list rather than from the name the
    // browser sent, so nothing the uploader controls reaches the filesystem.
    // The random half comes from crypto rather than Math.random, because two
    // uploads landing in the same millisecond should not be able to collide.
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXT.includes(ext) ? ext : '.jpg';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 3 * 1024 * 1024, // 3 MB
    files: 1,                  // one photo per listing, no more
    fields: 20,                // the form has eight; the rest is headroom
  },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_EXT.includes(path.extname(file.originalname).toLowerCase())) return cb(null, true);
    cb(new Error('Upload a JPG, PNG or WEBP image.'));
  },
});

// multer writes the file to disk before the route body ever runs, so every
// path that rejects the request afterwards has to clean up after itself or the
// uploads folder fills with photos belonging to listings that were never made.
function discardUpload(req) {
  if (req.file) fs.unlink(req.file.path, () => {});
}

// The image column holds one of two things: a bare filename for something a
// farmer uploaded, or a path starting with / for a sample photo that ships with
// the project. Only the first kind lives in the uploads folder and only the
// first kind may be deleted, and the name has to be a plain filename before it
// is joined onto a path.
function deleteUploadedImage(image) {
  if (!image || image.startsWith('/')) return;
  if (image !== path.basename(image)) return;
  fs.unlink(path.join(UPLOAD_DIR, image), () => {});
}

// ---------- helpers ----------
const LISTING_SELECT = `
  SELECT l.*, u.name AS farmer_name, u.phone AS farmer_phone, u.location AS farmer_location
  FROM listings l
  JOIN users u ON u.id = l.farmer_id
`;

const getListing = (id) => db.prepare(LISTING_SELECT + ' WHERE l.id = ?').get(id);

// ---------- routes ----------

// GET /api/listings?search=&crop=&location=
// Public. Powers the browse page.
router.get('/', (req, res) => {
  const search = clean(req.query.search);
  const crop = clean(req.query.crop);
  const location = clean(req.query.location);

  let sql = LISTING_SELECT + " WHERE l.status = 'available'";
  const params = [];

  if (search) {
    // ESCAPE '\' pairs with likeTerm(), which backslash-escapes the % and _
    // the user typed so they are matched literally instead of as wildcards.
    sql += " AND (l.crop LIKE ? ESCAPE '\\' OR l.description LIKE ? ESCAPE '\\' OR l.location LIKE ? ESCAPE '\\')";
    const term = likeTerm(search);
    params.push(term, term, term);
  }
  if (crop) {
    sql += ' AND l.crop = ?';
    params.push(crop);
  }
  if (location) {
    sql += " AND l.location LIKE ? ESCAPE '\\'";
    params.push(likeTerm(location));
  }

  sql += ' ORDER BY l.created_at DESC, l.id DESC';

  res.json({ listings: db.prepare(sql).all(...params) });
});

// GET /api/listings/filters: the distinct crops and states, for the filter bar.
router.get('/filters', (req, res) => {
  const crops = db.prepare(
    "SELECT DISTINCT crop FROM listings WHERE status = 'available' ORDER BY crop"
  ).all().map(r => r.crop);

  const locations = db.prepare(
    "SELECT DISTINCT location FROM listings WHERE status = 'available' ORDER BY location"
  ).all().map(r => r.location);

  res.json({ crops, locations });
});

// GET /api/listings/mine: the logged-in farmer's own listings, sold ones included.
router.get('/mine', requireFarmer, (req, res) => {
  const rows = db.prepare(
    LISTING_SELECT + ' WHERE l.farmer_id = ? ORDER BY l.created_at DESC, l.id DESC'
  ).all(req.session.user.id);
  res.json({ listings: rows });
});

// GET /api/listings/:id
router.get('/:id', (req, res) => {
  const id = listingId(req.params.id);
  if (!id) return res.status(404).json({ error: 'That listing does not exist.' });

  const listing = getListing(id);
  if (!listing) return res.status(404).json({ error: 'That listing does not exist.' });
  res.json({ listing });
});

// POST /api/listings
router.post('/', requireFarmer, upload.single('image'), (req, res) => {
  const { error, value } = listingPayload(req.body);
  if (error) {
    discardUpload(req);
    return res.status(400).json({ error });
  }

  const result = db.prepare(`
    INSERT INTO listings (farmer_id, crop, description, quantity, unit, price, location, image)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.session.user.id,
    value.crop,
    value.description,
    value.quantity,
    value.unit,
    value.price,
    value.location,
    req.file ? req.file.filename : null
  );

  res.status(201).json({ listing: getListing(result.lastInsertRowid) });
});

// PUT /api/listings/:id
router.put('/:id', requireFarmer, upload.single('image'), (req, res) => {
  const id = listingId(req.params.id);
  if (!id) {
    discardUpload(req);
    return res.status(404).json({ error: 'That listing does not exist.' });
  }

  const existing = db.prepare('SELECT * FROM listings WHERE id = ?').get(id);
  if (!existing) {
    discardUpload(req);
    return res.status(404).json({ error: 'That listing does not exist.' });
  }

  // Being a farmer is not the same as being this listing's farmer. The login
  // check and the ownership check are separate questions and both are asked.
  if (existing.farmer_id !== req.session.user.id) {
    discardUpload(req);
    return res.status(403).json({ error: 'You can only edit your own listings.' });
  }

  const { error, value } = listingPayload(req.body, { allowStatus: true });
  if (error) {
    discardUpload(req);
    return res.status(400).json({ error });
  }

  db.prepare(`
    UPDATE listings
    SET crop = ?, description = ?, quantity = ?, unit = ?, price = ?,
        location = ?, status = ?, image = ?
    WHERE id = ?
  `).run(
    value.crop,
    value.description,
    value.quantity,
    value.unit,
    value.price,
    value.location,
    value.status,
    req.file ? req.file.filename : existing.image,
    id
  );

  // A replaced photo leaves the old file behind, so it goes at the same time
  // the column stops pointing at it.
  if (req.file && existing.image) deleteUploadedImage(existing.image);

  res.json({ listing: getListing(id) });
});

// DELETE /api/listings/:id
router.delete('/:id', requireFarmer, (req, res) => {
  const id = listingId(req.params.id);
  if (!id) return res.status(404).json({ error: 'That listing does not exist.' });

  const existing = db.prepare('SELECT * FROM listings WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'That listing does not exist.' });
  if (existing.farmer_id !== req.session.user.id) {
    return res.status(403).json({ error: 'You can only delete your own listings.' });
  }

  db.prepare('DELETE FROM listings WHERE id = ?').run(id);
  deleteUploadedImage(existing.image);

  res.json({ ok: true });
});

module.exports = router;
