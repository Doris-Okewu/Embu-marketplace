// Listing detail: reads ?id= from the URL and renders one listing.

const detail = document.getElementById('detail');
const loading = document.getElementById('loading');

const id = new URLSearchParams(window.location.search).get('id');

function render(l) {
  document.title = `${l.crop} in ${l.location} | Embu Marketplace`;

  const sold = l.status === 'sold';
  const lot = l.price * l.quantity;

  const photo = l.image
    ? `<img class="detail__photo" src="${escapeHtml(imageUrl(l.image))}" alt="${escapeHtml(l.crop)} for sale in ${escapeHtml(l.location)}">`
    : `<div class="detail__photo card__photo--none" aria-hidden="true">${escapeHtml(l.crop.charAt(0))}</div>`;

  // Nigerian mobile numbers are stored as 0803…; WhatsApp wants 234803….
  const waNumber = l.farmer_phone.replace(/\D/g, '').replace(/^0/, '234');
  const waText = encodeURIComponent(
    `Hello ${l.farmer_name}, I saw your ${l.crop} listing on Embu Marketplace ` +
    `at ${money(l.price)} per ${l.unit}. Is it still available?`
  );

  // The crop name heads the page rather than sitting under the photograph.
  // It is the title of what is being read, and it lines the contact panel up
  // with the top of the image.
  detail.innerHTML = `
    <p class="eyebrow">${escapeHtml(l.location)} · posted ${escapeHtml(timeAgo(l.created_at))}</p>
    <h1 class="page__title" style="margin-bottom:1.75rem">${escapeHtml(l.crop)}</h1>

    <div class="detail">
      <div>
        <div class="detail__media">
          ${sold ? '<span class="stamp card__stamp" style="font-size:0.85rem">Sold</span>' : ''}
          ${photo}
          ${l.image ? `<button class="zoom" type="button" id="zoom">${icons.expand} View full size</button>` : ''}
        </div>

        <p class="page__sub" style="margin:1.5rem 0">${escapeHtml(l.description)}</p>

        <dl class="specs" style="margin-top:0">
          <div class="spec"><dt>Price per ${escapeHtml(l.unit)}</dt><dd class="num">${money(l.price)}</dd></div>
          <div class="spec"><dt>Quantity available</dt><dd class="num">${plural(l.quantity, l.unit)}</dd></div>
          <div class="spec"><dt>Whole lot</dt><dd class="num">${money(lot)}</dd></div>
          <div class="spec"><dt>Where it is</dt><dd>${escapeHtml(l.location)}</dd></div>
          <div class="spec"><dt>Posted</dt><dd>${escapeHtml(timeAgo(l.created_at))}</dd></div>
        </dl>
      </div>

      <aside>
        <div class="seller">
          <p class="eyebrow eyebrow--onDark" style="margin-bottom:1.25rem">Talk to the farmer</p>

          <div class="seller__head">
            <span class="avatar avatar--lg" aria-hidden="true">${escapeHtml(l.farmer_name.charAt(0))}</span>
            <div style="min-width:0">
              <p class="seller__name">${escapeHtml(l.farmer_name)}</p>
              <p class="seller__where">${escapeHtml(l.farmer_location)}</p>
            </div>
          </div>

          <p class="detail__price" style="color:var(--harvest);margin-bottom:1.25rem">
            ${money(l.price)} <small style="color:var(--on-dark-soft)">/ ${escapeHtml(l.unit)}</small>
          </p>

          ${sold
            ? `<p style="color:var(--on-dark-soft);font-size:0.9rem;margin:0 0 1.1rem">
                 This lot has been marked sold. The farmer may still have others.
               </p>`
            : ''}

          <a class="btn btn--lime btn--block" href="tel:${escapeHtml(l.farmer_phone)}">
            ${icons.phone} Call ${escapeHtml(l.farmer_phone)}
          </a>
          <a class="btn btn--ghostDark btn--block"
             href="https://wa.me/${waNumber}?text=${waText}" target="_blank" rel="noopener">
            ${icons.whatsapp} Message on WhatsApp
          </a>

          <!-- On a desktop, tel: often does nothing. Copying the number is
               what someone at a laptop actually needs to do with it. -->
          <button class="copy" type="button" id="copyPhone" data-phone="${escapeHtml(l.farmer_phone)}">
            ${icons.copy} Copy the number
          </button>
        </div>

        <div class="note">
          ${icons.alert}
          <span>Embu Marketplace does not handle money.</span>
        </div>
      </aside>
    </div>
  `;

  // On a phone the contact panel is a long way down the page, so the call
  // also gets pinned to the bottom of the viewport. Hidden above 980px, where
  // the sticky sidebar already keeps it in view.
  if (!sold) {
    document.body.insertAdjacentHTML('beforeend', `
      <div class="callbar">
        <div class="callbar__price">
          ${money(l.price)}
          <small>per ${escapeHtml(l.unit)}</small>
        </div>
        <a class="btn btn--lime" href="tel:${escapeHtml(l.farmer_phone)}">
          ${icons.phone} Call the farmer
        </a>
      </div>
    `);
    document.body.classList.add('has-callbar');
  }

  // The photo opens full size. A buyer weighing up a trip is looking hard at
  // it, and the page-sized version is not enough to judge the produce.
  const zoom = document.getElementById('zoom');
  if (zoom && l.image) {
    const open = () => openLightbox(imageUrl(l.image), `${l.crop} for sale in ${l.location}`);
    zoom.addEventListener('click', open);
    const img = detail.querySelector('.detail__photo');
    if (img) {
      img.style.cursor = 'zoom-in';
      img.addEventListener('click', open);
    }
  }

  // The button says what happened rather than leaving the user to check the
  // clipboard, and it says so honestly when the copy did not work.
  const copyButton = document.getElementById('copyPhone');
  copyButton?.addEventListener('click', async () => {
    const ok = await copyText(copyButton.dataset.phone);
    if (!ok) {
      toast('Could not reach the clipboard. Select the number and copy it.', 'error');
      return;
    }
    copyButton.classList.add('is-done');
    copyButton.innerHTML = `${icons.check} Number copied`;
    toast(`${l.farmer_phone} copied.`);
    setTimeout(() => {
      copyButton.classList.remove('is-done');
      copyButton.innerHTML = `${icons.copy} Copy the number`;
    }, 2600);
  });

  loading.hidden = true;
  detail.hidden = false;
}

(async function start() {
  loadSession();

  if (!id) {
    loading.textContent = 'No listing was requested.';
    return;
  }

  try {
    const { listing } = await api(`/api/listings/${id}`);
    render(listing);
  } catch (err) {
    loading.textContent = err.message;
  }
})();
