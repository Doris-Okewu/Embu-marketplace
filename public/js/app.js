// Shared helpers used by every page. Loaded before the page-specific script.

// ---------------------------------------------------------------- fetching

// Wraps fetch so every call returns parsed JSON or throws a readable Error.
async function api(url, options = {}) {
  const opts = { credentials: 'same-origin', ...options };

  // Only set the JSON header when we are not sending a FormData (file upload).
  if (opts.body && !(opts.body instanceof FormData)) {
    opts.headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (typeof opts.body !== 'string') opts.body = JSON.stringify(opts.body);
  }

  // The progress bar lives in ui.js, which every page loads after this one.
  // Guarded anyway so that api() keeps working if it is ever used on its own.
  const busy = typeof progressStart === 'function';
  if (busy) progressStart();

  try {
    const res = await fetch(url, opts);
    let data = {};
    try { data = await res.json(); } catch { /* empty body */ }

    if (!res.ok) throw new Error(data.error || 'The server did not respond properly.');
    return data;
  } catch (err) {
    // fetch only rejects when the request never completed, which on a phone
    // almost always means the connection dropped rather than a server fault.
    if (err instanceof TypeError) {
      throw new Error('Could not reach the server. Check your connection and try again.');
    }
    throw err;
  } finally {
    if (busy) progressDone();
  }
}

// --------------------------------------------------------------- formatting

const naira = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  maximumFractionDigits: 0,
});

function money(value) {
  return naira.format(value).replace('NGN', '₦').replace(/\s/g, '');
}

// Long figures on the dashboard tiles read better shortened: ₦2.4m rather
// than ₦2,415,000, which would wrap the tile onto two lines.
function moneyShort(value) {
  const n = Number(value) || 0;
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}m`;
  if (n >= 100_000) return `₦${Math.round(n / 1000)}k`;
  return money(n);
}

// Turns 1 -> "bag", 3 -> "bags"
function plural(count, unit) {
  const n = Number(count);
  return `${n % 1 === 0 ? n : n.toFixed(1)} ${unit}${n === 1 ? '' : 's'}`;
}

// "Posted 3 days ago" reads as fresher information than a bare date, and
// freshness is exactly what a buyer is judging on a produce listing.
function timeAgo(stamp) {
  // Postgres TIMESTAMPTZ arrives as ISO 8601 with a zone, which Date parses
  // directly. The old SQLite format was "YYYY-MM-DD HH:MM:SS" with no zone,
  // which had to have a T and a Z bolted on; doing that to an ISO string
  // produces a trailing ZZ and an Invalid Date, so it is handled first.
  const raw = String(stamp);
  const isIso = raw.includes('T') || raw.endsWith('Z');
  const then = new Date(isIso ? raw : raw.replace(' ', 'T') + 'Z');
  if (Number.isNaN(then.getTime())) return String(stamp).split(' ')[0];

  const days = Math.floor((Date.now() - then.getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 14) return 'last week';
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return then.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

// A listing's image is either a file the farmer uploaded (a bare filename that
// lives in /uploads) or one of the sample photos that ship with the project (an
// absolute path under /images). Everything that renders a photo goes through here.
function imageUrl(image) {
  const name = String(image);
  // Three cases now. A farmer's upload is a full https URL from blob storage,
  // a sample photo that ships with the app starts with /, and a bare filename
  // is a leftover from the days when uploads were written to public/uploads.
  if (name.startsWith('http://') || name.startsWith('https://')) return name;
  return name.startsWith('/') ? name : `/uploads/${name}`;
}

// Never drop user text straight into innerHTML without this.
function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

// ------------------------------------------------------------------- icons

// Inline SVG rather than an icon font or emoji: it inherits currentColor, adds
// no request, and stays crisp. Every icon here is decorative, since the label
// beside it carries the meaning, so they are all aria-hidden.
const icons = {
  search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  phone: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.4 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/></svg>',
  whatsapp: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.7 15L2 22l5.2-1.3A10 10 0 1 0 12 2Zm5.5 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .1-1.6-.1-.4-.1-.9-.3-1.5-.5-2.6-1.2-4.3-3.9-4.5-4.1-.1-.2-1-1.4-1-2.6 0-1.2.6-1.8.9-2 .2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.1.1.3 0 .5l-.3.4-.3.4c-.1.1-.3.3-.1.6.1.3.6 1.1 1.4 1.8 1 .9 1.8 1.1 2 1.2.3.1.4.1.6-.1l.8-1c.2-.2.4-.2.6-.1l1.9.9c.2.1.4.2.4.3.1.1.1.6-.1 1.2Z"/></svg>',
  shield: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>',
  check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 12 5.5 5.5L20 7"/></svg>',
  alert: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v5"/><path d="M12 17.5h.01"/></svg>',
  leaf: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 4 13c0-6 6-10 16-10 0 10-4 15-9 16Z"/><path d="M4 21c2-6 5-9 9-11"/></svg>',
  menu: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  copy: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  eye: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.7 6.2A9.8 9.8 0 0 1 12 6c6.4 0 10 7 10 7a17 17 0 0 1-3 3.8M6.5 6.9A17 17 0 0 0 2 13s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1"/><path d="m3 3 18 18"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  expand: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-8 8M3 21l8-8"/></svg>',
  tag: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11V4a1 1 0 0 1 1-1h7l9 9-8 8-9-9Z"/><circle cx="7.5" cy="7.5" r="1.3" fill="currentColor" stroke="none"/></svg>',
  arrowUp: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5M5 12l7-7 7 7"/></svg>',
};

// ------------------------------------------------------------------ session

let currentUser = null;

async function loadSession() {
  try {
    const { user } = await api('/api/auth/me');
    currentUser = user;
  } catch {
    currentUser = null;
  }
  renderNav();
  return currentUser;
}

function renderNav() {
  const nav = document.getElementById('nav');
  if (!nav) return;

  if (!currentUser) {
    nav.innerHTML = `
      <a href="/index.html">Browse produce</a>
      <a href="/index.html#how">How it works</a>
      <a href="/login.html">Log in</a>
      <a class="btn btn--lime btn--small" href="/signup.html">Sell your produce</a>
    `;
  } else {
    const farmerLinks = currentUser.role === 'farmer'
      ? `<a href="/dashboard.html">My listings</a>
         <a class="btn btn--lime btn--small" href="/post.html">Post produce</a>`
      : '';

    nav.innerHTML = `
      <a href="/index.html">Browse produce</a>
      ${farmerLinks}
      <span class="nav__who">${escapeHtml(currentUser.name.split(' ')[0])}</span>
      <a href="#" id="logout">Log out</a>
    `;

    document.getElementById('logout').addEventListener('click', async (e) => {
      e.preventDefault();
      await api('/api/auth/logout', { method: 'POST' });
      window.location.href = '/index.html';
    });
  }

  wireNavToggle();
}

// The hamburger only exists below 760px, but the listeners are harmless above
// it, because the panel simply is not rendered as an overlay there.
function wireNavToggle() {
  const toggle = document.getElementById('navToggle');
  const nav = document.getElementById('nav');
  if (!toggle || !nav || toggle.dataset.wired) return;

  toggle.dataset.wired = 'yes';
  toggle.innerHTML = icons.menu;

  const setOpen = (open) => {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.innerHTML = open ? icons.close : icons.menu;
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };

  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));

  // Escape closes it and returns focus to the button, so a keyboard user is
  // never left stranded inside a panel they cannot dismiss.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) {
      setOpen(false);
      toggle.focus();
    }
  });

  // Following a link inside the panel should close it.
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) setOpen(false);
  });
}

// ------------------------------------------------------------------- flash

function showFlash(id, message, kind = 'error') {
  const box = document.getElementById(id);
  if (!box) return;
  box.innerHTML = `${kind === 'ok' ? icons.check : icons.alert}<span>${escapeHtml(message)}</span>`;
  box.className = `flash flash--${kind}`;
  // Errors are announced; confirmations are polite so they do not interrupt.
  box.setAttribute('role', kind === 'ok' ? 'status' : 'alert');
  box.hidden = false;
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function hideFlash(id) {
  const box = document.getElementById(id);
  if (box) box.hidden = true;
}

// -------------------------------------------------------------- skeletons

// Placeholder cards that hold the grid's shape while listings load, so the
// page does not shift when the real content lands.
function skeletonCards(n = 8) {
  const one = `
    <div class="skeleton" aria-hidden="true">
      <div class="sk sk--photo"></div>
      <div class="sk sk--line is-mid"></div>
      <div class="sk sk--line is-short"></div>
    </div>`;
  return one.repeat(n);
}
