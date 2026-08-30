// The interaction layer, shared by every page.
//
// app.js holds the plumbing: fetching, formatting, escaping, the session. This
// file holds the things the page does back at you: toasts, the confirm dialog,
// the progress bar, the lightbox, reveals, keyboard shortcuts. It is loaded
// after app.js and uses icons and escapeHtml from it.
//
// Every function here returns immediately when the element it works on is not
// on the page, so the whole file can run everywhere without a per-page check.

// ------------------------------------------------------------ progress bar

// A thin bar across the top of the window while a request is in flight. The
// alternative on a slow connection is a page that looks frozen, and a farmer
// on a market-day network is exactly who is looking at it.
let inFlight = 0;

function progressEl() {
  let bar = document.getElementById('progress');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'progress';
    bar.className = 'progress';
    document.body.appendChild(bar);
  }
  return bar;
}

function progressStart() {
  inFlight += 1;
  progressEl().classList.add('is-busy');
}

function progressDone() {
  inFlight = Math.max(0, inFlight - 1);
  if (inFlight > 0) return;
  const bar = progressEl();
  bar.classList.remove('is-busy');
  bar.classList.add('is-done');
  setTimeout(() => bar.classList.remove('is-done'), 320);
}

// ----------------------------------------------------------------- toasts

// Short confirmations that need nothing back from the user. They sit in the
// corner and leave on their own, unlike showFlash, which stays at the top of a
// form because it is reporting something that has to be fixed before going on.
function toast(message, kind = 'ok') {
  let tray = document.getElementById('toasts');
  if (!tray) {
    tray = document.createElement('div');
    tray.id = 'toasts';
    tray.className = 'toasts';
    // Polite, so a screen reader finishes its sentence before reading this.
    tray.setAttribute('role', 'status');
    tray.setAttribute('aria-live', 'polite');
    document.body.appendChild(tray);
  }

  const el = document.createElement('div');
  el.className = `toast toast--${kind}`;
  el.innerHTML = `${kind === 'error' ? icons.alert : icons.check}<span>${escapeHtml(message)}</span>`;
  tray.appendChild(el);

  // Two frames, so the browser paints the start state before the class that
  // animates away from it lands. One frame is not reliably enough.
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-in')));

  const remove = () => {
    el.classList.remove('is-in');
    el.addEventListener('transitionend', () => el.remove(), { once: true });
    setTimeout(() => el.remove(), 400); // in case the transition never fires
  };

  const timer = setTimeout(remove, kind === 'error' ? 6000 : 3800);
  el.addEventListener('click', () => { clearTimeout(timer); remove(); });
}

// -------------------------------------------------------- confirm dialog

// window.confirm blocks the page, cannot be styled, and on a phone it arrives
// looking like a browser warning rather than part of the site. This asks the
// same question in the site's own voice, and it can be dismissed with Escape
// or by clicking away, which the native one cannot.
function confirmDialog({ title, body, confirm = 'Confirm', cancel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const previouslyFocused = document.activeElement;

    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `
      <div class="modal__box" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        <h2 class="modal__title" id="modalTitle">${escapeHtml(title)}</h2>
        <p class="modal__body">${escapeHtml(body)}</p>
        <div class="modal__actions">
          <button class="btn btn--ghost" data-act="cancel">${escapeHtml(cancel)}</button>
          <button class="btn ${danger ? 'btn--danger' : 'btn--lime'}" data-act="ok">${escapeHtml(confirm)}</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    document.body.classList.add('is-locked');
    requestAnimationFrame(() => wrap.classList.add('is-in'));

    const box = wrap.querySelector('.modal__box');
    const okButton = wrap.querySelector('[data-act="ok"]');
    okButton.focus();

    const close = (answer) => {
      document.removeEventListener('keydown', onKey);
      wrap.classList.remove('is-in');
      document.body.classList.remove('is-locked');
      setTimeout(() => wrap.remove(), 200);
      // Focus returns to whatever opened the dialog, so a keyboard user is not
      // dumped back at the top of the document after answering.
      previouslyFocused?.focus?.();
      resolve(answer);
    };

    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(false); return; }
      // Tab is kept inside the dialog. A modal you can tab out of has stopped
      // being one, and the page behind it is not reachable by mouse.
      if (e.key === 'Tab') {
        const items = [...box.querySelectorAll('button')];
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }

    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) return close(false); // clicking the backdrop
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act) close(act === 'ok');
    });
  });
}

// --------------------------------------------------------- field messages

// An error attached to the field that caused it, not only at the top of the
// form. On a long form the flash message is off screen by the time the user
// reaches the field it is talking about.
function setFieldError(id, message) {
  const input = document.getElementById(id);
  if (!input) return;
  const field = input.closest('.field') || input.parentElement;
  field.classList.add('field--bad');
  input.setAttribute('aria-invalid', 'true');

  let note = field.querySelector('.field__error');
  if (!note) {
    note = document.createElement('p');
    note.className = 'field__error';
    note.id = `${id}Error`;
    field.appendChild(note);
  }
  note.textContent = message;
  input.setAttribute('aria-describedby', note.id);
}

function clearFieldError(id) {
  const input = document.getElementById(id);
  if (!input) return;
  const field = input.closest('.field') || input.parentElement;
  field.classList.remove('field--bad');
  input.removeAttribute('aria-invalid');
  field.querySelector('.field__error')?.remove();
}

// ------------------------------------------------------------- clipboard

// Copies text and reports whether it actually worked, so the caller can say
// so honestly. The fallback covers pages not on HTTPS, where the clipboard API
// is unavailable and would otherwise reject with nothing useful.
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;top:-1000px';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

// -------------------------------------------------------------- lightbox

// One photo, full size. A buyer deciding whether to make the trip is looking
// hard at the picture, and the card-sized version is not enough to tell a
// bruised tuber from a clean one.
function openLightbox(src, alt) {
  const wrap = document.createElement('div');
  wrap.className = 'lightbox';
  wrap.innerHTML = `
    <button class="lightbox__close" type="button" aria-label="Close the photo">${icons.close}</button>
    <img src="${escapeHtml(src)}" alt="${escapeHtml(alt || '')}">
  `;
  document.body.appendChild(wrap);
  document.body.classList.add('is-locked');
  requestAnimationFrame(() => wrap.classList.add('is-in'));
  wrap.querySelector('.lightbox__close').focus();

  const close = () => {
    document.removeEventListener('keydown', onKey);
    wrap.classList.remove('is-in');
    document.body.classList.remove('is-locked');
    setTimeout(() => wrap.remove(), 200);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };

  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', close);
}

// --------------------------------------------------------- scroll effects

// The header takes a border and a shadow once the page has moved, so it reads
// as sitting on top of the content rather than as part of it.
function wireHeaderState() {
  const bar = document.querySelector('.topbar');
  if (!bar) return;
  const update = () => bar.classList.toggle('is-stuck', window.scrollY > 8);
  update();
  window.addEventListener('scroll', update, { passive: true });
}

// Sections rise as they arrive. Decorative only: the revealed state is what
// the CSS renders by default, so if this never runs the page still reads.
function wireReveal() {
  const targets = document.querySelectorAll('[data-reveal]');
  if (!targets.length) return;

  if (!('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    targets.forEach(el => el.classList.add('is-revealed'));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-revealed');
      observer.unobserve(entry.target); // reveal once, not on every scroll past
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });

  targets.forEach(el => observer.observe(el));
}

// A way back to the filters from the bottom of a long board.
function wireBackToTop() {
  const button = document.getElementById('toTop');
  if (!button) return;

  // The arrow is drawn here rather than sitting in the HTML, so the button is
  // an empty circle if this never runs, and an empty circle that does nothing
  // is better than an arrow that does nothing.
  button.innerHTML = icons.arrowUp;

  const update = () => button.classList.toggle('is-shown', window.scrollY > 900);
  update();
  window.addEventListener('scroll', update, { passive: true });
  button.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.getElementById('search')?.focus({ preventScroll: true });
  });
}

// ------------------------------------------------------- password reveal

// Typing a password blind is where most failed logins on a phone keyboard come
// from. The button reports its state through aria-pressed, so the icon is not
// the only thing carrying the meaning.
function wirePasswordToggles() {
  document.querySelectorAll('input[type="password"]').forEach(input => {
    if (input.dataset.wired) return;
    input.dataset.wired = 'yes';

    const holder = document.createElement('div');
    holder.className = 'password';
    input.parentNode.insertBefore(holder, input);
    holder.appendChild(input);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'password__toggle';
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', 'Show password');
    button.innerHTML = icons.eye;
    holder.appendChild(button);

    button.addEventListener('click', () => {
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      button.setAttribute('aria-pressed', String(!showing));
      button.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      button.innerHTML = showing ? icons.eye : icons.eyeOff;
      input.focus();
    });
  });
}

// ------------------------------------------------------------- shortcuts

// "/" jumps to the search box, the way it does on sites people already use.
// Ignored while a field has focus, so it never eats a slash meant for a
// description.
function wireShortcuts() {
  const search = document.getElementById('search');
  if (!search) return;

  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      search.focus();
      search.select();
    }
    if (e.key === 'Escape' && document.activeElement === search && search.value) {
      search.value = '';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
}

// ------------------------------------------------------- handover message

// Posting a listing, signing up and logging in all end by navigating
// somewhere else, so the confirmation has to survive one page load. Whichever
// page arrives next shows it and clears it.
//
// sessionStorage is the right size of memory for this: it is scoped to the
// tab, it is gone when the tab closes, and nothing else needs to read it.
function handover(message) {
  try { sessionStorage.setItem('embu.posted', message); } catch { /* private mode */ }
}

function showHandover() {
  let message = null;
  try {
    message = sessionStorage.getItem('embu.posted');
    if (message) sessionStorage.removeItem('embu.posted');
  } catch {
    // Private mode can make sessionStorage throw on access. Losing a
    // confirmation is not worth breaking the page over.
    return;
  }
  if (message) toast(message);
}

function wireChrome() {
  wireHeaderState();
  wireReveal();
  wireBackToTop();
  wirePasswordToggles();
  wireShortcuts();
  showHandover();
}

// The scripts are at the end of the body, so the DOM may already be parsed by
// the time this runs and the event would never fire.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', wireChrome);
} else {
  wireChrome();
}
