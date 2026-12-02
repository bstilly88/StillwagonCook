/* Family photos: anyone who knows the cookbook password can add a photo to a recipe.
   The photo is shrunk in the browser, then saved to the repo through family-key.js. */
(function () {
  const MAX_SIDE = 1600;
  const box = document.querySelector(".family-photos");
  if (!box || !window.StillwagonKey) return;
  const K = window.StillwagonKey;
  const slug = box.dataset.slug;
  const title = box.dataset.title;
  const grid = box.querySelector(".photo-grid");
  const empty = box.querySelector(".photo-empty");
  const addBtn = box.querySelector(".add-photo-btn");
  const input = box.querySelector(".photo-input");
  const status = box.querySelector(".photo-status");
  const pwForm = box.querySelector(".pw-form");
  const pwInput = box.querySelector(".pw-input");
  const setupForm = box.querySelector(".setup-form");
  const setupInput = box.querySelector(".setup-input");
  const say = (msg, bad) => { status.textContent = msg; status.classList.toggle("bad", !!bad); };

  function askPassword(msg) {
    pwForm.hidden = false; setupForm.hidden = true;
    pwInput.value = ""; pwInput.focus();
    say(msg || "", !!msg);
  }

  /* Open the photo picker right away (phones only allow it straight from a tap);
     the key itself is unlocked after a photo is chosen. */
  addBtn.addEventListener("click", () => {
    say("");
    if (K.hasAccess()) input.click();
    else askPassword();
  });

  pwForm.addEventListener("submit", async e => {
    e.preventDefault();
    if (!pwInput.value.trim()) return;
    K.setPassword(pwInput.value);
    const got = await K.get();
    if (got.need === "password") { askPassword("That password didn't work. Try again."); return; }
    pwForm.hidden = true;
    if (got.token) say("Thanks! Now tap Add a photo.");
    else say("Photo uploads aren't set up yet. Ask whoever runs the cookbook.", true);
  });
  box.querySelector(".pw-cancel").addEventListener("click", () => { pwForm.hidden = true; say(""); });

  box.querySelector(".key-link").addEventListener("click", () => {
    setupForm.hidden = false; pwForm.hidden = true;
    setupInput.value = ""; setupInput.focus(); say("");
  });
  box.querySelector(".setup-cancel").addEventListener("click", () => { setupForm.hidden = true; });
  setupForm.addEventListener("submit", async e => {
    e.preventDefault();
    const token = setupInput.value.trim();
    if (!token) return;
    const btn = setupForm.querySelector('button[type="submit"]');
    btn.disabled = true; say("Saving…");
    try {
      await K.setupShared(token);
      setupForm.hidden = true;
      say("Done! Family can now add photos and comments with just the cookbook password.");
    } catch (err) { say(err.message, true); }
    finally { btn.disabled = false; }
  });

  async function shrink(file) {
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch (_) {
      src = await new Promise((ok, fail) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = () => fail(new Error("That file couldn't be opened as a photo."));
        img.src = URL.createObjectURL(file);
      });
    }
    const scale = Math.min(1, MAX_SIDE / Math.max(src.width, src.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(src.width * scale);
    canvas.height = Math.round(src.height * scale);
    canvas.getContext("2d").drawImage(src, 0, 0, canvas.width, canvas.height);
    return new Promise((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error("Couldn't prepare the photo.")), "image/jpeg", 0.85));
  }

  const toBase64 = blob => new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1]);
    r.onerror = () => fail(new Error("Couldn't read the photo."));
    r.readAsDataURL(blob);
  });

  function fileName() {
    const d = new Date(), p = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${Math.random().toString(36).slice(2, 6)}.jpg`;
  }

  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    addBtn.disabled = true;
    say("Uploading your photo…");
    try {
      const blob = await shrink(file);
      const r = await K.put(`assets/photos/family/${slug}/${fileName()}`, await toBase64(blob), `Add family photo to ${title}`);
      if (!r.ok) { if (r.need === "password") askPassword(); else say("Photo uploads aren't set up yet.", true); return; }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.target = "_blank";
      const img = document.createElement("img");
      img.src = a.href;
      img.alt = `Family photo of ${title}`;
      a.appendChild(img);
      grid.prepend(a);
      empty.hidden = true;
      say("Photo added! Everyone will see it in a minute or two.");
    } catch (err) {
      say(err.message || "Something went wrong. Try again.", true);
    } finally {
      addBtn.disabled = false;
    }
  });
})();
