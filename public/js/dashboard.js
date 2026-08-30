// Farmer dashboard: the farmer's own listings, with edit and delete.

const rows = document.getElementById('rows');
const loading = document.getElementById('loading');
const empty = document.getElementById('empty');
const stats = document.getElementById('stats');

function renderStats(listings) {
  const available = listings.filter(l => l.status === 'available');
  const sold = listings.length - available.length;
  const value = available.reduce((sum, l) => sum + l.price * l.quantity, 0);

  stats.innerHTML = `
    <div class="stat">
      <div class="stat__n">${available.length}</div>
      <div class="stat__label">On the board</div>
    </div>
    <div class="stat stat--muted">
      <div class="stat__n">${sold}</div>
      <div class="stat__label">Marked sold</div>
    </div>
    <div class="stat">
      <div class="stat__n">${moneyShort(value)}</div>
      <div class="stat__label">Value listed</div>
    </div>
  `;
  stats.hidden = false;
}

function rowHtml(l) {
  const sold = l.status === 'sold';

  const thumb = l.image
    ? `<img class="row__thumb" src="${escapeHtml(imageUrl(l.image))}" alt="" loading="lazy" width="62" height="62">`
    : `<div class="row__thumb card__photo--none" style="aspect-ratio:auto;font-size:1.3rem" aria-hidden="true">${escapeHtml(l.crop.charAt(0))}</div>`;

  return `
    <div class="row${sold ? ' row--sold' : ''}" data-id="${l.id}">
      ${thumb}
      <div class="row__main">
        <div class="row__crop">
          ${escapeHtml(l.crop)}
          ${sold ? '<span class="stamp">Sold</span>' : ''}
        </div>
        <div class="row__meta">
          ${plural(l.quantity, l.unit)} · ${escapeHtml(l.location)} · posted ${escapeHtml(timeAgo(l.created_at))}
        </div>
      </div>
      <div class="row__price">
        ${money(l.price)}
        <span class="price__unit">per ${escapeHtml(l.unit)}</span>
      </div>
      <div class="row__actions">
        <a class="btn btn--ghost btn--small" href="/listing.html?id=${l.id}">View</a>
        <a class="btn btn--ghost btn--small" href="/post.html?id=${l.id}">Edit</a>
        <button class="btn btn--danger btn--small" data-delete="${l.id}"
                aria-label="Delete the ${escapeHtml(l.crop)} listing">Delete</button>
      </div>
    </div>
  `;
}

function render(listings) {
  loading.hidden = true;

  if (listings.length === 0) {
    rows.hidden = true;
    empty.hidden = false;
    stats.hidden = true;
    return;
  }

  empty.hidden = true;
  renderStats(listings);
  rows.innerHTML = listings.map(rowHtml).join('');
  rows.hidden = false;
}

// One listener on the container handles every Delete button, including
// buttons added after this code ran.
rows.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-delete]');
  if (!button) return;

  const id = button.dataset.delete;
  const row = button.closest('.row');
  const crop = row?.querySelector('.row__crop')?.textContent.trim() || 'this listing';

  // Naming the crop in the question matters: the rows look alike, and the
  // browser's own confirm box could not say which one was about to go.
  const sure = await confirmDialog({
    title: 'Delete this listing?',
    body: `${crop} will be taken off the board for good. This cannot be undone.`,
    confirm: 'Delete it',
    cancel: 'Keep it',
    danger: true,
  });
  if (!sure) return;

  button.disabled = true;
  button.textContent = 'Deleting…';
  row?.classList.add('is-going');

  try {
    await api(`/api/listings/${id}`, { method: 'DELETE' });
    await load();
    toast(`${crop} deleted.`);
  } catch (err) {
    row?.classList.remove('is-going');
    toast(err.message, 'error');
    button.disabled = false;
    button.textContent = 'Delete';
  }
});

async function load() {
  const { listings } = await api('/api/listings/mine');
  render(listings);
}

(async function start() {
  const user = await loadSession();

  if (!user) { window.location.href = '/login.html'; return; }
  if (user.role !== 'farmer') { window.location.href = '/index.html'; return; }

  document.getElementById('greeting').textContent = `${user.name.split(' ')[0]}'s listings`;

  try {
    await load();
  } catch (err) {
    loading.textContent = err.message;
  }
})();
