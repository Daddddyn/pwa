/* AFlix popup protection. Loaded before the player UI. */
(() => {
  'use strict';

  let enabled = true;
  try {
    enabled = localStorage.getItem('aflix_adblock_off') !== '1';
  } catch {
    // Keep protection on if browser storage is unavailable.
  }

  // Apply before assigning src. The browser enforces these restrictions in
  // the embedded document and its descendants, including on user gestures.
  // Keep the player's own origin for media, storage and messaging. Do not
  // grant popups, top navigation, downloads, forms or modal dialogs.
  const playerPolicy = 'allow-scripts allow-same-origin allow-presentation';
  window.aflixHardenIframe = function (frame) {
    if (!frame) return;
    if (enabled) frame.setAttribute('sandbox', playerPolicy);
    else frame.removeAttribute('sandbox');
  };

  if (!enabled) return;

  // The app has no new-window workflows. A trusted video host can redirect
  // a blank or same-host tab, so the destination isn't a popup exemption.
  window.open = () => null;

  function guardNavigation(event) {
    const isForm = event.type === 'submit';
    const el = isForm ? event.target : event.target.closest?.('a[href],area[href]');
    if (!el) return;

    const submitter = event.submitter;
    const target = (submitter?.getAttribute('formtarget') ?? el.getAttribute('target') ??
      document.querySelector('base[target]')?.target ?? '_self').toLowerCase();
    const destination = isForm ? submitter?.getAttribute('formaction') ?? el.action : el.href;
    const newTab = event.button === 1 || event.ctrlKey || event.metaKey || event.shiftKey;
    if (!newTab && ['', '_self', '_parent', '_top'].includes(target)) {
      try {
        const url = new URL(destination, document.baseURI);
        if (url.origin === location.origin && url.protocol === location.protocol) return;
      } catch {
        // Malformed outbound destinations are not app navigation.
      }
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  for (const type of ['click', 'auxclick', 'submit']) {
    document.addEventListener(type, guardNavigation, true);
  }

  // Only remove identifiable advertising elements in the host document.
  // Never infer ads from size or z-index: these also describe the player.
  const adHosts = new Set([
    'doubleclick', 'googlesyndication', 'adservice', 'popads', 'popcash',
    'exoclick', 'trafficjunky', 'juicyads', 'adnxs', 'rubiconproject',
    'openx', 'pubmatic', 'criteo', 'clickadu', 'adcash', 'propellerads',
    'adsterra', 'yllix', 'clkrev', 'onclick', 'popunder', 'go2jump',
    'onclkds', 'onclickads', 'tsyndicate', 'adspyglass'
  ]);
  const candidates = 'a[href],iframe[src],script[src]';
  function removeAd(el) {
    if (el.closest('#playerStage,.trailer-box,.iptv-player-wrap')) return;
    try {
      const url = new URL(el.getAttribute('src') || el.getAttribute('href'), document.baseURI);
      if (url.origin !== location.origin && url.hostname.split('.').some(part => adHosts.has(part))) {
        el.remove();
      }
    } catch {
      // Ignore incomplete elements.
    }
  }
  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches(candidates)) removeAd(node);
        node.querySelectorAll(candidates).forEach(removeAd);
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
