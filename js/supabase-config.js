/* =========================================================================
 * KINU SUPABASE CONFIG + CLIENT
 * Credentials live in this file on purpose (no .env file).
 * Fill the two values below, then set enabled: true.
 *
 * Steps:
 *  1. Supabase Dashboard -> Project Settings -> API
 *  2. Copy "Project URL"      -> url
 *  3. Copy "anon public key"  -> anonKey
 *  4. Set enabled: true
 *  5. Run sql/001..003 files in the SQL Editor first.
 * ========================================================================= */

window.SUPABASE_CONFIG = {
  url: "https://nxsznftfjmkjlgjxbaic.supabase.co",
  anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im54c3puZnRmam1ramxnanhiYWljIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMTMyNTcsImV4cCI6MjExMTc4OTI1N30.rm6AFj3bWdqQ7jWo_ryL4VjVp6E_2RJtelwBSSvVnto",
  enabled: true,

  // How often the store snapshot may push (ms). Reads are never throttled.
  pushThrottleMs: 2500,
  // Table names must match sql/001_schema.sql
  tables: {
    state: "store_state",
    products: "products",
    orders: "orders",
    siteConfig: "site_config",
    activity: "admin_activity",
    deviceState: "device_state",
    visitorLogs: "visitor_logs"
  }
};

(function () {
  "use strict";

  const CFG = window.SUPABASE_CONFIG;
  const sync = {
    lastSyncAt: 0,
    lastPushAt: 0,
    lastError: "",
    lastMessage: "",
    online: false
  };

  function isReady() {
    if (!CFG || CFG.enabled !== true) return false;
    if (!CFG.url || !CFG.anonKey) return false;
    if (/YOUR-PROJECT-REF|YOUR-SUPABASE/i.test(CFG.url + CFG.anonKey)) return false;
    return /^https?:\/\//.test(CFG.url);
  }

  function endpoint(table, query) {
    const base = String(CFG.url).replace(/\/+$/, "") + "/rest/v1/" + encodeURIComponent(table);
    return query ? base + "?" + query : base;
  }

  function headers(extra) {
    return Object.assign(
      {
        apikey: CFG.anonKey,
        Authorization: "Bearer " + CFG.anonKey,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      extra || {}
    );
  }

  async function request(method, table, opts) {
    opts = opts || {};
    if (!isReady()) throw new Error("Supabase not configured");
    const response = await fetch(endpoint(table, opts.query), {
      method: method,
      headers: headers(opts.headers),
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(method + " " + table + " -> " + response.status + " " + text.slice(0, 240));
    }
    if (response.status === 204) return null;
    const type = response.headers.get("content-type") || "";
    return type.includes("json") ? response.json() : null;
  }

  async function health() {
    if (!isReady()) return { ok: false, reason: "disabled" };
    const started = Date.now();
    try {
      // One-row probe proves URL + key + RLS in a single call.
      const rows = await request("GET", CFG.tables.siteConfig, {
        query: "select=id&limit=1"
      });
      sync.online = true;
      sync.lastError = "";
      sync.lastMessage = "Connected (" + (Date.now() - started) + "ms)";
      return { ok: true, ms: Date.now() - started, rows: rows ? rows.length : 0 };
    } catch (error) {
      sync.online = false;
      sync.lastError = String(error.message || error);
      sync.lastMessage = "Connection failed";
      return { ok: false, error: sync.lastError };
    }
  }

  /* ---------------------------------------------------------------------
   * STATE ROW: the whole client snapshot lives in one jsonb row (id='current')
   * ------------------------------------------------------------------- */

  async function pullSnapshot() {
    if (!isReady()) return null;
    try {
      const rows = await request("GET", CFG.tables.state, {
        query: "select=data,updated_at&id=eq.current&limit=1"
      });
      if (!Array.isArray(rows) || !rows.length || !rows[0].data) return null;
      sync.online = true;
      sync.lastSyncAt = Date.now();
      sync.lastError = "";
      return rows[0].data;
    } catch (error) {
      sync.online = false;
      sync.lastError = String(error.message || error);
      return null;
    }
  }

  async function pushSnapshot(snapshot, opts) {
    opts = opts || {};
    if (!isReady() || !snapshot) return false;
    const now = Date.now();
    if (!opts.force && now - sync.lastPushAt < (CFG.pushThrottleMs || 0)) return false;
    sync.lastPushAt = now;
    try {
      const stamp = new Date().toISOString();
      await request("POST", CFG.tables.state, {
        body: [{ id: "current", data: snapshot, updated_at: stamp }],
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" }
      });

      // Normalized rows for the analytics / stock tabs.
      if (Array.isArray(snapshot.products)) {
        const rows = snapshot.products.map((product) => ({
          id: Number(product.id),
          name: String(product.name || ""),
          category: String(product.category || ""),
          base_price: Number(product.basePrice) || 0,
          in_stock: product.inStock !== false,
          is_featured: !!product.featured,
          is_new: !!product.isNew,
          badge: String(product.badge || ""),
          images: Array.isArray(product.images) ? product.images : [],
          data: product,
          updated_at: stamp
        })).filter((row) => Number.isFinite(row.id) && row.id > 0);
        if (rows.length) {
          await request("POST", CFG.tables.products, {
            body: rows,
            headers: { Prefer: "resolution=merge-duplicates,return=minimal" }
          });
        }
      }

      if (Array.isArray(snapshot.placedOrders)) {
        const rows = snapshot.placedOrders
          .map((order) => {
            const id = order.orderId || order.id;
            if (!id) return null;
            const customer = order.customer || {};
            const items = Array.isArray(order.items) ? order.items : [];
            return {
              order_id: String(id),
              customer_name: String(customer.fullName || order.customerName || ""),
              phone: String(customer.phone || ""),
              city: String(customer.city || ""),
              status: String(order.status || "placed"),
              subtotal: Number(order.subtotal) || 0,
              shipping: Number(order.shipping) || 0,
              grand_total: Number(order.grandTotal) || Number(order.total) || 0,
              item_count: items.length,
              data: order,
              created_at: order.createdAt || stamp,
              updated_at: stamp
            };
          })
          .filter(Boolean);
        if (rows.length) {
          await request("POST", CFG.tables.orders, {
            body: rows,
            headers: { Prefer: "resolution=merge-duplicates,return=minimal" }
          });
        }
      }

      if (snapshot.siteConfig) {
        await request("POST", CFG.tables.siteConfig, {
          body: [{ id: 1, data: snapshot.siteConfig, updated_at: stamp }],
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" }
        });
      }

      sync.online = true;
      sync.lastSyncAt = Date.now();
      sync.lastError = "";
      sync.lastMessage = "Pushed " + new Date().toLocaleTimeString();
      return true;
    } catch (error) {
      sync.online = false;
      sync.lastError = String(error.message || error);
      sync.lastMessage = "Push failed";
      return false;
    }
  }

  /* ---------------------------------------------------------------------
   * ADMIN ACTIVITY LOG
   * ------------------------------------------------------------------- */

  const localActivityKey = "kinu-admin-activity";

  function readLocalActivity() {
    try {
      const raw = localStorage.getItem(localActivityKey);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (error) {
      return [];
    }
  }

  function logActivity(action, entity, entityId, detail) {
    const entry = {
      action: String(action || "action"),
      entity: String(entity || ""),
      entityId: String(entityId || ""),
      detail: detail || {},
      at: new Date().toISOString()
    };
    try {
      const list = readLocalActivity();
      list.unshift(entry);
      localStorage.setItem(localActivityKey, JSON.stringify(list.slice(0, 200)));
    } catch (error) {}
    if (isReady()) {
      request("POST", CFG.tables.activity, {
        body: [{
          actor: "owner",
          action: entry.action,
          entity: entry.entity,
          entity_id: entry.entityId,
          detail: entry.detail,
          created_at: entry.at
        }],
        headers: { Prefer: "return=minimal" }
      }).catch(() => {});
    }
    return entry;
  }

  async function fetchActivity(limit) {
    const local = readLocalActivity();
    if (!isReady()) return local;
    try {
      const rows = await request("GET", CFG.tables.activity, {
        query: "select=action,entity,entity_id,detail,created_at&order=created_at.desc&limit=" + (limit || 60)
      });
      const remote = (rows || []).map((row) => ({
        action: row.action,
        entity: row.entity || "",
        entityId: row.entity_id || "",
        detail: row.detail || {},
        at: row.created_at
      }));
      const seen = new Set(remote.map((row) => row.at + "|" + row.action + "|" + row.entityId));
      const onlyLocal = local.filter((row) => !seen.has(row.at + "|" + row.action + "|" + row.entityId));
      return remote.concat(onlyLocal).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, limit || 60);
    } catch (error) {
      sync.lastError = String(error.message || error);
      return local;
    }
  }

  async function fetchMetrics() {
    if (!isReady()) return null;
    try {
      const [orders, products, reviews, complaints, bulk] = await Promise.all([
        request("GET", CFG.tables.orders, { query: "select=order_id,status,grand_total,created_at" }),
        request("GET", CFG.tables.products, { query: "select=id,name,category,in_stock,base_price" }),
        request("GET", "reviews", { query: "select=id,rating,verified" }),
        request("GET", "complaints", { query: "select=id,status" }),
        request("GET", "bulk_inquiries", { query: "select=id,status" })
      ]);
      return {
        orders: orders || [],
        products: products || [],
        reviews: reviews || [],
        complaints: complaints || [],
        bulk: bulk || []
      };
    } catch (error) {
      sync.lastError = String(error.message || error);
      return null;
    }
  }

  async function logVisitor(event) {
    if (!isReady()) return;
    try {
      await request("POST", CFG.tables.visitorLogs, {
        body: [Object.assign({ event_type: "event" }, event)],
        headers: { Prefer: "return=minimal" }
      });
    } catch (error) {}
  }

  window.KINUSUPA = {
    config: CFG,
    state: sync,
    isReady: isReady,
    health: health,
    pullSnapshot: pullSnapshot,
    pushSnapshot: pushSnapshot,
    logActivity: logActivity,
    fetchActivity: fetchActivity,
    fetchMetrics: fetchMetrics,
    logVisitor: logVisitor,
    raw: request
  };
})();
