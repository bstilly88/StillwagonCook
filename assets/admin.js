/* Admin mode. Turned on in Settings (home page gear) with the admin password; while on,
   every recipe shows an Edit button that edits the recipe file directly in the repo. */
(function () {
  const ADMIN_HASH = "2bb80d537b1da3e38bd30361aa855686bde0eacd7162fef6a25fe97bf527a25b";
  const ADMIN_STORE = "stillwagon.admin";
  const K = window.StillwagonKey;
  const isAdmin = () => { try { return localStorage.getItem(ADMIN_STORE) === "1"; } catch (_) { return false; } };
  const setAdmin = on => { try { on ? localStorage.setItem(ADMIN_STORE, "1") : localStorage.removeItem(ADMIN_STORE); } catch (_) {} };

  async function sha256(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }

  /* ---------- Settings toggle (home page) ---------- */
  const toggle = document.getElementById("admin-toggle");
  if (toggle) {
    const label = document.getElementById("admin-label");
    const form = document.getElementById("admin-pw-form");
    const pw = document.getElementById("admin-pw");
    const status = document.getElementById("admin-status");
    const say = (m, bad) => { status.textContent = m; status.classList.toggle("bad", !!bad); };
    const show = () => {
      const on = isAdmin();
      toggle.setAttribute("aria-checked", String(on));
      label.textContent = on ? "On" : "Off";
    };
    show();
    toggle.addEventListener("click", () => {
      if (isAdmin()) { setAdmin(false); show(); form.hidden = true; say("Admin mode is off."); return; }
      form.hidden = false; pw.value = ""; pw.focus(); say("");
    });
    document.getElementById("admin-pw-cancel").addEventListener("click", () => { form.hidden = true; say(""); });
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if ((await sha256(pw.value.trim().toLowerCase())) !== ADMIN_HASH) { say("That's not the admin password.", true); pw.select(); return; }
      setAdmin(true); show(); form.hidden = true; pw.value = "";
      say("Admin mode is on. Open any recipe and tap Edit recipe.");
    });
  }

  /* ---------- Recipe editor (recipe pages) ---------- */
  const editBtn = document.querySelector(".edit-recipe-btn");
  const editor = document.querySelector(".recipe-editor");
  if (!editBtn || !editor || !K || !isAdmin()) return;
  editBtn.hidden = false;

  const FIELDS = [
    ["title", "Title"],
    ["from", "From the kitchen of"],
    ["category", "Category"],
    ["edition", "Edition"],
    ["serves", "Serves"],
    ["time", "Time"]
  ];
  const EDITIONS = ["Stillwagon Cook: Original Recipe", "Stillwagon Cook 2.0"];
  const file = editor.dataset.file;
  const cats = (editor.dataset.cats || "").split("|").filter(Boolean);
  const view = [...document.querySelectorAll(".recipe > :not(.recipe-editor):not(script)")];
  let original = "";

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function split(text) {
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) throw new Error("Couldn't read this recipe's settings.");
    return { head: m[1], body: m[2].replace(/^\r?\n/, "") };
  }
  function value(head, key) {
    const m = head.match(new RegExp(`^${key}:\\s*(.*)$`, "m"));
    if (!m) return "";
    const v = m[1].trim();
    if (v.startsWith('"')) { try { return JSON.parse(v); } catch (_) {} }
    return v.replace(/^'(.*)'$/, "$1");
  }
  function setValue(head, key, val) {
    const re = new RegExp(`^${key}:.*(\\r?\\n|$)`, "m");
    if (!val) return head.replace(re, "").replace(/\n$/, "");
    const line = `${key}: ${JSON.stringify(val)}`;
    return re.test(head) ? head.replace(new RegExp(`^${key}:.*$`, "m"), line) : `${head}\n${line}`;
  }

  function showView(on) { view.forEach(el => { el.hidden = !on; }); editor.hidden = on; }

  function build(text) {
    const { head, body } = split(text);
    const field = ([k, label]) => {
      const v = value(head, k);
      if (k === "category") {
        return `<label>${label} <input name="category" list="cat-list" value="${esc(v)}"></label>` +
          `<datalist id="cat-list">${cats.map(c => `<option value="${esc(c)}">`).join("")}</datalist>`;
      }
      if (k === "edition") {
        const opts = EDITIONS.includes(v) || !v ? EDITIONS : [v, ...EDITIONS];
        return `<label>${label} <select name="edition"><option value="">(none)</option>${opts.map(o => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
      }
      return `<label>${label} <input name="${k}" value="${esc(v)}"${k === "title" ? " required" : ""}></label>`;
    };
    editor.innerHTML =
      `<h2>Edit recipe</h2>` +
      `<div class="editor-grid">${FIELDS.map(field).join("")}</div>` +
      `<label>Recipe <textarea name="body" rows="22" spellcheck="true"></textarea></label>` +
      `<p class="key-help">Start each ingredient with <b>-</b> and each step with a number like <b>1.</b> ` +
      `Lines starting with <b>##</b> are headings (like ## Ingredients). A line starting with <b>&gt;</b> is a note.</p>` +
      `<div class="editor-actions"><button type="submit">Save changes</button> <button class="editor-cancel" type="button">Cancel</button></div>` +
      `<p class="photo-status editor-status" role="status"></p>`;
    editor.querySelector('[name="body"]').value = body;
    editor.querySelector(".editor-cancel").addEventListener("click", () => { showView(true); editBtn.focus(); });
  }

  const status = () => editor.querySelector(".editor-status");
  const say = (m, bad) => { const s = status(); if (s) { s.textContent = m; s.classList.toggle("bad", !!bad); } };

  editBtn.addEventListener("click", async () => {
    editBtn.disabled = true;
    const old = editBtn.textContent;
    editBtn.textContent = "Opening…";
    try {
      const r = await K.read(file);
      if (!r.ok) { alertBox(r.need === "password" ? "Open any recipe's Add a photo once and enter the cookbook password, then try again." : "Uploads aren't set up yet, so recipes can't be saved."); return; }
      original = r.text;
      build(original);
      showView(false);
      window.scrollTo({ top: editor.getBoundingClientRect().top + window.scrollY - 20 });
    } catch (err) {
      alertBox(err.message);
    } finally {
      editBtn.disabled = false;
      editBtn.textContent = old;
    }
  });

  function alertBox(msg) {
    let p = document.querySelector(".edit-recipe-msg");
    if (!p) { p = document.createElement("p"); p.className = "photo-status bad edit-recipe-msg"; editBtn.after(p); }
    p.textContent = msg;
  }

  editor.addEventListener("submit", async e => {
    e.preventDefault();
    const data = new FormData(editor);
    const title = String(data.get("title") || "").trim();
    if (!title) { say("The recipe needs a title.", true); return; }
    let { head } = split(original);
    FIELDS.forEach(([k]) => { head = setValue(head, k, String(data.get(k) || "").trim()); });
    const body = String(data.get("body") || "").replace(/\r\n/g, "\n").trim();
    const text = `---\n${head}\n---\n\n${body}\n`;
    const btn = editor.querySelector('button[type="submit"]');
    btn.disabled = true;
    say("Saving…");
    try {
      const bytes = new TextEncoder().encode(text);
      let bin = ""; bytes.forEach(b => { bin += String.fromCharCode(b); });
      const r = await K.write(file, btoa(bin), `Edit recipe: ${title}`);
      if (!r.ok) { say("Couldn't save. Enter the cookbook password under Add a photo first.", true); return; }
      original = text;
      say("Saved! The page will show your changes in a minute or two. Reload to see them.");
    } catch (err) {
      say(err.message || "Something went wrong. Try again.", true);
    } finally {
      btn.disabled = false;
    }
  });
})();
