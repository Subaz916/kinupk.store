    function safeExternalURL(value) {
      try {
        const url = new URL(String(value || ""));
        return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
      } catch (error) {
        return "";
      }
    }

    function dataURLToFile(dataURL, fallbackName = "image.webp") {
      const parts = String(dataURL).split(",");
      const meta = parts[0] || "";
      const mime = (meta.match(/data:([^;]+)/) || [null, "image/webp"])[1];
      const binary = atob(parts[1] || "");
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const subtype = mime.split("/")[1].split("+")[0].replace("jpeg", "jpg");
      const name = String(fallbackName || "image").replace(/\.[^.]+$/, "") + "." + subtype;
      return new File([bytes], name, { type: mime });
    }

    async function imageFileToURL(file, maxSize = 1000, outputType = "image/webp", quality = 0.7, folder = "products") {
      if (!file || !file.type.startsWith("image/")) {
        showToast("Choose an image file.");
        return null;
      }
      if (file.size > 12 * 1024 * 1024) {
        showToast("Image too large. Use under 12MB.");
        return null;
      }

      const original = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const compressed = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          if (outputType === "image/jpeg") {
            ctx.fillStyle = "#FFFDF8";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL(outputType, quality));
        };
        img.onerror = () => resolve(original);
        img.src = original;
      });

      return compressed;
    }

    async function dataURLToPublicURL(url, folder) {
      return url;
    }

    async function compressImageURL(url, maxSize = 1000, quality = 0.7) {
      if (!url || typeof url !== "string" || !url.startsWith("data:image/") || url.startsWith("data:image/svg")) return url;
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/webp", quality));
        };
        img.onerror = () => resolve(url);
        img.src = url;
      });
    }

    async function optimizeStoreImages() {
      const button = document.getElementById("admin-optimize-images-btn");
      const originalHTML = button.innerHTML;
      button.disabled = true;
      button.innerHTML = "<span>Optimizing images...</span>";
      const before = JSON.stringify(getStoreStateSnapshot()).length;

      try {
        const optimizedProducts = [];
        for (const product of PRODUCTS) {
          const copy = JSON.parse(JSON.stringify(product));
          copy.images = await Promise.all((copy.images || []).map((url) => compressImageURL(url)));
          optimizedProducts.push(copy);
        }
        saveProducts(optimizedProducts);

        const next = JSON.parse(JSON.stringify(siteConfig));
        for (const category of next.categories || []) category.image = await compressImageURL(category.image);
        for (const slide of next.slides || []) slide.image = await compressImageURL(slide.image);
        next.favicon = await compressImageURL(next.favicon);
        saveSiteConfig(next);

        const after = JSON.stringify(getStoreStateSnapshot()).length;
        renderAllAdmin();
        showToast(`Images optimized. Data ${before} → ${after} chars.`);
      } catch (error) {
        showToast("Image optimization failed.");
      } finally {
        button.disabled = false;
        button.innerHTML = originalHTML;
      }
    }

    async function migrateStoreImagesToBucket() {
      const button = document.getElementById("admin-migrate-images-btn");
      const originalHTML = button.innerHTML;
      button.disabled = true;
      button.innerHTML = "<span>Moving images to bucket...</span>";
      const before = JSON.stringify(getStoreStateSnapshot()).length;
      let moved = 0;

      try {
        const migratedProducts = [];
        for (const product of PRODUCTS) {
          const copy = JSON.parse(JSON.stringify(product));
          const images = [];
          for (const url of copy.images || []) {
            const nextURL = await dataURLToPublicURL(url, "products");
            if (nextURL !== url) moved += 1;
            images.push(nextURL);
          }
          copy.images = images;
          migratedProducts.push(copy);
        }
        saveProducts(migratedProducts);

        const next = JSON.parse(JSON.stringify(siteConfig));
        for (const category of next.categories || []) {
          const nextURL = await dataURLToPublicURL(category.image, "categories");
          if (nextURL !== category.image) moved += 1;
          category.image = nextURL;
        }
        for (const slide of next.slides || []) {
          const nextURL = await dataURLToPublicURL(slide.image, "sliders");
          if (nextURL !== slide.image) moved += 1;
          slide.image = nextURL;
        }
        const nextFavicon = await dataURLToPublicURL(next.favicon, "brand");
        if (nextFavicon !== next.favicon) moved += 1;
        next.favicon = nextFavicon;
        saveSiteConfig(next);

        if (typeof persistStore === "function") await persistStore();
        const after = JSON.stringify(getStoreStateSnapshot()).length;
        renderAllAdmin();
        showToast(`Moved ${moved} images to bucket. Data ${before} → ${after} chars.`);
      } catch (error) {
        showToast("Bucket migration failed.");
      } finally {
        button.disabled = false;
        button.innerHTML = originalHTML;
      }
    }

    function adminThumbHTML(url, removeHandler, alt) {
      const button = removeHandler
        ? `<button type="button" onclick="${removeHandler}" aria-label="Remove image"><i class="fa-solid fa-xmark"></i></button>`
        : "";
      return `<div class="admin-thumb"><img src="${escapeHTML(url)}" alt="${escapeHTML(alt)}" />${button}</div>`;
    }

    function setSinglePreview(id, url, label, removeHandler) {
      document.getElementById(id).innerHTML = url
        ? adminThumbHTML(url, removeHandler, label)
        : `<div class="admin-upload-empty">No ${label.toLowerCase()} uploaded yet.</div>`;
    }

    function renderProductUploads() {
      const urls = document.getElementById("product-images").value.split("\n").map((url) => url.trim()).filter(Boolean);
      document.getElementById("product-upload-previews").innerHTML = urls.length
        ? urls.map((url, idx) => adminThumbHTML(url, `removeProductImage(${idx})`, `Product image ${idx + 1}`)).join("")
        : '<div class="admin-upload-empty">No product images uploaded yet.</div>';
    }

    function removeProductImage(idx) {
      const urls = document.getElementById("product-images").value.split("\n").map((url) => url.trim()).filter(Boolean);
      urls.splice(idx, 1);
      document.getElementById("product-images").value = urls.join("\n");
      renderProductUploads();
    }

    async function handleProductImageUpload(input) {
      const files = [...input.files];
      if (!files.length) return;
      showToast("Converting images to URLs...");
      const current = document.getElementById("product-images").value.split("\n").map((url) => url.trim()).filter(Boolean);
      for (const file of files) {
        if (current.length >= 6) {
          showToast("Maximum 6 product images.");
          break;
        }
        const url = await imageFileToURL(file, 1000, "image/webp", 0.7);
        if (url) current.push(url);
      }
      document.getElementById("product-images").value = current.join("\n");
      renderProductUploads();
      input.value = "";
      showToast("Product images saved as URLs.");
    }

    async function handleCategoryImageUpload(input) {
      const file = input.files[0];
      if (!file) return;
      const url = await imageFileToURL(file, 900, "image/webp", 0.7, "categories");
      if (!url) return;
      document.getElementById("category-image").value = url;
      setSinglePreview("category-image-preview", url, "Category image", "removeCategoryImage()");
      input.value = "";
      showToast("Category image saved as URL.");
    }

    function removeCategoryImage() {
      document.getElementById("category-image").value = "";
      setSinglePreview("category-image-preview", "", "Category image", "");
    }

    async function handleFaviconUpload(input) {
      const file = input.files[0];
      if (!file) return;
      const url = await imageFileToURL(file, 128, "image/png", 1);
      if (!url) return;
      document.getElementById("admin-favicon").value = url;
      setSinglePreview("admin-favicon-preview", url, "Favicon image", "removeFaviconImage()");
      input.value = "";
      showToast("Favicon saved as URL.");
    }

    function removeFaviconImage() {
      document.getElementById("admin-favicon").value = "";
      setSinglePreview("admin-favicon-preview", "", "Favicon image", "");
    }

    let adminUnlocked = false;
    let activeAdminTab = "dashboard";
    let visitorLogs = [];
    let visitorLogsLoading = false;
    let visitorLogsTimer = 0;
    let adminOrdersLiveTimer = 0;
    let adminOrdersLiveBusy = false;
    let adminOrdersLiveSince = 0;
    let adminOrdersLiveSeen = null;

    function mergeLiveOrders(rows) {
      if (!Array.isArray(rows) || !rows.length) return false;
      if (!adminOrdersLiveSeen) adminOrdersLiveSeen = new Set();
      const localIds = new Set(placedOrders.map((order) => order.orderId));
      const incoming = [];
      rows.forEach((row) => {
        const data = row && row.data;
        if (!data || typeof data !== "object") return;
        const orderId = String(data.orderId || row.order_id || "").trim();
        if (!orderId || localIds.has(orderId) || adminOrdersLiveSeen.has(orderId)) return;
        const created = Date.parse(row.created_at || data.createdAt || "");
        if (adminOrdersLiveSince && Number.isFinite(created) && created < adminOrdersLiveSince) return;
        incoming.push(Object.assign({}, data, { orderId }));
        adminOrdersLiveSeen.add(orderId);
      });
      if (!incoming.length) return false;
      placedOrders = incoming.concat(placedOrders);
      return true;
    }

    async function refreshAdminOrdersLive() {
      if (!adminUnlocked || document.hidden || adminOrdersLiveBusy) return;
      if (!window.KINUSUPA || !window.KINUSUPA.isReady()) return;
      adminOrdersLiveBusy = true;
      try {
        const since = new Date(Math.max(0, adminOrdersLiveSince - 2000)).toISOString();
        const rows = await window.KINUSUPA.raw("GET", "orders", {
          query: `select=order_id,data,created_at&created_at=gte.${encodeURIComponent(since)}&order=created_at.desc&limit=50`
        });
        if (mergeLiveOrders(rows || [])) {
          renderDashboard();
          renderAdminOrders();
          if (activeAdminTab === "analytics") renderAnalyticsTab();
        }
      } catch (error) {
        adminOrdersLiveBusy = false;
        return;
      }
      adminOrdersLiveBusy = false;
    }

    function startAdminOrdersLive() {
      stopAdminOrdersLive();
      if (!adminOrdersLiveSince) adminOrdersLiveSince = Date.now() - 60 * 60 * 1000;
      adminOrdersLiveTimer = window.setInterval(refreshAdminOrdersLive, 500);
      refreshAdminOrdersLive();
    }

    function stopAdminOrdersLive() {
      if (adminOrdersLiveTimer) clearInterval(adminOrdersLiveTimer);
      adminOrdersLiveTimer = 0;
      adminOrdersLiveBusy = false;
    }

    window.KinuAdminOrdersLive = { refresh: refreshAdminOrdersLive };

    function unlockAdmin() {
      adminUnlocked = true;
      document.getElementById("admin-login").classList.add("hidden");
      document.getElementById("admin-shell").classList.remove("hidden");
      renderAllAdmin();
      startAdminOrdersLive();
      if (window.KinuAdminNotifications) window.KinuAdminNotifications.onAdminUnlocked();
    }

    function lockAdmin() {
      adminUnlocked = false;
      stopVisitorLogsPolling();
      stopAdminOrdersLive();
      try { sessionStorage.removeItem("kinu-admin-session-password"); } catch (error) {}
      document.getElementById("admin-shell").classList.add("hidden");
      document.getElementById("admin-login").classList.remove("hidden");
    }

    function switchAdminTab(tab) {
      activeAdminTab = tab;
      document.querySelectorAll(".admin-tab").forEach((btn) => {
        const active = btn.dataset.tab === tab;
        btn.classList.toggle("bg-charcoal", active);
        btn.classList.toggle("text-ivory", active);
        btn.classList.toggle("bg-sand", !active);
        btn.classList.toggle("text-charcoal", !active);
      });
      document.querySelectorAll(".admin-panel").forEach((panel) => {
        panel.classList.toggle("hidden", panel.id !== `admin-tab-${tab}`);
      });
      if (tab === "logs") {
        loadVisitorLogs();
        startVisitorLogsPolling();
      } else {
        stopVisitorLogsPolling();
      }
      if (tab === "analytics") renderAnalyticsTab();
    }

    function startVisitorLogsPolling() {
      stopVisitorLogsPolling();
      visitorLogsTimer = window.setInterval(() => {
        if (!document.hidden && adminUnlocked && activeAdminTab === "logs") loadVisitorLogs();
      }, 15000);
    }

    function stopVisitorLogsPolling() {
      if (visitorLogsTimer) clearInterval(visitorLogsTimer);
      visitorLogsTimer = 0;
    }

    function adminStatCard(label, value, icon, tone, format, delay) {
      return `
        <div class="admin-card ${format === "currency" ? "admin-revenue-card" : "bg-sand/60"} p-4 rounded-2xl border border-charcoal/10 space-y-2" style="animation-delay:${delay}ms">
          <div class="flex items-center justify-between">
            <span class="text-[11px] uppercase tracking-wider text-muted">${label}</span>
            <i class="fa-solid ${icon} ${tone}"></i>
          </div>
          <p class="admin-number font-serif text-2xl font-semibold text-charcoal" data-count-value="${value}" data-count-format="${format}">0</p>
        </div>`;
    }

    function animateAdminNumbers() {
      document.querySelectorAll(".admin-panel:not(.hidden) [data-count-value]").forEach((el) => {
        const target = Number(el.dataset.countValue) || 0;
        const currency = el.dataset.countFormat === "currency";
        const startTime = performance.now();
        const duration = 900;

        function frame(now) {
          const progress = Math.min(1, (now - startTime) / duration);
          const eased = 1 - Math.pow(1 - progress, 3);
          const value = target * eased;
          el.textContent = currency ? formatPKR(value) : Math.round(value).toLocaleString("en-PK");
          if (progress < 1) requestAnimationFrame(frame);
        }

        requestAnimationFrame(frame);
      });
    }

    function renderSalesGraph() {
      const orders = [...placedOrders].reverse().slice(-7);
      const max = Math.max(1, ...orders.map((order) => order.grandTotal));
      document.getElementById("sales-graph").innerHTML = orders.length ? `
        <div class="flex h-56 items-end gap-2 sm:gap-4 overflow-x-auto pb-2">
          ${orders.map((order, idx) => {
            const height = Math.max(6, (order.grandTotal / max) * 100);
            const color = getOrderStatusIndex(order) >= 5 ? "bg-emerald-700" : "bg-terracotta";
            const label = order.orderId.replace(/^KINU-\d{4}-/, "").replace(/^LBARS-/, "").replace(/^LB-AS-\d{4}-/, "");
            return `
              <div class="admin-card min-w-16 flex-1 h-full flex flex-col justify-end items-center gap-2" style="animation-delay:${idx * 80}ms">
                <span class="admin-graph-value text-[9px] sm:text-[10px] font-semibold whitespace-nowrap">${formatPKR(order.grandTotal)}</span>
                <div class="admin-graph-bar w-full max-w-12 rounded-t-xl ${color}" style="height:0%" data-height="${height}%"></div>
                <span class="text-[9px] text-muted truncate max-w-16">${label}</span>
              </div>`;
          }).join("")}
        </div>` : '<div class="admin-card flex h-56 items-center justify-center text-sm text-muted">No orders yet.</div>';

      requestAnimationFrame(() => {
        document.querySelectorAll("#sales-graph .admin-graph-bar").forEach((bar) => {
          bar.style.height = bar.dataset.height;
        });
      });
    }

    function renderDashboard() {
      const summary = getSalesSummary();
      document.getElementById("dashboard-stats").innerHTML = [
        adminStatCard("Total Orders", summary.totalOrders, "fa-receipt", "text-terracotta", "number", 0),
        adminStatCard("Revenue", summary.revenue, "fa-hand-holding-dollar", "text-terracotta", "currency", 80),
        adminStatCard("Items Sold", summary.itemsSold, "fa-shirt", "text-terracotta", "number", 160),
        adminStatCard("Pending", summary.pending, "fa-clock", "text-amber-700", "number", 240)
      ].join("");
      animateAdminNumbers();
      renderSalesGraph();

      const maxQty = Math.max(1, ...summary.topProducts.map((item) => item.qty));
      document.getElementById("dashboard-top-products").innerHTML = summary.topProducts.length
        ? summary.topProducts.map((item, idx) => `
          <div class="admin-card space-y-1" style="animation-delay:${idx * 70}ms">
            <div class="flex justify-between text-xs"><span class="font-semibold truncate">${escapeHTML(item.name)}</span><span>${item.qty}</span></div>
            <div class="h-2 rounded-full bg-ivory overflow-hidden"><div class="admin-progress-bar h-full bg-terracotta rounded-full" style="width:0%" data-width="${(item.qty / maxQty) * 100}%"></div></div>
          </div>`).join("")
        : '<p class="text-xs text-muted">No sales yet.</p>';

      requestAnimationFrame(() => {
        document.querySelectorAll("#dashboard-top-products .admin-progress-bar").forEach((bar) => {
          bar.style.width = bar.dataset.width;
        });
      });

      document.getElementById("dashboard-recent-orders").innerHTML = placedOrders.slice(0, 5).map((order, idx) => `
        <div class="admin-card flex items-center justify-between gap-3 text-xs border-b border-charcoal/10 pb-2" style="animation-delay:${idx * 60}ms">
          <div class="min-w-0">
            <p class="font-mono font-bold text-terracotta truncate">${order.orderId}</p>
            <p class="text-muted truncate">${escapeHTML(order.customer.fullName)}</p>
          </div>
          <p class="font-semibold shrink-0">${formatPKR(order.grandTotal)}</p>
        </div>`).join("") || '<p class="text-xs text-muted">No orders yet.</p>';
    }

    function visitorLogTime(value) {
      const date = new Date(value || "");
      if (Number.isNaN(date.getTime())) return "—";
      return date.toLocaleString("en-PK", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      });
    }

    function countLogValues(events, field, prefix = "") {
      const counts = new Map();
      events.forEach((event) => {
        const label = String(event[field] || "Unknown");
        if (label === "Unknown") return;
        const key = label.toLowerCase();
        const row = counts.get(key) || { label: `${prefix}${label}`, count: 0 };
        row.count += 1;
        counts.set(key, row);
      });
      return [...counts.values()].sort((a, b) => b.count - a.count);
    }

    function countUniqueCountries(events) {
      const counts = new Map();
      events.forEach((event) => {
        const key = String(event.country_code || event.country || "").toUpperCase();
        if (!key) return;
        const row = counts.get(key) || { label: event.country || key, ids: new Set() };
        row.ids.add(String(event.device_id || event.session_id || event.id || key));
        counts.set(key, row);
      });
      return [...counts.values()]
        .map((row) => ({ label: row.label, count: row.ids.size }))
        .sort((a, b) => b.count - a.count);
    }

    function renderLogBars(hostId, rows, emptyText) {
      const host = document.getElementById(hostId);
      if (!host) return;
      if (!rows.length) {
        host.innerHTML = `<p class="text-xs text-muted">${escapeHTML(emptyText)}</p>`;
        return;
      }
      const max = Math.max(1, ...rows.map((row) => row.count));
      host.innerHTML = rows.slice(0, 10).map((row, idx) => `
        <div class="space-y-1" style="animation-delay:${idx * 60}ms">
          <div class="flex justify-between gap-2 text-xs">
            <span class="font-semibold truncate">${escapeHTML(row.label)}</span>
            <span class="shrink-0 text-muted">${row.count}</span>
          </div>
          <div class="h-2 rounded-full bg-ivory overflow-hidden"><div class="admin-progress-bar h-full bg-terracotta rounded-full" style="width:0%" data-width="${(row.count / max) * 100}%"></div></div>
        </div>`).join("");
      requestAnimationFrame(() => {
        host.querySelectorAll(".admin-progress-bar").forEach((bar) => {
          bar.style.width = bar.dataset.width;
        });
      });
    }

    function renderLogEvents(events) {
      const host = document.getElementById("logs-events");
      if (!host) return;
      if (!events.length) {
        host.innerHTML = `<p class="text-xs text-muted">Visitor logs are disabled.</p>`;
        return;
      }
      const eventLabels = {
        visit: "Visit",
        heartbeat: "Active",
        product_view: "Product View"
      };
      host.innerHTML = `
        <table class="w-full min-w-[760px] text-left text-xs">
          <thead class="text-[10px] uppercase tracking-wider text-muted">
            <tr>
              <th class="py-2 pr-3">Time</th>
              <th class="py-2 pr-3">Event</th>
              <th class="py-2 pr-3">Visitor</th>
              <th class="py-2 pr-3">Product / Page</th>
              <th class="py-2 pr-3">Location</th>
              <th class="py-2 pr-3">Device</th>
              <th class="py-2">Referrer</th>
            </tr>
          </thead>
          <tbody>
            ${events.slice(0, 80).map((event) => {
              const location = [event.city, event.country || event.country_code].filter(Boolean).join(", ") || "Unknown";
              const device = [event.device_type, event.browser, event.os].filter(Boolean).join(" / ") || "Unknown";
              return `
                <tr class="border-t border-charcoal/10 align-top">
                  <td class="py-2 pr-3 whitespace-nowrap">${escapeHTML(visitorLogTime(event.occurred_at))}</td>
                  <td class="py-2 pr-3 font-semibold">${escapeHTML(eventLabels[event.event_type] || event.event_type || "Event")}</td>
                  <td class="py-2 pr-3 font-mono">${escapeHTML(String(event.device_id || "").slice(0, 8) || "—")}</td>
                  <td class="py-2 pr-3">${escapeHTML(event.product_name || event.product_id || event.page || event.path || "—")}</td>
                  <td class="py-2 pr-3">${escapeHTML(location)}</td>
                  <td class="py-2 pr-3">${escapeHTML(device)}</td>
                  <td class="py-2">${escapeHTML(event.referrer || "Direct")}</td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>`;
    }

    function renderVisitorLogs() {
      const now = Date.now();
      const recentEvents = visitorLogs.filter((event) => now - Date.parse(event.occurred_at || "") < 120000);
      const todayEvents = visitorLogs.filter((event) => now - Date.parse(event.occurred_at || "") < 86400000);
      const liveIds = new Set(recentEvents.map((event) => event.device_id || event.session_id).filter(Boolean));
      const todayIds = new Set(todayEvents.map((event) => event.device_id || event.session_id).filter(Boolean));
      const productViews = visitorLogs.filter((event) => event.event_type === "product_view");
      const pages = new Set(visitorLogs.map((event) => event.path || event.page).filter(Boolean));

      const statsHost = document.getElementById("logs-stats");
      if (statsHost) {
        statsHost.innerHTML = [
          { label: "Live Visitors", value: liveIds.size, icon: "fa-users", tone: "text-emerald-700" },
          { label: "Visitors Today", value: todayIds.size, icon: "fa-user-clock", tone: "text-terracotta" },
          { label: "Product Views", value: productViews.length, icon: "fa-eye", tone: "text-terracotta" },
          { label: "Pages Tracked", value: pages.size, icon: "fa-diagram-project", tone: "text-amber-700" }
        ].map((item) => `
          <div class="admin-card bg-sand/60 p-4 rounded-2xl border border-charcoal/10 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] uppercase tracking-wider text-muted">${item.label}</span>
              <i class="fa-solid ${item.icon} ${item.tone}"></i>
            </div>
            <p class="font-serif text-2xl font-semibold text-charcoal">${item.value.toLocaleString("en-PK")}</p>
          </div>`).join("");
      }

      const productCounts = new Map();
      productViews.forEach((event) => {
        const key = String(event.product_id || event.product_name || "");
        if (!key) return;
        const row = productCounts.get(key) || { label: event.product_name || `Product ${key}`, count: 0 };
        row.count += 1;
        productCounts.set(key, row);
      });
      renderLogBars("logs-top-products", [...productCounts.values()].sort((a, b) => b.count - a.count), "No product views yet.");
      renderLogBars("logs-countries", countUniqueCountries(visitorLogs), "No country data yet.");

      const deviceHost = document.getElementById("logs-devices");
      if (deviceHost) {
        const summary = [
          ...countLogValues(visitorLogs, "device_type", "Device: "),
          ...countLogValues(visitorLogs, "browser", "Browser: "),
          ...countLogValues(visitorLogs, "os", "OS: ")
        ].slice(0, 12);
        deviceHost.innerHTML = summary.length
          ? summary.map((row) => `
            <div class="admin-card p-3 rounded-xl flex items-center justify-between gap-2 text-xs">
              <span class="font-semibold truncate">${escapeHTML(row.label)}</span>
              <span class="text-muted">${row.count}</span>
            </div>`).join("")
          : '<p class="text-xs text-muted col-span-full">No device data yet.</p>';
      }

      renderLogEvents(visitorLogs);
    }

    async function loadVisitorLogs(announce = false) {
      if (visitorLogsLoading) return;
      visitorLogsLoading = true;
      const button = document.getElementById("logs-refresh-btn");
      const originalHTML = button ? button.innerHTML : "";
      if (button) {
        button.disabled = true;
        button.innerHTML = '<span>Loading logs...</span>';
      }
      try {
        visitorLogs = [];
        renderVisitorLogs();
        if (announce) showToast("Visitor logs are disabled.");
      } catch (error) {
        if (announce) showToast("Visitor logs failed to load.");
      } finally {
        visitorLogsLoading = false;
        if (button) {
          button.disabled = false;
          button.innerHTML = originalHTML;
        }
      }
    }

    function adminSetStatus(orderId, status) {
      if (setOrderStatus(orderId, status)) {
        renderAdminOrders();
        renderDashboard();
        showToast(`Status updated to ${status}.`);
      }
    }

    function adminDeleteOrder(orderId) {
      if (!confirm(`Delete order ${orderId} permanently? This cannot be undone.`)) return;
      if (!deleteOrder(orderId)) return;
      renderAllAdmin();
      showToast(`Order ${orderId} deleted.`);
    }

    function adminDeleteAllOrders() {
      if (!confirm("Delete all orders permanently from Supabase? This cannot be undone.")) return;
      const count = deleteAllOrders();
      if (count) logAdminAction("delete", "orders", "all", { count });
      renderAllAdmin();
      showToast(count ? `${count} orders deleted.` : "No orders to delete.");
    }

    function renderAdminOrders() {
      const filter = document.getElementById("admin-order-filter").value;
      const list = placedOrders.filter((order) => {
        if (filter === "pending") return !isCompletedOrder(order);
        if (filter === "delivered") return isCompletedOrder(order);
        return true;
      });

      document.getElementById("admin-orders-list").innerHTML = list.length ? list.map((order, idx) => `
        <div class="admin-card bg-sand/60 p-4 sm:p-5 rounded-2xl border border-charcoal/10 space-y-3" style="animation-delay:${idx * 60}ms">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="font-mono text-sm font-bold text-terracotta">${order.orderId}</p>
              <p class="text-xs text-muted">${order.orderDate} &bull; ${escapeHTML(order.customer.city)}</p>
              <p class="text-sm font-semibold">${formatPKR(order.grandTotal)}</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button onclick="sendCustomerWhatsApp('${order.orderId}')" class="px-3 py-2 rounded-full bg-emerald-800 text-white text-[11px] font-semibold"><i class="fa-brands fa-whatsapp mr-1"></i> Confirm to Customer</button>
              <a href="../pages/track-order.html?id=${order.orderId}" class="px-3 py-2 rounded-full bg-charcoal text-ivory text-[11px] font-semibold">View Tracking</a>
              <button onclick="adminDeleteOrder('${order.orderId}')" class="px-3 py-2 rounded-full bg-red-700 text-white text-[11px] font-semibold"><i class="fa-solid fa-trash mr-1"></i> Delete</button>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="admin-label">Order Status</label>
              <select onchange="adminSetStatus('${order.orderId}', this.value)" class="admin-input">
                ${getOrderStatusSteps(order).map((status) => `<option value="${status}" ${order.status === status ? "selected" : ""}>${status}</option>`).join("")}
              </select>
            </div>
            <div>
              <label class="admin-label">Customer</label>
              <p class="text-xs pt-2">${escapeHTML(order.customer.fullName)} &bull; ${escapeHTML(order.customer.phone)}</p>
            </div>
          </div>
          ${isOnlineTransferOrder(order) ? `
          <div class="p-3 rounded-xl border border-terracotta/25 bg-terracotta/5 flex flex-col sm:flex-row sm:items-center gap-3">
            <div class="min-w-0 flex-1">
              <p class="text-[11px] font-bold uppercase tracking-wider text-terracotta">Online Transfer - ${escapeHTML((order.payment && order.payment.provider) || "Payment")}</p>
              <p class="text-xs text-charcoal mt-0.5">${escapeHTML((order.payment && order.payment.accountTitle) || "KINU")} &bull; ${escapeHTML((order.payment && order.payment.accountNumber) || "No account set")}</p>
              <p class="text-[11px] text-muted">Payment status: ${escapeHTML((order.payment && order.payment.status) || "Pending")}</p>
            </div>
            ${order.payment && order.payment.screenshot ? `<a href="${order.payment.screenshot}" target="_blank" rel="noopener" class="shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-full bg-charcoal text-ivory text-[11px] font-semibold"><i class="fa-solid fa-image"></i> View Screenshot</a>` : '<span class="text-[11px] text-red-700 font-semibold">No screenshot attached</span>'}
          </div>` : ""}
        </div>`).join("") : '<p class="text-xs text-muted">No orders match this filter.</p>';
    }

    function renderBulkInquiries() {
      const host = document.getElementById("admin-bulk-list");
      if (!host) return;
      host.innerHTML = bulkInquiries.length ? bulkInquiries.map((inquiry, idx) => `
        <div class="admin-card bg-sand/60 p-4 sm:p-5 rounded-2xl border border-charcoal/10 space-y-3" style="animation-delay:${idx * 60}ms">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="font-mono text-sm font-bold text-terracotta">${escapeHTML(inquiry.id)}</p>
              <p class="text-xs text-muted">${escapeHTML(new Date(inquiry.inquiryDate).toLocaleString())} &bull; ${escapeHTML(inquiry.businessType)}</p>
              <p class="text-sm font-semibold">${escapeHTML(inquiry.shopName)}</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <select onchange="adminSetBulkInquiryStatus('${inquiry.id}', this.value)" class="px-3 py-2 text-xs bg-ivory border border-charcoal/15 rounded-xl">
                ${["New", "Contacted", "Closed"].map((status) => `<option value="${status}" ${inquiry.status === status ? "selected" : ""}>${status}</option>`).join("")}
              </select>
              <a href="https://wa.me/${normalizeWhatsAppNumber(inquiry.whatsapp || inquiry.phone)}" target="_blank" rel="noopener" class="px-3 py-2 rounded-full bg-emerald-800 text-white text-[11px] font-semibold"><i class="fa-brands fa-whatsapp mr-1"></i> WhatsApp</a>
              <button onclick="adminDeleteBulkInquiry('${inquiry.id}')" class="px-3 py-2 rounded-full bg-red-700 text-white text-[11px] font-semibold"><i class="fa-solid fa-trash mr-1"></i> Delete</button>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div><span class="font-semibold text-charcoal">Contact:</span> ${escapeHTML(inquiry.contactName)}</div>
            <div><span class="font-semibold text-charcoal">Phone:</span> ${escapeHTML(inquiry.phone)}</div>
            ${inquiry.storeUrl ? `<div class="sm:col-span-2"><span class="font-semibold text-charcoal">Store URL:</span> <a href="${escapeHTML(inquiry.storeUrl)}" target="_blank" rel="noopener" class="text-terracotta underline">${escapeHTML(inquiry.storeUrl)}</a></div>` : ""}
            <div class="sm:col-span-2"><span class="font-semibold text-charcoal">Receive:</span> ${escapeHTML(inquiry.receiveType || "Delivery")}${inquiry.deliveryMethod ? " &bull; " + escapeHTML(inquiry.deliveryMethod) : ""}${inquiry.pickupMethod ? " &bull; " + escapeHTML(inquiry.pickupMethod) : ""}${inquiry.pickupLocation ? " &bull; " + escapeHTML(inquiry.pickupLocation) : ""}${inquiry.pickupTiming ? " &bull; " + escapeHTML(inquiry.pickupTiming) : ""}</div>
            ${inquiry.receiveType === "Pickup" ? "" : `<div class="sm:col-span-2"><span class="font-semibold text-charcoal">Address:</span> ${escapeHTML(inquiry.address.street)}, ${escapeHTML(inquiry.address.city)}, ${escapeHTML(inquiry.address.state)}, ${escapeHTML(inquiry.address.pincode)}</div>`}
            <div class="sm:col-span-2"><span class="font-semibold text-charcoal">Products:</span> ${escapeHTML(getBulkInquiryItemSummary(inquiry))}</div>
            <div><span class="font-semibold text-charcoal">Pricing:</span> Owner will contact you</div>
            ${inquiry.notes ? `<div class="sm:col-span-2"><span class="font-semibold text-charcoal">Notes:</span> ${escapeHTML(inquiry.notes)}</div>` : ""}
          </div>
        </div>`).join("") : '<p class="text-xs text-muted">No bulk inquiries yet.</p>';
    }

    function renderComplaints() {
      const host = document.getElementById("admin-complaints-list");
      if (!host) return;
      const filterEl = document.getElementById("admin-complaint-filter");
      const filter = filterEl ? filterEl.value : "all";
      const list = complaints.filter((complaint) => filter === "all" || (complaint.status || "New") === filter);
      host.innerHTML = list.length ? list.map((complaint, idx) => `
        <div class="admin-card bg-sand/60 p-4 sm:p-5 rounded-2xl border border-charcoal/10 space-y-3" style="animation-delay:${idx * 60}ms">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="font-mono text-sm font-bold text-terracotta">${escapeHTML(complaint.id)}</p>
              <p class="text-xs text-muted">${escapeHTML(new Date(complaint.complaintDate).toLocaleString())} &bull; ${escapeHTML(complaint.type)}</p>
              <p class="text-sm font-semibold">${escapeHTML(complaint.subject)}</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <select onchange="adminSetComplaintStatus('${complaint.id}', this.value)" class="px-3 py-2 text-xs bg-ivory border border-charcoal/15 rounded-xl">
                ${["New", "In Review", "Resolved", "Closed"].map((status) => `<option value="${status}" ${(complaint.status || "New") === status ? "selected" : ""}>${status}</option>`).join("")}
              </select>
              <a href="https://wa.me/${normalizeWhatsAppNumber(complaint.phone)}" target="_blank" rel="noopener" class="px-3 py-2 rounded-full bg-emerald-800 text-white text-[11px] font-semibold"><i class="fa-brands fa-whatsapp mr-1"></i> WhatsApp</a>
              <button onclick="adminDeleteComplaint('${complaint.id}')" class="px-3 py-2 rounded-full bg-red-700 text-white text-[11px] font-semibold"><i class="fa-solid fa-trash mr-1"></i> Delete</button>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div><span class="font-semibold text-charcoal">Customer:</span> ${escapeHTML(complaint.fullName)}</div>
            <div><span class="font-semibold text-charcoal">Phone:</span> ${escapeHTML(complaint.phone)}</div>
            ${complaint.orderId ? `<div class="sm:col-span-2"><span class="font-semibold text-charcoal">Order ID:</span> ${escapeHTML(complaint.orderId)}</div>` : ""}
            <div class="sm:col-span-2"><span class="font-semibold text-charcoal">Details:</span> ${escapeHTML(complaint.details)}</div>
            ${safeExternalURL(complaint.photoUrl) ? `<div class="sm:col-span-2"><span class="font-semibold text-charcoal">Photo:</span> <a href="${escapeHTML(safeExternalURL(complaint.photoUrl))}" target="_blank" rel="noopener" class="text-terracotta underline">Open attachment</a></div>` : ""}
          </div>
        </div>`).join("") : '<p class="text-xs text-muted">No complaints match this filter.</p>';
    }

    function nextProductId() {
      return PRODUCTS.reduce((max, product) => Math.max(max, Number(product.id) || 0), 0) + 1;
    }

    function openAdminProductForm() {
      const idField = document.getElementById("product-id");
      if (!idField.value) idField.value = nextProductId();
      document.getElementById("admin-product-form-wrap").classList.remove("hidden");
      smoothScrollToElement(document.getElementById("admin-product-form-wrap"), 24);
    }

    function closeAdminProductForm() {
      document.getElementById("admin-product-form-wrap").classList.add("hidden");
      resetProductForm();
    }

    function resetProductForm() {
      document.getElementById("admin-product-form").reset();
      document.getElementById("product-featured").checked = false;
      document.getElementById("product-new").checked = false;
      document.getElementById("product-in-stock").checked = true;
      document.getElementById("product-images").value = "";
      renderProductUploads();
      renderAdminVariantGroups(null);
    }

    function editAdminProduct(idx) {
      const product = PRODUCTS[idx];
      if (!product) return;
      document.getElementById("product-id").value = product.id;
      document.getElementById("product-name").value = product.name;
      document.getElementById("product-category").value = product.category;
      document.getElementById("product-sku").value = product.sku;
      document.getElementById("product-base-price").value = product.basePrice;
      document.getElementById("product-compare-price").value = product.comparePrice;
      document.getElementById("product-badge").value = product.badge || "";
      document.getElementById("product-featured").checked = Boolean(product.featured);
      document.getElementById("product-new").checked = Boolean(product.isNew);
      document.getElementById("product-in-stock").checked = product.inStock !== false;
      document.getElementById("product-images").value = product.images.join("\n");
      document.getElementById("product-description").value = product.description;
      const info = product.productInfo || {};
      document.getElementById("product-fabric-text").value = info.craftText || "";
      document.getElementById("product-craft-points").value = (info.craftPoints || []).join(", ");
      renderAdminVariantGroups(product);
      renderProductUploads();
      switchAdminTab("products");
      openAdminProductForm();
    }

    function deleteAdminProduct(idx) {
      if (!confirm("Remove this product from the catalog?")) return;
      const next = PRODUCTS.filter((_, i) => i !== idx);
      saveProducts(next);
      renderAdminProducts();
      logAdminAction("delete", "product", String(PRODUCTS[idx].id), { name: PRODUCTS[idx].name });
      showToast("Product removed.");
    }

    const ADMIN_COLOR_PALETTE = ["#C2A382", "#1F1F1F", "#4A3525", "#E5DEC9", "#555B46", "#B8502B", "#2A2A2A", "#F0ECE1"];
    const ADMIN_VARIANT_KINDS = ["colors", "ages", "sizes", "packs"];

    function variantCode(label, idx) {
      const cleaned = String(label || "").replace(/[^A-Za-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
      const words = cleaned.split(" ").filter(Boolean);
      const code = words.length > 1 ? words.map((word) => word[0]).join("") : cleaned.slice(0, 3);
      return (code || `V${idx + 1}`).toUpperCase().slice(0, 4);
    }

    function blankVariantRow(kind) {
      return kind === "colors"
        ? { label: "", hex: "", price: "", code: "" }
        : { label: "", price: "", code: "" };
    }

    function variantPrefix(kind) {
      return String(kind || "").replace(/s$/, "");
    }

    function defaultAgeVariants() {
      return [
        { label: "1-2 Years", price: 0, code: "1-2Y" },
        { label: "3-4 Years", price: 0, code: "3-4Y" },
        { label: "5-6 Years", price: 0, code: "5-6Y" },
        { label: "7-8 Years", price: 0, code: "7-8Y" },
        { label: "9-10 Years", price: 0, code: "9-10Y" }
      ];
    }

    function defaultVariantRows(kind) {
      if (kind === "colors") return [{ label: "Default", hex: ADMIN_COLOR_PALETTE[0], price: 0, code: "DEF" }];
      if (kind === "sizes") return ["S", "M", "L", "XL"].map((label) => ({ label, price: 0, code: label }));
      if (kind === "packs") return ["Pack of 1", "Pack of 2", "Pack of 3"].map((label, idx) => ({ label, price: 0, code: `P${idx + 1}` }));
      return defaultAgeVariants();
    }

    function renderVariantTable(kind, rows = []) {
      const body = document.getElementById(`admin-${kind}-rows-body`);
      if (!body) return;
      const list = Array.isArray(rows) && rows.length ? rows : [blankVariantRow(kind)];
      const basePrice = Number(document.getElementById("product-base-price")?.value) || 0;
      const prefix = variantPrefix(kind);
      body.innerHTML = list.map((row, idx) => {
        const label = escapeHTML(row.label || row.name || "");
        const hasPrice = row.price !== undefined && row.price !== null && row.price !== "";
        const rowPrice = hasPrice ? Number(row.price) || 0 : basePrice + (Number(row.delta) || 0);
        const priceCell = `<td class="p-2"><input data-${prefix}-price="${idx}" type="number" value="${rowPrice > 0 ? rowPrice : ""}" placeholder="${basePrice || 0}" class="admin-input !px-2 !py-1.5 !text-xs" /></td>`;
        const codeCell = `<td class="p-2"><input data-${prefix}-code="${idx}" value="${escapeHTML(row.code || "")}" placeholder="STD" class="admin-input !px-2 !py-1.5 !text-xs" /></td>`;
        const labelCell = `<td class="p-2"><input data-${prefix}-label="${idx}" value="${label}" placeholder="Label" class="admin-input !px-2 !py-1.5 !text-xs" /></td>`;
        const cells = kind === "colors"
          ? `${labelCell}<td class="p-2"><input data-${prefix}-hex="${idx}" value="${escapeHTML(row.hex || "")}" placeholder="#C2A382" class="admin-input !px-2 !py-1.5 !text-xs" /></td>${priceCell}${codeCell}`
          : `${labelCell}${priceCell}${codeCell}`;
        return `<tr data-variant-row="${idx}" class="border-t border-charcoal/10">${cells}<td class="p-2"><button type="button" data-variant-remove="${kind}" data-index="${idx}" class="w-8 h-8 rounded-full hover:bg-red-700 hover:text-white text-muted" aria-label="Remove row"><i class="fa-solid fa-xmark"></i></button></td></tr>`;
      }).join("");
    }

    function getVariantRowsFromForm(kind) {
      const body = document.getElementById(`admin-${kind}-rows-body`);
      if (!body) return [];
      const prefix = variantPrefix(kind);
      return [...body.querySelectorAll("tr[data-variant-row]")].map((row, idx) => ({
        label: row.querySelector(`[data-${prefix}-label="${idx}"]`).value.trim(),
        hex: kind === "colors" ? row.querySelector(`[data-${prefix}-hex="${idx}"]`).value.trim() : "",
        price: row.querySelector(`[data-${prefix}-price="${idx}"]`).value.trim(),
        code: row.querySelector(`[data-${prefix}-code="${idx}"]`).value.trim()
      }));
    }

    function normalizeVariantRows(kind, rows) {
      return rows.filter((row) => row.label).map((row, idx) => {
        const normalized = {
          label: row.label,
          price: Math.max(0, Number(row.price) || 0),
          code: row.code || variantCode(row.label, idx)
        };
        if (kind === "colors") normalized.hex = row.hex || ADMIN_COLOR_PALETTE[idx % ADMIN_COLOR_PALETTE.length];
        return normalized;
      });
    }

    function getVariantGroupFromProduct(product, kind) {
      const type = variantPrefix(kind);
      if (!product) return null;
      if (Array.isArray(product.variantGroups)) {
        return product.variantGroups.find((group) => group.type === type) || null;
      }
      if (type === "age" && Array.isArray(product.ageVariants) && product.ageVariants.length) {
        return { type, options: product.ageVariants };
      }
      if (type === "color" && Array.isArray(product.colorVariants) && product.colorVariants.length) {
        return { type, options: product.colorVariants.map((option) => ({ ...option, label: option.label || option.name })) };
      }
      return null;
    }

    function renderAdminVariantGroups(product) {
      const master = document.getElementById("admin-variants-enabled");
      const container = document.getElementById("admin-variant-groups");
      const masterOn = product ? product.variantsEnabled !== false : true;
      if (master) master.checked = masterOn;
      if (container) container.classList.toggle("hidden", !masterOn);
      ADMIN_VARIANT_KINDS.forEach((kind) => {
        const group = getVariantGroupFromProduct(product, kind);
        const hasOptions = Boolean(group && group.options.length);
        const active = product ? hasOptions : kind === "ages";
        const toggle = document.querySelector(`[data-variant-group-toggle="${kind}"]`);
        const body = document.querySelector(`[data-variant-group-body="${kind}"]`);
        if (toggle) toggle.checked = active;
        if (body) body.classList.toggle("hidden", !active);
        renderVariantTable(kind, hasOptions ? group.options : defaultVariantRows(kind));
      });
    }

    function addVariantRow(kind) {
      const rows = getVariantRowsFromForm(kind);
      rows.push(blankVariantRow(kind));
      renderVariantTable(kind, rows);
      const body = document.getElementById(`admin-${kind}-rows-body`);
      if (body) {
        const input = body.querySelector("tr:last-child input");
        if (input) input.focus();
      }
    }

    function removeVariantRow(kind, idx) {
      const rows = getVariantRowsFromForm(kind);
      rows.splice(idx, 1);
      renderVariantTable(kind, rows);
    }

    function handleAdminTableClick(event) {
      const target = event.target;
      if (!target || typeof target.closest !== "function") return;
      const addVariant = target.closest("[data-add-variant]");
      if (addVariant) {
        addVariantRow(addVariant.dataset.addVariant);
        return;
      }
      const removeVariant = target.closest("[data-variant-remove]");
      if (removeVariant) {
        removeVariantRow(removeVariant.dataset.variantRemove, Number(removeVariant.dataset.index));
        return;
      }
      const addSize = target.closest("[data-add-size-row]");
      if (addSize) {
        addSizeRow();
        return;
      }
      const removeSize = target.closest("[data-size-remove]");
      if (removeSize) removeSizeRow(Number(removeSize.dataset.sizeRemove));
    }

    document.addEventListener("click", handleAdminTableClick);

    document.addEventListener("change", (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== "function") return;
      if (target.closest("#admin-variants-enabled")) {
        const container = document.getElementById("admin-variant-groups");
        if (container) container.classList.toggle("hidden", !target.checked);
        return;
      }
      const toggle = target.closest("[data-variant-group-toggle]");
      if (toggle) {
        const body = document.querySelector(`[data-variant-group-body="${toggle.dataset.variantGroupToggle}"]`);
        if (body) body.classList.toggle("hidden", !toggle.checked);
      }
    });

    function renderSizeRows(rows = []) {
      const body = document.getElementById("admin-size-rows-body");
      if (!body) return;
      const list = Array.isArray(rows) && rows.length ? rows : [{ fit: "", chest: "", length: "", shoulder: "" }];
      body.innerHTML = list.map((row, idx) => `
        <tr data-size-row="${idx}" class="border-t border-charcoal/10">
          <td class="p-2"><input data-size-fit="${idx}" value="${escapeHTML(row.fit || "")}" class="admin-input !px-2 !py-1.5 !text-xs" /></td>
          <td class="p-2"><input data-size-chest="${idx}" value="${escapeHTML(row.chest || "")}" class="admin-input !px-2 !py-1.5 !text-xs" /></td>
          <td class="p-2"><input data-size-length="${idx}" value="${escapeHTML(row.length || "")}" class="admin-input !px-2 !py-1.5 !text-xs" /></td>
          <td class="p-2"><input data-size-shoulder="${idx}" value="${escapeHTML(row.shoulder || "")}" class="admin-input !px-2 !py-1.5 !text-xs" /></td>
          <td class="p-2"><button type="button" data-size-remove="${idx}" class="w-8 h-8 rounded-full hover:bg-red-700 hover:text-white text-muted" aria-label="Remove size row"><i class="fa-solid fa-xmark"></i></button></td>
        </tr>`).join("");
    }

    function getSizeRowsFromForm(keepBlank = false) {
      const body = document.getElementById("admin-size-rows-body");
      if (!body) return [];
      const rows = [...body.querySelectorAll("tr[data-size-row]")].map((row, idx) => ({
        fit: row.querySelector(`[data-size-fit="${idx}"]`).value.trim(),
        chest: row.querySelector(`[data-size-chest="${idx}"]`).value.trim(),
        length: row.querySelector(`[data-size-length="${idx}"]`).value.trim(),
        shoulder: row.querySelector(`[data-size-shoulder="${idx}"]`).value.trim()
      }));
      return keepBlank ? rows : rows.filter((row) => row.fit || row.chest || row.length || row.shoulder);
    }

    function addSizeRow() {
      const rows = getSizeRowsFromForm(true);
      rows.push({ fit: "", chest: "", length: "", shoulder: "" });
      renderSizeRows(rows);
      const body = document.getElementById("admin-size-rows-body");
      if (body) {
        const lastRow = body.querySelector("tr:last-child");
        if (lastRow) lastRow.querySelector("input").focus();
      }
    }

    function removeSizeRow(idx) {
      const rows = getSizeRowsFromForm();
      rows.splice(idx, 1);
      renderSizeRows(rows);
    }

    function parseCraftPoints(value, existing = []) {
      const points = String(value || "").split(",").map((point) => point.trim()).filter(Boolean);
      return points.length ? points : existing;
    }

    function renderAdminProducts() {
      document.getElementById("admin-products-list").innerHTML = PRODUCTS.map((product, idx) => `
        <div class="admin-card bg-sand/60 p-4 rounded-2xl border border-charcoal/10 flex flex-wrap items-center justify-between gap-3" style="animation-delay:${idx * 55}ms">
          <div class="flex items-start gap-3 min-w-0">
            <input type="checkbox" data-product-check="${idx}" class="admin-bulk-check mt-1 w-4 h-4 accent-terracotta shrink-0" />
            <div class="min-w-0">
              <p class="font-serif text-lg font-semibold truncate">${escapeHTML(product.name)} ${product.inStock === false ? '<span class="ml-1 px-2 py-0.5 rounded-full bg-red-700 text-white text-[9px] font-bold">OUT</span>' : ""}</p>
              <p class="text-xs text-muted">${escapeHTML(product.category)} &bull; ${formatPKR(product.basePrice)}</p>
            </div>
          </div>
          <div class="flex gap-2">
            <button onclick="editAdminProduct(${idx})" class="px-3 py-2 rounded-full bg-charcoal text-ivory text-[11px] font-semibold">Edit</button>
            <button onclick="deleteAdminProduct(${idx})" class="px-3 py-2 rounded-full bg-terracotta text-white text-[11px] font-semibold">Remove</button>
          </div>
        </div>`).join("") || '<p class="text-xs text-muted">No products yet.</p>';
      syncBulkButtons();
    }

    function renderAdminCategories() {
      document.getElementById("admin-categories-list").innerHTML = siteConfig.categories.map((cat, idx) => `
        <div class="admin-card bg-sand/60 p-4 rounded-2xl border border-charcoal/10 flex flex-wrap items-center justify-between gap-3" style="animation-delay:${idx * 55}ms">
          <div class="flex items-start gap-3 min-w-0">
            <input type="checkbox" data-category-check="${idx}" class="admin-bulk-check mt-1 w-4 h-4 accent-terracotta shrink-0" />
            <div class="min-w-0">
              <p class="font-serif text-lg font-semibold">${escapeHTML(cat.name)}</p>
              <p class="text-xs text-muted truncate">${escapeHTML(cat.label)}</p>
            </div>
          </div>
          <button onclick="removeAdminCategory(${idx})" class="px-3 py-2 rounded-full bg-terracotta text-white text-[11px] font-semibold">Remove</button>
        </div>`).join("") || '<p class="text-xs text-muted">No categories yet.</p>';
      syncBulkButtons();
    }

    function removeAdminCategory(idx) {
      const next = JSON.parse(JSON.stringify(siteConfig));
      next.categories.splice(idx, 1);
      saveSiteConfig(next);
      renderAdminCategories();
      renderAdminSections();
      showToast("Category removed.");
    }

    function renderAdminSections() {
      const labels = {
        banner: "Top Banner", hero: "Hero Slider", philosophy: "Philosophy Strip", categories: "Shop by Category",
        featured: "Featured Products", newArrivals: "New Arrivals", editorial: "Editorial Banner",
        catalog: "All Products", newsletter: "Newsletter", footer: "Footer"
      };
      document.getElementById("admin-sections-list").innerHTML = Object.keys(labels).map((key, idx) => `
        <label class="admin-card bg-sand/60 p-4 rounded-2xl border border-charcoal/10 flex items-center justify-between gap-3 cursor-pointer" style="animation-delay:${idx * 35}ms">
          <span class="text-sm font-semibold">${labels[key]}</span>
          <input type="checkbox" data-section-key="${key}" class="admin-section-toggle w-5 h-5 accent-terracotta" ${siteConfig.sections[key] !== false ? "checked" : ""} />
        </label>`).join("");
    }

    function getBulkSelection(itemSelector, datasetKey) {
      return Array.from(document.querySelectorAll(`${itemSelector}:checked`))
        .map((checkbox) => Number(checkbox.dataset[datasetKey]))
        .sort((a, b) => b - a);
    }

    function syncBulkButtons() {
      const deleteGroups = [
        ["admin-products-delete-selected-btn", "[data-product-check]"],
        ["admin-categories-delete-selected-btn", "[data-category-check]"],
        ["admin-slides-delete-selected-btn", "[data-slide-check]"]
      ];
      deleteGroups.forEach(([buttonId, itemSelector]) => {
        const button = document.getElementById(buttonId);
        if (button) button.disabled = !document.querySelector(`${itemSelector}:checked`);
      });

      const selectGroups = [
        ["admin-products-select-all", "[data-product-check]"],
        ["admin-categories-select-all", "[data-category-check]"],
        ["admin-slides-select-all", "[data-slide-check]"]
      ];
      selectGroups.forEach(([selectAllId, itemSelector]) => {
        const selectAll = document.getElementById(selectAllId);
        const checkboxes = Array.from(document.querySelectorAll(itemSelector));
        if (selectAll) selectAll.checked = checkboxes.length > 0 && checkboxes.every((checkbox) => checkbox.checked);
      });
    }

    function bindBulkControls(buttonId, selectAllId, itemSelector, listId, datasetKey, noun, applyDelete) {
      const button = document.getElementById(buttonId);
      const selectAll = document.getElementById(selectAllId);
      const list = document.getElementById(listId);
      if (!button || !selectAll || !list) return;

      button.addEventListener("click", () => {
        const indices = getBulkSelection(itemSelector, datasetKey);
        if (!indices.length) {
          showToast(`Select ${noun} first.`);
          return;
        }
        if (!confirm(`Delete ${indices.length} selected ${noun}?`)) return;
        applyDelete(indices);
      });

      selectAll.addEventListener("change", () => {
        document.querySelectorAll(itemSelector).forEach((checkbox) => { checkbox.checked = selectAll.checked; });
        syncBulkButtons();
      });

      list.addEventListener("change", (event) => {
        if (event.target.matches(itemSelector)) syncBulkButtons();
      });
    }

    function setupBulkDeleteControls() {
      bindBulkControls(
        "admin-products-delete-selected-btn",
        "admin-products-select-all",
        "[data-product-check]",
        "admin-products-list",
        "productCheck",
        "products",
        (indices) => {
          saveProducts(PRODUCTS.filter((_, idx) => !indices.includes(idx)));
          renderAdminProducts();
          renderDashboard();
          showToast(`${indices.length} products deleted.`);
        }
      );

      bindBulkControls(
        "admin-categories-delete-selected-btn",
        "admin-categories-select-all",
        "[data-category-check]",
        "admin-categories-list",
        "categoryCheck",
        "categories",
        (indices) => {
          const next = JSON.parse(JSON.stringify(siteConfig));
          indices.forEach((idx) => next.categories.splice(idx, 1));
          saveSiteConfig(next);
          renderAdminCategories();
          renderAdminSections();
          showToast(`${indices.length} categories deleted.`);
        }
      );

      bindBulkControls(
        "admin-slides-delete-selected-btn",
        "admin-slides-select-all",
        "[data-slide-check]",
        "admin-sliders-list",
        "slideCheck",
        "slides",
        (indices) => {
          const next = JSON.parse(JSON.stringify(siteConfig));
          indices.forEach((idx) => next.slides.splice(idx, 1));
          saveSiteConfig(next);
          renderSliderEditor();
          showToast(`${indices.length} slides deleted.`);
        }
      );
    }

    function renderFooterEditor() {
      document.getElementById("admin-footer-columns").innerHTML = siteConfig.footerColumns.map((column, colIdx) => `
        <div class="admin-card admin-footer-column bg-sand/60 p-5 rounded-2xl border border-charcoal/10 space-y-4" data-column-index="${colIdx}" style="animation-delay:${colIdx * 80}ms">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <input data-column-field="enabled" type="checkbox" class="w-5 h-5 accent-terracotta" ${column.enabled !== false ? "checked" : ""} />
              <h3 class="font-serif text-lg font-semibold"><i class="fa-solid fa-columns mr-2 text-terracotta"></i> Column ${colIdx + 1}</h3>
            </div>
            <button type="button" onclick="removeAdminFooterColumn(${colIdx})" class="px-3 py-2 rounded-full bg-terracotta text-white text-[11px] font-semibold">Remove Column</button>
          </div>
          <div><label class="admin-label">Column Title</label><input data-column-field="title" value="${escapeHTML(column.title || "")}" class="admin-input" /></div>
          <div class="space-y-3">
            ${(column.links || []).map((link, linkIdx) => `
              <div class="admin-footer-link grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end" data-link-index="${linkIdx}">
                <div><label class="admin-label">Link Label</label><input data-link-field="label" value="${escapeHTML(link.label || "")}" class="admin-input" /></div>
                <div><label class="admin-label">Link Target</label><input data-link-field="href" value="${escapeHTML(link.href || "")}" class="admin-input" /></div>
                <button type="button" onclick="removeAdminFooterLink(${colIdx}, ${linkIdx})" class="px-3 py-2.5 rounded-full bg-terracotta text-white text-[11px] font-semibold">Remove</button>
              </div>`).join("")}
          </div>
          <button type="button" onclick="addAdminFooterLink(${colIdx})" class="px-4 py-2 rounded-full bg-ivory text-charcoal text-[11px] font-semibold"><i class="fa-solid fa-plus mr-1"></i> Add Link</button>
        </div>`).join("") || '<p class="text-xs text-muted">No footer columns yet. Add one to start.</p>';
    }

    function addAdminFooterColumn() {
      const next = JSON.parse(JSON.stringify(siteConfig));
      next.footerColumns.push({ title: "New Column", enabled: true, links: [{ label: "New Link", href: "#home" }] });
      saveSiteConfig(next);
      renderFooterEditor();
      showToast("Footer column added.");
    }

    function removeAdminFooterColumn(colIdx) {
      const next = JSON.parse(JSON.stringify(siteConfig));
      next.footerColumns.splice(colIdx, 1);
      saveSiteConfig(next);
      renderFooterEditor();
      showToast("Footer column removed.");
    }

    function addAdminFooterLink(colIdx) {
      const next = JSON.parse(JSON.stringify(siteConfig));
      next.footerColumns[colIdx].links.push({ label: "New Link", href: "#home" });
      saveSiteConfig(next);
      renderFooterEditor();
      showToast("Link added.");
    }

    function removeAdminFooterLink(colIdx, linkIdx) {
      const next = JSON.parse(JSON.stringify(siteConfig));
      next.footerColumns[colIdx].links.splice(linkIdx, 1);
      saveSiteConfig(next);
      renderFooterEditor();
      showToast("Link removed.");
    }

    function saveAdminFooter() {
      const columns = [...document.querySelectorAll(".admin-footer-column")].map((card) => ({
        enabled: card.querySelector('[data-column-field="enabled"]').checked,
        title: card.querySelector('[data-column-field="title"]').value.trim(),
        links: [...card.querySelectorAll(".admin-footer-link")].map((row) => ({
          label: row.querySelector('[data-link-field="label"]').value.trim(),
          href: row.querySelector('[data-link-field="href"]').value.trim()
        }))
      }));
      const next = JSON.parse(JSON.stringify(siteConfig));
      next.footerColumns = columns;
      next.footerDescription = document.getElementById("admin-footer-description").value;
      next.footerCopyright = document.getElementById("admin-footer-copyright").value;
      saveSiteConfig(next);
      showToast("Footer saved.");
    }

    function getAdminDeliveryMode() {
      const selected = document.querySelector('input[name="admin-delivery-mode"]:checked');
      return selected && selected.value === "free" ? "free" : "charge";
    }

    function syncDeliveryModeFields() {
      const fields = document.getElementById("admin-delivery-charge-fields");
      if (fields) fields.classList.toggle("hidden", getAdminDeliveryMode() === "free");
    }

    function loadConfigForms() {
      document.getElementById("admin-footer-description").value = siteConfig.footerDescription;
      document.getElementById("admin-footer-copyright").value = siteConfig.footerCopyright;
      document.getElementById("admin-brand-name").value = siteConfig.brandName;
      document.getElementById("admin-brand-sub").value = siteConfig.brandSub;
      document.getElementById("admin-top-banner").value = siteConfig.topBanner;
      const philosophyItems = Array.isArray(siteConfig.philosophy) ? siteConfig.philosophy : getDefaultSiteConfig().philosophy;
      for (let i = 1; i <= 3; i += 1) {
        const item = philosophyItems[i - 1] || {};
        document.getElementById(`admin-philosophy-title-${i}`).value = item.title || "";
        document.getElementById(`admin-philosophy-text-${i}`).value = item.text || "";
        document.getElementById(`admin-philosophy-icon-${i}`).value = item.icon || "";
      }
      const productInfo = getProductInfoSettings();
      for (let i = 1; i <= 3; i += 1) {
        const point = productInfo.craftPoints[i - 1] || {};
        const row = productInfo.sizeRows[i - 1] || {};
        document.getElementById(`admin-craft-point-${i}`).value = typeof point === "string" ? point : "";
        document.getElementById(`admin-size-fit-${i}`).value = row.fit || "";
        document.getElementById(`admin-size-chest-${i}`).value = row.chest || "";
        document.getElementById(`admin-size-length-${i}`).value = row.length || "";
        document.getElementById(`admin-size-shoulder-${i}`).value = row.shoulder || "";
      }
      document.getElementById("admin-cod-text").value = productInfo.codText;
      document.getElementById("admin-exchange-text").value = productInfo.exchangeText;
      const delivery = getDeliverySettings();
      const modeRadio = document.getElementById(`admin-delivery-mode-${delivery.mode}`);
      if (modeRadio) modeRadio.checked = true;
      document.getElementById("admin-delivery-charge").value = delivery.charge;
      document.getElementById("admin-free-threshold").value = delivery.freeThreshold;
      syncDeliveryModeFields();
      document.getElementById("admin-favicon").value = siteConfig.favicon;
      setSinglePreview("admin-favicon-preview", siteConfig.favicon, "Favicon image", "removeFaviconImage()");
      document.getElementById("admin-whatsapp").value = siteConfig.whatsappBusiness || "";
      const accounts = getPaymentAccounts();
      ["easypaisa", "jazzcash", "sadapay"].forEach((key) => {
        const account = accounts[key] || {};
        const titleEl = document.getElementById(`admin-pay-${key}-title`);
        const numberEl = document.getElementById(`admin-pay-${key}-number`);
        if (titleEl) titleEl.value = account.accountTitle || "";
        if (numberEl) numberEl.value = account.accountNumber || "";
      });
    }

    function logAdminAction(action, entity, entityId, detail) {
      if (window.kinuSupabase && typeof window.kinuSupabase.log === "function") {
        window.kinuSupabase.log(action, entity, entityId, detail);
      } else if (window.KINUSUPA) {
        window.KINUSUPA.logActivity(action, entity, entityId, detail);
      }
    }

    function renderAnalyticsTab() {
      const stats = document.getElementById("analytics-stats");
      const dailyBox = document.getElementById("analytics-daily");
      const statusBox = document.getElementById("analytics-status");
      const topBox = document.getElementById("analytics-top-products");
      if (!stats) return;

      const summary = getSalesSummary();
      stats.innerHTML = [
        adminStatCard("Total Orders", summary.totalOrders, "fa-receipt", "text-terracotta", "number", 0),
        adminStatCard("Revenue", summary.revenue, "fa-sack-dollar", "text-terracotta", "currency", 80),
        adminStatCard("Items Sold", summary.itemsSold, "fa-shirt", "text-terracotta", "number", 160),
        adminStatCard("Pending", summary.pending, "fa-hourglass-half", "text-amber-600", "number", 240)
      ].join("");
      animateAdminNumbers();

      const days = new Map();
      placedOrders.forEach((order) => {
        const parsed = Date.parse(order.orderDate || "");
        if (!Number.isFinite(parsed)) return;
        const key = new Date(parsed).toISOString().slice(0, 10);
        days.set(key, (days.get(key) || 0) + Number(order.grandTotal || 0));
      });
      const dayRows = [...days.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-7);
      const dayMax = Math.max(1, ...dayRows.map((entry) => entry[1]));
      if (dailyBox) {
        dailyBox.innerHTML = dayRows.length ? dayRows.map(([day, value]) =>
          renderBarRow(
            new Date(day + "T00:00:00").toLocaleDateString("en-PK", { day: "2-digit", month: "short" }),
            value,
            dayMax,
            formatPKR(value),
            "bg-terracotta"
          )
        ).join("") : '<p class="text-xs text-muted">No dated orders yet.</p>';
      }

      const statusMap = new Map();
      placedOrders.forEach((order) => {
        const label = order.status || "Pending Verification";
        statusMap.set(label, (statusMap.get(label) || 0) + 1);
      });
      const statusMax = Math.max(1, ...statusMap.values());
      if (statusBox) {
        statusBox.innerHTML = statusMap.size ? [...statusMap.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([label, count]) => renderBarRow(escapeHTML(label), count, statusMax, String(count), "bg-charcoal/60"))
          .join("") : '<p class="text-xs text-muted">No orders yet.</p>';
      }

      if (topBox) {
        topBox.innerHTML = summary.topProducts.length ? summary.topProducts.map((product) =>
          renderBarRow(escapeHTML(product.name), product.qty, Math.max(1, summary.topProducts[0].qty), product.qty + " sold", "bg-terracotta")
        ).join("") : '<p class="text-xs text-muted">No product sales yet.</p>';
      }
    }

    function renderBarRow(label, value, max, display, tone) {
      const width = Math.max(4, Math.round((value / Math.max(1, max)) * 100));
      return `
        <div class="flex items-center gap-2 text-xs">
          <span class="w-32 shrink-0 truncate text-muted">${label}</span>
          <span class="flex-1 h-3 rounded-full bg-charcoal/5 overflow-hidden"><span class="block h-full rounded-full ${tone}" style="width:${width}%"></span></span>
          <span class="w-24 shrink-0 text-right font-semibold text-charcoal">${display}</span>
        </div>`;
    }

    function renderAllAdmin() {
      renderDashboard();
      renderAdminOrders();
      renderBulkInquiries();
      renderComplaints();
      renderAdminProducts();
      renderAdminCategories();
      renderAdminSections();
      renderSliderEditor();
      renderFooterEditor();
      loadConfigForms();
      resetProductForm();
      if (activeAdminTab === "analytics") renderAnalyticsTab();
    }

    document.addEventListener("DOMContentLoaded", async () => {
      await storeReady;
      adminOrdersLiveSince = Date.now() - 60 * 60 * 1000;
      adminOrdersLiveSeen = new Set(placedOrders.map((order) => order.orderId));
      setupBulkDeleteControls();
      document.querySelectorAll('input[name="admin-delivery-mode"]').forEach((radio) => {
        radio.addEventListener("change", syncDeliveryModeFields);
      });
      if (!storeHydrated) onStoreUpdated(() => { if (adminUnlocked) renderAllAdmin(); });

      document.getElementById("admin-login-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = document.getElementById("admin-password-input").value;
        if (await verifyAdminPassword(input)) {
          try { sessionStorage.setItem("kinu-admin-session-password", input); } catch (error) {}
          document.getElementById("admin-password-input").value = "";
          unlockAdmin();
        } else {
          showToast("Incorrect password.");
        }
      });

      document.getElementById("admin-logout-btn").addEventListener("click", lockAdmin);

      document.querySelectorAll(".admin-tab").forEach((btn) => {
        btn.addEventListener("click", () => switchAdminTab(btn.dataset.tab));
      });
      document.getElementById("logs-refresh-btn").addEventListener("click", () => loadVisitorLogs(true));

      document.getElementById("admin-order-filter").addEventListener("change", renderAdminOrders);
      document.getElementById("admin-delete-all-orders-btn").addEventListener("click", adminDeleteAllOrders);
      document.getElementById("admin-delete-all-bulk-btn").addEventListener("click", adminDeleteAllBulkInquiries);
      document.getElementById("admin-complaint-filter").addEventListener("change", renderComplaints);
      document.getElementById("admin-delete-all-complaints-btn").addEventListener("click", adminDeleteAllComplaints);
      document.getElementById("admin-delete-all-orders-data-btn").addEventListener("click", adminDeleteAllOrders);
      document.getElementById("admin-optimize-images-btn").addEventListener("click", optimizeStoreImages);
      document.getElementById("admin-migrate-images-btn").addEventListener("click", migrateStoreImagesToBucket);

      document.getElementById("admin-product-add-btn").addEventListener("click", () => {
        resetProductForm();
        openAdminProductForm();
      });

      document.getElementById("admin-product-close-btn").addEventListener("click", closeAdminProductForm);
      document.getElementById("product-image-add-btn").addEventListener("click", () => document.getElementById("product-image-upload").click());
      document.getElementById("product-image-upload").addEventListener("change", (e) => handleProductImageUpload(e.target));
      document.getElementById("admin-product-reset-btn").addEventListener("click", resetProductForm);

      document.getElementById("admin-product-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const editingId = Number(document.getElementById("product-id").value) || nextProductId();
        const existingProduct = PRODUCTS.find((item) => item.id === editingId);
        const variantsEnabled = document.getElementById("admin-variants-enabled").checked;
        const variantGroups = ADMIN_VARIANT_KINDS
          .filter((kind) => {
            const toggle = document.querySelector(`[data-variant-group-toggle="${kind}"]`);
            return Boolean(toggle && toggle.checked);
          })
          .map((kind) => ({
            type: variantPrefix(kind),
            options: normalizeVariantRows(kind, getVariantRowsFromForm(kind))
          }))
          .filter((group) => group.options.length);
        const ageGroup = variantGroups.find((group) => group.type === "age");
        const existingInfo = existingProduct ? (existingProduct.productInfo || {}) : {};
        const productInfo = {
          craftText: document.getElementById("product-fabric-text").value.trim(),
          craftPoints: parseCraftPoints(document.getElementById("product-craft-points").value, existingInfo.craftPoints || []),
          sizeRows: getSizeRowsFromForm(),
          codText: existingInfo.codText || "",
          exchangeText: existingInfo.exchangeText || ""
        };
        const images = document.getElementById("product-images").value.split("\n").map((url) => url.trim()).filter(Boolean);
        if (!images.length) {
          showToast("Upload at least one product image.");
          return;
        }

        const product = {
          id: editingId,
          name: document.getElementById("product-name").value.trim(),
          category: document.getElementById("product-category").value.trim(),
          sku: document.getElementById("product-sku").value.trim(),
          basePrice: Number(document.getElementById("product-base-price").value),
          comparePrice: Number(document.getElementById("product-compare-price").value) || Number(document.getElementById("product-base-price").value),
          badge: document.getElementById("product-badge").value.trim(),
          featured: document.getElementById("product-featured").checked,
          isNew: document.getElementById("product-new").checked,
          inStock: document.getElementById("product-in-stock").checked,
          images,
          description: document.getElementById("product-description").value.trim(),
          productInfo,
          variantsEnabled,
          variantGroups,
          ageVariants: ageGroup ? ageGroup.options : []
        };

        if (!product.description) product.description = `${product.name} — ${product.category}.`;

        const existingIdx = PRODUCTS.findIndex((item) => item.id === product.id);
        const next = [...PRODUCTS];
        if (existingIdx >= 0) next[existingIdx] = product;
        else next.push(product);
        saveProducts(next);
        closeAdminProductForm();
        renderAdminProducts();
        logAdminAction(existingIdx >= 0 ? "update" : "create", "product", String(product.id), { name: product.name });
        showToast(existingIdx >= 0 ? "Product updated." : "Product added.");
      });

      document.getElementById("category-image-add-btn").addEventListener("click", () => document.getElementById("category-image-upload").click());
      document.getElementById("category-image-upload").addEventListener("change", (e) => handleCategoryImageUpload(e.target));

      document.getElementById("admin-category-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const image = document.getElementById("category-image").value.trim();
        if (!image) {
          showToast("Upload a category image.");
          return;
        }
        const next = JSON.parse(JSON.stringify(siteConfig));
        next.categories.push({
          name: document.getElementById("category-name").value.trim(),
          label: document.getElementById("category-label").value.trim(),
          image
        });
        saveSiteConfig(next);
        e.target.reset();
        removeCategoryImage();
        renderAdminCategories();
        renderAdminSections();
        showToast("Category added.");
      });

      document.getElementById("admin-sections-list").addEventListener("change", (e) => {
        if (!e.target.dataset.sectionKey) return;
        const next = JSON.parse(JSON.stringify(siteConfig));
        next.sections[e.target.dataset.sectionKey] = e.target.checked;
        saveSiteConfig(next);
        showToast("Section setting saved.");
      });

      document.getElementById("admin-footer-column-add-btn").addEventListener("click", addAdminFooterColumn);
      document.getElementById("admin-footer-save-btn").addEventListener("click", saveAdminFooter);

      document.getElementById("admin-favicon-add-btn").addEventListener("click", () => document.getElementById("admin-favicon-upload").click());
      document.getElementById("admin-favicon-upload").addEventListener("change", (e) => handleFaviconUpload(e.target));

      document.getElementById("admin-general-save-btn").addEventListener("click", async () => {
        const newPassword = document.getElementById("admin-new-password").value;
        if (newPassword) {
          const oldPassword = document.getElementById("admin-old-password").value;
          if (!(await verifyAdminPassword(oldPassword))) {
            showToast("Current password is incorrect.");
            return;
          }
          await setAdminPassword(newPassword);
          try { sessionStorage.setItem("kinu-admin-session-password", newPassword); } catch (error) {}
          document.getElementById("admin-old-password").value = "";
          document.getElementById("admin-new-password").value = "";
        }

        const next = JSON.parse(JSON.stringify(siteConfig));
        next.brandName = document.getElementById("admin-brand-name").value;
        next.brandSub = document.getElementById("admin-brand-sub").value;
        next.topBanner = document.getElementById("admin-top-banner").value;
        next.philosophy = [1, 2, 3].map((i) => ({
          title: document.getElementById(`admin-philosophy-title-${i}`).value.trim(),
          text: document.getElementById(`admin-philosophy-text-${i}`).value.trim(),
          icon: document.getElementById(`admin-philosophy-icon-${i}`).value.trim().replace(/^fa-solid\s+/, "")
        }));
        const val = (id) => document.getElementById(id).value.trim();
        next.productInfo = {
          craftPoints: [1, 2, 3].map((i) => val(`admin-craft-point-${i}`)).filter(Boolean),
          sizeRows: [1, 2, 3].map((i) => ({
            fit: val(`admin-size-fit-${i}`),
            chest: val(`admin-size-chest-${i}`),
            length: val(`admin-size-length-${i}`),
            shoulder: val(`admin-size-shoulder-${i}`)
          })).filter((row) => row.fit || row.chest || row.length || row.shoulder),
          codText: val("admin-cod-text"),
          exchangeText: val("admin-exchange-text")
        };
        next.delivery = {
          mode: getAdminDeliveryMode(),
          charge: Math.max(0, Number(document.getElementById("admin-delivery-charge").value) || 0),
          freeThreshold: Math.max(0, Number(document.getElementById("admin-free-threshold").value) || 0)
        };
        next.favicon = document.getElementById("admin-favicon").value.trim() || getDefaultSiteConfig().favicon;
        next.whatsappBusiness = document.getElementById("admin-whatsapp").value;
        next.paymentAccounts = getDefaultPaymentAccounts();
        ["easypaisa", "jazzcash", "sadapay"].forEach((key) => {
          next.paymentAccounts[key].accountTitle = document.getElementById(`admin-pay-${key}-title`).value.trim() || "KINU";
          next.paymentAccounts[key].accountNumber = document.getElementById(`admin-pay-${key}-number`).value.trim();
        });
        saveSiteConfig(next);
        showToast(newPassword ? "Settings and password saved." : "Settings saved.");
      });

      document.getElementById("admin-export-btn").addEventListener("click", () => {
        const data = JSON.stringify(getStoreStateSnapshot(), null, 2);
        const blob = new Blob([data], { type: "application/json" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "kinu-admin-backup.json";
        link.click();
        URL.revokeObjectURL(link.href);
      });

      document.getElementById("admin-import-btn").addEventListener("click", () => {
        document.getElementById("admin-import-file").click();
      });

      document.getElementById("admin-import-file").addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const data = JSON.parse(reader.result);
            await applyStoreStateSnapshot(data);
            location.reload();
          } catch (err) {
            showToast("Invalid backup file.");
          }
        };
        reader.readAsText(file);
      });

      document.getElementById("admin-clear-demo-data-btn").addEventListener("click", () => {
        if (!confirm("Delete all demo products and categories from Supabase? This cannot be undone.")) return;
        PRODUCTS = [];
        const next = JSON.parse(JSON.stringify(siteConfig));
        next.categories = [];
        saveSiteConfig(next);
        renderAllAdmin();
        showToast("Demo products and categories deleted.");
      });

      document.getElementById("admin-reset-site-btn").addEventListener("click", () => {
        if (!confirm("Reset site settings and products to defaults?")) return;
        resetSiteConfig();
        resetProducts();
        renderAllAdmin();
        logAdminAction("reset", "site", "all", {});
        showToast("Site settings and products reset.");
      });
    });
