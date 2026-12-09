/*
 * Winter Whispers - shared storage adapter
 *
 * script.js talks to a small database/file API (window.claude.use('db' | 'assets' | 'user')).
 * This file provides that API for every normal web host (Netlify, Vercel, Live Server ...).
 *
 *  - Supabase configured (assets/js/config.js)  ->  ONE shared online database + file storage.
 *      Every visitor, on any device, uploads to and sees the same content, live.
 *  - Supabase not configured                    ->  old device-only mode (localStorage + IndexedDB),
 *      with a visible warning bar so this is never missed.
 *  - Running inside claude.ai (window.claude exists) -> this file does nothing.
 */
(function () {
  'use strict';
  if (window.claude) return;

  var CFG = window.WW_CONFIG || {};
  var BASE = String(CFG.SUPABASE_URL || '').replace(/\/+$/, '');
  var KEY = String(CFG.SUPABASE_ANON_KEY || '');
  var REMOTE = !!(BASE && KEY);
  var BUCKET = 'ww-media';
  var POLL_MS = 4000;

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* =====================================================================
   *  SHARED ONLINE MODE (Supabase: Postgres table + Storage bucket)
   * ===================================================================== */
  function remoteApi() {
    var listeners = [];   // {name, fn, sig}
    var cache = {};       // collection -> [{id, data}]

    function headers(extra) {
      var h = { apikey: KEY };
      if (KEY.indexOf('sb_') !== 0) h.Authorization = 'Bearer ' + KEY; // legacy JWT anon keys
      for (var k in extra) h[k] = extra[k];
      return h;
    }

    async function call(url, opts) {
      var res;
      try { res = await fetch(url, opts); }
      catch (e) { throw new Error('No internet connection to the shared database'); }
      if (!res.ok) {
        var msg = '';
        try { var j = await res.json(); msg = j.message || j.error || ''; } catch (e) { /* ignore */ }
        throw new Error(msg || ('Server error ' + res.status));
      }
      return res;
    }

    var TABLE = BASE + '/rest/v1/ww_docs';

    async function fetchCollection(name) {
      var res = await call(TABLE + '?select=id,data&collection=eq.' + encodeURIComponent(name),
        { headers: headers({}) });
      var rows = await res.json();
      return rows.map(function (r) { return { id: r.id, data: r.data || {} }; });
    }

    function toSnap(rows) {
      return {
        docs: rows.map(function (r) {
          return { id: r.id, data: function () { return clone(r.data); } };
        })
      };
    }

    async function refresh(name) {
      var rows = await fetchCollection(name);
      cache[name] = rows;
      var sig = JSON.stringify(rows);
      listeners.forEach(function (l) {
        if (l.name === name && l.sig !== sig) {
          l.sig = sig;
          try { l.fn(toSnap(rows)); } catch (e) { /* ignore listener errors */ }
        }
      });
    }

    function refreshAll() {
      var names = {};
      listeners.forEach(function (l) { names[l.name] = 1; });
      return Promise.all(Object.keys(names).map(function (n) { return refresh(n).catch(function () {}); }));
    }

    // live updates: poll while the tab is visible, and refresh the moment it is shown again
    setInterval(function () { if (!document.hidden) refreshAll(); }, POLL_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshAll(); });
    window.addEventListener('online', refreshAll);

    async function upsert(name, id, data) {
      await call(TABLE + '?on_conflict=collection,id', {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({ collection: name, id: id, data: clone(data), updated_at: new Date().toISOString() })
      });
      await refresh(name).catch(function () {});
    }

    async function getDoc(name, id) {
      var res = await call(TABLE + '?select=data&collection=eq.' + encodeURIComponent(name) + '&id=eq.' + encodeURIComponent(id),
        { headers: headers({}) });
      var rows = await res.json();
      return rows[0] ? rows[0].data : undefined;
    }

    return {
      user: { canEdit: async function () { return true; } }, // everyone can add, edit and delete

      db: {
        collection: function (name) {
          return {
            onSnapshot: function (ok, fail) {
              var l = { name: name, fn: ok, sig: null };
              listeners.push(l);
              refresh(name).catch(function (e) { if (fail) fail(e); });
              return function () { listeners = listeners.filter(function (x) { return x !== l; }); };
            },
            add: async function (data) {
              var id = newId();
              await upsert(name, id, data);
              return { id: id };
            },
            doc: function (id) {
              return {
                get: async function () {
                  var d = await getDoc(name, id);
                  return { id: id, exists: d !== undefined, data: function () { return d === undefined ? undefined : clone(d); } };
                },
                set: async function (data) { await upsert(name, id, data); },
                update: async function (data) {
                  var cur = (await getDoc(name, id)) || {};
                  await upsert(name, id, Object.assign({}, cur, clone(data)));
                },
                delete: async function () {
                  await call(TABLE + '?collection=eq.' + encodeURIComponent(name) + '&id=eq.' + encodeURIComponent(id), {
                    method: 'DELETE', headers: headers({ Prefer: 'return=minimal' })
                  });
                  await refresh(name).catch(function () {});
                }
              };
            }
          };
        }
      },

      assets: {
        upload: async function (file) {
          var ext = (file.name && file.name.indexOf('.') > -1) ? file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) : '';
          var id = newId() + (ext ? '.' + ext : '');
          await call(BASE + '/storage/v1/object/' + BUCKET + '/' + encodeURIComponent(id), {
            method: 'POST',
            headers: headers({ 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false', 'cache-control': 'max-age=31536000' }),
            body: file
          });
          return { id: id };
        },
        delete: async function (id) {
          try {
            await call(BASE + '/storage/v1/object/' + BUCKET + '/' + encodeURIComponent(id), { method: 'DELETE', headers: headers({}) });
          } catch (e) { /* file may already be gone */ }
        }
      },

      assetUrl: function (id) {
        return BASE + '/storage/v1/object/public/' + BUCKET + '/' + encodeURIComponent(id);
      },
      ready: Promise.resolve()
    };
  }

  /* =====================================================================
   *  DEVICE-ONLY FALLBACK (used only when Supabase is not configured)
   * ===================================================================== */
  function localApi() {
    var LS_KEY = 'ww_db_v1', IDB_NAME = 'ww_assets_v1', IDB_STORE = 'blobs';
    var mem = {}, useLS = true;

    function load() {
      if (!useLS) return mem;
      try { var raw = localStorage.getItem(LS_KEY); mem = raw ? JSON.parse(raw) || {} : {}; }
      catch (e) { useLS = false; }
      return mem;
    }
    function save() {
      if (!useLS) return;
      try { localStorage.setItem(LS_KEY, JSON.stringify(mem)); } catch (e) { useLS = false; }
    }

    var listeners = [];
    function snapshot(name) {
      var col = load()[name] || {};
      return Object.keys(col).map(function (id) {
        var data = col[id];
        return { id: id, data: function () { return clone(data); } };
      });
    }
    function notify(name) {
      listeners.forEach(function (l) {
        if (!name || l.name === name) { try { l.fn({ docs: snapshot(l.name) }); } catch (e) { /* ignore */ } }
      });
    }
    window.addEventListener('storage', function (e) { if (e.key === LS_KEY) { load(); notify(); } });

    var urls = {}, memBlobs = {}, dbPromise = null;
    function openIDB() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise(function (resolve) {
        try {
          var req = indexedDB.open(IDB_NAME, 1);
          req.onupgradeneeded = function () { req.result.createObjectStore(IDB_STORE); };
          req.onsuccess = function () { resolve(req.result); };
          req.onerror = function () { resolve(null); };
          req.onblocked = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
      return dbPromise;
    }
    function tx(db, mode, fn) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(IDB_STORE, mode), out = fn(t.objectStore(IDB_STORE));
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

    return {
      user: { canEdit: async function () { return true; } },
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
              var id = newId(); load();
              (mem[name] = mem[name] || {})[id] = clone(data);
              save(); notify(name); return { id: id };
            },
            doc: function (id) {
              return {
                get: async function () {
                  var d = (load()[name] || {})[id];
                  return { id: id, exists: !!d, data: function () { return d ? clone(d) : undefined; } };
                },
                set: async function (data) { load(); (mem[name] = mem[name] || {})[id] = clone(data); save(); notify(name); },
                update: async function (data) {
                  load(); var col = (mem[name] = mem[name] || {});
                  col[id] = Object.assign({}, col[id] || {}, clone(data)); save(); notify(name);
                },
                delete: async function () { load(); if (mem[name]) delete mem[name][id]; save(); notify(name); }
              };
            }
          };
        }
      },
      assets: {
        upload: async function (file) {
          await assetsReady;
          var id = newId(), db = await openIDB();
          if (db) { try { await tx(db, 'readwrite', function (s) { return s.put(file, id); }); } catch (e) { memBlobs[id] = file; } }
          else { memBlobs[id] = file; }
          urls[id] = URL.createObjectURL(file);
          return { id: id };
        },
        delete: async function (id) {
          var db = await openIDB();
          if (db) { try { await tx(db, 'readwrite', function (s) { return s.delete(id); }); } catch (e) { /* ignore */ } }
          delete memBlobs[id];
          if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; }
        }
      },
      assetUrl: function (id) { return urls[id] || ''; },
      ready: assetsReady
    };
  }

  /* ---------- install ---------- */
  var API = REMOTE ? remoteApi() : localApi();
  window.__wwAssetUrl = API.assetUrl;

  window.claude = {
    use: async function (name) {
      if (name === 'db' || name === 'assets') await API.ready; // media ready before first paint
      return name === 'user' ? API.user : (API[name] || null);
    }
  };

  /* warning bar when the shared database has not been connected yet */
  if (!REMOTE) {
    try { console.warn('Winter Whispers: shared database not configured (assets/js/config.js). Uploads stay on this device only.'); } catch (e) { /* ignore */ }
    document.addEventListener('DOMContentLoaded', function () {
      var bar = document.createElement('div');
      bar.setAttribute('role', 'status');
      bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;padding:8px 14px;font:600 13px/1.4 system-ui,sans-serif;text-align:center;background:#b3261e;color:#fff';
      bar.textContent = 'Shared database not connected: uploads on this device are NOT visible to others. See README.md (Supabase setup).';
      document.body.appendChild(bar);
    });
  }
})();
