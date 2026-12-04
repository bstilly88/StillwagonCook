/* Print button.
   - iPhone/iPad home-screen shortcut ("web app" mode): Apple doesn't allow printing there, so the
     button opens this recipe in Safari instead, and Safari brings up printing.
   - In-app browsers (Facebook, Messenger, Instagram, the Google app, texting and email apps)
     ignore printing too, so they get a tip on how to open the page in a real browser. */
(function () {
  const btn = document.querySelector(".print-btn");
  if (!btn) return;
  const tip = document.querySelector(".print-tip");
  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const homeScreen = isIOS && (window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches));
  const inApp = /FBAN|FBAV|FB_IAB|Messenger|Instagram|GSA\/|Line\/|Snapchat|Pinterest|TikTok|musical_ly|; wv\)/i.test(ua);
  const show = html => { tip.innerHTML = html; tip.hidden = false; };

  function safariLink() {
    const url = new URL(window.location.href);
    url.hash = "";
    url.searchParams.set("print", "1");
    return "x-safari-" + url.href;
  }

  if (homeScreen) btn.textContent = "Print this recipe (opens in Safari)";

  btn.addEventListener("click", () => {
    if (homeScreen) {
      window.location.href = safariLink();
      /* Older iPhones don't know the Safari link; if we're still here, explain. */
      setTimeout(() => {
        if (document.visibilityState === "visible") {
          show("To print, open the cookbook in Safari and tap Print this recipe there. " +
            "Printing doesn't work from the home screen shortcut.");
        }
      }, 1500);
      return;
    }
    if (inApp) {
      show(isIOS
        ? "This app can't print. Tap ••• (or the compass) and choose Open in Safari, then tap Print this recipe again."
        : "This app can't print. Tap ⋮ and choose Open in Chrome, then tap Print this recipe again.");
      return;
    }
    const start = Date.now();
    try { window.print(); } catch (_) {}
    /* A real print screen pauses the page; if print returned instantly, it probably did nothing. */
    if (Date.now() - start < 150) {
      setTimeout(() => show(isIOS
        ? "If the print screen didn't open, tap the Share button (the square with the arrow) and choose Print."
        : "If the print screen didn't open, tap ⋮ in your browser and choose Share, then Print."), 400);
    }
  });

  /* Arrived from the home screen shortcut to print: bring up printing once the page is unlocked. */
  const params = new URLSearchParams(window.location.search);
  if (params.get("print") === "1" && !homeScreen) {
    params.delete("print");
    const clean = window.location.pathname + (params.toString() ? "?" + params : "") + window.location.hash;
    try { history.replaceState(null, "", clean); } catch (_) {}
    const go = () => {
      btn.classList.add("print-ready");
      btn.scrollIntoView({ block: "center" });
      setTimeout(() => { try { window.print(); } catch (_) {} }, 500);
    };
    const html = document.documentElement;
    if (!html.classList.contains("locked")) {
      window.addEventListener("load", go, { once: true });
    } else {
      /* Safari keeps its own sign-in, so it may ask for the password first. */
      new MutationObserver((_, obs) => {
        if (!html.classList.contains("locked")) { obs.disconnect(); go(); }
      }).observe(html, { attributes: true, attributeFilter: ["class"] });
    }
  }
})();
