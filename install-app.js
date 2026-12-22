(() => {
  "use strict";

  const manifest = document.querySelector('link[rel="manifest"]');
  const standalone = window.matchMedia("(display-mode: standalone)");
  if (!manifest || !window.isSecureContext || window.top !== window || standalone.matches || navigator.standalone) return;

  const banner = document.querySelector("#installBanner");
  const install = document.querySelector("#installApp");
  const status = document.querySelector("#installStatus");
  const dismissalKey = "bw_install_dismissed";
  const supportsWebInstall = typeof navigator.install === "function";
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  let instructions = "In Chrome or Edge, look for the install icon in the address bar or the install option in the browser menu.";
  if (isIOS) {
    instructions = "In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.";
  } else if (/Android/.test(ua)) {
    instructions = "In Chrome, open the ⋮ menu, choose Add to Home screen, then tap Install if prompted.";
  } else if (/Macintosh/.test(ua) && navigator.vendor === "Apple Computer, Inc.") {
    instructions = "In Safari, choose File, then Add to Dock.";
  }

  try {
    if (sessionStorage.getItem(dismissalKey)) return;
  } catch {
    // The banner can still be dismissed for this page when storage is unavailable.
  }

  let deferredPrompt;
  function updateButton() {
    install.textContent = deferredPrompt || supportsWebInstall ? "Install app" : "Installation help";
  }
  function hideBanner() {
    if (banner.contains(document.activeElement)) document.querySelector("#main").focus();
    banner.hidden = true;
    deferredPrompt = undefined;
    try {
      sessionStorage.setItem(dismissalKey, "1");
    } catch {
      // The banner is already hidden for this page.
    }
  }

  window.addEventListener("beforeinstallprompt", event => {
    if (banner.hidden) return;
    event.preventDefault();
    deferredPrompt = event;
    updateButton();
  });
  window.addEventListener("appinstalled", hideBanner);
  document.querySelector("#dismissInstall").addEventListener("click", hideBanner);
  install.addEventListener("click", async () => {
    if (install.getAttribute("aria-disabled") === "true") return;
    if (!deferredPrompt && !supportsWebInstall) {
      status.textContent = instructions;
      return;
    }

    install.setAttribute("aria-disabled", "true");
    status.textContent = "";
    try {
      if (deferredPrompt) {
        const prompt = deferredPrompt;
        deferredPrompt = undefined;
        await prompt.prompt();
        const { outcome } = await prompt.userChoice;
        if (outcome === "accepted") hideBanner();
      } else {
        // The manifest's start_url is also its implicit ID, including on GitHub Pages subpaths.
        await navigator.install({ manifest: manifest.href, manifestId: new URL("./", manifest.href).href });
        hideBanner();
      }
    } catch (error) {
      if (error.name !== "AbortError") console.warn("RAP installation could not start.", error);
      status.textContent = instructions;
    } finally {
      install.removeAttribute("aria-disabled");
      updateButton();
    }
  });

  updateButton();
  banner.hidden = false;
})();
