    let activeCategory = "All";
    let searchQuery = "";
    let sortBy = "featured";
    let categoryLoopTimer = null;

    function categoryCardHTML(cat, isClone = false) {
      return `
        <button onclick="selectCategoryAndScroll('${escapeHTML(cat.name)}')"
          ${isClone ? 'aria-hidden="true" class="category-card category-loop-clone sm:hidden' : 'class="category-card'}
          group relative min-w-[46%] h-32 sm:min-w-0 sm:h-96 rounded-3xl sm:rounded-2xl overflow-hidden text-left shadow-sm hover:shadow-xl transition-all duration-500 focus:outline-none focus:ring-2 focus:ring-terracotta snap-center">
          <img src="${escapeHTML(resolveSiteImage(cat.image))}" alt="${escapeHTML(cat.name)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
          <div class="absolute inset-0 bg-gradient-to-t from-charcoal/85 via-charcoal/25 to-transparent"></div>
          <div class="absolute bottom-0 inset-x-0 p-4 sm:p-6 text-ivory">
            <span class="block text-[9px] sm:text-[11px] uppercase tracking-[0.14em] sm:tracking-[0.2em] text-ivory/75 truncate">${escapeHTML(cat.label)}</span>
            <div class="flex items-center justify-between gap-2 mt-0.5 sm:mt-1">
              <h3 class="font-serif text-lg sm:text-2xl font-semibold truncate">${escapeHTML(cat.name)}</h3>
              <span class="w-7 h-7 sm:w-9 sm:h-9 shrink-0 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center group-hover:bg-terracotta transition-colors text-xs sm:text-base">&#8594;</span>
            </div>
          </div>
        </button>`;
    }

    function renderCategoryCards() {
      const container = document.getElementById("category-cards");
      if (!container || !Array.isArray(siteConfig.categories)) return;
      const cards = siteConfig.categories.map((cat) => categoryCardHTML(cat)).join("");
      const clones = siteConfig.categories.map((cat) => categoryCardHTML(cat, true)).join("");
      container.innerHTML = cards + clones;
    }

    function categoryLoopWidth() {
      const strip = document.getElementById("category-cards");
      if (!strip) return 0;
      const cards = strip.querySelectorAll(".category-card");
      const count = siteConfig.categories.length;
      if (!cards.length || !count || !cards[count]) return strip.scrollWidth;
      return cards[count].offsetLeft - cards[0].offsetLeft;
    }

    function startCategoryLoop() {
      stopCategoryLoop();
      const strip = document.getElementById("category-cards");
      if (!strip || window.innerWidth >= 640) return;
      strip.scrollLeft = 0;
      categoryLoopTimer = setInterval(() => {
        if (document.hidden || strip.scrollWidth <= strip.clientWidth) return;
        const loopWidth = categoryLoopWidth();
        if (loopWidth > 0 && strip.scrollLeft >= loopWidth - 2) strip.scrollLeft -= loopWidth;
        strip.scrollLeft += 1;
      }, 24);
    }

    function stopCategoryLoop() {
      if (categoryLoopTimer) clearInterval(categoryLoopTimer);
      categoryLoopTimer = null;
    }

    function renderCategoryTabs() {
      const container = document.getElementById("category-tabs");
      if (!container || !Array.isArray(siteConfig.categories)) return;
      const options = [{ name: "All" }, ...siteConfig.categories];
      container.innerHTML = options.map((cat) => `
        <button data-cat="${escapeHTML(cat.name)}" class="cat-tab px-4 py-2 rounded-full text-xs sm:text-sm font-semibold bg-sand text-charcoal hover:bg-charcoal/10 transition">${escapeHTML(cat.name)}</button>
      `).join("");
    }

    function renderFooter() {
      const footer = document.getElementById("site-footer");
      if (!footer) return;

      const columns = (siteConfig.footerColumns || []).filter((col) => col.enabled !== false).map((col) => {
        const links = (col.links || []).map((link) => {
          const isCategory = siteConfig.categories.some((cat) => cat.name === link.href);
          return isCategory
            ? `<li><button onclick="selectCategoryAndScroll('${escapeHTML(link.href)}')" class="hover:text-terracotta transition">${escapeHTML(link.label)}</button></li>`
            : `<li><a href="${escapeHTML(link.href)}" class="hover:text-terracotta transition">${escapeHTML(link.label)}</a></li>`;
        }).join("");
        return `
          <div class="lg:col-span-3 space-y-3">
            <h4 class="text-xs font-semibold uppercase tracking-[0.2em] text-ivory">${escapeHTML(col.title)}</h4>
            <ul class="space-y-2.5 text-sm text-ivory/70">${links}</ul>
          </div>`;
      }).join("");

      footer.innerHTML = `
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-white/10">
            <div class="lg:col-span-5 space-y-4">
              <div>
                <span data-brand-main class="font-serif text-3xl font-bold tracking-[0.14em] text-ivory block">${escapeHTML(siteConfig.brandName)}</span>
                <span data-brand-sub class="text-[10px] font-semibold tracking-[0.08em] text-terracotta block mt-1">${escapeHTML(siteConfig.brandSub)}</span>
              </div>
              <p data-footer-description class="text-sm text-ivory/70 leading-relaxed max-w-sm font-light">${escapeHTML(siteConfig.footerDescription)}</p>
              <div class="flex items-center gap-3 pt-2">
                <a href="#home" aria-label="Instagram" class="w-9 h-9 rounded-full bg-white/10 hover:bg-terracotta flex items-center justify-center transition">IG</a>
                <a href="#home" aria-label="X" class="w-9 h-9 rounded-full bg-white/10 hover:bg-terracotta flex items-center justify-center transition">X</a>
              </div>
            </div>
            ${columns}
            <div id="newsletter-block" data-section="newsletter" class="lg:col-span-4 space-y-3">
              <h4 class="text-xs font-semibold uppercase tracking-[0.2em] text-ivory">Private Client List</h4>
              <p class="text-sm text-ivory/70 font-light">Receive early access to seasonal runway drops and private PKR archive sales.</p>
              <form id="newsletter-form" class="flex gap-2 pt-1">
                <input type="email" required placeholder="Enter your email" class="w-full px-4 py-2.5 text-sm rounded-full bg-white/10 border border-white/15 text-ivory placeholder:text-ivory/45 focus:outline-none focus:border-terracotta" />
                <button type="submit" class="px-5 py-2.5 rounded-full bg-terracotta hover:bg-terracottaDark text-white text-xs font-semibold uppercase tracking-wider shrink-0 transition">Join</button>
              </form>
            </div>
          </div>
          <div class="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-ivory/50 gap-4">
            <p data-footer-copyright>${escapeHTML(siteConfig.footerCopyright)}</p>
            <div class="flex items-center gap-6">
              <button id="footer-orders-btn" class="hover:text-ivory transition">My Orders</button>
              <a href="${sitePagePath("track-order.html")}" class="hover:text-ivory transition">Track COD Order</a>
              <a href="${sitePagePath("privacy-policy.html")}" class="hover:text-ivory transition">Privacy &amp; Policy</a>
            </div>
          </div>
        </div>`;
      applySiteConfig();
    }

    function getProductPriceRange(product) {
      const basePrice = Number(product.basePrice) || 0;
      const groups = getActiveVariantGroups(product);
      if (!groups.length) return { minPrice: basePrice, maxPrice: basePrice };
      return groups.reduce((range, group) => {
        const diffs = group.options.map((option) => getVariantOptionPrice(product, option) - basePrice);
        return {
          minPrice: range.minPrice + Math.min(...diffs),
          maxPrice: range.maxPrice + Math.max(...diffs)
        };
      }, { minPrice: basePrice, maxPrice: basePrice });
    }

    function getProductVariantSummary(product) {
      const groups = getActiveVariantGroups(product);
      if (!groups.length) return "Single Price";
      return groups.map((group) => {
        const def = variantGroupDef(group.type);
        return `${group.options.length} ${def ? def.plural : group.type}`;
      }).join(" · ");
    }

    function createProductCardHTML(product) {
      const badgeHTML = product.badge
        ? `<span class="absolute top-3.5 left-3.5 z-10 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${
            product.badge === "NEW" ? "bg-terracottaDark text-white" : "bg-charcoal/90 text-ivory backdrop-blur-xs"
          }">${product.badge}</span>`
        : "";
      const outHTML = product.inStock === false
        ? `<span class="absolute top-3.5 right-3.5 z-10 px-3 py-1 rounded-full bg-red-700 text-white text-[10px] font-bold uppercase tracking-widest">OUT</span>`
        : "";
      const addButtonHTML = product.inStock === false
        ? `<button disabled class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-red-900/80 text-white text-xs font-semibold tracking-wide cursor-not-allowed">Out of Stock</button>`
        : `<button onclick="quickAddDefaultVariant(${product.id})"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-terracotta hover:bg-terracottaDark text-white text-xs font-semibold tracking-wide transition">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Quick Add
          </button>`;

      const { minPrice, maxPrice } = getProductPriceRange(product);
      const priceRangeText = minPrice === maxPrice ? formatPKR(minPrice) : `${formatPKR(minPrice)} – ${formatPKR(maxPrice)}`;

      return `
        <article class="product-card group bg-ivory rounded-2xl overflow-hidden border border-charcoal/10 shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col">
          <div class="relative aspect-[3/4] overflow-hidden bg-sand">
            ${badgeHTML}
            ${outHTML}
            <img src="${product.images[0]}"
              onerror="this.onerror=null;this.src='https://placehold.co/600x800/EFECE6/141414?text=${encodeURIComponent(product.name)}';"
              alt="${product.name}" loading="lazy"
              class="product-card-img w-full h-full object-cover cursor-pointer"
              onclick="openProductDetailPage(${product.id})" />
            <button onclick="openProductDetailPage(${product.id})"
              class="absolute bottom-3.5 inset-x-3.5 py-2.5 rounded-xl bg-ivory/95 hover:bg-charcoal text-charcoal hover:text-ivory backdrop-blur-md text-xs font-semibold uppercase tracking-wider shadow-md opacity-95 sm:opacity-0 sm:translate-y-2 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 transition-all duration-300">
              Select Options &amp; View
            </button>
          </div>
          <div class="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3">
            <div>
              <div class="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-muted">
                <span>${product.category}</span>
                <span>${getProductVariantSummary(product)}</span>
              </div>
              <h3 onclick="openProductDetailPage(${product.id})"
                class="font-serif text-xl font-semibold text-charcoal mt-1 leading-snug hover:text-terracotta transition-colors cursor-pointer">${product.name}</h3>
              <p class="text-xs sm:text-sm font-bold text-charcoal mt-1.5">${priceRangeText}</p>
            </div>
            <div class="pt-2.5 border-t border-charcoal/10 flex items-center justify-between gap-2">
              <button onclick="openProductDetailPage(${product.id})" class="text-xs font-semibold text-terracotta hover:underline">Full Details &rarr;</button>
              ${addButtonHTML}
            </div>
          </div>
        </article>
      `;
    }

    function renderPhilosophyStrip() {
      const container = document.getElementById("philosophy-items");
      if (!container) return;
      const fallbackIcons = ["fa-truck-fast", "fa-scissors", "fa-arrows-rotate"];
      const items = Array.isArray(siteConfig.philosophy) && siteConfig.philosophy.length
        ? siteConfig.philosophy.slice(0, 3)
        : getDefaultSiteConfig().philosophy;

      container.innerHTML = items.map((item, idx) => `
        <div class="philosophy-item">
          <span class="philosophy-icon">
            <i class="fa-solid ${escapeHTML(item.icon || fallbackIcons[idx])}"></i>
          </span>
          <div class="philosophy-copy">
            <h3 class="philosophy-title">${escapeHTML(item.title)}</h3>
            <p class="philosophy-text">${escapeHTML(item.text)}</p>
          </div>
        </div>`).join("");
    }

    function renderCuratedSections() {
      const featured = document.getElementById("featured-grid");
      const arrivals = document.getElementById("new-arrivals-grid");
      if (featured) featured.innerHTML = PRODUCTS.filter((p) => p.featured).slice(0, 4).map(createProductCardHTML).join("");
      if (arrivals) arrivals.innerHTML = PRODUCTS.filter((p) => p.isNew).slice(0, 4).map(createProductCardHTML).join("");
    }

    function renderHomeReviews() {
      const grid = document.getElementById("home-reviews-grid");
      if (!grid) return;
      const seeded = typeof reviews !== "undefined" && Array.isArray(reviews) ? reviews : [];
      const custom = typeof productReviews !== "undefined" && Array.isArray(productReviews) ? productReviews : [];
      const allItems = [...seeded, ...custom]
        .filter((review) => review && review.comment && String(review.comment).trim())
        .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
      const items = allItems.slice(0, 4);

      const averageEl = document.getElementById("home-reviews-average");
      const starsEl = document.getElementById("home-reviews-stars");
      const countEl = document.getElementById("home-reviews-count");
      const average = allItems.length
        ? allItems.reduce((sum, review) => sum + Math.max(1, Math.min(5, Number(review.rating) || 5)), 0) / allItems.length
        : 0;
      const roundedAverage = Math.round(average);
      if (averageEl) averageEl.textContent = allItems.length ? average.toFixed(1) : "New";
      if (starsEl) starsEl.textContent = allItems.length ? "★".repeat(roundedAverage) + "☆".repeat(5 - roundedAverage) : "★★★★★";
      if (countEl) countEl.textContent = allItems.length ? `${allItems.length} verified review${allItems.length === 1 ? "" : "s"}` : "Awaiting verified reviews";

      if (!items.length) {
        grid.innerHTML = '<p class="text-sm text-ivory/60">Customer reviews will appear here after verified COD orders are delivered.</p>';
        return;
      }

      const reviewCards = items.map((review) => {
        const rating = Math.max(1, Math.min(5, Number(review.rating) || 5));
        const stars = "★".repeat(rating) + "☆".repeat(5 - rating);
        const images = Array.isArray(review.images) ? review.images.slice(0, 3) : [];
        const initials = String(review.name || "KINU Customer")
          .replace(/\(.*?\)/g, "")
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part.charAt(0))
          .join("")
          .toUpperCase() || "KC";
        return `
          <article class="review-card h-full flex flex-col">
            <div class="relative z-10 flex items-start justify-between gap-3">
              <div>
                <span class="review-stars">${stars}</span>
                <p class="review-date">${escapeHTML(review.date || review.orderId || "Verified order")}</p>
              </div>
              <i class="fa-solid fa-quote-right review-quote" aria-hidden="true"></i>
            </div>
            <p class="review-text">“${escapeHTML(review.comment)}”</p>
            ${images.length ? `<div class="review-photos">${images.map((src) => `<img src="${escapeHTML(src)}" alt="Customer photo" loading="lazy" />`).join("")}</div>` : ""}
            <div class="review-card-footer">
              <div class="flex items-center gap-3 min-w-0">
                <span class="review-avatar">${escapeHTML(initials)}</span>
                <div class="min-w-0">
                  <p class="review-name">${escapeHTML(review.name || "KINU Customer")}</p>
                  <p class="review-product">${escapeHTML(review.product || "KINU piece")}</p>
                </div>
              </div>
              <span class="review-verified"><i class="fa-solid fa-check"></i>Verified</span>
            </div>
          </article>`;
      }).join("");

      grid.innerHTML = `
        <div class="reviews-track">
          <div class="reviews-set">${reviewCards}</div>
          <div class="reviews-set" data-review-clone aria-hidden="true">${reviewCards}</div>
        </div>`;
    }

    function productMatchesCategory(product, category) {
      if (!category || category === "All") return true;
      if (product.category === category) return true;
      const normalize = (value) => String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
      const wanted = normalize(category);
      const actual = normalize(product.category);
      if (wanted === "kidstoys" && (actual === "toys" || actual === "kidstoy" || actual === "kidstoys")) return true;
      return false;
    }

    function renderAllProductsCatalog() {
      const grid = document.getElementById("all-products-grid");
      if (!grid) return;
      const emptyState = document.getElementById("empty-catalog-state");
      const countLabel = document.getElementById("catalog-count-label");

      let filtered = PRODUCTS.filter((p) => {
        const q = searchQuery.trim().toLowerCase();
        const matchesQuery = !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
        return productMatchesCategory(p, activeCategory) && matchesQuery;
      });

      if (sortBy === "price-asc") filtered.sort((a, b) => a.basePrice - b.basePrice);
      else if (sortBy === "price-desc") filtered.sort((a, b) => b.basePrice - a.basePrice);
      else if (sortBy === "newest") filtered.sort((a, b) => Number(b.isNew) - Number(a.isNew));

      const limit = Number(grid.dataset.catalogLimit || 0);
      const visible = limit > 0 ? filtered.slice(0, limit) : filtered;
      const scope = activeCategory !== "All" ? ` in ${activeCategory}` : "";

      if (countLabel) {
        countLabel.textContent = limit > 0 && filtered.length > limit
          ? `Showing ${visible.length} of ${filtered.length} pieces${scope}`
          : `Showing ${filtered.length} ${filtered.length === 1 ? "piece" : "pieces"}${scope}`;
      }

      if (visible.length === 0) {
        grid.innerHTML = "";
        if (emptyState) emptyState.classList.remove("hidden");
      } else {
        if (emptyState) emptyState.classList.add("hidden");
        grid.innerHTML = visible.map(createProductCardHTML).join("");
      }

      const viewAllBtn = document.getElementById("catalog-view-all-btn");
      if (viewAllBtn) viewAllBtn.classList.toggle("hidden", limit <= 0 || filtered.length <= limit);
    }

    function updateCategoryTabsUI() {
      document.querySelectorAll(".cat-tab").forEach((btn) => {
        const active = btn.dataset.cat === activeCategory;
        btn.classList.toggle("bg-charcoal", active);
        btn.classList.toggle("text-ivory", active);
        btn.classList.toggle("bg-sand", !active);
        btn.classList.toggle("text-charcoal", !active);
        btn.classList.toggle("hover:bg-charcoal/10", !active);
      });
    }

    function selectCatalogCategory(cat) {
      activeCategory = cat;
      updateCategoryTabsUI();
      renderAllProductsCatalog();
    }

    function selectCategoryAndScroll(cat) {
      selectCatalogCategory(cat);
      smoothScrollToElement(document.getElementById("all-products"));
    }

    function resetCatalogFilters() {
      activeCategory = "All";
      searchQuery = "";
      sortBy = "featured";
      ["nav-search-input", "mobile-search-input", "catalog-search-input"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
      const sort = document.getElementById("sort-select");
      if (sort) sort.value = "featured";
      updateCategoryTabsUI();
      renderAllProductsCatalog();
    }

    function handleSearchInput(val, shouldScroll = false) {
      searchQuery = val;
      ["nav-search-input", "mobile-search-input", "catalog-search-input"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
      });
      renderAllProductsCatalog();
      if (shouldScroll && val.trim().length > 1) {
        const catalogEl = document.getElementById("all-products");
        const rect = catalogEl.getBoundingClientRect();
        if (rect.top > window.innerHeight || rect.bottom < 0) smoothScrollToElement(catalogEl);
      }
    }

    function quickAddDefaultVariant(productId) {
      const product = findProduct(productId);
      if (!product) return;
      const entries = getActiveVariantGroups(product).map((group) => ({ group, option: group.options[0] }));
      const codes = entries.map((entry) => entry.option.code).filter(Boolean);
      const key = codes.length ? `${product.sku}-${codes.join("-")}` : product.sku;
      const summary = entries.map((entry) => entry.option.label).filter(Boolean).join(" / ");
      addItemToCart({
        key, id: product.id, sku: key, name: product.name,
        unitPrice: getVariantSelectionPrice(product, entries),
        image: product.images[0], ageLabel: summary || "Standard", qty: 1
      });
      openCart();
    }

    function openCart() {
      const backdrop = document.getElementById("cart-backdrop");
      const drawer = document.getElementById("cart-drawer");
      if (!backdrop || !drawer) return;
      backdrop.classList.remove("hidden");
      drawer.classList.remove("translate-x-full");
    }

    function closeCart() {
      const backdrop = document.getElementById("cart-backdrop");
      const drawer = document.getElementById("cart-drawer");
      if (!backdrop || !drawer) return;
      backdrop.classList.add("hidden");
      drawer.classList.add("translate-x-full");
    }

    function renderCart() {
      const container = document.getElementById("cart-items-container");
      if (!container) return;
      const summary = document.getElementById("drawer-item-summary");
      const subtotalEl = document.getElementById("cart-subtotal");
      const shippingEl = document.getElementById("drawer-shipping-fee");
      const shippingOriginalEl = document.getElementById("drawer-shipping-original");
      const couponRowEl = document.getElementById("drawer-coupon-row");
      const couponCodeEl = document.getElementById("drawer-coupon-code");
      const couponDiscountEl = document.getElementById("drawer-coupon-discount");
      const spinRowEl = document.getElementById("drawer-spin-row");
      const spinCodeEl = document.getElementById("drawer-spin-code");
      const spinDiscountEl = document.getElementById("drawer-spin-discount");
      const checkoutBtn = document.getElementById("proceed-cod-checkout-btn");
      const freeMsgEl = document.getElementById("free-shipping-msg");
      const freeBarEl = document.getElementById("free-shipping-bar");
      const { totalCount, subtotal, shippingBeforeCoupon, shipping, coupon, couponDiscount, spinCoupon, spinDiscount, grandTotal } = getCartTotals();
      const delivery = getDeliverySettings();

      summary.textContent = `${totalCount} ${totalCount === 1 ? "item" : "items"} selected`;
      if (shippingOriginalEl) shippingOriginalEl.textContent = shippingBeforeCoupon > 0 ? formatPKR(shippingBeforeCoupon) : "";
      shippingEl.textContent = subtotal === 0 ? "Rs. 0" : shipping === 0 ? "Free Delivery" : formatPKR(shipping);
      shippingEl.classList.toggle("text-emerald-700", subtotal > 0 && shipping === 0);
      shippingEl.classList.toggle("text-charcoal", !(subtotal > 0 && shipping === 0));
      if (couponRowEl) couponRowEl.style.display = coupon ? "flex" : "none";
      if (couponCodeEl) couponCodeEl.textContent = coupon ? coupon.code : "";
      if (couponDiscountEl) couponDiscountEl.textContent = coupon ? `- ${formatPKR(couponDiscount)}` : "";
      if (spinRowEl) spinRowEl.style.display = spinCoupon && subtotal > 0 ? "flex" : "none";
      if (spinCodeEl) spinCodeEl.textContent = spinCoupon ? spinCoupon.code : "";
      if (spinDiscountEl) spinDiscountEl.textContent = spinCoupon ? (spinDiscount > 0 ? `- ${formatPKR(spinDiscount)}` : spinCoupon.label) : "";
      subtotalEl.textContent = formatPKR(grandTotal);
      checkoutBtn.disabled = cart.length === 0;

      if (coupon) {
        freeMsgEl.innerHTML = `<span class="text-emerald-700 font-semibold">Coupon ${escapeHTML(coupon.code)} applied - Free Nationwide COD Delivery!</span>`;
        freeBarEl.style.width = "100%";
      } else if (delivery.mode === "free" || (delivery.freeThreshold > 0 && subtotal >= delivery.freeThreshold)) {
        freeMsgEl.innerHTML = `<span class="text-emerald-700 font-semibold">You've unlocked Free Nationwide COD Delivery!</span>`;
        freeBarEl.style.width = "100%";
      } else if (delivery.freeThreshold > 0) {
        const remaining = delivery.freeThreshold - subtotal;
        freeMsgEl.innerHTML = `Add <span class="font-bold text-terracotta">${formatPKR(remaining)}</span> more for <span class="font-semibold">Free COD Delivery</span>`;
        freeBarEl.style.width = `${Math.min(100, Math.round((subtotal / delivery.freeThreshold) * 100))}%`;
      } else {
        freeMsgEl.innerHTML = `Flat <span class="font-bold text-terracotta">${formatPKR(delivery.charge)}</span> delivery on every order`;
        freeBarEl.style.width = "0%";
      }

      if (cart.length === 0) {
        container.innerHTML = `
          <div class="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
            <div class="w-14 h-14 rounded-full bg-sand flex items-center justify-center text-muted">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
            </div>
            <p class="font-serif text-xl font-semibold text-charcoal">Your shopping bag is empty</p>
            <p class="text-xs text-muted max-w-xs">Explore our curated collections and select your preferred fit &amp; bundle variants.</p>
          </div>`;
        return;
      }

      container.innerHTML = cart.map((item, idx) => `
        <div class="flex gap-3.5 p-3.5 rounded-2xl bg-sand/70 border border-charcoal/10">
          <img src="${item.image}" onerror="this.onerror=null;this.src='https://placehold.co/150x200/EFECE6/141414?text=Item';"
            alt="${item.name}" class="w-20 h-24 rounded-xl object-cover shrink-0 bg-sand" />
          <div class="flex-1 flex flex-col justify-between min-w-0">
            <div>
              <div class="flex items-start justify-between gap-2">
                <h4 class="text-sm font-semibold text-charcoal leading-snug truncate">${item.name}</h4>
                <button onclick="removeCartItem(${idx})" aria-label="Remove item" class="text-muted hover:text-terracotta transition shrink-0">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <p class="text-[11px] text-muted mt-0.5 leading-tight">VARIANTS: ${escapeHTML(getCartVariantLabel(item))}</p>
            </div>
            <div class="flex items-center justify-between pt-2">
              <div class="inline-flex items-center rounded-full bg-ivory border border-charcoal/15">
                <button onclick="updateCartQty(${idx}, -1)" class="w-7 h-7 flex items-center justify-center text-xs font-bold hover:text-terracotta">-</button>
                <span class="px-2 text-xs font-semibold">${item.qty}</span>
                <button onclick="updateCartQty(${idx}, 1)" class="w-7 h-7 flex items-center justify-center text-xs font-bold hover:text-terracotta">+</button>
              </div>
              <span class="text-xs sm:text-sm font-bold text-charcoal">${formatPKR(item.unitPrice * item.qty)}</span>
            </div>
          </div>
        </div>`).join("");
    }

    document.addEventListener("DOMContentLoaded", async () => {
      await storeReady;
      renderPhilosophyStrip();
      renderCategoryCards();
      startCategoryLoop();
      renderCategoryTabs();
      renderFooter();
      renderCuratedSections();
      renderAllProductsCatalog();
      updateCategoryTabsUI();
      onCartChanged = renderCart;
      renderCart();

      if (!storeHydrated) onStoreUpdated(() => {
        stopCategoryLoop();
        renderPhilosophyStrip();
        renderCategoryCards();
        startCategoryLoop();
        renderCategoryTabs();
        renderFooter();
        renderCuratedSections();
        renderHomeReviews();
        renderAllProductsCatalog();
        updateCategoryTabsUI();
        renderCart();
      });

      const categoryStrip = document.getElementById("category-cards");
      if (categoryStrip) {
        categoryStrip.addEventListener("mouseenter", stopCategoryLoop);
        categoryStrip.addEventListener("mouseleave", startCategoryLoop);
        categoryStrip.addEventListener("touchstart", stopCategoryLoop, { passive: true });
        categoryStrip.addEventListener("touchend", startCategoryLoop, { passive: true });
      }
      window.addEventListener("resize", startCategoryLoop);

      const tabsContainer = document.getElementById("category-tabs");
      if (tabsContainer) {
        tabsContainer.addEventListener("click", (event) => {
          const btn = event.target.closest(".cat-tab");
          if (!btn) return;
          selectCatalogCategory(btn.dataset.cat);
        });
      }
      const sortSelect = document.getElementById("sort-select");
      if (sortSelect) sortSelect.addEventListener("change", (e) => { sortBy = e.target.value; renderAllProductsCatalog(); });
      ["nav-search-input", "mobile-search-input", "catalog-search-input"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("input", (e) => handleSearchInput(e.target.value, id !== "catalog-search-input"));
      });

      const menuBtn = document.getElementById("mobile-menu-btn");
      const menu = document.getElementById("mobile-menu");
      if (menuBtn && menu) {
        menuBtn.addEventListener("click", () => menu.classList.toggle("hidden"));
        document.querySelectorAll(".mobile-nav-link").forEach((link) => link.addEventListener("click", () => menu.classList.add("hidden")));
      }

      const cartBtn = document.getElementById("open-cart-btn");
      if (cartBtn) cartBtn.addEventListener("click", openCart);
      const closeCartBtn = document.getElementById("close-cart-btn");
      if (closeCartBtn) closeCartBtn.addEventListener("click", closeCart);
      const backdrop = document.getElementById("cart-backdrop");
      if (backdrop) backdrop.addEventListener("click", closeCart);
      const checkoutBtn = document.getElementById("proceed-cod-checkout-btn");
      if (checkoutBtn) checkoutBtn.addEventListener("click", () => { if (cart.length) window.location.href = sitePagePath("checkout.html"); });

      ["open-orders-btn", "footer-orders-btn"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("click", () => { window.location.href = sitePagePath("orders.html"); });
      });

      const newsletter = document.getElementById("newsletter-form");
      if (newsletter) newsletter.addEventListener("submit", (e) => {
        e.preventDefault();
        e.target.reset();
        showToast("Welcome to the KINU Private Client List.");
      });
    });
