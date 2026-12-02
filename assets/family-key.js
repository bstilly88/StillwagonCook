/* Shared upload key for photos and comments.
   The GitHub key is stored in assets/upload-key.json, encrypted (AES-256-GCM) with a key
   derived from the cookbook password (PBKDF2-SHA256), so anyone who knows the password can
   upload without entering a GitHub key. The owner sets it up once with setupShared(). */
(function () {
  const REPO = "bstilly88/StillwagonCook";
  const BRANCH = "main";
  const PATH = "assets/upload-key.json";
  const PW_STORE = "stillwagon.pw";
  const OWN_KEY_STORE = "stillwagon.uploadkey";
  const ROUNDS = 250000;

  const load = k => { try { return localStorage.getItem(k) || ""; } catch (_) { return ""; } };
  const save = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (_) {} };
  const b64 = bytes => btoa(String.fromCharCode(...bytes));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  let cached = "";

  async function aesKey(password, salt, usage) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ROUNDS, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, [usage]);
  }

  async function fetchBlob() {
    try {
      const res = await fetch(window.STILLWAGON_KEY_URL + "?t=" + Date.now(), { cache: "no-store" });
      if (res.ok) return await res.json();
    } catch (_) {}
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${PATH}?ref=${BRANCH}`,
        { headers: { Accept: "application/vnd.github.raw+json" }, cache: "no-store" });
      if (res.ok) return await res.json();
    } catch (_) {}
    return null;
  }

  /* Returns { token } or { need: "password" | "setup" }. */
  async function get() {
    const own = load(OWN_KEY_STORE);
    if (own) return { token: own };
    if (cached) return { token: cached };
    const pw = load(PW_STORE);
    if (!pw) return { need: "password" };
    const blob = await fetchBlob();
    if (!blob) return { need: "setup" };
    try {
      const key = await aesKey(pw, unb64(blob.salt), "decrypt");
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(blob.iv) }, key, unb64(blob.data));
      cached = new TextDecoder().decode(plain);
      return { token: cached };
    } catch (_) {
      save(PW_STORE, "");
      return { need: "password" };
    }
  }

  function setPassword(pw) { save(PW_STORE, String(pw).trim().toLowerCase()); cached = ""; }

  /* Called when GitHub rejects the key, so the next try starts fresh. */
  function rejected() { cached = ""; save(OWN_KEY_STORE, ""); }

  /* Owner setup: encrypt the GitHub key with the cookbook password and save it to the repo. */
  async function setupShared(token) {
    const pw = load(PW_STORE);
    if (!pw) throw new Error("Enter the cookbook password first.");
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await aesKey(pw, salt, "encrypt");
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(token)));
    const json = JSON.stringify({ salt: b64(salt), iv: b64(iv), data: b64(data) }, null, 2) + "\n";
    const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" };
    let sha;
    const cur = await fetch(`https://api.github.com/repos/${REPO}/contents/${PATH}?ref=${BRANCH}`, { headers, cache: "no-store" });
    if (cur.status === 401 || cur.status === 403) throw new Error("GitHub didn't accept that key. Check it and try again.");
    if (cur.ok) sha = (await cur.json()).sha;
    const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${PATH}`, {
      method: "PUT", headers,
      body: JSON.stringify({ message: "Update shared upload key", content: btoa(json), branch: BRANCH, sha })
    });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 || res.status === 404
      ? "GitHub didn't accept that key. Check it has Contents: Read and write on StillwagonCook."
      : `Couldn't save the key (GitHub error ${res.status}). Try again.`);
    cached = token;
  }

  async function put(path, base64, message) {
    const got = await get();
    if (!got.token) return got;
    const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${got.token}`, Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" },
      body: JSON.stringify({ message, content: base64, branch: BRANCH })
    });
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      rejected();
      throw new Error("Uploads aren't working right now. Let whoever runs the cookbook know the upload key needs renewing.");
    }
    if (!res.ok) throw new Error(`Couldn't save it (GitHub error ${res.status}). Try again.`);
    return { ok: true };
  }

  /* Read a text file from the repo, change it, and save it back. */
  async function update(path, change, message) {
    const got = await get();
    if (!got.token) return got;
    const headers = { Authorization: `Bearer ${got.token}`, Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" };
    const cur = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}?ref=${BRANCH}`, { headers, cache: "no-store" });
    if (cur.status === 401 || cur.status === 403) {
      rejected();
      throw new Error("Uploads aren't working right now. Let whoever runs the cookbook know the upload key needs renewing.");
    }
    if (!cur.ok) throw new Error(`Couldn't open the recipe (GitHub error ${cur.status}). Try again.`);
    const file = await cur.json();
    const text = new TextDecoder().decode(unb64(file.content.replace(/\s/g, "")));
    const next = new TextEncoder().encode(change(text));
    let bin = ""; next.forEach(b => { bin += String.fromCharCode(b); });
    const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
      method: "PUT", headers, body: JSON.stringify({ message, content: btoa(bin), branch: BRANCH, sha: file.sha })
    });
    if (!res.ok) throw new Error(`Couldn't save it (GitHub error ${res.status}). Try again.`);
    return { ok: true };
  }

  /* Read a text file from the repo (fresh, not the published copy). */
  async function read(path) {
    const got = await get();
    if (!got.token) return got;
    const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}?ref=${BRANCH}`, {
      headers: { Authorization: `Bearer ${got.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      cache: "no-store"
    });
    if (res.status === 401 || res.status === 403) {
      rejected();
      throw new Error("Uploads aren't working right now. The upload key needs renewing.");
    }
    if (!res.ok) throw new Error(`Couldn't open the recipe (GitHub error ${res.status}). Try again.`);
    const file = await res.json();
    return { ok: true, text: new TextDecoder().decode(unb64(file.content.replace(/\s/g, ""))) };
  }

  /* Create or replace a file (base64 content), whether or not it exists yet. */
  async function write(path, base64, message) {
    const got = await get();
    if (!got.token) return got;
    const headers = { Authorization: `Bearer ${got.token}`, Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" };
    let sha;
    const cur = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}?ref=${BRANCH}`, { headers, cache: "no-store" });
    if (cur.status === 401 || cur.status === 403) {
      rejected();
      throw new Error("Uploads aren't working right now. Let whoever runs the cookbook know the upload key needs renewing.");
    }
    if (cur.ok) sha = (await cur.json()).sha;
    const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
      method: "PUT", headers, body: JSON.stringify({ message, content: base64, branch: BRANCH, sha })
    });
    if (!res.ok) throw new Error(`Couldn't save it (GitHub error ${res.status}). Try again.`);
    return { ok: true };
  }

  /* True when this device can probably upload without asking anything (checked instantly). */
  const hasAccess = () => !!(load(OWN_KEY_STORE) || load(PW_STORE));

  window.StillwagonKey = { get, put, update, write, read, setPassword, setupShared, hasAccess };
})();
