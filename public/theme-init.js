// Applies the saved theme before the first paint, avoiding a light flash in dark mode.
// External file because the CSP allows only same-origin scripts. Keep in sync with src/app/theme.ts.
;(function () {
  var pref = null
  try {
    pref = localStorage.getItem('trilha:theme')
  } catch {
    // storage blocked: fall back to the OS preference
  }
  var dark = pref === 'dark' || (pref !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
  if (dark) document.documentElement.classList.add('dark')
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
})()
