// Handles both posting a new listing and editing an existing one.
// If the URL has ?id=12 the form loads that listing and switches to edit mode.

const editId = new URLSearchParams(window.location.search).get('id');
const submit = document.getElementById('submit');

const fields = ['crop', 'quantity', 'unit', 'price', 'location', 'description'];
const get = id => document.getElementById(id);

// --- live helpers on the form ------------------------------------------------

// The multiplication a farmer would otherwise do in their head. Seeing the
// whole-lot figure is the cheapest way to catch a price typed with an extra 0.
function updateTotal() {
  const price = Number(get('price').value || 0);
  const qty = Number(get('quantity').value || 0);
  const total = price * qty;

  get('total').textContent = total > 0
    ? `${plural(qty, get('unit').value)} at ${money(price)}, so the whole lot works out to ${money(total)}.`
    : 'The whole lot works out to ₦0.';
}

function updateChars() {
  const n = get('description').value.trim().length;
  get('chars').textContent = n < 20
    ? `${n} characters, 20 minimum.`
    : `${n} characters.`;
}

get('price').addEventListener('input', updateTotal);
get('quantity').addEventListener('input', updateTotal);
get('unit').addEventListener('change', updateTotal);
get('description').addEventListener('input', updateChars);

// Show the chosen photo straight away, so the farmer does not have to submit
// the form to find out they picked the wrong picture.
get('image').addEventListener('change', () => {
  const preview = get('preview');
  const file = get('image').files[0];

  if (!file) { preview.hidden = true; return; }

  // Released once the browser has loaded it, so the object URL does not leak.
  const url = URL.createObjectURL(file);
  preview.src = url;
  preview.hidden = false;
  preview.onload = () => URL.revokeObjectURL(url);
});

// --- edit mode ---------------------------------------------------------------

async function loadForEdit() {
  const { listing } = await api(`/api/listings/${editId}`);

  get('eyebrow').textContent = 'Editing a listing';
  get('title').textContent = `Edit ${listing.crop}`;
  get('subtitle').textContent = 'Update the price or the quantity, or mark the lot as sold.';
  submit.textContent = 'Save changes';
  document.title = `Edit ${listing.crop} | Embu Marketplace`;

  fields.forEach(f => { get(f).value = listing[f]; });
  get('statusField').hidden = false;
  get('status').value = listing.status;

  // Show the photo already on the listing, so it is clear that leaving the
  // file field empty keeps it rather than clearing it.
  if (listing.image) {
    const preview = get('preview');
    preview.src = imageUrl(listing.image);
    preview.alt = `Current photo on the ${listing.crop} listing`;
    preview.hidden = false;
  }

  updateTotal();
  updateChars();
}

// --- submitting --------------------------------------------------------------

// The same rules the server enforces, checked here so the answer arrives
// under the field rather than at the top of a form the user has scrolled past.
// The server still decides; this only saves the round trip.
function fieldProblem(id) {
  const raw = get(id).value.trim();
  const label = document.querySelector(`label[for="${id}"]`)?.textContent.trim() || id;

  if (!raw) return `${label} is still empty.`;

  if (id === 'quantity' || id === 'price') {
    const n = Number(raw);
    if (!Number.isFinite(n)) return `${label} has to be a number.`;
    if (n < 1) return `${label} has to be at least 1.`;
    if (id === 'price' && n > 1_000_000_000) return 'That price looks too large. Check the figure.';
    if (id === 'quantity' && n > 1_000_000) return 'That quantity looks too large. Check the figure.';
  }

  if (id === 'description' && raw.length < 20) {
    return `Write at least 20 characters. You have ${raw.length}.`;
  }

  return null;
}

function markProblems() {
  let firstBad = null;
  for (const id of fields) {
    const problem = fieldProblem(id);
    if (problem) {
      setFieldError(id, problem);
      if (!firstBad) firstBad = id;
    } else {
      clearFieldError(id);
    }
  }
  return firstBad;
}

async function save() {
  hideFlash('flash');

  const bad = markProblems();
  if (bad) {
    get(bad).focus();
    get(bad).scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }

  // multipart/form-data, because there may be a file attached.
  const form = new FormData();
  fields.forEach(f => form.append(f, get(f).value.trim()));
  if (editId) form.append('status', get('status').value);

  const file = get('image').files[0];
  if (file) form.append('image', file);

  submit.disabled = true;
  submit.textContent = 'Saving…';

  try {
    const url = editId ? `/api/listings/${editId}` : '/api/listings';
    const { listing } = await api(url, { method: editId ? 'PUT' : 'POST', body: form });

    // The dashboard is about to replace this page, so the confirmation is
    // handed over rather than shown here where nobody would read it.
    handover(editId
      ? (listing.status === 'sold'
          ? `${listing.crop} is marked sold and off the board.`
          : `${listing.crop} updated.`)
      : `${listing.crop} is on the board.`);

    window.location.href = '/dashboard.html';
  } catch (err) {
    showFlash('flash', err.message);
    // The server can reject a field this form let through, an image type for
    // instance. Put its answer next to the field it is about.
    if (/description|characters/i.test(err.message)) setFieldError('description', err.message);
    else if (/price/i.test(err.message)) setFieldError('price', err.message);
    else if (/quantity/i.test(err.message)) setFieldError('quantity', err.message);
    else if (/unit/i.test(err.message)) setFieldError('unit', err.message);
    else if (/image|photo|JPG/i.test(err.message)) setFieldError('image', err.message);

    submit.disabled = false;
    submit.textContent = editId ? 'Save changes' : 'Post to the board';
  }
}

submit.addEventListener('click', save);

// Typing clears that field's error; leaving a filled field re-checks it, so a
// mistake is caught where the user is rather than only when they submit.
fields.forEach(id => {
  const el = get(id);
  el.addEventListener('input', () => clearFieldError(id));
  el.addEventListener('blur', () => {
    if (!el.value.trim()) return;
    const problem = fieldProblem(id);
    if (problem) setFieldError(id, problem);
  });
});

// --- start -------------------------------------------------------------------

(async function start() {
  const user = await loadSession();

  if (!user) { window.location.href = '/login.html'; return; }
  if (user.role !== 'farmer') {
    showFlash('flash', 'Only farmer accounts can post produce. Your account is registered as a buyer.');
    submit.disabled = true;
    return;
  }

  // Pre-fill the location with the farmer's own town.
  if (!editId) get('location').value = user.location;

  if (editId) {
    try {
      await loadForEdit();
    } catch (err) {
      showFlash('flash', err.message);
    }
  }
})();
