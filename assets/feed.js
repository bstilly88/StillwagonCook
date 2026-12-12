/* What's New feed: sorts recent recipes, photos and comments newest first and groups them by day. */
(function () {
  const list = document.getElementById("feed");
  if (!list) return;
  const PAGE = 30;
  const items = (window.FEED_ITEMS || []).map(it => {
    let d;
    if (it.type === "photo") {
      /* Photo files are named like 20261201-193742-ab12 (the uploader's local time). */
      const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(it.stamp || "");
      d = m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
    } else {
      d = it.date ? new Date(it.date) : null;
    }
    return Object.assign({}, it, { when: d });
  }).filter(it => it.when && !isNaN(it.when)).sort((a, b) => b.when - a.when);

  const empty = document.getElementById("feed-empty");
  const more = document.getElementById("feed-more");
  if (!items.length) { empty.hidden = false; return; }

  const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  function dayLabel(d) {
    const today = new Date(), y = new Date(); y.setDate(today.getDate() - 1);
    if (dayKey(d) === dayKey(today)) return "Today";
    if (dayKey(d) === dayKey(y)) return "Yesterday";
    const opts = { weekday: "long", month: "short", day: "numeric" };
    if (d.getFullYear() !== today.getFullYear()) opts.year = "numeric";
    return d.toLocaleDateString("en-US", opts);
  }
  const time = d => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function recipeLink(it) { const a = el("a", "feed-link", it.title); a.href = it.url; return a; }

  function render(it) {
    const li = el("li", `feed-item feed-${it.type}`);
    const head = el("p", "feed-line");
    const icon = el("span", "feed-icon", it.type === "photo" ? "📷" : it.type === "comment" ? "💬" : "🍳");
    icon.setAttribute("aria-hidden", "true");
    head.appendChild(icon);
    const who = name => { const s = el("strong", "", name); return s; };
    if (it.type === "recipe") {
      head.append("New recipe: ", recipeLink(it));
    } else if (it.type === "photo") {
      if (it.name) head.append(who(it.name), " added a photo to ");
      else head.append("New photo on ");
      head.appendChild(recipeLink(it));
    } else {
      head.append(who(it.name || "Someone"), " commented on ", recipeLink(it));
    }
    li.appendChild(head);

    if (it.type === "recipe") {
      const meta = [it.category, it.from ? `From the kitchen of ${it.from}` : ""].filter(Boolean).join(" · ");
      if (meta) li.appendChild(el("p", "feed-meta", meta));
    }
    if (it.image) {
      const a = el("a", "feed-photo"); a.href = it.url;
      const img = el("img"); img.src = it.image; img.alt = `${it.title}`; img.loading = "lazy";
      a.appendChild(img); li.appendChild(a);
    }
    if (it.type !== "recipe" && it.text) {
      const q = el(it.type === "comment" ? "blockquote" : "p", "feed-text", it.text);
      li.appendChild(q);
    }
    li.appendChild(el("p", "feed-time", time(it.when)));
    return li;
  }

  let shown = 0, lastDay = "";
  function showMore() {
    items.slice(shown, shown + PAGE).forEach(it => {
      const k = dayKey(it.when);
      if (k !== lastDay) { list.appendChild(el("li", "feed-day", dayLabel(it.when))); lastDay = k; }
      list.appendChild(render(it));
    });
    shown = Math.min(items.length, shown + PAGE);
    more.hidden = shown >= items.length;
  }
  more.addEventListener("click", showMore);
  showMore();
})();
