// Browse page: loads listings, renders the board, drives the filter bar.

const grid = document.getElementById('grid');
const empty = document.getElementById('empty');
const count = document.getElementById('count');
const searchInput = document.getElementById('search');
const cropSelect = document.getElementById('crop');
const locationSelect = document.getElementById('location');

// True until the first response lands. Only the first render animates the
// cards in, because re-running a filter should not replay the whole grid.
let firstRender = true;

function cardHtml(l, i) {
  const sold = l.status === 'sold';

  const photo = l.image
    ? `<img class="card__photo" src="${escapeHtml(imageUrl(l.image))}" alt="${escapeHtml(l.crop)} for sale in ${escapeHtml(l.location)}" loading="lazy" width="400" height="300">`
    : `<div class="card__photo--none" aria-hidden="true">${escapeHtml(l.crop.charAt(0))}</div>`;

  return `
    <a class="card${sold ? ' card--sold' : ''} rise" style="animation-delay:${Math.min(i, 11) * 45}ms"
       href="/listing.html?id=${l.id}">
      <div class="card__media">
        ${sold ? '<span class="stamp card__stamp">Sold</span>' : ''}
        ${photo}
        <div class="card__label">
          <span class="card__crop">${escapeHtml(l.crop)}</span>
          <span class="card__where">${escapeHtml(l.location)}</span>
        </div>
      </div>
      <div class="card__body">
        <span class="price">
          ${money(l.price)}
          <span class="price__unit">per ${escapeHtml(l.unit)}</span>
        </span>
        <span class="card__stock">
          <span class="card__seller">
            <span class="avatar" aria-hidden="true">${escapeHtml(l.farmer_name.charAt(0))}</span>
            <span class="truncate">${escapeHtml(l.farmer_name)}</span>
          </span>
          <span aria-hidden="true">·</span>
          <b>${plural(l.quantity, l.unit)}</b>
        </span>
      </div>
    </a>
  `;
}

// The three controls each hold one filter, and read together they are the
// answer to "why am I only seeing four things?". Stating it in words above the
// grid means the user does not have to check three separate controls to find
// out, and each chip removes its own filter without hunting for the right one.
function renderChips() {
  const chips = document.getElementById('chips');
  if (!chips) return;

  const active = [
    { key: 'search', label: 'Matching', value: searchInput.value.trim() },
    { key: 'crop', label: 'Crop', value: cropSelect.value },
    { key: 'location', label: 'Location', value: locationSelect.value },
  ].filter(f => f.value);

  if (active.length === 0) {
    chips.hidden = true;
    chips.innerHTML = '';
    return;
  }

  chips.innerHTML = active.map(f => `
    <span class="chip">
      ${icons.tag}
      ${escapeHtml(f.label)}
      <span class="chip__value">${escapeHtml(f.value)}</span>
      <button class="chip__x" type="button" data-drop="${f.key}"
              aria-label="Remove the ${escapeHtml(f.label.toLowerCase())} filter">&times;</button>
    </span>
  `).join('') + (active.length > 1
    ? '<button class="chips__clear" type="button" data-drop="all">Clear all</button>'
    : '');

  chips.hidden = false;
}

function render(listings) {
  count.textContent = `${listings.length} listing${listings.length === 1 ? '' : 's'} on the board`;
  renderChips();

  if (listings.length === 0) {
    grid.innerHTML = '';
    grid.hidden = true;
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  grid.hidden = false;
  grid.innerHTML = listings.map((l, i) => cardHtml(l, firstRender ? i : 0)).join('');
  firstRender = false;
}

async function load() {
  const params = new URLSearchParams();
  if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
  if (cropSelect.value) params.set('crop', cropSelect.value);
  if (locationSelect.value) params.set('location', locationSelect.value);

  try {
    const { listings } = await api(`/api/listings?${params}`);
    render(listings);
    return listings;
  } catch (err) {
    grid.hidden = true;
    empty.hidden = false;
    empty.querySelector('h2').textContent = 'The board could not be loaded';
    empty.querySelector('p').textContent = err.message;
    return [];
  }
}

// The figures under the hero copy, so the page opens with real numbers rather
// than invented ones.
function renderFacts(listings) {
  const available = listings.filter(l => l.status !== 'sold');
  const crops = new Set(available.map(l => l.crop));
  document.getElementById('factListings').textContent = available.length;
  document.getElementById('factCrops').textContent = crops.size;
}

// The ticker along the bottom of the hero. The list is duplicated so the CSS
// animation can loop from -50% back to 0 without a visible jump.
function buildTicker(listings) {
  const track = document.getElementById('ticker');
  const live = listings.filter(l => l.status !== 'sold');
  if (live.length === 0) return;

  const items = live
    .map(l => `<span class="ticker__item">${escapeHtml(l.crop)} · ${escapeHtml(l.location)} <b>${money(l.price)}/${escapeHtml(l.unit)}</b></span>`)
    .join('');

  track.innerHTML = items + items;
}

async function loadFilters() {
  try {
    const { crops, locations } = await api('/api/listings/filters');
    cropSelect.insertAdjacentHTML('beforeend',
      crops.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join(''));
    locationSelect.insertAdjacentHTML('beforeend',
      locations.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join(''));
  } catch { /* filters are a nice-to-have, the page still works without them */ }
}

// Wait until the user stops typing before hitting the server.
let typingTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(load, 300);
});

cropSelect.addEventListener('change', load);
locationSelect.addEventListener('change', load);

function clearFilters() {
  searchInput.value = '';
  cropSelect.value = '';
  locationSelect.value = '';
}

document.getElementById('clear').addEventListener('click', () => {
  clearFilters();
  load();
  searchInput.focus();
});

// One listener for every chip, including the ones rendered after this ran.
document.getElementById('chips')?.addEventListener('click', (e) => {
  const key = e.target.closest('[data-drop]')?.dataset.drop;
  if (!key) return;

  if (key === 'all') clearFilters();
  else if (key === 'search') searchInput.value = '';
  else if (key === 'crop') cropSelect.value = '';
  else if (key === 'location') locationSelect.value = '';

  load();
});

(async function start() {
  // Placeholder cards hold the grid's height while the request is in flight.
  grid.innerHTML = skeletonCards(8);

  loadSession();
  loadFilters();

  const listings = await load();
  renderFacts(listings);
  buildTicker(listings);
})();
