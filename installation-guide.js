(function () {
  'use strict';

  function start() {
    var style = document.createElement('style');
    style.textContent = '.install-help-link{display:inline-block;margin:5px 0;padding:4px 0;border:0;background:none;color:var(--cc-link,#5ce1dc);text-decoration:underline;text-underline-offset:3px;font:700 12px system-ui;text-align:left;cursor:pointer}' +
      '#installGuide{width:min(92vw,540px);max-height:85vh;overflow:auto;padding:22px;border:1px solid var(--cc-border,#38506a);border-radius:14px;background:var(--cc-surface,#102b3c);color:var(--cc-text,#edf5ff);box-shadow:0 18px 48px #0006}' +
      '#installGuide::backdrop{background:#091727aa}#installGuide h2{margin:0 0 10px}#installGuide p,#installGuide li{font:14px/1.5 system-ui}#installGuide code{overflow-wrap:anywhere}#installGuide a{color:var(--cc-link,#5ce1dc)}' +
      '#installGuide button{margin-top:8px;padding:9px 16px;border:0;border-radius:8px;background:#1859a7;color:white;font:700 14px system-ui;cursor:pointer}';
    document.head.appendChild(style);

    var dialog = document.createElement('dialog');
    dialog.id = 'installGuide';
    dialog.setAttribute('aria-labelledby', 'installGuideTitle');
    dialog.innerHTML = '<h2 id="installGuideTitle">Installation &amp; Antivirus Guide</h2>' +
      '<p>Download Windows installers from this storefront’s product page. Check the file name and compare its SHA-256 checksum with the value on that page when one is provided.</p>' +
      '<p>Some installers are unsigned, so Windows may show an unknown publisher or SmartScreen warning. If the file or warning differs from what you expected, stop and contact support before opening it.</p>' +
      '<ol><li>Keep Microsoft Defender and SmartScreen enabled.</li>' +
      '<li>To check a file hash in PowerShell, run <code>Get-FileHash -Algorithm SHA256 "C:\\path\\to\\installer.exe"</code> and compare the result with the product page.</li>' +
      '<li>Install the correct 32-bit J2534 driver if your selected tool requires an adapter.</li></ol>' +
      '<p><a href="https://support.microsoft.com/en-us/windows/security/windows-security/app-browser-control-in-the-windows-security-app" target="_blank" rel="noopener noreferrer">Microsoft’s Windows security guidance ↗</a></p>' +
      '<button type="button" id="closeInstallGuide">Close</button>';
    document.body.appendChild(dialog);

    function isWindowsAction(action) {
      if (action.hasAttribute('data-paid-file')) return true;
      if (action.tagName !== 'A' || !/\.exe(?:[?#]|$)/i.test(action.getAttribute('href') || '')) return false;
      var card = action.closest('.appcard');
      if (!card) return false;
      if (card.classList.contains('release-card')) {
        var label = card.querySelector('.card-label');
        return !!label && label.textContent.indexOf('WINDOWS') === 0;
      }
      return (' ' + (card.getAttribute('data-platform') || '') + ' ').indexOf(' windows ') !== -1;
    }

    function decorate() {
      var actions = document.querySelectorAll('a.download-btn, button[data-paid-file]');
      for (var i = 0; i < actions.length; i++) {
        var action = actions[i];
        if (!isWindowsAction(action)) continue;
        if (action.nextElementSibling && action.nextElementSibling.classList.contains('install-help-link')) continue;
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'install-help-link';
        button.textContent = 'Installation & Antivirus Guide';
        action.insertAdjacentElement('afterend', button);
      }
    }

    decorate();
    var catalog = document.getElementById('catalog');
    if (catalog) new MutationObserver(decorate).observe(catalog, {childList: true});
    document.addEventListener('click', function (event) {
      if (!event.target.closest('.install-help-link')) return;
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute('open', '');
    });
    document.getElementById('closeInstallGuide').addEventListener('click', function () {
      if (dialog.close) dialog.close();
      else dialog.removeAttribute('open');
    });
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog && dialog.close) dialog.close();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})();
