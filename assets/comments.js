/* Comments: anyone who knows the cookbook password can leave a comment with their name.
   Each comment is saved as its own small file in _comments/ through the GitHub API,
   the same way photos are, so two people commenting at once never clash. */
(function () {
  const NAME_STORE = "stillwagon.name";
  const K = window.StillwagonKey;

  const box = document.querySelector(".family-comments");
  if (!box || !K) return;
  const slug = box.dataset.slug;
  const title = box.dataset.title;
  const list = box.querySelector(".comment-list");
  const empty = box.querySelector(".comment-empty");
  const addBtn = box.querySelector(".add-comment-btn");
  const form = box.querySelector(".comment-form");
  const nameIn = box.querySelector(".comment-name");
  const bodyIn = box.querySelector(".comment-body");
  const pwRow = box.querySelector(".comment-pw");
  const pwIn = box.querySelector(".comment-pw-input");
  const postBtn = form.querySelector('button[type="submit"]');
  const status = box.querySelector(".comment-status");

  const load = k => { try { return localStorage.getItem(k) || ""; } catch (_) { return ""; } };
  const save = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (_) {} };
  const say = (msg, bad) => { status.textContent = msg; status.classList.toggle("bad", !!bad); };

  addBtn.addEventListener("click", () => {
    form.hidden = false;
    addBtn.hidden = true;
    pwRow.hidden = K.hasAccess();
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
    if (!pwRow.hidden) {
      if (!pwIn.value.trim()) { pwIn.focus(); say("Enter the cookbook password to post.", true); return; }
      K.setPassword(pwIn.value);
    }
    save(NAME_STORE, name);
    postBtn.disabled = true;
    say("Posting…");
    const d = new Date();
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    const path = `_comments/${slug}-${stamp}-${Math.random().toString(36).slice(2, 6)}.md`;
    const file = `---\nrecipe: ${JSON.stringify(slug)}\nname: ${JSON.stringify(name)}\ndate: ${yamlDate(d)}\ntext: ${JSON.stringify(text)}\n---\n`;
    try {
      const r = await K.put(path, toBase64(file), `Comment from ${name} on ${title}`);
      if (!r.ok) {
        if (r.need === "password") {
          pwRow.hidden = false; pwIn.value = ""; pwIn.focus();
          say("That password didn't work. Try again.", true);
        } else say("Comments aren't set up yet. Ask whoever runs the cookbook.", true);
        return;
      }
      showComment(name, text, d);
      bodyIn.value = "";
      pwRow.hidden = true;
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
