/* Home page settings (gear, top right): the owner saves the shared upload key here. */
(function () {
  const K = window.StillwagonKey;
  const gear = document.getElementById("gear-btn");
  const panel = document.getElementById("settings-panel");
  if (!K || !gear || !panel) return;
  const form = document.getElementById("setup-form");
  const pwRow = document.getElementById("setup-pw-row");
  const pwIn = document.getElementById("setup-pw");
  const keyIn = document.getElementById("setup-key");
  const status = document.getElementById("setup-status");
  const say = (msg, bad) => { status.textContent = msg; status.classList.toggle("bad", !!bad); };

  function toggle(open) {
    panel.hidden = !open;
    gear.setAttribute("aria-expanded", String(open));
    if (open) { pwRow.hidden = K.hasAccess(); keyIn.value = ""; say(""); keyIn.focus(); }
  }
  gear.addEventListener("click", () => toggle(panel.hidden));
  document.getElementById("setup-close").addEventListener("click", () => toggle(false));

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const token = keyIn.value.trim();
    if (!token) { keyIn.focus(); return; }
    if (!pwRow.hidden) {
      if (!pwIn.value.trim()) { pwIn.focus(); say("Enter the cookbook password too.", true); return; }
      K.setPassword(pwIn.value);
    }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true; say("Saving…");
    try {
      await K.setupShared(token);
      keyIn.value = "";
      say("Done! Family can now add photos and comments with just the cookbook password.");
    } catch (err) { say(err.message, true); }
    finally { btn.disabled = false; }
  });
})();
