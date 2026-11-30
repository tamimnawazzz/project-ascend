// Apply the saved theme before first paint to avoid a light/dark flash.
;(function () {
  try {
    var pref = localStorage.getItem('ascend.theme') || 'system'
    var dark =
      pref === 'dark' ||
      (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    if (dark) document.documentElement.classList.add('dark')
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  } catch (e) {}
})()
