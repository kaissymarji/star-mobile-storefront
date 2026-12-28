(() => {
  const button = document.querySelector('[data-admin-bundle="p3"]');
  const status = document.getElementById('volvoP3AdminStatus');
  const config = window.V200_COMMUNITY_CONFIG;
  if (!button || !status) return;
  if (!window.supabase?.createClient || !config?.supabaseUrl || !config?.supabasePublishableKey) {
    status.textContent = 'V200 sign-in is unavailable. Please retry later.';
    return;
  }
  const client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey,
    {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  const origin = 'https://marji-cem-reader-delivery.tranquilpangolin9.chatgpt.site';
  async function token() {
    const {data} = await client.auth.getSession();
    return data.session?.access_token || null;
  }
  async function refresh() {
    button.disabled = true;
    const access = await token();
    if (!access) {
      status.textContent = 'Sign in with the authorized V200 admin account.';
      return;
    }
    const reply = await fetch(origin + '/suite/api/installer-access', {
      headers:{authorization:'Bearer ' + access},cache:'no-store'
    });
    const data = await reply.json().catch(() => ({}));
    if (!reply.ok || !data.allowed) {
      status.textContent = 'Available to admin only.';
      return;
    }
    button.disabled = false;
    status.textContent = 'Administrator access verified.';
  }
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Preparing administrator download…';
    try {
      const access = await token();
      if (!access) throw Error('Sign in with the authorized V200 admin account.');
      const reply = await fetch(origin + '/p3-v200/api/download', {
        method:'POST',headers:{authorization:'Bearer ' + access},cache:'no-store'
      });
      if (!reply.ok) {
        const data = await reply.json().catch(() => ({}));
        throw Error(data.error || 'Download unavailable.');
      }
      const blob = await reply.blob();
      if (!blob.size) throw Error('The download was empty.');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Volvo-P3-V200-CEM-PIN-Finder-VIN-Bound-Update.zip';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = 'Your download has started.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      refresh().catch(() => {button.disabled = true;});
    }
  });
  window.addEventListener('pageshow', () => refresh().catch(() => {button.disabled = true;}));
  refresh().catch(() => {button.disabled = true;});
})();
