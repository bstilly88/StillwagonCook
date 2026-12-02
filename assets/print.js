/* Print button. Some in-app browsers (Facebook, Messenger, Instagram, the Google app,
   texting and email apps) ignore printing, so show a tip there instead of doing nothing. */
(function () {
  const btn = document.querySelector(".print-btn");
  if (!btn) return;
  const tip = document.querySelector(".print-tip");
  const ua = navigator.userAgent || "";
  const inApp = /FBAN|FBAV|FB_IAB|Messenger|Instagram|GSA\/|Line\/|Snapchat|Pinterest|TikTok|musical_ly|; wv\)/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const shareTip = isIOS
    ? "If the print screen didn't open, tap the Share button (the square with the arrow) and choose Print. In some apps, first tap ••• and choose Open in Safari."
    : "If the print screen didn't open, tap ⋮ in your browser and choose Share, then Print. In some apps, first choose Open in Chrome.";

  btn.addEventListener("click", () => {
    if (inApp) {
      tip.textContent = isIOS
        ? "This app can't print. Tap ••• (or the compass) and choose Open in Safari, then tap Print this recipe again."
        : "This app can't print. Tap ⋮ and choose Open in Chrome, then tap Print this recipe again.";
      tip.hidden = false;
      return;
    }
    const start = Date.now();
    try { window.print(); } catch (_) {}
    /* A real print screen pauses the page; if print returned instantly, it probably did nothing. */
    if (Date.now() - start < 150) setTimeout(() => { tip.textContent = shareTip; tip.hidden = false; }, 400);
  });
})();
