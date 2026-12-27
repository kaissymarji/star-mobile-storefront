/* Product reviews shown on both storefront views. Server-published reviews only. */
(() => {
  const software = document.getElementById('software');
  if (!software) return;
  const apiOrigin = 'https://marji-cem-reader-delivery.tranquilpangolin9.chatgpt.site';
  const config = window.V200_COMMUNITY_CONFIG;
  const authClient = window.supabase?.createClient && config?.supabaseUrl && config?.supabasePublishableKey
    ? window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey,
        { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
    : null;

  const reviewsByProduct = new Map();
  let loadState = 'loading';
  let selectedProduct = null;
  let localRevision = 0;

  const dialog = document.createElement('dialog');
  dialog.className = 'software-reviews-dialog';
  dialog.setAttribute('aria-labelledby', 'softwareReviewsTitle');
  dialog.innerHTML = `<div class="reviews-body">
    <div class="reviews-head"><h2 id="softwareReviewsTitle"></h2><button class="reviews-close" type="button" aria-label="Close reviews">×</button></div>
    <p class="reviews-overview" id="softwareReviewsOverview"></p>
    <p class="reviews-note">Reviews from signed-in V200 users. A purchase is not verified for these reviews.</p>
    <div class="reviews-list" id="softwareReviewsList"></div>
    <form id="softwareReviewForm">
      <h3>Share your experience</h3>
      <label>Your star rating
        <select name="rating" required><option value="">Choose 1–5 stars</option><option value="5">★★★★★ · 5</option><option value="4">★★★★☆ · 4</option><option value="3">★★★☆☆ · 3</option><option value="2">★★☆☆☆ · 2</option><option value="1">★☆☆☆☆ · 1</option></select>
      </label>
      <label>Your name (optional)<input name="name" maxlength="60" autocomplete="name"></label>
      <label>Your review<textarea name="review" minlength="5" maxlength="1200" required placeholder="What worked well? What should other buyers know?"></textarea></label>
      <button type="submit">Publish review</button>
      <p class="reviews-note"><a href="community.html#account">Sign in to your confirmed V200 account</a> before posting. Your review appears automatically. Do not include VINs or payment details.</p>
      <p class="reviews-note" id="softwareReviewSubmitStatus" role="status"></p>
    </form>
  </div>`;
  document.body.appendChild(dialog);

  const titleNode = dialog.querySelector('#softwareReviewsTitle');
  const overviewNode = dialog.querySelector('#softwareReviewsOverview');
  const listNode = dialog.querySelector('#softwareReviewsList');
  const form = dialog.querySelector('#softwareReviewForm');
  const submitStatus = dialog.querySelector('#softwareReviewSubmitStatus');
  const submitButton = form.querySelector('button[type="submit"]');

  function productFor(card) {
    const title = card.querySelector('.app-name');
    const name = title ? title.textContent.trim() : 'Software';
    const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return { key: card.dataset.reviewProduct || card.id || 'release-' + slug, name: name };
  }

  function approvedReviews(key) {
    return reviewsByProduct.get(key) || [];
  }

  function normalizeReview(entry) {
    if (!entry || typeof entry.product !== 'string' ||
        !Number.isInteger(entry.rating) || entry.rating < 1 || entry.rating > 5 ||
        typeof entry.text !== 'string' || !entry.text.trim()) return null;
    return { id: String(entry.id || ''), product: entry.product, rating: entry.rating,
      name: String(entry.name || '').slice(0, 60), text: entry.text.slice(0, 1200),
      date: typeof entry.date === 'string' ? entry.date : '' };
  }

  function stars(score) {
    const count = Math.max(0, Math.min(5, Math.round(score)));
    return '★'.repeat(count) + '☆'.repeat(5 - count);
  }

  function summaryFor(key) {
    const entries = approvedReviews(key);
    if (!entries.length) return { stars: '☆☆☆☆☆', label: loadState === 'error' ? 'Reviews unavailable' : loadState === 'loading' ? 'Checking reviews…' : 'No reviews yet' };
    const average = entries.reduce((sum, entry) => sum + entry.rating, 0) / entries.length;
    return { stars: stars(average), label: average.toFixed(1) + '/5 · ' + entries.length + (entries.length === 1 ? ' review' : ' reviews') };
  }

  function updateCard(card) {
    const title = card.querySelector('.app-name');
    if (!title) return;
    const product = productFor(card);
    let row = card.querySelector('.software-review-strip');
    if (!row) {
      row = document.createElement('div');
      row.className = 'software-review-strip';
      const starNode = document.createElement('span');
      starNode.className = 'software-review-stars';
      starNode.setAttribute('aria-hidden', 'true');
      const labelNode = document.createElement('span');
      labelNode.className = 'software-review-label';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'software-review-open';
      button.textContent = 'Read reviews';
      button.setAttribute('aria-label', 'Read reviews for ' + product.name);
      button.addEventListener('click', () => openReviews(product));
      row.append(starNode, labelNode, button);
      title.insertAdjacentElement('afterend', row);
    }
    const summary = summaryFor(product.key);
    const starNode = row.querySelector('.software-review-stars');
    starNode.textContent = summary.stars;
    starNode.dataset.empty = String(approvedReviews(product.key).length === 0);
    row.querySelector('.software-review-label').textContent = summary.label;
  }

  function updateCards() {
    software.querySelectorAll('.appcard').forEach(updateCard);
  }

  function showReviews(product) {
    const entries = approvedReviews(product.key);
    titleNode.textContent = 'Reviews for ' + product.name;
    overviewNode.textContent = summaryFor(product.key).label;
    listNode.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement('p');
      empty.className = 'reviews-empty';
      empty.textContent = loadState === 'error' ? 'Reviews are temporarily unavailable. Please try again later.' : 'No reviews yet. You can be the first to publish one.';
      listNode.appendChild(empty);
      return;
    }
    entries.forEach(entry => {
      const article = document.createElement('article');
      article.className = 'review-entry';
      const name = document.createElement('strong');
      name.textContent = entry.name || 'Customer';
      article.appendChild(name);
      if (entry.date && !Number.isNaN(Date.parse(entry.date))) {
        const date = document.createElement('time');
        date.dateTime = entry.date;
        date.textContent = new Date(entry.date).toLocaleDateString();
        article.appendChild(date);
      }
      const rating = document.createElement('div');
      rating.className = 'review-entry-stars';
      rating.textContent = stars(entry.rating) + ' · ' + entry.rating + '/5';
      article.appendChild(rating);
      const body = document.createElement('p');
      body.textContent = entry.text;
      article.appendChild(body);
      listNode.appendChild(article);
    });
  }

  function openReviews(product) {
    selectedProduct = product;
    form.reset();
    submitStatus.textContent = '';
    showReviews(product);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  dialog.querySelector('.reviews-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!selectedProduct || !form.reportValidity()) return;
    submitButton.disabled = true;
    submitStatus.textContent = 'Publishing your review…';
    try {
      if (!authClient) throw Error('V200 sign-in is unavailable. Please try again later.');
      const { data: sessionData, error: sessionError } = await authClient.auth.getSession();
      if (sessionError) throw Error('Could not check V200 sign-in. Please sign in again.');
      const token = sessionData.session?.access_token;
      if (!token) throw Error('Sign in to your confirmed V200 account before publishing.');
      const data = new FormData(form);
      const reviewText = String(data.get('review') || '').trim();
      if (reviewText.length < 5) throw Error('Please write at least five characters about your experience.');
      const reply = await fetch(apiOrigin + '/suite/api/reviews', {
        method: 'POST', cache: 'no-store', credentials: 'omit',
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify({ product: selectedProduct.key, rating: Number(data.get('rating')),
          name: String(data.get('name') || '').trim(), text: reviewText })
      });
      const result = await reply.json().catch(() => ({}));
      const published = normalizeReview(result.review);
      if (!reply.ok || !published || published.product !== selectedProduct.key) {
        throw Error(result.error || 'Review could not be saved. Please try again.');
      }
      const previous = published.id
        ? approvedReviews(published.product).filter(entry => entry.id !== published.id)
        : approvedReviews(published.product);
      localRevision++;
      reviewsByProduct.set(published.product, [published, ...previous]);
      loadState = 'ready';
      updateCards();
      showReviews(selectedProduct);
      form.reset();
      submitStatus.textContent = 'Your review is published. The stars and review list are updated.';
    } catch (error) {
      submitStatus.textContent = error.message || 'Review could not be saved. Please try again.';
    } finally {
      submitButton.disabled = false;
    }
  });

  updateCards();
  const catalog = document.getElementById('catalog');
  if (catalog) new MutationObserver(updateCards).observe(catalog, { childList: true });

  async function loadReviews() {
    const revisionAtStart = localRevision;
    try {
      const reply = await fetch(apiOrigin + '/suite/api/reviews', { cache: 'no-store', credentials: 'omit' });
      if (!reply.ok) throw Error('Reviews unavailable');
      const data = await reply.json();
      if (!data || !Array.isArray(data.reviews)) throw Error('Invalid reviews data');
      if (revisionAtStart !== localRevision) return false;
      reviewsByProduct.clear();
      data.reviews.forEach(entry => {
        const review = normalizeReview(entry);
        if (!review) return;
        const list = reviewsByProduct.get(review.product) || [];
        list.push(review);
        reviewsByProduct.set(review.product, list);
      });
      loadState = 'ready';
      updateCards();
      if (dialog.open && selectedProduct) showReviews(selectedProduct);
      return true;
    } catch (_) {
      if (revisionAtStart !== localRevision) return false;
      loadState = 'error';
      updateCards();
      if (dialog.open && selectedProduct) showReviews(selectedProduct);
      return false;
    }
  }
  loadReviews();
})();
