/* Comments: anyone with the family upload key can leave a comment with their name.
   Each comment is saved as its own small file in _comments/ through the GitHub API,
   the same way photos are, so two people commenting at once never clash. */
(function () {
  const REPO = "bstilly88/StillwagonCook";
  const BRANCH = "main";
  const KEY_STORE = "stillwagon.uploadkey";
  const NAME_STORE = "stillwagon.name";

  const box = document.querySelector(".family-comments");
  if (!box) return;
  const slug = box.dataset.slug;
  const title = box.dataset.title;
  const list = box.querySelector(".comment-list");
  const empty = box.querySelector(".comment-empty");
  const addBtn = box.querySelector(".add-comment-btn");
  const form = box.querySelector(".comment-form");
  const nameIn = box.querySelector(".comment-name");
  const bodyIn = box.querySelector(".comment-body");
  const keyRow = box.querySelector(".comment-key");
  const keyIn = box.querySelector(".comment-key-input");
  const postBtn = form.querySelector('button[type="submit"]');
  const status = box.querySelector(".comment-status");

  const load = k => { try { return localStorage.getItem(k) || ""; } catch (_) { return ""; } };
  const save = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (_) {} };
  const say = (msg, bad) => { status.textContent = msg; status.classList.toggle("bad", !!bad); };

  addBtn.addEventListener("click", () => {
    form.hidden = false;
    addBtn.hidden = true;
    keyRow.hidden = !!load(KEY_STORE);
    nameIn.value = nameIn.value || load(NAME_STORE);
    (nameIn.value ? bodyIn : nameIn).focus();
    say("");
  });
  box.querySelector(".comment-cancel").addEventListener("click", () => { form.hidden = true; addBtn.hidden = false; });

  const pad = n => String(n).padStart(2, "0");
  function yamlDate(d) {
    const off = -d.getTimezoneOffset(), sign = off >= 0 ? "+" : "-", a = Math.abs(off);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${sign}${pad(Math.floor(a / 60))}${pad(a % 60)}`;
  }
  function toBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = "";
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  function showComment(name, text, d) {
    const li = document.createElement("li");
    li.className = "comment";
    const head = document.createElement("p");
    head.className = "comment-head";
    const who = document.createElement("strong");
    who.textContent = name;
    const when = document.createElement("span");
    when.textContent = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    head.append(who, " ", when);
    const body = document.createElement("p");
    body.className = "comment-text";
    body.style.whiteSpace = "pre-line";
    body.textContent = text;
    li.append(head, body);
    list.appendChild(li);
    empty.hidden = true;
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const name = nameIn.value.trim(), text = bodyIn.value.trim();
    if (!name || !text) return;
    if (!keyRow.hidden && keyIn.value.trim()) save(KEY_STORE, keyIn.value.trim());
    const key = load(KEY_STORE);
    if (!key) { keyRow.hidden = false; keyIn.focus(); say("Paste the family upload key to post.", true); return; }
    save(NAME_STORE, name);
    postBtn.disabled = true;
    say("Posting…");
    const d = new Date();
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    const path = `_comments/${slug}-${stamp}-${Math.random().toString(36).slice(2, 6)}.md`;
    const file = `---\nrecipe: ${JSON.stringify(slug)}\nname: ${JSON.stringify(name)}\ndate: ${yamlDate(d)}\ntext: ${JSON.stringify(text)}\n---\n`;
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ message: `Comment from ${name} on ${title}`, content: toBase64(file), branch: BRANCH })
      });
      if (res.status === 401 || res.status === 403 || res.status === 404) {
        save(KEY_STORE, "");
        keyRow.hidden = false;
        keyIn.value = "";
        keyIn.focus();
        say("That upload key didn't work. Check it and try again.", true);
        return;
      }
      if (!res.ok) throw new Error(`Couldn't post the comment (GitHub error ${res.status}). Try again.`);
      showComment(name, text, d);
      bodyIn.value = "";
      form.hidden = true;
      addBtn.hidden = false;
      say("Comment posted! Everyone will see it in a minute or two.");
    } catch (err) {
      say(err.message || "Something went wrong. Try again.", true);
    } finally {
      postBtn.disabled = false;
    }
  });
})();
