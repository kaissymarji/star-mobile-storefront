(() => {
  'use strict';
  // The server's exact product flags and offer metadata are the final sale gate.
  const PREVIEW_CHECKOUT_LOCK = false;
  const origin = 'https://marji-cem-reader-delivery.tranquilpangolin9.chatgpt.site';
  const products = {
    p1: {scope:'reader_p1', includesShipping:false, label:'P1', price:'500.00'},
    p2: {scope:'reader_p2', includesShipping:true, label:'P2', price:'500.00'},
    p3: {scope:'reader_p3', includesShipping:false, label:'P3', price:'500.00'},
    bundle: {scope:'reader_bundle', includesShipping:true, label:'P1 + P2 + P3', price:'1500.00'},
    kvm: {scope:'reader_kvm', includesShipping:false, label:'KVM', price:'100.00'}
  };
  const $ = id => document.getElementById(id);
  const form = $('checkoutForm');
  const checkoutButton = $('checkoutButton');
  const shippingPanel = $('shippingPanel');
  const shippingInputs = [...shippingPanel.querySelectorAll('input')];
  const accountStatus = $('accountStatus');
  const checkoutStatus = $('checkoutStatus');
  const entitlementStatus = $('entitlementStatus');
  const config = window.V200_COMMUNITY_CONFIG || {};
  const configured = Boolean(window.supabase?.createClient && /^https:\/\/[a-z0-9.-]+\.supabase\.co\/?$/i.test(config.supabaseUrl || '') && /^(sb_publishable_|eyJ)/.test(config.supabasePublishableKey || ''));
  const client = configured ? window.supabase.createClient(config.supabaseUrl.replace(/\/$/,''), config.supabasePublishableKey,
    {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}) : null;
  let currentSession = null;
  let accountId = null;
  let accountOffers = null;
  let guestOffers = null;
  let grants = [];
  let admin = false;
  let orderKey = null;
  const selectedProduct = () => form.querySelector('input[name="product"]:checked')?.value || 'p1';
  const guestProduct = product => product !== 'kvm';
  const hasGrant = product => product === 'kvm' && (admin || grants.includes(products.kvm.scope));
  const validOffer = product => {
    const offer = (guestProduct(product) ? guestOffers : accountOffers)?.[product];
    return offer?.checkout_open === true &&
      offer?.scope === products[product].scope &&
      offer?.includes_esp_shipping === products[product].includesShipping &&
      offer?.price_usd === products[product].price;
  };
  const statusLine = (node, message) => { node.textContent = message; };

  function render() {
    const product = selectedProduct();
    const guest = guestProduct(product);
    const priceLabel = '$' + Number(products[product].price).toFixed(0);
    $('selectedPrice').textContent = priceLabel + ' USD';
    const signedIn = Boolean(currentSession?.access_token && currentSession?.user?.email_confirmed_at);
    $('account').hidden = guest;
    $('kvmRecovery').hidden = guest;
    $('guestRecoveryCopy').hidden = !guest;
    $('recoverTitle').textContent = guest ? 'Already paid? Activate in the installed reader' : 'Already paid? Check KVM access';
    $('returnOrderPanel').hidden = !guest || !$('returnOrderId').textContent;
    $('signInForm').hidden = Boolean(currentSession?.access_token);
    $('signedInPanel').hidden = !currentSession?.access_token;
    $('accountEmail').textContent = currentSession?.user?.email || '';
    shippingPanel.hidden = !products[product].includesShipping;
    shippingInputs.forEach(input => { input.disabled = !products[product].includesShipping; });
    for (const key of Object.keys(products)) {
      const node = $(key + 'OfferStatus');
      node.textContent = hasGrant(key) ? 'Already owned' :
        validOffer(key) ? guestProduct(key) ? 'PayPal checkout available · no account needed' :
          'Checkout available after V200 sign-in' : 'Checkout pending';
    }
    checkoutButton.disabled = PREVIEW_CHECKOUT_LOCK || !validOffer(product) ||
      (!guest && (!signedIn || hasGrant(product)));
    checkoutButton.textContent = hasGrant(product) ? products[product].label + ' reader already owned' :
      !validOffer(product) ? 'Pay ' + priceLabel + ' with PayPal · checkout pending' :
      'Pay ' + priceLabel + ' with PayPal';
    if (PREVIEW_CHECKOUT_LOCK) {
      statusLine(checkoutStatus, 'PayPal checkout is opening after payment and fulfillment verification.');
    } else if (hasGrant(product)) {
      statusLine(checkoutStatus, 'This V200 account already has lifetime ' + products[product].label + ' reader access. Do not pay again.');
    } else if (!guest && !currentSession?.access_token) {
      statusLine(checkoutStatus, 'Sign in to your V200 account first.');
    } else if (!guest && !signedIn) {
      statusLine(checkoutStatus, 'Confirm your account email before buying a reader.');
    } else if (!validOffer(product)) {
      statusLine(checkoutStatus, 'This reader checkout is temporarily unavailable.');
    } else if (guest) {
      statusLine(checkoutStatus, 'Pay once, then activate in the installed reader with your PayPal receipt. No V200 account is needed.');
    } else {
      statusLine(checkoutStatus, 'PayPal checkout is available for this one-time reader purchase.');
    }
    if (guest)
      statusLine(entitlementStatus, 'After PayPal approval, use the order ID and payer email in the installed reader.');
  }

  async function sessionToken() {
    if (!client) throw Error('V200 sign-in is not configured.');
    const {data,error} = await client.auth.getSession();
    if (error || !data?.session?.access_token) throw Error('Sign in to your V200 account first.');
    currentSession = data.session;
    return data.session.access_token;
  }

  async function callReader(path, options = {}) {
    const headers = {'Accept':'application/json'};
    if (options.auth) headers.Authorization = 'Bearer ' + await sessionToken();
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
    const response = await fetch(origin + path, {
      method:options.method || 'GET',
      headers,
      body:options.body === undefined ? undefined : JSON.stringify(options.body),
      cache:'no-store',
      credentials:'omit'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = Error(response.status === 400 ? 'Check the order information and try again.' :
        response.status === 401 ? 'Sign in to your confirmed V200 account.' :
        response.status === 409 ? 'This checkout changed. Please try again.' :
        'Reader service is temporarily unavailable.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function loadOffers() {
    const responses = await Promise.allSettled([
      callReader('/suite/api/reader-guest-status'),
      callReader('/suite/api/reader-status')
    ]);
    const guest = responses[0].status === 'fulfilled' ? responses[0].value : null;
    const account = responses[1].status === 'fulfilled' ? responses[1].value : null;
    guestOffers = guest?.auto_renews === false && guest?.offers ? guest.offers : null;
    accountOffers = account?.auto_renews === false && account?.offers ? account.offers : null;
    render();
  }

  async function checkAccess() {
    if (!currentSession?.access_token) {
      statusLine(entitlementStatus, 'Sign in to check reader access.');
      return;
    }
    statusLine(entitlementStatus, 'Checking lifetime reader access…');
    try {
      const data = await callReader('/suite/api/reader-entitlement', {auth:true});
      if (!Array.isArray(data.grants) || data.auto_renews !== false ||
          data.scope !== 'platform_lifetime' || data.period_end !== null ||
          data.active !== (data.grants.length > 0))
        throw Error('Reader access could not be verified.');
      grants = data.grants.filter(grant => Object.values(products).some(product => product.scope === grant));
      admin = data.admin === true;
      const owned = Object.keys(products).filter(hasGrant).map(key => products[key].label);
      statusLine(entitlementStatus, owned.length ?
        'Lifetime reader access: ' + owned.join(', ') + '. No renewal.' :
        'No KVM lifetime reader grant is linked to this V200 account.');
    } catch (error) {
      grants = [];
      admin = false;
      statusLine(entitlementStatus, error.message);
    }
    render();
  }

  function shippingDetails() {
    const fields = new FormData(form);
    const detail = {};
    for (const key of ['name','email','phone','street','street2','city','state','zip'])
      detail[key] = String(fields.get(key) || '').trim();
    detail.state = detail.state.toUpperCase();
    detail.terms = fields.get('terms') === 'on';
    return detail;
  }

  function trustedPayPalUrl(raw) {
    try {
      const url = new URL(raw);
      return url.protocol === 'https:' && (url.hostname === 'paypal.com' || url.hostname.endsWith('.paypal.com'));
    } catch (_) {
      return false;
    }
  }

  async function startCheckout(event) {
    event.preventDefault();
    if (PREVIEW_CHECKOUT_LOCK || checkoutButton.disabled) return;
    const product = selectedProduct();
    const guest = guestProduct(product);
    if (!validOffer(product) || hasGrant(product)) { render(); return; }
    if (products[product].includesShipping && !form.reportValidity()) return;
    if (!crypto.randomUUID) {
      statusLine(checkoutStatus, 'Secure checkout requires a current browser.');
      return;
    }
    const body = {product_key:product};
    if (products[product].includesShipping) body.shipping = shippingDetails();
    const inputStates = [...form.querySelectorAll('input')].map(input => [input, input.disabled]);
    inputStates.forEach(([input]) => { input.disabled = true; });
    $('signOutButton').disabled = true;
    checkoutButton.disabled = true;
    statusLine(checkoutStatus, 'Opening secure PayPal checkout…');
    const restoreInputs = () => {
      inputStates.forEach(([input, disabled]) => { input.disabled = disabled; });
      $('signOutButton').disabled = false;
    };
    try {
      orderKey ||= crypto.randomUUID();
      const data = await callReader(guest ? '/suite/api/reader-guest-checkout' : '/suite/api/reader-checkout',
        {method:'POST',auth:!guest,body,idempotencyKey:orderKey});
      if (data.already_owned === true) {
        orderKey = null;
        restoreInputs();
        await checkAccess();
        return;
      }
      if (guest && data.already_paid === true && /^[A-Z0-9-]{6,64}$/i.test(data.order_id || '')) {
        orderKey = null;
        $('returnOrderId').textContent = data.order_id;
        restoreInputs();
        render();
        statusLine(checkoutStatus, 'This purchase is paid. Enter the displayed PayPal order ID and payer email in the installed reader to activate.');
        return;
      }
      if (!trustedPayPalUrl(data.approval_url))
        throw Error('Checkout did not return a verified PayPal link.');
      location.assign(data.approval_url);
    } catch (error) {
      restoreInputs();
      if (error.status === 409) {
        statusLine(checkoutStatus, guest ?
          'This PayPal order needs review. Check your receipt before trying again; contact support if you already paid.' :
          'An earlier checkout needs review. Check KVM access or contact support before trying another payment.');
      } else {
        statusLine(checkoutStatus, error.message);
      }
      checkoutButton.disabled = PREVIEW_CHECKOUT_LOCK || error.status === 409 ||
        (!guest && !currentSession?.access_token) || !validOffer(product) || hasGrant(product);
    }
  }

  form.addEventListener('change', event => {
    if (event.target.name === 'product') {
      orderKey = null;
      render();
    } else if (shippingPanel.contains(event.target)) {
      orderKey = null;
    }
  });
  shippingPanel.addEventListener('input', () => { orderKey = null; });
  form.addEventListener('submit', startCheckout);
  $('checkAccessButton').addEventListener('click', checkAccess);
  $('copyOrderButton').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('returnOrderId').textContent);
      statusLine(entitlementStatus, 'Order ID copied. Enter it with your PayPal email inside the installed reader.');
    } catch (_) {
      statusLine(entitlementStatus, 'Select the displayed order ID and copy it for activation inside the installed reader.');
    }
  });

  $('signInForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (!client) { statusLine(accountStatus, 'V200 sign-in is unavailable.'); return; }
    const email = $('signInEmail').value.trim();
    const password = $('signInPassword').value;
    $('signInButton').disabled = true;
    statusLine(accountStatus, 'Signing in…');
    try {
      const {data,error} = await client.auth.signInWithPassword({email,password});
      $('signInPassword').value = '';
      if (error) throw error;
      currentSession = data.session;
      statusLine(accountStatus, currentSession?.user?.email_confirmed_at ?
        'V200 account signed in.' : 'Confirm your V200 account email before checkout.');
      render();
      await checkAccess();
    } catch (_) {
      $('signInPassword').value = '';
      statusLine(accountStatus, 'Sign-in failed. Check your V200 email and password.');
    } finally {
      $('signInButton').disabled = false;
    }
  });

  $('signOutButton').addEventListener('click', async () => {
    if (client) await client.auth.signOut();
    currentSession = null;
    grants = [];
    admin = false;
    orderKey = null;
    statusLine(accountStatus, 'Signed out.');
    statusLine(entitlementStatus, 'Sign in to check KVM reader access.');
    render();
  });

  const urlParams = new URL(location.href).searchParams;
  const requested = urlParams.get('product');
  const returnedOrder = urlParams.get('order_id');
  if (returnedOrder && /^[A-Z0-9-]{6,64}$/i.test(returnedOrder))
    $('returnOrderId').textContent = returnedOrder;
  if (Object.prototype.hasOwnProperty.call(products, requested))
    form.querySelector('input[name="product"][value="' + requested + '"]').checked = true;
  render();
  loadOffers();
  if (!client) {
    statusLine(accountStatus, 'V200 sign-in is unavailable in this preview.');
  } else {
    client.auth.getSession().then(({data}) => {
      currentSession = data?.session || null;
      accountId = currentSession?.user?.id || null;
      statusLine(accountStatus, currentSession?.user?.email_confirmed_at ?
        'V200 account signed in.' : currentSession ? 'Confirm your V200 account email before checkout.' :
        'Sign in to your V200 account to check access.');
      render();
      if (currentSession) checkAccess();
    }).catch(() => statusLine(accountStatus, 'Saved V200 session could not be loaded.'));
    client.auth.onAuthStateChange((_, session) => {
      const nextAccountId = session?.user?.id || null;
      const accountChanged = nextAccountId !== accountId;
      accountId = nextAccountId;
      currentSession = session;
      if (accountChanged || !session) { grants = []; admin = false; orderKey = null; }
      render();
      if (accountChanged && session) Promise.resolve().then(checkAccess);
    });
  }
})();
