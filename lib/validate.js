// Input checks shared by the route files.
//
// Every one of these returns either null (the value is fine) or a sentence a
// farmer or buyer can act on. The routes never build error text themselves, so
// the same bad input always produces the same message wherever it arrives.

// The unit dropdown on post.html is a fixed list. The API is a separate door
// into the same table, so it has to enforce the list too rather than trusting
// that the only caller is our own form.
const UNITS = ['bag', 'basket', 'crate', 'tuber', 'kg', 'paint'];

const ROLES = ['farmer', 'buyer'];
const STATUSES = ['available', 'sold'];

// Nothing here is a security boundary on its own. They stop a field from
// growing without limit, which is what turns a text column into a way to fill
// the disk. The numbers are generous next to what a real listing needs.
const LIMITS = {
  name: 80,
  email: 160,
  phone: 20,
  password: 200,
  location: 120,
  crop: 60,
  description: 2000,
};

// Trims, and turns anything that is not a string (null, a number, an array
// smuggled in through a repeated form field) into ''. Every field is put
// through this before it is looked at, so the checks below only ever see a
// string.
function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function tooLong(label, value, max) {
  return value.length > max ? `${label} is too long. Keep it under ${max} characters.` : null;
}

// Deliberately loose. The job is to catch "no @ at all" and "two @", not to
// adjudicate what the RFC permits, because the strict patterns reject real
// addresses and the only real proof is an email nobody here is sending.
function checkEmail(email) {
  if (!email) return 'Enter your email address.';
  const long = tooLong('That email', email, LIMITS.email);
  if (long) return long;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return 'That does not look like an email address.';
  }
  return null;
}

// The phone number is the entire product: it is what the Call button dials and
// what the WhatsApp link is built from. A number that is wrong here is a
// listing nobody can act on, so it is worth being strict about.
//
// Accepts the three ways a Nigerian mobile number gets written:
//   08031234567       11 digits, leading 0
//   2348031234567     13 digits, country code
//   +2348031234567    the same with a plus
// Spaces, dashes and brackets are ignored while counting.
function checkPhone(phone) {
  if (!phone) return 'Enter your phone number.';
  const digits = phone.replace(/[\s()\-.]/g, '');
  if (!/^(\+?234|0)\d{10}$/.test(digits)) {
    return 'Enter a Nigerian mobile number, for example 08031234567.';
  }
  return null;
}

// Number(' ') is 0 and Number('abc') is NaN, and NaN fails every comparison
// silently, so `NaN > 0` being false is the only thing that would have stopped
// a NaN from reaching the table. Check for a finite number explicitly instead.
function checkNumber(label, raw, { min, max, integer = false }) {
  const value = Number(raw);
  if (clean(String(raw ?? '')) === '' || !Number.isFinite(value)) {
    return `${label} has to be a number.`;
  }
  if (value < min) return `${label} has to be at least ${min}.`;
  if (value > max) return `${label} looks too large. Check the figure.`;
  if (integer && !Number.isInteger(value)) return `${label} has to be a whole number.`;
  return null;
}

function checkOneOf(label, value, allowed) {
  return allowed.includes(value) ? null : `${label} has to be one of: ${allowed.join(', ')}.`;
}

// A listing id arriving from the URL. Anything that is not a positive whole
// number cannot match a row, so it is turned away before it reaches SQLite.
function listingId(raw) {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// LIKE treats % and _ as wildcards. Without this, searching for "%" returns
// the whole table and searching for "_" matches any single character, which
// is not what someone typing into a search box means. The routes pair this
// with ESCAPE '\' on the SQL side.
function likeTerm(raw) {
  return `%${clean(raw).replace(/[\\%_]/g, ch => '\\' + ch)}%`;
}

// --- whole-payload checks ----------------------------------------------------

// Returns { error } or { value }, where value holds the cleaned fields ready
// to be written. Doing the cleaning here means the route never trims twice or,
// worse, validates the untrimmed string and stores the trimmed one.
function signupPayload(body) {
  const name = clean(body.name);
  const email = clean(body.email).toLowerCase();
  const phone = clean(body.phone);
  const location = clean(body.location);
  const role = clean(body.role);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!name) return { error: 'Enter your name.' };
  const nameLong = tooLong('That name', name, LIMITS.name);
  if (nameLong) return { error: nameLong };

  const emailProblem = checkEmail(email);
  if (emailProblem) return { error: emailProblem };

  const phoneProblem = checkPhone(phone);
  if (phoneProblem) return { error: phoneProblem };

  if (!location) return { error: 'Enter where you are based.' };
  const locationLong = tooLong('That location', location, LIMITS.location);
  if (locationLong) return { error: locationLong };

  if (!password) return { error: 'Choose a password.' };
  if (password.length < 6) return { error: 'Use a password of at least 6 characters.' };
  if (password.length > LIMITS.password) {
    return { error: `Use a password under ${LIMITS.password} characters.` };
  }

  const roleProblem = checkOneOf('Role', role, ROLES);
  if (roleProblem) return { error: 'Choose either farmer or buyer.' };

  return { value: { name, email, phone, location, role, password } };
}

function listingPayload(body, { allowStatus = false } = {}) {
  const crop = clean(body.crop);
  const description = clean(body.description);
  const location = clean(body.location);
  const unit = clean(body.unit);

  if (!crop) return { error: 'Enter the crop.' };
  const cropLong = tooLong('That crop name', crop, LIMITS.crop);
  if (cropLong) return { error: cropLong };

  const unitProblem = checkOneOf('The unit', unit, UNITS);
  if (unitProblem) return { error: unitProblem };

  // A million bags is not a listing, it is a typo or a stress test.
  const qtyProblem = checkNumber('Quantity', body.quantity, { min: 1, max: 1_000_000 });
  if (qtyProblem) return { error: qtyProblem };

  // One naira to one billion per unit. The ceiling exists so a price typed
  // with six extra zeros is refused rather than shown on the board.
  const priceProblem = checkNumber('Price', body.price, { min: 1, max: 1_000_000_000 });
  if (priceProblem) return { error: priceProblem };

  if (!location) return { error: 'Enter where the produce is.' };
  const locationLong = tooLong('That location', location, LIMITS.location);
  if (locationLong) return { error: locationLong };

  if (description.length < 20) {
    return { error: 'Write at least 20 characters so buyers know what they are getting.' };
  }
  const descLong = tooLong('That description', description, LIMITS.description);
  if (descLong) return { error: descLong };

  const value = {
    crop,
    description,
    location,
    unit,
    quantity: Number(body.quantity),
    price: Math.round(Number(body.price)),
  };

  // Only the edit route accepts a status. On create it is ignored entirely,
  // so a listing can never be born sold.
  if (allowStatus) {
    const status = clean(body.status) || 'available';
    const statusProblem = checkOneOf('Status', status, STATUSES);
    if (statusProblem) return { error: statusProblem };
    value.status = status;
  }

  return { value };
}

module.exports = {
  UNITS, ROLES, STATUSES, LIMITS,
  clean, listingId, likeTerm,
  checkEmail, checkPhone, checkNumber, checkOneOf,
  signupPayload, listingPayload,
};
