# Scope

Frozen on day 1. Anything not on the "in" list goes to Future Improvements in the
README, not into the code. If a new idea arrives mid-build, write it at the bottom
of this file and keep going.

## Users

**Farmer.** Has harvested a crop and needs buyers to know it exists.
Today they rely on whoever walks past the farm or on one middleman who sets the price.

**Buyer.** A market trader, restaurant, food processor or household buying in bulk.
Today they have no way to see who has what, at what price, before travelling.

## In scope (the MVP)

- [x] Sign up as a farmer or a buyer
- [x] Log in and log out, sessions kept in a cookie
- [x] Farmer posts a listing: crop, quantity, unit, price per unit, location, description, optional photo
- [x] Farmer edits their own listing
- [x] Farmer marks a listing sold
- [x] Farmer deletes their own listing
- [x] Anyone browses all available listings without an account
- [x] Search by crop, market or state
- [x] Filter by crop and by location
- [x] Listing detail page with the farmer's phone number and a WhatsApp link
- [x] Farmer dashboard with counts and total value listed
- [x] Empty states, validation messages and a 404 page

## Out of scope

Each of these is a real feature. None of them are needed to prove the brief.

- Payments or escrow
- Bidding or price negotiation
- In-app chat
- Delivery tracking or maps
- Ratings and reviews
- Admin panel or moderation queue
- Email verification and password reset
- Notifications of any kind

## Ideas that arrived mid-build

_(add them here rather than building them)_

**Postgres instead of SQLite, and Vercel instead of a laptop.** Not a feature, so
nothing on the "in" list changed and nothing on the "out" list moved. It was forced
by the target: a serverless function has a read-only filesystem and a container that
can be thrown away between two requests, which a file-backed database and disk-backed
uploads cannot survive. The user-visible behaviour is identical. Recorded here because
it was the one architectural decision taken after day one.
