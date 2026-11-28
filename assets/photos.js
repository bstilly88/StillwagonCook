/* Family photos: anyone with the family upload key can add a photo to a recipe.
   The photo is shrunk in the browser, then committed straight to the repo with the
   GitHub API (same approach as Reverie). The key is saved only in this browser. */
(function () {
  const REPO = "bstilly88/StillwagonCook";
  const BRANCH = "main";
  const KEY_STORE = "stillwagon.uploadkey";
  const MAX_SIDE = 1600;

  const box = document.querySelector(".family-photos");
  if (!box) return;
  const slug = box.dataset.slug;
  const title = box.dataset.title;
  const grid = box.querySelector(".photo-grid");
  const empty = box.querySelector(".photo-empty");
  const addBtn = box.querySelector(".add-photo-btn");
  const input = box.querySelector(".photo-input");
  const status = box.querySelector(".photo-status");
  const keyForm = box.querySelector(".key-form");
  const keyInput = box.querySelector(".key-input");
  const keyLink = box.querySelector(".key-link");

  const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ""; } catch (_) { return ""; } };
  const setKey = k => { try { k ? localStorage.setItem(KEY_STORE, k) : localStorage.removeItem(KEY_STORE); } catch (_) {} };
  const say = (msg, bad) => { status.textContent = msg; status.classList.toggle("bad", !!bad); };
  let pendingUpload = false;

  function showKeyForm(msg) {
    keyForm.hidden = false;
    keyInput.value = "";
    keyInput.focus();
    if (msg) say(msg, true);
  }

  addBtn.addEventListener("click", () => {
    if (!getKey()) { pendingUpload = true; showKeyForm(); return; }
    input.click();
  });

  keyLink.addEventListener("click", () => { pendingUpload = false; showKeyForm(); });

  keyForm.addEventListener("submit", e => {
    e.preventDefault();
    const k = keyInput.value.trim();
    if (!k) return;
    setKey(k);
    keyForm.hidden = true;
    say("Upload key saved on this device.");
    if (pendingUpload) { pendingUpload = false; input.click(); }
  });
  box.querySelector(".key-cancel").addEventListener("click", () => { keyForm.hidden = true; pendingUpload = false; });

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
    const w = src.width, h = src.height;
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext("2d").drawImage(src, 0, 0, canvas.width, canvas.height);
    return new Promise((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error("Couldn't prepare the photo.")), "image/jpeg", 0.85));
  }

  function toBase64(blob) {
    return new Promise((ok, fail) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(",")[1]);
      r.onerror = () => fail(new Error("Couldn't read the photo."));
      r.readAsDataURL(blob);
    });
  }

  function fileName() {
    const d = new Date(), p = n => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    return `${stamp}-${Math.random().toString(36).slice(2, 6)}.jpg`;
  }

  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    const key = getKey();
    if (!key) { showKeyForm(); return; }
    addBtn.disabled = true;
    say("Uploading your photo…");
    try {
      const blob = await shrink(file);
      const path = `assets/photos/family/${slug}/${fileName()}`;
      const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ message: `Add family photo to ${title}`, content: await toBase64(blob), branch: BRANCH })
      });
      if (res.status === 401 || res.status === 403 || res.status === 404) {
        setKey("");
        showKeyForm("That upload key didn't work. Check it and try again.");
        return;
      }
      if (!res.ok) throw new Error(`Couldn't upload the photo (GitHub error ${res.status}). Try again.`);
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
