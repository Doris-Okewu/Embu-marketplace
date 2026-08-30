// Create, read, update and delete produce listings.

const express = require('express');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const db = require('../db/database');
const { requireFarmer } = require('../middleware/auth');
const { listingPayload, listingId, likeTerm, clean } = require('../lib/validate');

const router = express.Router();

// ---------- image upload setup ----------
//
// Photos used to be written to public/uploads on the local disk. A serverless
// function has a read-only filesystem and a container that can be discarded
// between two requests, so a file written during a POST would not be there for
// the GET that follows. Uploads go to Vercel Blob instead: multer holds the
// bytes in memory, and the route hands them to the blob store, which returns a
// public URL that goes in the image column.

const ALLOWED_EXT = ['.jpg', '.jpeg', '.png', '.webp'];

// Blob needs a token. Without one the whole app still runs and everything that
// is not an upload keeps working, so this is read lazily and reported per
// request rather than throwing at import and taking the process with it.
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN;

const upload = multer({
  storage: multer.memoryStorage(),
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

// Sends the buffer to blob storage and returns the public URL.
// The extension comes from the allow-list rather than the name the browser
// sent, so nothing the uploader controls reaches the stored key. The random
// half comes from crypto because two uploads in the same millisecond should
// not be able to collide.
async function storeUpload(file) {
  if (!file) return null;
  if (!BLOB_TOKEN) {
    const err = new Error('Photo uploads are not set up on this deployment yet.');
    err.status = 503;
    // Safe to show: it describes configuration, not an internal failure.
    err.expose = true;
    throw err;
  }

  const { put } = require('@vercel/blob');
  const ext = path.extname(file.originalname).toLowerCase();
  const safeExt = ALLOWED_EXT.includes(ext) ? ext : '.jpg';
  const key = `listings/${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;

  const { url } = await put(key, file.buffer, {
    access: 'public',
    contentType: file.mimetype,
    token: BLOB_TOKEN,
  });
  return url;
}

// The image column holds one of two things: a blob URL for something a farmer
// uploaded, or a path starting with / for a sample photo that ships with the
// project. Only the first kind lives in blob storage and only the first kind
// may be deleted.
async function deleteUploadedImage(image) {
  if (!image || !BLOB_TOKEN) return;
  if (!/^https:\/\/[^/]+\.public\.blob\.vercel-storage\.com\//.test(image)) return;
  try {
    const { del } = require('@vercel/blob');
    await del(image, { token: BLOB_TOKEN });
  } catch (err) {
    // An orphaned blob is untidy, not broken. It must never fail the request
    // that deleted the listing the user actually asked to remove.
    console.error('Could not delete blob:', err.message);
  }
}

// ---------- helpers ----------
const LISTING_SELECT = `
  SELECT l.*, u.name AS farmer_name, u.phone AS farmer_phone, u.location AS farmer_location
  FROM listings l
  JOIN users u ON u.id = l.farmer_id
`;

const getListing = (id) => db.one(LISTING_SELECT + ' WHERE l.id = ?', [id]);

// ---------- routes ----------

// GET /api/listings?search=&crop=&location=
// Public. Powers the browse page.
router.get('/', async (req, res) => {
  const search = clean(req.query.search);
  const crop = clean(req.query.crop);
  const location = clean(req.query.location);

  let sql = LISTING_SELECT + " WHERE l.status = 'available'";
  const params = [];

  if (search) {
    // ILIKE, not LIKE. SQLite matched ASCII case-insensitively by default and
    // Postgres does not, so a plain LIKE here would quietly stop matching
    // "tomato" against "Tomato" and the board would look broken.
    //
    // ESCAPE '\' pairs with likeTerm(), which backslash-escapes the % and _
    // the user typed so they are matched literally instead of as wildcards.
    sql += " AND (l.crop ILIKE ? ESCAPE '\\' OR l.description ILIKE ? ESCAPE '\\' OR l.location ILIKE ? ESCAPE '\\')";
    const term = likeTerm(search);
    params.push(term, term, term);
  }
  if (crop) {
    sql += ' AND l.crop = ?';
    params.push(crop);
  }
  if (location) {
    sql += " AND l.location ILIKE ? ESCAPE '\\'";
    params.push(likeTerm(location));
  }

  sql += ' ORDER BY l.created_at DESC, l.id DESC';

  res.json({ listings: await db.many(sql, params) });
});

// GET /api/listings/filters: the distinct crops and states, for the filter bar.
router.get('/filters', async (req, res) => {
  const crops = (await db.many(
    "SELECT DISTINCT crop FROM listings WHERE status = 'available' ORDER BY crop"
  )).map(r => r.crop);

  const locations = (await db.many(
    "SELECT DISTINCT location FROM listings WHERE status = 'available' ORDER BY location"
  )).map(r => r.location);

  res.json({ crops, locations });
});

// GET /api/listings/mine: the logged-in farmer's own listings, sold ones included.
router.get('/mine', requireFarmer, async (req, res) => {
  const rows = await db.many(
    LISTING_SELECT + ' WHERE l.farmer_id = ? ORDER BY l.created_at DESC, l.id DESC',
    [req.session.user.id]
  );
  res.json({ listings: rows });
});

// GET /api/listings/:id
router.get('/:id', async (req, res) => {
  const id = listingId(req.params.id);
  if (!id) return res.status(404).json({ error: 'That listing does not exist.' });

  const listing = await getListing(id);
  if (!listing) return res.status(404).json({ error: 'That listing does not exist.' });
  res.json({ listing });
});

// POST /api/listings
router.post('/', requireFarmer, upload.single('image'), async (req, res) => {
  const { error, value } = listingPayload(req.body);
  if (error) return res.status(400).json({ error });

  // The photo is only sent to blob storage once the rest of the payload has
  // passed validation. multer holds it in memory rather than on disk now, so a
  // rejected request costs nothing and leaves nothing behind to clean up.
  const image = await storeUpload(req.file);

  const inserted = await db.run(`
    INSERT INTO listings (farmer_id, crop, description, quantity, unit, price, location, image)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING id
  `, [
    req.session.user.id,
    value.crop,
    value.description,
    value.quantity,
    value.unit,
    value.price,
    value.location,
    image,
  ]);

  res.status(201).json({ listing: await getListing(inserted.row.id) });
});

// PUT /api/listings/:id
router.put('/:id', requireFarmer, upload.single('image'), async (req, res) => {
  const id = listingId(req.params.id);
  if (!id) return res.status(404).json({ error: 'That listing does not exist.' });

  const existing = await db.one('SELECT * FROM listings WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'That listing does not exist.' });

  // Being a farmer is not the same as being this listing's farmer. The login
  // check and the ownership check are separate questions and both are asked.
  if (existing.farmer_id !== req.session.user.id) {
    return res.status(403).json({ error: 'You can only edit your own listings.' });
  }

  const { error, value } = listingPayload(req.body, { allowStatus: true });
  if (error) return res.status(400).json({ error });

  const uploaded = await storeUpload(req.file);

  await db.run(`
    UPDATE listings
    SET crop = ?, description = ?, quantity = ?, unit = ?, price = ?,
        location = ?, status = ?, image = ?
    WHERE id = ?
  `, [
    value.crop,
    value.description,
    value.quantity,
    value.unit,
    value.price,
    value.location,
    value.status,
    uploaded || existing.image,
    id,
  ]);

  // A replaced photo leaves the old blob behind, so it goes at the same time
  // the column stops pointing at it.
  if (uploaded && existing.image) await deleteUploadedImage(existing.image);

  res.json({ listing: await getListing(id) });
});

// DELETE /api/listings/:id
router.delete('/:id', requireFarmer, async (req, res) => {
  const id = listingId(req.params.id);
  if (!id) return res.status(404).json({ error: 'That listing does not exist.' });

  const existing = await db.one('SELECT * FROM listings WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'That listing does not exist.' });
  if (existing.farmer_id !== req.session.user.id) {
    return res.status(403).json({ error: 'You can only delete your own listings.' });
  }

  await db.run('DELETE FROM listings WHERE id = ?', [id]);
  await deleteUploadedImage(existing.image);

  res.json({ ok: true });
});

module.exports = router;
