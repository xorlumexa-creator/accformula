(function () {
  var root = document.documentElement;
  try {
    var saved = localStorage.getItem('dynaxor-theme') || 'light';
    var dark = saved === 'dark' ||
      (saved === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', dark);
    root.style.colorScheme = dark ? 'dark' : 'light';
  } catch (e) {
    /* storage blocked: stay on the default light theme */
  }
})();
