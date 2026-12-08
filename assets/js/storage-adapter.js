/*
 * Winter Whispers - storage adapter
 *
 * The event buttons (View uploads / Add uploads, quiz, descriptions) were written
 * against the claude.ai-only `window.claude` API. This file provides the same API
 * with standard browser features so the buttons work in every environment
 * (Netlify, Vercel, GitHub Pages, Live Server, a local file, any web host).
 *
 * - If `window.claude` already exists (published on claude.ai) this file does nothing.
 * - Otherwise it installs a compatible `window.claude` backed by:
 *     localStorage  -> text data (captions, descriptions, quiz, upload records)
 *     IndexedDB     -> uploaded photos / videos
 *   with an in-memory fallback if the browser blocks either one.
 */
(function () {
  'use strict';
  if (window.claude) return;

  var LS_KEY = 'ww_db_v1';
  var IDB_NAME = 'ww_assets_v1';
  var IDB_STORE = 'blobs';

  /* ---------- text data (collections / documents) ---------- */
  var mem = {};
  var useLS = true;

  function load() {
    if (!useLS) return mem;
    try {
      var raw = localStorage.getItem(LS_KEY);
      mem = raw ? JSON.parse(raw) || {} : {};
    } catch (e) {
      useLS = false;
    }
    return mem;
  }

  function save() {
    if (!useLS) return;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(mem));
    } catch (e) {
      useLS = false; // keep working in memory for this session
    }
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  var listeners = []; // {name, fn}

  function snapshot(name) {
    var col = load()[name] || {};
    return Object.keys(col).map(function (id) {
      var data = col[id];
      return { id: id, data: function () { return JSON.parse(JSON.stringify(data)); } };
    });
  }

  function notify(name) {
    listeners.forEach(function (l) {
      if (!name || l.name === name) {
        try { l.fn({ docs: snapshot(l.name) }); } catch (e) { /* ignore listener errors */ }
      }
    });
  }

  // keep other open tabs in sync
  window.addEventListener('storage', function (e) {
    if (e.key === LS_KEY) { load(); notify(); }
  });

  /* ---------- uploaded files (IndexedDB + object URLs) ---------- */
  var urls = {};      // asset id -> object URL
  var memBlobs = {};  // fallback when IndexedDB is unavailable
  var dbPromise = null;

  function openIDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      try {
        var req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function () { req.result.createObjectStore(IDB_STORE); };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
        req.onblocked = function () { resolve(null); };
      } catch (e) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function tx(db, mode, fn) {
    return new Promise(function (resolve, reject) {
      var t = db.transaction(IDB_STORE, mode);
      var store = t.objectStore(IDB_STORE);
      var out = fn(store);
      t.oncomplete = function () { resolve(out && out.result); };
      t.onerror = t.onabort = function () { reject(t.error || new Error('Storage error')); };
    });
  }

  var assetsReady = (async function () {
    var db = await openIDB();
    if (!db) return;
    try {
      var keys = await tx(db, 'readonly', function (s) { return s.getAllKeys(); });
      var vals = await tx(db, 'readonly', function (s) { return s.getAll(); });
      keys.forEach(function (k, i) { urls[k] = URL.createObjectURL(vals[i]); });
    } catch (e) { /* start empty */ }
  })();

  // Used by script.js in place of the claude.ai-only /_blob/<id> path
  window.__wwAssetUrl = function (id) {
    return urls[id] || '';
  };

  /* ---------- the compatible API ---------- */
  var API = {
    user: {
      canEdit: async function () { return true; } // everyone can add and edit
    },

    db: {
      collection: function (name) {
        return {
          onSnapshot: function (ok, fail) {
            var l = { name: name, fn: ok };
            listeners.push(l);
            try { ok({ docs: snapshot(name) }); } catch (e) { if (fail) fail(e); }
            return function () { listeners = listeners.filter(function (x) { return x !== l; }); };
          },
          add: async function (data) {
            var id = newId();
            load();
            (mem[name] = mem[name] || {})[id] = JSON.parse(JSON.stringify(data));
            save(); notify(name);
            return { id: id };
          },
          doc: function (id) {
            return {
              get: async function () {
                var d = (load()[name] || {})[id];
                return { id: id, exists: !!d, data: function () { return d ? JSON.parse(JSON.stringify(d)) : undefined; } };
              },
              set: async function (data) {
                load();
                (mem[name] = mem[name] || {})[id] = JSON.parse(JSON.stringify(data));
                save(); notify(name);
              },
              update: async function (data) {
                load();
                var col = (mem[name] = mem[name] || {});
                col[id] = Object.assign({}, col[id] || {}, JSON.parse(JSON.stringify(data)));
                save(); notify(name);
              },
              delete: async function () {
                load();
                if (mem[name]) delete mem[name][id];
                save(); notify(name);
              }
            };
          }
        };
      }
    },

    assets: {
      upload: async function (file) {
        await assetsReady;
        var id = newId();
        var db = await openIDB();
        if (db) {
          try {
            await tx(db, 'readwrite', function (s) { return s.put(file, id); });
          } catch (e) {
            memBlobs[id] = file;
          }
        } else {
          memBlobs[id] = file;
        }
        urls[id] = URL.createObjectURL(file);
        return { id: id };
      },
      delete: async function (id) {
        var db = await openIDB();
        if (db) { try { await tx(db, 'readwrite', function (s) { return s.delete(id); }); } catch (e) { /* ignore */ } }
        delete memBlobs[id];
        if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; }
      }
    }
  };

  window.claude = {
    use: async function (name) {
      if (name === 'db' || name === 'assets') await assetsReady; // media URLs ready before first paint
      return API[name] || null;
    }
  };
})();
