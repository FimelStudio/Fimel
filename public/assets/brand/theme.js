// Apply the saved theme before the app and styles paint to avoid a light flash.
(() => {
  let savedTheme;
  try { savedTheme = localStorage.getItem('fimel_theme'); } catch { /* Storage may be disabled. */ }
  const isDark = savedTheme ? savedTheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
})();
