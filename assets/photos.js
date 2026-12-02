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
  const photoForm = box.querySelector(".photo-form");
  const preview = box.querySelector(".photo-preview");
  const nameIn = box.querySelector(".photo-name");
  const textIn = box.querySelector(".photo-text");
  const uploadBtn = photoForm.querySelector('button[type="submit"]');
  const NAME_STORE = "stillwagon.name";
  const loadName = () => { try { return localStorage.getItem(NAME_STORE) || ""; } catch (_) { return ""; } };
  const saveName = v => { try { if (v) localStorage.setItem(NAME_STORE, v); } catch (_) {} };
  let chosen = null;
  const recipeFile = box.dataset.file;

  /* "Use for recipe card": sets this photo as the recipe's image (shown on its card). */
  function markCover(path) {
    box.querySelectorAll(".cover-btn").forEach(b => {
      const on = b.dataset.path === path;
      b.classList.toggle("on", on);
      b.textContent = on ? "✓ Recipe card photo" : "Use for recipe card";
    });
  }
  markCover(box.dataset.cover);
  grid.addEventListener("click", async e => {
    const btn = e.target.closest(".cover-btn");
    if (!btn || btn.classList.contains("on")) return;
    if (!K.hasAccess()) { askPassword(); return; }
    const path = btn.dataset.path;
    btn.disabled = true;
    say("Setting the recipe card photo…");
    try {
      const r = await K.update(recipeFile, text => {
        const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        if (!m) throw new Error("Couldn't read the recipe's settings.");
        const line = `image: ${JSON.stringify(path)}`;
        const head = /^image:.*$/m.test(m[1]) ? m[1].replace(/^image:.*$/m, line) : `${m[1]}\n${line}`;
        return text.replace(m[1], head);
      }, `Set recipe card photo for ${title}`);
      if (!r.ok) { if (r.need === "password") askPassword(); else say("Uploads aren't set up yet.", true); return; }
      markCover(path);
      say("Done! The recipe card will show this photo in a minute or two.");
    } catch (err) {
      say(err.message || "Something went wrong. Try again.", true);
    } finally {
      btn.disabled = false;
    }
  });
  const say = (msg, bad) => { status.textContent = msg; status.classList.toggle("bad", !!bad); };

  function askPassword(msg) {
    pwForm.hidden = false;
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

  const toText64 = text => { let bin = ""; new TextEncoder().encode(text).forEach(b => { bin += String.fromCharCode(b); }); return btoa(bin); };
  const pad = n => String(n).padStart(2, "0");
  function yamlDate(d) {
    const off = -d.getTimezoneOffset(), sign = off >= 0 ? "+" : "-", a = Math.abs(off);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${sign}${pad(Math.floor(a / 60))}${pad(a % 60)}`;
  }

  function closeForm() {
    photoForm.hidden = true;
    if (preview.src) URL.revokeObjectURL(preview.src);
    preview.removeAttribute("src");
    chosen = null;
    addBtn.hidden = false;
  }
  box.querySelector(".photo-cancel").addEventListener("click", () => { closeForm(); say(""); });

  /* After a photo is picked, show it with optional name and comment boxes. */
  input.addEventListener("change", () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    chosen = file;
    preview.src = URL.createObjectURL(file);
    nameIn.value = nameIn.value || loadName();
    textIn.value = "";
    photoForm.hidden = false;
    addBtn.hidden = true;
    say("");
  });

  photoForm.addEventListener("submit", async e => {
    e.preventDefault();
    if (!chosen) return;
    const name = nameIn.value.trim(), text = textIn.value.trim();
    saveName(name);
    uploadBtn.disabled = true;
    say("Uploading your photo…");
    try {
      const blob = await shrink(chosen);
      const fname = fileName();
      const path = `assets/photos/family/${slug}/${fname}`;
      const r = await K.put(path, await toBase64(blob), `Add family photo to ${title}${name ? ` from ${name}` : ""}`);
      if (!r.ok) { if (r.need === "password") askPassword(); else say("Photo uploads aren't set up yet.", true); return; }
      if (name || text) {
        const note = `---\nrecipe: ${JSON.stringify(slug)}\nphoto: ${JSON.stringify("/" + path)}\n${name ? `name: ${JSON.stringify(name)}\n` : ""}date: ${yamlDate(new Date())}\n${text ? `text: ${JSON.stringify(text)}\n` : ""}---\n`;
        try { await K.put(`_photo_notes/${slug}-${fname.replace(/\.jpg$/, "")}.md`, toText64(note), `Add note to family photo on ${title}`); }
        catch (_) { say("Photo added, but the name and comment didn't save.", true); }
      }
      const fig = document.createElement("figure");
      fig.className = "photo-card";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.target = "_blank";
      const img = document.createElement("img");
      img.src = a.href;
      img.alt = `Family photo of ${title}`;
      a.appendChild(img);
      fig.appendChild(a);
      const cb = document.createElement("button");
      cb.type = "button"; cb.className = "cover-btn"; cb.dataset.path = "/" + path; cb.textContent = "Use for recipe card";
      fig.appendChild(cb);
      if (name || text) {
        const cap = document.createElement("figcaption");
        if (name) { const s = document.createElement("strong"); s.textContent = name; cap.appendChild(s); }
        if (text) { const sp = document.createElement("span"); sp.textContent = text; cap.appendChild(sp); }
        fig.appendChild(cap);
      }
      grid.prepend(fig);
      empty.hidden = true;
      closeForm();
      if (!status.classList.contains("bad")) say("Photo added! Everyone will see it in a minute or two.");
    } catch (err) {
      say(err.message || "Something went wrong. Try again.", true);
    } finally {
      uploadBtn.disabled = false;
    }
  });
})();
