# Embu Marketplace

**Shop local. Support local. Grow together.**

A web application where Nigerian farmers list harvested produce and buyers contact
them directly, with no middleman between the two.

> Live demo: **https://embu-marketplace-one.vercel.app**
>
> Sign in with any sample account below, password `password123`.

---

## Problem Statement

A farmer in Barkin Ladi who has forty bags of Irish potato has no practical way to
tell buyers the crop exists. The information never leaves the farm gate. What happens
instead is that one or two middlemen who happen to pass by set the price, because they
are the only channel available and the produce is perishable.

On the other side, a restaurant in Jos or a trader heading to Kano cannot see who has
what, in what quantity, at what price, before setting out. They travel on rumour, or
they buy from the same middleman at a marked-up price.

Both sides lose because the listing does not exist anywhere. This project builds that
listing.

## Objectives

1. Let a farmer publish a produce listing in under a minute, from a phone.
2. Let anyone browse and search listings without needing an account.
3. Put the farmer's phone number on the listing so contact is one tap away.
4. Give the farmer a dashboard to update prices, mark a lot sold, or take it down.
5. Keep the whole thing runnable from `npm start` against any Postgres connection string.

## Technologies Used

| Layer | Choice | Why |
|---|---|---|
| Frontend | HTML, CSS, vanilla JavaScript | No build step, so the grader runs one command |
| Backend | Node.js + Express 5 | Familiar, minimal, well documented |
| Database | PostgreSQL via `pg` | A server the app dials out to, so it survives a serverless filesystem |
| Auth | `bcryptjs` + `express-session` + `connect-pg-simple` | Hashed passwords, sessions kept in Postgres rather than in process memory |
| Uploads | `multer` + `@vercel/blob` | Photos go to blob storage, not to a disk that vanishes |
| Hosting | Vercel | Serverless functions for the API, CDN for the static frontend |
| Fonts | Fraunces, Inter, IBM Plex Mono | Loaded from Google Fonts |

## Features

**For everyone**
- Browse every available listing on the home page, each with a photo of the crop
- Live ticker of current crops and prices running along the bottom of the hero
- Search across crop, description and location, debounced as you type
- Filter by crop and by location
- Listing detail page with quantity, price per unit, total lot value and farmer contact
- Call link and a pre-written WhatsApp message to the farmer
- On a phone, the price and a Call button stay pinned to the bottom of the listing

**For farmers**
- Sign up, log in, log out
- Post a listing with crop, quantity, unit, price, location, description and a photo
- Edit any of their own listings
- Mark a lot as sold
- Delete a listing (the uploaded photo is removed too)
- Dashboard showing listings on the board, lots sold, and total value listed

**Throughout**
- Server-side validation with plain-language error messages, echoed next to the field
- Skeleton cards while the board loads, so the grid does not jump when data lands
- Empty states that tell you what to do next
- A 404 page
- Responsive down to a small phone screen, with a drop-down menu under the top bar
- Skip link, visible keyboard focus, 44px minimum tap targets, `prefers-reduced-motion` respected

## Design

The interface is built around a market price board: deep field-green surfaces, warm
off-white paper rather than pure white, and prices set in a monospace with tabular
figures so columns of them line up down the page.

| Role | Token | Value |
|---|---|---|
| Deep panels, footer | `--forest-800/900` | `#0F3D1E` / `#0B2E16` |
| Primary button | `--forest-700` | `#16532A` |
| Brand lime, calls to action | `--lime-500` | `#63B926` |
| Accent on dark surfaces | `--lime-400`, `--harvest` | `#8FD14F`, `#E5A50A` |
| Paper, cards | `--paper`, `--card` | `#F3F4EA`, `#FCFCF7` |

The two greens are sampled from the Embu Marketplace logo. Harvest gold is used only
on the dark green surfaces, where it has the contrast to carry a figure. It is never
set on paper. Lime buttons carry forest-green text rather than white, because white on
this lime only reaches 2.5:1 while the dark green reaches 4.9:1.

Brand assets live in `public/images/`: `embu-logo.jpg` is cropped to its bag mark by
the `.logo__chip` rule and paired with the wordmark in the top bar, and
`embu-flyer.jpg` appears once, alongside the sign-up invitation at the foot of the
home page.

## Installation Steps

You need Node.js 18 or newer, and a PostgreSQL database. Check Node with `node -v`.
There is no build step.

The database is the one piece you have to supply. A free one from
[neon.tech](https://neon.tech) takes about a minute to create and gives you a
connection string that looks like
`postgres://user:password@host.neon.tech/embu?sslmode=require`. A local Postgres
works just as well.

```bash
# 1. Get the code
git clone https://github.com/Doris-Okewu/Embu-marketplace.git
cd Embu-marketplace

# 2. Install dependencies
npm install

# 3. Point it at your database
cp .env.example .env
#    then edit .env and set DATABASE_URL

# 4. Create the tables, then fill them with sample farmers and listings
npm run migrate
npm run seed

# 5. Start the server
npm start
```

Open **http://localhost:3000**.

`npm run seed` is also the reset: it truncates both tables and puts the sample data
back, so run it again whenever the data drifts.

### Sample accounts

Every seeded account uses the password **`password123`**.

| Email | Role | Location |
|---|---|---|
| `amina@example.com` | Farmer | Jos, Plateau |
| `emeka@example.com` | Farmer | Makurdi, Benue |
| `salamatu@example.com` | Farmer | Kano, Kano |
| `chidi@example.com` | Buyer | Abakaliki, Ebonyi |

## How to Use

**As a buyer.** Open the home page. Type a crop or a state into the search box, or
use the crop and location dropdowns. Click any card to open the listing, then press
Call or Message on WhatsApp to reach the farmer.

**As a farmer.** Click *Sell your produce*, create an account with the farmer role,
and you land on your dashboard. Press *Post produce*, fill in the crop, how many units
you have, the price of one unit, where the produce is, and a description. Add a photo
if you have one. Press *Post to the board* and it appears on the home page immediately.

Back on the dashboard you can edit the price, change the quantity, set the status to
*Sold*, or delete the listing entirely.

## Project Structure

```
Embu-marketplace/
├── server.js              Express app: headers, sessions, logging, 404, errors
├── .explain               the full technical account of the whole project
├── SCOPE.md               what is in the MVP and what is deliberately not
├── LICENSE                MIT
├── .gitattributes         line-ending normalisation, so a clone is clean on any OS
├── vercel.json            routes /api/* to the serverless function
├── .env.example           every variable the app reads, with notes
├── api/
│   └── index.js           Vercel entry point: exports the same Express app
├── db/
│   ├── schema.sql         users and listings tables, plus indexes
│   ├── database.js        opens the Postgres pool, and the query helpers
│   ├── migrate.js         applies schema.sql, run with npm run migrate
│   └── seed.js            sample data, run with npm run seed
├── lib/
│   └── validate.js        every input rule in the system, in one file
├── middleware/
│   ├── auth.js            requireLogin and requireFarmer guards
│   └── rateLimit.js       fixed-window limiter for login and signup
├── routes/
│   ├── auth.js            signup, login, logout, me
│   └── listings.js        listing CRUD, search, filters, image upload
└── public/
    ├── index.html         the board (browse)
    ├── listing.html       one listing
    ├── post.html          create and edit form
    ├── dashboard.html     farmer's own listings
    ├── login.html         login
    ├── signup.html        registration
    ├── 404.html           not found
    ├── favicon.svg        the logo mark, reduced to what survives at 16px
    ├── images/            embu-logo.jpg, embu-flyer.jpg
    ├── images/produce/    the twelve sample crop photos + CREDITS.md
    ├── css/styles.css     the whole design system
    ├── js/app.js          plumbing: api(), money(), timeAgo(), icons, nav, flash
    ├── js/ui.js           interaction: toasts, dialog, progress, lightbox, reveals
    ├── js/browse.js       filters, grid, chips, ticker
    ├── js/listing.js      detail page, lightbox, copy the number
    ├── js/post.js         create and edit, with inline field errors
    ├── js/dashboard.js    stats, rows, delete
    ├── js/auth.js         login and signup forms
    ├── js/notfound.js     three lines: the 404 page only needs the nav
    └── uploads/           kept for local runs; on Vercel photos go to blob storage
```

For the full technical account of the project, including why each decision was
made, read [`.explain`](.explain).

## API Reference

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/signup` | Public | Create an account |
| POST | `/api/auth/login` | Public | Start a session |
| POST | `/api/auth/logout` | Public | End the session |
| GET | `/api/auth/me` | Public | Who is logged in |
| GET | `/api/listings` | Public | All available listings, with `search`, `crop`, `location` query params |
| GET | `/api/listings/filters` | Public | Distinct crops and locations for the filter bar |
| GET | `/api/listings/:id` | Public | One listing with farmer contact |
| GET | `/api/listings/mine` | Farmer | The logged-in farmer's listings, sold included |
| POST | `/api/listings` | Farmer | Create a listing (multipart, optional `image`) |
| PUT | `/api/listings/:id` | Owner | Update a listing |
| DELETE | `/api/listings/:id` | Owner | Delete a listing and its photo |
| GET | `/api/health` | Public | Liveness. Runs `SELECT 1`, so a 503 here means the database is unreachable |

Every response is JSON. Every error is `{"error": "a sentence you can act on"}`;
no endpoint returns a stack trace or a database message.

| Code | Means |
|---|---|
| 200 / 201 | Fine / created |
| 400 | Malformed request, or it failed validation |
| 401 | Not logged in |
| 403 | Logged in, but not allowed to touch this row |
| 404 | No such listing, or no such endpoint |
| 409 | That email already has an account |
| 413 | The upload or the body was too large |
| 429 | Rate limited (login and signup only) |
| 500 | A genuine server fault, logged in full, described vaguely to the client |

## Configuration

All optional on a laptop. The defaults are what `npm start` uses.

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | none | **Required.** Postgres connection string. The app refuses to start without it. |
| `BLOB_READ_WRITE_TOKEN` | none | Vercel Blob token for photo uploads. Without it everything else works and an upload answers 503. |
| `PORT` | `3000` | The port to listen on |
| `SESSION_SECRET` | a development default | Signs the session cookie. **Required** under `NODE_ENV=production`, where the server refuses to start without it. |
| `NODE_ENV` | unset | `production` turns on secure cookies and static caching |
| `TRUST_PROXY` | unset | Set only when a reverse proxy is genuinely in front, so `X-Forwarded-For` cannot be spoofed to dodge the rate limiter. Implied on Vercel, where the platform sets `VERCEL` and the secure session cookie will not be sent without it. |

## Deployment

The app runs on Vercel: the API is one serverless function, and the frontend in
`public/` is served straight from the CDN. `vercel.json` routes `/api/*` to the
function and lets everything else fall through to the static files.

Three things have to exist in the Vercel project before a deployment works:

| What | Why | Where it comes from |
|---|---|---|
| `DATABASE_URL` | The app refuses to start without it | A Postgres database. Neon's free tier is enough. |
| `SESSION_SECRET` | Required under `NODE_ENV=production` | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `BLOB_READ_WRITE_TOKEN` | Photo uploads | Set automatically when a Vercel Blob store is linked |

With those in place, `npm run migrate` creates the tables against the same
`DATABASE_URL`, and `npm run seed` fills them with the sample data. Both are run
locally against the production connection string rather than during the build, because
a build step that writes to the database would run on every deploy.

Pushing to `main` deploys. Any other branch gets a preview URL.

## Screenshots

All taken against the seeded database, so nothing looks empty.

| Screen | File |
|---|---|
| The board (home page) | `screenshots/browse.png` |
| Search and filter in use | `screenshots/search.png` |
| A search that matches nothing | `screenshots/no-results.png` |
| Listing detail with farmer contact | `screenshots/listing.png` |
| Post produce form | `screenshots/post.png` |
| Farmer dashboard | `screenshots/dashboard.png` |
| Empty state on the dashboard | `screenshots/empty.png` |
| A validation error | `screenshots/validation.png` |
| The board on a phone | `screenshots/mobile.png` |
| The 404 page | `screenshots/404.png` |

## Photo credits

The twelve sample listings each show a real photograph of the crop. They come from
Wikimedia Commons under open licences (CC0, CC BY and CC BY-SA), several of them
taken in Nigerian markets in Kaduna, Kano and Plateau. Photographer, licence and a
link to the source file for each one are in
[`public/images/produce/CREDITS.md`](public/images/produce/CREDITS.md).

CC BY and CC BY-SA both require attribution, so keep that file if you reuse this
project. Photos that farmers upload through the app go to `public/uploads/` instead
and are nothing to do with those licences.

## Challenges

**The database was a file, and serverless has no files.** The first version kept
everything in a single SQLite file next to the code, which was the right call for a
laptop: no server to install, one `npm start`, and the whole database copyable. Vercel
made it unworkable. A serverless function gets a read-only filesystem, so SQLite could
not even create the file, and a container that can be discarded between two requests, so
anything written during a POST might not be there for the GET that follows. Three things
had to move at once: the data to Postgres, the uploaded photos to blob storage, and the
sessions out of process memory. The routes went from synchronous `prepare().get()` calls
to `await`ed queries, which touched nearly every handler.

**Placeholders and case sensitivity, the two quiet breakages.** SQLite numbers query
placeholders with a bare `?` and Postgres wants `$1, $2`. Rather than rewrite every
query string, `db/database.js` converts them, which also keeps the dynamic `WHERE`
builder on the browse route working by pushing onto an array instead of tracking an
index by hand. The subtler one was `LIKE`: SQLite matches ASCII case-insensitively by
default and Postgres does not, so the search box kept working in tests written in
lowercase and would have quietly stopped matching "tomato" against "Tomato" in front of a
user. Both search clauses use `ILIKE` now.

**Two frontend helpers that had the old database baked into them.** `timeAgo()` was
written for SQLite's `"YYYY-MM-DD HH:MM:SS"`, which has no timezone, so it bolted a `T`
and a `Z` onto the string before parsing. Postgres returns ISO 8601 that already ends in
`Z`, and appending another produced `ZZ` and an Invalid Date on every card. `imageUrl()`
had the same shape of bug: it assumed anything not starting with `/` was a bare filename
in `/uploads`, so a full blob URL became `/uploads/https://...`. Both now check what they
are actually looking at.

**Two kinds of image path in one column.** The sample listings needed real crop
photos, but the `image` column was written for uploads, and the frontend just glued
`/uploads/` onto whatever was in it. Committing the sample photos to `public/uploads/`
would have meant un-ignoring a folder that is meant to be ignored. Instead the column
now holds either a bare filename (an upload) or a path starting with `/` (a file that
ships with the project), and one `imageUrl()` helper in `app.js` decides which is
which. Both the board and the detail page call it, so the two cases render the same.

**Sending a file and text fields together.** The signup and login forms send JSON, but
the listing form has to send an image too. JSON cannot carry a file, so the listing
form uses `FormData` and the `api()` helper in `app.js` checks for that and skips the
JSON content-type header, because the browser has to set the multipart boundary itself.

**Ownership checks are separate from login checks.** An early version only checked that
the user was a farmer before allowing an edit, which meant any farmer could edit any
other farmer's listing. The fix was to load the row first and compare `farmer_id`
against the session user before touching it.

**Deleting a listing left the photo behind.** The uploads folder kept growing with
orphan images. The delete route now removes the file from disk after the row is gone.

**Filters returning nothing looked like a broken page.** With no results the grid was
just blank space. Adding an explicit empty state with a *Clear filters* button made the
difference between "this is broken" and "nothing matched".

## Future Improvements

Deliberately left out of the MVP, in roughly the order they would add the most value:

1. **Bulk enquiry.** Let a buyer send a quantity request instead of only calling.
2. **Verified farmer badge.** A co-op or extension officer confirms the farm exists.
3. **Price history.** Chart what a bag of tomato has sold for over past weeks.
4. **SMS listing.** Let farmers without smartphones post by text message.
5. **Logistics matching.** Connect a listing to trucks already going that way.
6. **Ratings after a completed sale.**
7. **Password reset and email verification.**
8. **Connection pooling through PgBouncer**, once enough concurrent functions are
   running that Postgres' connection ceiling starts to bite.

## Conclusion

The application does the one thing the brief asks for: it makes farm produce visible
to buyers who could not previously see it, and it puts the farmer's own price and phone
number on that listing rather than a middleman's.

The scope was fixed on day one in `SCOPE.md` and did not move. Payments, bidding and
chat were all considered and all deliberately left out, because a marketplace where the
listings work is more useful than a half-finished one where they do not.

---

MIT licensed.
