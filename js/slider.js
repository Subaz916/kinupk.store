    let currentSlide = 0;
    let slideInterval = null;
    let heroSliderControlsBound = false;

    const FALLBACK_SLIDE_GRADIENTS = [
      "linear-gradient(135deg, #2A1608 0%, #141414 48%, #7A3A12 100%)",
      "linear-gradient(135deg, #141414 0%, #2C211A 50%, #C85A32 130%)",
      "linear-gradient(135deg, #1B130D 0%, #141414 55%, #FF7A1A 155%)"
    ];

    function getFallbackMarketingSlides() {
      return [
        {
          badge: "KINU NEW DROP",
          title: "Everyday Comfort, Elevated",
          text: "Premium fabric, clean stitching, and fits made for all-day wear. Cash on delivery available nationwide.",
          primaryLabel: "Shop New Arrivals",
          primaryHref: "#new-arrivals",
          secondaryLabel: "Explore Collection",
          secondaryHref: "#all-products"
        },
        {
          badge: "CASH ON DELIVERY",
          title: "Order Now, Pay at Your Door",
          text: "Browse the full collection, pick your size and color, and pay only when your parcel arrives.",
          primaryLabel: "Start Shopping",
          primaryHref: "#all-products",
          secondaryLabel: "Track Your Order",
          secondaryHref: sitePagePath("track-order.html")
        },
        {
          badge: "FEATURED EDIT",
          title: "Warm Layers for Little Ones",
          text: "Soft, durable pieces designed for play. Limited stock on our most-loved styles.",
          primaryLabel: "Shop Featured",
          primaryHref: "#featured",
          secondaryLabel: "View All Products",
          secondaryHref: sitePagePath("all-products.html")
        }
      ];
    }

    function randomProductSlides() {
      const products = (typeof PRODUCTS !== "undefined" && Array.isArray(PRODUCTS) ? PRODUCTS : [])
        .filter((product) => product && Array.isArray(product.images) && product.images.length);
      if (!products.length) return [];
      const shuffled = products
        .map((product) => ({ product, order: Math.random() }))
        .sort((a, b) => a.order - b.order)
        .slice(0, 3)
        .map((entry) => entry.product);
      return shuffled.map((product) => {
        const price = Number(product.basePrice) || 0;
        return {
          badge: product.badge || (product.isNew ? "NEW ARRIVAL" : "SHOP NOW"),
          title: product.name,
          text: `${product.category || "KINU Collection"} - Premium quality from Rs. ${price.toLocaleString("en-PK")}. Cash on delivery nationwide.`,
          image: product.images[0],
          primaryLabel: "Shop This Product",
          primaryProductId: product.id,
          linkType: "product",
          secondaryLabel: "View All Products",
          secondaryHref: sitePagePath("all-products.html")
        };
      });
    }

    function getSlidesToRender() {
      const savedSlides = Array.isArray(siteConfig.slides) ? siteConfig.slides : [];
      if (savedSlides.length) return savedSlides;
      const productSlides = randomProductSlides();
      return productSlides.length ? productSlides : getFallbackMarketingSlides();
    }

    function mergeSlide(slide) {
      return { ...slide };
    }

    function heroPrimaryAction(slide) {
      const productMatch = (slide.primaryHref || "").match(/product\.html\?id=(\d+)/);
      const linkType = slide.linkType || (slide.primaryCategory ? "category" : (productMatch ? "product" : "custom"));
      const buttonClass = "hero-btn";
      const label = slide.primaryLabel || (linkType === "product" ? "View Product" : "Explore");

      if (linkType === "product") {
        const productId = slide.primaryProductId || (productMatch ? productMatch[1] : "");
        return `<a href="${productId ? `${sitePagePath("product.html?id=" + productId)}` : "#all-products"}" class="${buttonClass}">${escapeHTML(label)}</a>`;
      }
      if (linkType === "category" && slide.primaryCategory) {
        return `<button onclick="selectCategoryAndScroll('${escapeHTML(slide.primaryCategory)}')" class="${buttonClass}">${escapeHTML(label)}</button>`;
      }
      return `<a href="${escapeHTML(slide.primaryHref || "#all-products")}" class="${buttonClass}">${escapeHTML(label)}</a>`;
    }

    function renderHeroSlides() {
      const container = document.getElementById("hero-slides");
      const dots = document.getElementById("hero-dots");
      if (!container) return;

      const slidesToRender = getSlidesToRender();
      currentSlide = 0;

      if (slidesToRender.length === 0) {
        container.innerHTML = "";
        if (dots) dots.innerHTML = "";
        stopSliderAutoplay();
        return;
      }

      container.innerHTML = slidesToRender.map((savedSlide, idx) => {
        const slide = mergeSlide(savedSlide);
        const badgeHTML = slide.badge
          ? `<span class="hero-badge">${escapeHTML(slide.badge)}</span>`
          : "";
        const imageHTML = slide.image
          ? `<img src="${escapeHTML(slide.image)}" alt="${escapeHTML(slide.title)}" class="hero-image" />`
          : `<div class="hero-image" style="background:${FALLBACK_SLIDE_GRADIENTS[idx % FALLBACK_SLIDE_GRADIENTS.length]}"></div>`;

        return `
          <div class="hero-slide absolute inset-0 ${idx === 0 ? "opacity-100 z-10" : "opacity-0 pointer-events-none z-0"}" style="transform: translateX(${idx === 0 ? "0" : "-100%"});" data-slide="${idx}">
            ${imageHTML}
            <div class="hero-overlay"></div>
            <div class="hero-content">
              <div class="hero-copy">
                ${badgeHTML}
                <h1 class="hero-title">${escapeHTML(slide.title)}</h1>
                <p class="hero-text">${escapeHTML(slide.text)}</p>
                <div class="hero-actions">
                  ${heroPrimaryAction(slide)}
                  <a href="${escapeHTML(slide.secondaryHref || "#featured")}" class="hero-btn hero-btn-secondary">${escapeHTML(slide.secondaryLabel || "View More")}</a>
                </div>
              </div>
            </div>
          </div>`;
      }).join("");

      if (dots) {
        dots.innerHTML = slidesToRender.map((_, idx) => `
          <button class="hero-dot ${idx === 0 ? "w-7 h-2 bg-terracotta" : "w-2.5 h-2.5 bg-white/50 hover:bg-white"} rounded-full transition-all" data-index="${idx}" aria-label="Slide ${idx + 1}"></button>
        `).join("");
      }
    }

    function goToSlide(index, direction = "ltr") {
      const slides = document.querySelectorAll(".hero-slide");
      const dots = document.querySelectorAll(".hero-dot");
      if (!slides.length) return;

      const outgoing = direction === "ltr" ? "100%" : "-100%";
      const incoming = direction === "ltr" ? "-100%" : "100%";
      const nextSlide = (index + slides.length) % slides.length;

      slides.forEach((slide, idx) => {
        slide.classList.remove("scale-100", "scale-105");
        if (idx === currentSlide) {
          slide.style.transform = `translateX(${outgoing})`;
          slide.style.opacity = "0";
          slide.style.zIndex = "0";
          slide.classList.add("pointer-events-none");
        } else if (idx === nextSlide) {
          slide.style.transform = "translateX(0)";
          slide.style.opacity = "1";
          slide.style.zIndex = "10";
          slide.classList.remove("pointer-events-none");
        } else {
          slide.style.transform = `translateX(${incoming})`;
          slide.style.opacity = "0";
          slide.style.zIndex = "0";
          slide.classList.add("pointer-events-none");
        }
        slide.classList.toggle("opacity-100", idx === nextSlide);
        slide.classList.toggle("opacity-0", idx !== nextSlide);
        slide.classList.toggle("z-10", idx === nextSlide);
        slide.classList.toggle("z-0", idx !== nextSlide);
      });

      dots.forEach((dot, idx) => {
        dot.classList.toggle("w-7", idx === nextSlide);
        dot.classList.toggle("bg-terracotta", idx === nextSlide);
        dot.classList.toggle("w-2.5", idx !== nextSlide);
        dot.classList.toggle("bg-white/50", idx !== nextSlide);
      });
      currentSlide = nextSlide;
    }

    function startSliderAutoplay() {
      stopSliderAutoplay();
      slideInterval = setInterval(() => goToSlide(currentSlide + 1, "ltr"), 5500);
    }

    function stopSliderAutoplay() {
      if (slideInterval) clearInterval(slideInterval);
    }

    function filterFromHero(cat) {
      selectCategoryAndScroll(cat);
    }

    function bindHeroSliderControls() {
      const heroSection = document.getElementById("home");
      if (!heroSection) return;

      const bindDots = () => {
        document.querySelectorAll(".hero-dot").forEach((dot) => {
          dot.addEventListener("click", () => {
            const target = Number(dot.dataset.index);
            goToSlide(target, target >= currentSlide ? "ltr" : "rtl");
            startSliderAutoplay();
          });
        });
      };

      if (heroSliderControlsBound) {
        bindDots();
        startSliderAutoplay();
        return;
      }
      heroSliderControlsBound = true;

      startSliderAutoplay();
      document.getElementById("prev-slide-btn").addEventListener("click", () => { goToSlide(currentSlide - 1, "rtl"); startSliderAutoplay(); });
      document.getElementById("next-slide-btn").addEventListener("click", () => { goToSlide(currentSlide + 1, "ltr"); startSliderAutoplay(); });
      bindDots();
      heroSection.addEventListener("mouseenter", stopSliderAutoplay);
      heroSection.addEventListener("mouseleave", startSliderAutoplay);

      let startX = 0;
      let startY = 0;
      heroSection.addEventListener("touchstart", (e) => {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        stopSliderAutoplay();
      }, { passive: true });
      heroSection.addEventListener("touchend", (e) => {
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          if (dx > 0) goToSlide(currentSlide + 1, "ltr");
          else goToSlide(currentSlide - 1, "rtl");
        }
        startSliderAutoplay();
      }, { passive: true });
    }

    function triggerSlideImageUpload(idx) {
      document.querySelector(`[data-slide-upload="${idx}"]`).click();
    }

    async function handleSlideImageUpload(idx, input) {
      const file = input.files[0];
      if (!file) return;
      const url = await imageFileToURL(file, 1200, "image/webp", 0.72, "sliders");
      if (!url) return;
      const card = document.querySelector(`.admin-slide-card[data-slide-index="${idx}"]`);
      card.querySelector('[data-slide-field="image"]').value = url;
      setSinglePreview(`admin-slide-preview-${idx}`, url, "Slider image", `removeSlideImage(${idx})`);
      input.value = "";
      showToast("Slider image saved as URL.");
    }

    function removeSlideImage(idx) {
      const card = document.querySelector(`.admin-slide-card[data-slide-index="${idx}"]`);
      card.querySelector('[data-slide-field="image"]').value = "";
      setSinglePreview(`admin-slide-preview-${idx}`, "", "Slider image", "");
    }

    function slideLinkType(slide) {
      if (slide.linkType) return slide.linkType;
      if (slide.primaryCategory) return "category";
      if ((slide.primaryHref || "").includes("product.html?id=")) return "product";
      return "custom";
    }

    function slideProductId(slide) {
      if (slide.primaryProductId) return Number(slide.primaryProductId);
      const match = (slide.primaryHref || "").match(/product\.html\?id=(\d+)/);
      return match ? Number(match[1]) : (PRODUCTS[0] ? PRODUCTS[0].id : "");
    }

    function adminProductOptions(selectedId) {
      return `<option value="">Select a product</option>${PRODUCTS.map((product) => `
        <option value="${product.id}" ${Number(selectedId) === product.id ? "selected" : ""}>${escapeHTML(product.name)}</option>
      `).join("")}`;
    }

    function adminCategoryOptions(selectedName) {
      return `<option value="">Select a category</option>${(siteConfig.categories || []).map((category) => `
        <option value="${escapeHTML(category.name)}" ${selectedName === category.name ? "selected" : ""}>${escapeHTML(category.name)}</option>
      `).join("")}`;
    }

    function updateSlideLinkFields(card) {
      if (!card) return;
      const linkType = card.querySelector('[data-slide-field="linkType"]').value;
      card.querySelectorAll("[data-slide-link-group]").forEach((group) => {
        group.classList.toggle("hidden", group.dataset.slideLinkGroup !== linkType);
      });
    }

    function renderSliderEditor() {
      const list = document.getElementById("admin-sliders-list");
      if (!list) return;

      const slidesToRender = getSlidesToRender();
      list.innerHTML = slidesToRender.length ? slidesToRender.map((savedSlide, idx) => {
        const slide = mergeSlide(savedSlide);
        const linkType = slideLinkType(slide);
        const productId = slideProductId(slide);
        return `
        <div class="admin-card admin-slide-card bg-sand/60 p-5 rounded-2xl border border-charcoal/10 space-y-4" data-slide-index="${idx}" style="animation-delay:${idx * 70}ms">
          <div class="flex items-center justify-between gap-3">
            <label class="inline-flex items-center gap-2 font-serif text-lg font-semibold cursor-pointer">
              <input type="checkbox" data-slide-check="${idx}" class="admin-bulk-check w-4 h-4 accent-terracotta shrink-0" />
              <span><i class="fa-solid fa-images mr-2 text-terracotta"></i> Slide ${idx + 1}</span>
            </label>
            <button type="button" onclick="removeAdminSlide(${idx})" class="px-3 py-2 rounded-full bg-terracotta text-white text-[11px] font-semibold">Remove</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="sm:col-span-2">
              <label class="admin-label">Slider Image</label>
              <input type="hidden" data-slide-field="image" value="${escapeHTML(slide.image || "")}" />
              <div id="admin-slide-preview-${idx}" class="admin-single-preview">${slide.image ? adminThumbHTML(slide.image, `removeSlideImage(${idx})`, `Slider image ${idx + 1}`) : '<div class="admin-upload-empty">No slider image uploaded yet.</div>'}</div>
              <button type="button" onclick="triggerSlideImageUpload(${idx})" class="admin-upload-box"><i class="fa-solid fa-image mr-2"></i> Upload Image</button>
              <input type="file" accept="image/*" data-slide-upload="${idx}" class="hidden" onchange="handleSlideImageUpload(${idx}, this)" />
            </div>
            <div class="sm:col-span-2"><label class="admin-label">Badge</label><input data-slide-field="badge" value="${escapeHTML(slide.badge || "")}" class="admin-input" /></div>
            <div class="sm:col-span-2"><label class="admin-label">Title</label><input data-slide-field="title" value="${escapeHTML(slide.title || "")}" class="admin-input" /></div>
            <div class="sm:col-span-2"><label class="admin-label">Text</label><textarea data-slide-field="text" rows="3" class="admin-input">${escapeHTML(slide.text || "")}</textarea></div>
            <div><label class="admin-label">Button Label</label><input data-slide-field="primaryLabel" value="${escapeHTML(slide.primaryLabel || "")}" class="admin-input" /></div>
            <div><label class="admin-label">Button Link Type</label>
              <select data-slide-field="linkType" class="admin-input">
                <option value="product" ${linkType === "product" ? "selected" : ""}>Product page</option>
                <option value="category" ${linkType === "category" ? "selected" : ""}>Category filter</option>
                <option value="custom" ${linkType === "custom" ? "selected" : ""}>Custom URL</option>
              </select>
            </div>
            <div class="sm:col-span-2 ${linkType === "product" ? "" : "hidden"}" data-slide-link-group="product">
              <label class="admin-label">Select Product</label>
              <select data-slide-field="primaryProductId" class="admin-input">${adminProductOptions(productId)}</select>
            </div>
            <div class="sm:col-span-2 ${linkType === "category" ? "" : "hidden"}" data-slide-link-group="category">
              <label class="admin-label">Select Category</label>
              <select data-slide-field="primaryCategory" class="admin-input">${adminCategoryOptions(slide.primaryCategory || "")}</select>
            </div>
            <div class="sm:col-span-2 ${linkType === "custom" ? "" : "hidden"}" data-slide-link-group="custom">
              <label class="admin-label">Custom URL</label>
              <input data-slide-field="primaryHref" value="${escapeHTML(slide.primaryHref || "")}" placeholder="#all-products or track-order.html" class="admin-input" />
            </div>
            <div><label class="admin-label">Second Button Label</label><input data-slide-field="secondaryLabel" value="${escapeHTML(slide.secondaryLabel || "")}" class="admin-input" /></div>
            <div class="sm:col-span-2"><label class="admin-label">Second Button Link</label><input data-slide-field="secondaryHref" value="${escapeHTML(slide.secondaryHref || "")}" placeholder="track-order.html" class="admin-input" /></div>
          </div>
        </div>`;
      }).join("") : '<p class="text-xs text-muted">No slides saved yet. Click Add Slide to create one.</p>';
      document.querySelectorAll(".admin-slide-card").forEach(updateSlideLinkFields);
      syncBulkButtons();
    }

    function addAdminSlide() {
      const next = JSON.parse(JSON.stringify(siteConfig));
      if (!Array.isArray(next.slides)) next.slides = [];
      next.slides.push({ image: "", badge: "", title: "", text: "", primaryLabel: "View Product", linkType: "product", primaryProductId: PRODUCTS[0] ? PRODUCTS[0].id : "", primaryHref: "#all-products", secondaryLabel: "", secondaryHref: "#featured" });
      saveSiteConfig(next);
      renderSliderEditor();
      showToast("New slide added.");
    }

    function removeAdminSlide(idx) {
      const next = JSON.parse(JSON.stringify(siteConfig));
      next.slides.splice(idx, 1);
      saveSiteConfig(next);
      renderSliderEditor();
      showToast("Slide removed.");
    }

    function saveAdminSliders() {
      const slides = [...document.querySelectorAll(".admin-slide-card")].map((card) => {
        const value = (field) => {
          const fieldEl = card.querySelector(`[data-slide-field="${field}"]`);
          return fieldEl ? fieldEl.value.trim() : "";
        };
        const linkType = value("linkType") || "custom";
        const slide = {
          image: value("image"), badge: value("badge"), title: value("title"), text: value("text"),
          primaryLabel: value("primaryLabel"), linkType,
          secondaryLabel: value("secondaryLabel"), secondaryHref: value("secondaryHref")
        };

        if (linkType === "product") {
          const productId = Number(value("primaryProductId"));
          slide.primaryProductId = productId;
          slide.primaryHref = productId ? sitePagePath("product.html?id=" + productId) : "#all-products";
        } else if (linkType === "category") {
          slide.primaryCategory = value("primaryCategory");
          slide.primaryHref = "#all-products";
        } else {
          slide.primaryHref = value("primaryHref") || "#all-products";
        }
        return slide;
      });
      const next = JSON.parse(JSON.stringify(siteConfig));
      next.slides = slides;
      saveSiteConfig(next);
      showToast("Sliders saved.");
    }

    function bindAdminSliderControls() {
      const addBtn = document.getElementById("admin-slide-add-btn");
      const saveBtn = document.getElementById("admin-sliders-save-btn");
      const list = document.getElementById("admin-sliders-list");
      if (addBtn) addBtn.addEventListener("click", addAdminSlide);
      if (saveBtn) saveBtn.addEventListener("click", saveAdminSliders);
      if (list) list.addEventListener("change", (e) => {
        if (e.target.matches('[data-slide-field="linkType"]')) updateSlideLinkFields(e.target.closest(".admin-slide-card"));
      });
    }

    document.addEventListener("DOMContentLoaded", async () => {
      await storeReady;
      if (document.getElementById("hero-slides")) {
        renderHeroSlides();
        bindHeroSliderControls();
      }
      if (document.getElementById("admin-sliders-list")) bindAdminSliderControls();
      if (!storeHydrated) onStoreUpdated(() => {
        if (document.getElementById("hero-slides")) {
          renderHeroSlides();
          bindHeroSliderControls();
        }
      });
    });
