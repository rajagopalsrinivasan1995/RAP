function showStartupScreen(title) {
  document.querySelector('.app-shell').hidden = true;
  document.querySelector('#startup-title').textContent = title;
  document.querySelector('#startup-screen').hidden = false;
}

if (!globalThis.PDFLib) {
  showStartupScreen('Draftroom could not load its PDF tools');
} else {
  import('./app.js').catch(error => {
    console.error('Draftroom startup failed', error);
    showStartupScreen('Draftroom could not start');
  });
}
