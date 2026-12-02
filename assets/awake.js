/* Keep the screen on while the cookbook is open, so the phone doesn't fall asleep mid-recipe.
   Uses the browser's Screen Wake Lock; the lock is released when the page is hidden, so it is
   asked for again whenever the page comes back. Browsers without it simply sleep as normal. */
(function () {
  if (!("wakeLock" in navigator)) return;
  let lock = null;
  async function keepAwake() {
    if (lock || document.visibilityState !== "visible") return;
    try {
      lock = await navigator.wakeLock.request("screen");
      lock.addEventListener("release", () => { lock = null; });
    } catch (_) { lock = null; }
  }
  keepAwake();
  document.addEventListener("visibilitychange", keepAwake);
  /* Some phones only allow it after a tap, so try again on the first few touches. */
  ["click", "touchend"].forEach(ev => document.addEventListener(ev, keepAwake, { passive: true }));
})();
