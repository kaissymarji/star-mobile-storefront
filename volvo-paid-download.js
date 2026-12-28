(() => {
  const origin = 'https://marji-cem-reader-delivery.tranquilpangolin9.chatgpt.site';
  const config = window.V200_COMMUNITY_CONFIG;
  const status = document.getElementById('paidDownloadStatus');
  const actions = document.getElementById('paidDownloadActions');
  const sourceActions = document.getElementById('paidSourceActions');
  const buttons = document.querySelectorAll('[data-paid-file]');
  const refreshButton = document.getElementById('refreshPaidDownloads');
  if (!status || !actions || !buttons.length) return;
  let setupAllowed = false;
  let sourceAllowed = false;
  function canDownload(button) {
    return button.dataset.paidFile?.endsWith('_source') ? sourceAllowed : setupAllowed;
  }
  function hideDownloads() {
    setupAllowed = false;
    sourceAllowed = false;
    actions.hidden = true;
    if (sourceActions) sourceActions.hidden = true;
    buttons.forEach(button => {button.disabled = true;});
  }
  hideDownloads();
  if (!window.supabase?.createClient || !config?.supabaseUrl || !config?.supabasePublishableKey) {
    status.textContent = 'Account sign-in is unavailable. Please retry later.';
    return;
  }
  const client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey,
    {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  async function token() {
    const {data} = await client.auth.getSession();
    return data.session?.access_token || null;
  }
  async function refresh() {
    hideDownloads();
    status.textContent = 'Checking administrator access…';
    try {
      const access = await token();
      if (!access) {
        status.textContent = 'Sign in with the authorized V200 admin account to download.';
        return;
      }
      const reply = await fetch(origin + '/suite/api/admin-installer-access', {
        headers:{authorization:'Bearer ' + access},cache:'no-store'
      });
      const result = await reply.json().catch(() => ({}));
      if (!reply.ok) throw Error(result.error || 'Administrator access check is unavailable. Please retry.');
      setupAllowed = !!result.allowed;
      sourceAllowed = !!(result.source_allowed || result.allowed);
      if (!setupAllowed && !sourceAllowed) {
        status.textContent = 'Available to admin only. This V200 account does not have administrator access.';
        return;
      }
      actions.hidden = !setupAllowed;
      if (sourceActions) sourceActions.hidden = !sourceAllowed;
      buttons.forEach(button => {button.disabled = !canDownload(button);});
      status.textContent = setupAllowed
        ? 'Administrator access verified. Downloads are available.'
        : 'Available to admin only.';
    } catch (error) {
      status.textContent = error.message;
    }
  }
  for (const button of buttons) button.addEventListener('click', async () => {
    if (!canDownload(button)) return;
    button.disabled = true;
    status.textContent = 'Verifying administrator access and preparing your download…';
    try {
      const access = await token();
      if (!access) throw Error('Sign in to your confirmed V200 account.');
      const reply = await fetch(origin + '/suite/api/admin-installer-download', {
        method:'POST',cache:'no-store',
        headers:{authorization:'Bearer ' + access,'content-type':'application/json'},
        body:JSON.stringify({file:button.dataset.paidFile})
      });
      if (!reply.ok) {
        const error = await reply.json().catch(() => ({}));
        if (reply.status === 401 || reply.status === 403) hideDownloads();
        throw Error(error.error || 'Download is unavailable. Please check administrator access and retry.');
      }
      const disposition = reply.headers.get('content-disposition') || '';
      const filename = /^attachment; filename="([A-Za-z0-9_.-]+)"$/.exec(disposition)?.[1];
      if (!filename) throw Error('Download filename was missing. Please retry.');
      const blob = await reply.blob();
      if (!blob.size) throw Error('The download was empty. Please retry.');
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.href = url; link.download = filename;
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = button.dataset.paidFile === 'diag_source'
        ? 'Your matching source ZIP download has started.'
        : 'Your download has started.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = !canDownload(button);
    }
  });
  refreshButton?.addEventListener('click', refresh);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('focus', refresh);
  refresh();
})();
