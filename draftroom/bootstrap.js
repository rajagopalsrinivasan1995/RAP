function showStartupScreen(title) {
  document.querySelector('.app-shell').hidden = true;
  document.querySelector('#startup-title').textContent = title;
  document.querySelector('#startup-screen').hidden = false;
}

function canOpenDraftroom() {
  try {
    return window.parent.Buildwise?.hasCalculatorAccess('draftroom');
  } catch {
    return false;
  }
}

if (window.parent === window) {
  showStartupScreen('Opening Buildwise');
  window.location.replace('../index.html?tool=draftroom');
} else if (!canOpenDraftroom()) {
  showStartupScreen('Draftroom is unavailable');
} else if (!globalThis.PDFLib) {
  showStartupScreen('Draftroom could not load its PDF tools');
} else {
  import('./app.js').catch(error => {
    console.error('Draftroom startup failed', error);
    showStartupScreen('Draftroom could not start');
  });
}
