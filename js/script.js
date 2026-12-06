
    // =========================================================================
    // 1. PKR CURRENCY FORMATTER & CONSTANTS
    // =========================================================================
    let FREE_SHIPPING_THRESHOLD = 5000;
    let COD_SHIPPING_FEE = 250;
    const DEVICE_ID_STORAGE_KEY = "kinu-device-id";
    const ORDER_SEQUENCE_STORAGE_KEY = "kinu-order-sequence-";
    const VISITOR_SESSION_KEY = "kinu-visitor-session";
    const VISITOR_GEO_KEY = "kinu-visitor-geo";
    const VISITOR_VISIT_KEY = "kinu-visitor-visit-sent";
    let visitorHeartbeatTimer = 0;
    let visitorGeoPromise = null;
    let scrollAnimationFrame = 0;

    function prefersReducedMotion() {
      return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    function easeInOutCubic(value) {
      return value < 0.5
        ? 4 * value * value * value
        : 1 - Math.pow(-2 * value + 2, 3) / 2;
    }

    function animateScrollTo(targetTop, duration = 1100) {
      if (scrollAnimationFrame) cancelAnimationFrame(scrollAnimationFrame);
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const target = Math.min(Math.max(0, targetTop), maxScroll);
      const start = window.scrollY || window.pageYOffset || 0;
      const distance = target - start;
      if (Math.abs(distance) < 2) return;
      if (prefersReducedMotion()) {
        window.scrollTo(0, target);
        return;
      }
      const startedAt = performance.now();
      const step = (now) => {
        const progress = Math.min(1, (now - startedAt) / duration);
        window.scrollTo(0, start + distance * easeInOutCubic(progress));
        if (progress < 1) {
          scrollAnimationFrame = requestAnimationFrame(step);
        } else {
          scrollAnimationFrame = 0;
        }
      };
      scrollAnimationFrame = requestAnimationFrame(step);
    }

    function smoothScrollToElement(element, offset = 88) {
      if (!element) return;
      const top = element.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0) - offset;
      animateScrollTo(top);
    }

    function smoothScrollTop() {
      animateScrollTo(0);
    }

    const DEFAULT_PRODUCT_INFO = {

      craftPoints: [
        "Designed & pattern-graded at KINU Atelier",
        "Pre-shrunk, enzyme-washed yarns for zero color fade",
        "Reinforced double-needle seams and custom engraved hardware"
      ],
      sizeRows: [
        { fit: "Standard Fit (S/M)", chest: '40" – 42"', length: '28"', shoulder: '18.5"' },
        { fit: "Relaxed Oversized (L/XL)", chest: '44" – 46"', length: '29.5"', shoulder: '20"' },
        { fit: "Tailored Custom / XXL", chest: '48" – 50"', length: '31"', shoulder: '21.5"' }
      ],
      codText: "Pay in cash (PKR) at your doorstep upon receiving your parcel via TCS / Leopards Courier.",
      exchangeText: "Open-parcel inspection permitted. Size or color exchanges processed within 7 days of delivery."
    };

    const DEFAULT_DELIVERY_SETTINGS = {
      mode: "free",
      charge: 0,
      freeThreshold: 0
    };
    const SPIN_REWARD_STORAGE_KEY = "kinu-spin-reward-v3";
    const SPIN_REWARD_TTL_MS = 24 * 60 * 60 * 1000;

    function readSpinReward() {
      try {
        const raw = localStorage.getItem(SPIN_REWARD_STORAGE_KEY);
        if (!raw) return null;
        const reward = JSON.parse(raw);
        if (!reward || !reward.code || !Number.isFinite(Number(reward.expiresAt))) return null;
        if (Date.now() >= Number(reward.expiresAt)) {
          localStorage.removeItem(SPIN_REWARD_STORAGE_KEY);
          return null;
        }
        return reward;
      } catch (error) {
        return null;
      }
    }

    function getActiveSpinCoupon() {
      const reward = readSpinReward();
      if (!reward) return null;
      return {
        ...reward,
        label: reward.label || "Spin Reward",
        auto: true,
        removable: false
      };
    }

    function saveSpinReward(prize) {
      if (!prize) return null;
      const reward = {
        code: prize.code,
        label: prize.label,
        type: prize.type,
        value: Number(prize.value) || 0,
        wonAt: Date.now(),
        expiresAt: Date.now() + SPIN_REWARD_TTL_MS
      };
      try {
        localStorage.setItem(SPIN_REWARD_STORAGE_KEY, JSON.stringify(reward));
      } catch (error) {}
      return reward;
    }

    function clearSpinReward() {
      try {
        localStorage.removeItem(SPIN_REWARD_STORAGE_KEY);
      } catch (error) {}
    }


    const BUSINESS_WHATSAPP_NUMBER = "+92 335 0060190";
    const DEFAULT_ADMIN_PASSWORD = "arslanadmin";
    let adminPasswordHash = "";
    let storeHydrated = false;
    let storeReadyResolver = null;
    const storeReady = new Promise((resolve) => { storeReadyResolver = resolve; });
    const storeUpdateCallbacks = [];
    let persistQueue = Promise.resolve();

    function onStoreUpdated(callback) {
      if (storeHydrated) callback();
      else storeUpdateCallbacks.push(callback);
    }

    function notifyStoreUpdateCallbacks(clear = true) {
      const callbacks = [...storeUpdateCallbacks];
      callbacks.forEach((callback) => callback());
      if (clear) storeUpdateCallbacks.length = 0;
    }

    let lastOrderId = "";

    const ORDER_STATUS_STEPS = [
      "Payment Pending",
      "Payment Verified",
      "Pending Verification",
      "Order Verified",
      "Preparing Parcel",
      "Handed to Courier",
      "Out for Delivery",
      "Delivered - Pay Cash",
      "Delivered - Payment Complete",
      "Place Product Review"
    ];

    function formatPKR(amount) {
      return "Rs. " + Math.round(amount).toLocaleString("en-PK");
    }

    function getOrderStatusSteps(order) {
      const online = isOnlineTransferOrder(order);
      return ORDER_STATUS_STEPS.filter((status) => {
        if (online) return !["Pending Verification", "Delivered - Pay Cash"].includes(status);
        return !["Payment Pending", "Payment Verified", "Delivered - Payment Complete"].includes(status);
      }).filter((status) => status !== "Place Product Review");
    }

    // =========================================================================
    // 2. PRODUCT CATALOG DATA WITH VARIANTS & MULTI-ANGLE GALLERIES (PKR)
    // =========================================================================
    const DEFAULT_PRODUCTS = [];
    const DEFAULT_AGE_VARIANTS = [
      { label: "1-2 Years", price: 0, code: "1-2Y" },
      { label: "3-4 Years", price: 0, code: "3-4Y" },
      { label: "5-6 Years", price: 0, code: "5-6Y" },
      { label: "7-8 Years", price: 0, code: "7-8Y" },
      { label: "9-10 Years", price: 0, code: "9-10Y" }
    ];

    const VARIANT_GROUP_DEFS = [
      { type: "color", label: "Color", plural: "Colors" },
      { type: "age", label: "Age", plural: "Ages" },
      { type: "size", label: "Size", plural: "Sizes" },
      { type: "pack", label: "Pack", plural: "Packs" }
    ];

    function variantGroupDef(type) {
      return VARIANT_GROUP_DEFS.find((def) => def.type === type) || null;
    }

    function normalizeVariantOption(option) {
      const label = String((option && (option.label || option.name)) || "").trim();
      const price = Number(option && option.price);
      const normalized = {
        label,
        price: Number.isFinite(price) && price > 0 ? price : 0,
        code: String((option && option.code) || variantCodeFallback(label)).toUpperCase()
      };
      if (option && option.hex) normalized.hex = String(option.hex);
      return normalized;
    }

    function normalizeVariantGroup(group) {
      if (!group || !variantGroupDef(group.type)) return null;
      const options = (Array.isArray(group.options) ? group.options : [])
        .map(normalizeVariantOption)
        .filter((option) => option.label);
      return options.length ? { type: group.type, options } : null;
    }

    function getProductVariantGroups(product) {
      if (!product || !Array.isArray(product.variantGroups)) return [];
      return product.variantGroups.map(normalizeVariantGroup).filter(Boolean);
    }

    function getActiveVariantGroups(product) {
      if (!product || product.variantsEnabled === false) return [];
      return getProductVariantGroups(product);
    }

    function getVariantOptionPrice(product, option) {
      const basePrice = Number(product && product.basePrice) || 0;
      if (!option) return basePrice;
      const explicitPrice = Number(option.price);
      if (Number.isFinite(explicitPrice) && explicitPrice > 0) return explicitPrice;
      return basePrice + (Number(option.delta) || 0);
    }

    function getVariantSelectionPrice(product, selections) {
      const basePrice = Number(product && product.basePrice) || 0;
      return (selections || []).reduce(
        (total, entry) => total + getVariantOptionPrice(product, entry && entry.option) - basePrice,
        basePrice
      );
    }

    function getAgeVariantPrice(product, variant) {
      return getVariantOptionPrice(product, variant);
    }

    function normalizeProductVariants(product) {
      const normalized = { ...product, inStock: product.inStock !== false };
      const basePrice = Number(product.basePrice) || 0;
      const withLegacyPrice = (options) => (options || []).map((option) => {
        const explicitPrice = Number(option.price);
        const legacyDelta = Number(option.delta) || 0;
        return {
          ...option,
          label: option.label || option.name,
          price: explicitPrice > 0 ? explicitPrice : legacyDelta ? basePrice + legacyDelta : 0
        };
      });

      if (Array.isArray(product.variantGroups)) {
        normalized.variantGroups = product.variantGroups.map(normalizeVariantGroup).filter(Boolean);
      } else {
        const groups = [];
        if (Array.isArray(product.colorVariants) && product.colorVariants.length) {
          groups.push(normalizeVariantGroup({ type: "color", options: withLegacyPrice(product.colorVariants) }));
        }
        if (Array.isArray(product.ageVariants) && product.ageVariants.length) {
          groups.push(normalizeVariantGroup({ type: "age", options: withLegacyPrice(product.ageVariants) }));
        } else if (Array.isArray(product.fitVariants) && product.fitVariants.length) {
          groups.push(normalizeVariantGroup({ type: "age", options: withLegacyPrice(product.fitVariants) }));
        }
        normalized.variantGroups = groups.filter(Boolean);
      }

      if (product.variantsEnabled === undefined) {
        normalized.variantsEnabled = normalized.variantGroups.length > 0;
      }
      const ageGroup = normalized.variantGroups.find((group) => group.type === "age");
      normalized.ageVariants = ageGroup ? ageGroup.options.slice() : [];
      return normalized;
    }

    function variantCodeFallback(label) {
      return String(label || "AGE").replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "AGE";
    }

    function getCartVariantLabel(item) {
      if (!item) return "";
      if (item.ageLabel) return item.ageLabel;
      return [item.color, item.fitLabel, item.editionLabel].filter(Boolean).join(" / ");
    }

    function defaultProducts() {
      return JSON.parse(JSON.stringify(DEFAULT_PRODUCTS));
    }


    let PRODUCTS = defaultProducts();

    function saveProducts(nextProducts) {
      PRODUCTS = nextProducts;
      persistStore();
    }

    function resetProducts() {
      PRODUCTS = defaultProducts();
      persistStore();
    }

    function isSitePagesPath() {
      return /(^|\/)pages\/[^/]+$/i.test(window.location.pathname);
    }

    function siteAssetPath(relative) {
      return (isSitePagesPath() ? "../assets/" : "assets/") + relative;
    }

    function sitePagePath(name) {
      return (isSitePagesPath() ? "" : "pages/") + name;
    }

    function resolveSiteImage(source) {
      const value = String(source || "").trim();
      if (!value) return "";
      if (value.startsWith("assets/") && isSitePagesPath()) return "../" + value;
      return value;
    }

    const DEFAULT_FAVICON_FILES = {
      "16x16": siteAssetPath("favicons/favicon-v2-16x16.png"),
      "32x32": siteAssetPath("favicons/favicon-v2-32x32.png"),
      "48x48": siteAssetPath("favicons/favicon-v2-48x48.png"),
      "192x192": siteAssetPath("favicons/favicon-v2-192x192.png"),
      "180x180": siteAssetPath("favicons/favicon-v2-apple-touch-icon.png"),
      any: siteAssetPath("favicons/favicon-v2.ico")
    };
    const DEFAULT_FAVICON = DEFAULT_FAVICON_FILES["32x32"];
    const LEGACY_FAVICON_PATTERN = /^(?:\.\/)?(?:favicon(?:-(?:16x16|32x32|48x48|192x192))?\.(?:png|ico)|apple-touch-icon\.png)$/i;

    const KIDS_TOYS_CATEGORY = {
      name: "Kids Toys",
      label: "Play & Learn",
      image: "assets/images/kids-toys.jpg"
    };

    const DEFAULT_PAYMENT_ACCOUNTS = {
      easypaisa: {
        id: "easypaisa",
        name: "Easypaisa",
        image: "assets/payments/easypaisa.png",
        accountTitle: "MUHAMMAD JAMIL",
        accountNumber: "03127878734"
      },
      jazzcash: {
        id: "jazzcash",
        name: "JazzCash",
        image: "assets/payments/jazzcash.png",
        accountTitle: "MUHAMMAD JAMIL",
        accountNumber: "03127878734"
      },
      sadapay: {
        id: "sadapay",
        name: "SadaPay",
        image: "assets/payments/sadapay.png",
        accountTitle: "MUHAMMAD JAMIL",
        accountNumber: "03127878734"
      }
    };

    function getDefaultPaymentAccounts() {
      return JSON.parse(JSON.stringify(DEFAULT_PAYMENT_ACCOUNTS));
    }

    function getDefaultSiteConfig() {
      return {
        brandName: "KINU",
        brandSub: "Kharidari Is Now Unlimited.",
        favicon: DEFAULT_FAVICON,
        topBanner: "Complimentary Nationwide COD Delivery on Orders Over Rs. 5,000 �?� Open-Parcel Inspection Available",
        whatsappBusiness: BUSINESS_WHATSAPP_NUMBER,
        footerDescription: "Contemporary Pakistani & international fashion house dedicated to architectural tailoring, heavyweight street essentials, and nationwide Cash on Delivery.",
        footerCopyright: "Ac 2026 KINU. All rights reserved. Prices in PKR (Rs.).",
        sections: {
          banner: true, hero: true, philosophy: true, categories: true,
          featured: true, newArrivals: true, editorial: true, catalog: true,
          newsletter: true, footer: true
        },
        philosophy: [
          {
            title: "Cash on Delivery",
            text: "All Pakistan. Pay in PKR at your door. Free over Rs. 5,000.",
            icon: "fa-truck-fast"
          },
          {
            title: "Made with Care",
            text: "Small-batch tailoring designed by KINU.",
            icon: "fa-scissors"
          },
          {
            title: "7-Day Size Exchange",
            text: "Check your parcel at home. Easy doorstep swap.",
            icon: "fa-arrows-rotate"
          }
        ],
        productInfo: JSON.parse(JSON.stringify(DEFAULT_PRODUCT_INFO)),
        delivery: { ...DEFAULT_DELIVERY_SETTINGS },
        paymentAccounts: getDefaultPaymentAccounts(),
        slides: [],

        categories: [{ ...KIDS_TOYS_CATEGORY }],

        footerColumns: [
          {
            title: "Collections", enabled: true,
            links: []

          },
          {
            title: "Customer Care", enabled: true,
            links: [
              { label: "My Orders", href: sitePagePath("orders.html") },
              { label: "Track COD Order", href: sitePagePath("track-order.html") },
              { label: "Privacy & Policy", href: sitePagePath("privacy-policy.html") }

            ]
          }
        ]
      };
    }

    function mergeSiteConfig(saved) {
      const defaults = getDefaultSiteConfig();
      if (!saved) return defaults;
      const merged = {
        ...defaults,
        ...saved,
        sections: { ...defaults.sections, ...(saved.sections || {}) },
        philosophy: Array.isArray(saved.philosophy) ? saved.philosophy : defaults.philosophy,
        productInfo: {
          ...defaults.productInfo,
          ...(saved.productInfo || {}),
          craftPoints: Array.isArray(saved.productInfo?.craftPoints) ? saved.productInfo.craftPoints : defaults.productInfo.craftPoints,
          sizeRows: Array.isArray(saved.productInfo?.sizeRows) ? saved.productInfo.sizeRows : defaults.productInfo.sizeRows
        },
        delivery: { ...defaults.delivery, ...(saved.delivery || {}) },
        paymentAccounts: Object.keys(defaults.paymentAccounts).reduce((accounts, key) => {
          accounts[key] = { ...defaults.paymentAccounts[key], ...((saved.paymentAccounts || {})[key] || {}) };
          return accounts;
        }, {}),
        slides: Array.isArray(saved.slides) ? saved.slides : defaults.slides,
        categories: Array.isArray(saved.categories) ? saved.categories : defaults.categories,
        footerColumns: Array.isArray(saved.footerColumns) ? saved.footerColumns : defaults.footerColumns
      };
      if (!Array.isArray(merged.categories)) merged.categories = [];
      if ((Number(merged.categorySeedVersion) || 0) < 1) {
        const hasKidsToys = merged.categories.some((category) => String(category?.name || "").trim().toLowerCase() === "kids toys");
        if (!hasKidsToys) merged.categories.push({ ...KIDS_TOYS_CATEGORY });
        merged.categorySeedVersion = 1;
      }
      const savedFavicon = typeof merged.favicon === "string" ? merged.favicon.trim() : "";
      const legacyFavicon = LEGACY_FAVICON_PATTERN.test(savedFavicon);
      const legacyInlineSvg = savedFavicon.startsWith("data:image/svg+xml") && (savedFavicon.includes("%3EK%3C") || />\s*K\s*</i.test(savedFavicon));
      if (!savedFavicon || legacyFavicon || legacyInlineSvg) {
        merged.favicon = defaults.favicon;
      } else {
        merged.favicon = savedFavicon;
      }
      return merged;
    }

    let siteConfig = mergeSiteConfig(null);

    function getPaymentAccounts() {
      const defaults = getDefaultPaymentAccounts();
      const saved = siteConfig.paymentAccounts || {};
      return Object.keys(defaults).reduce((accounts, key) => {
        accounts[key] = { ...defaults[key], ...(saved[key] || {}) };
        return accounts;
      }, {});
    }

    function isOnlineTransferOrder(order) {
      return Boolean(order) && (
        order.paymentMethod === "Online Transfer" ||
        (order.payment && order.payment.method === "Online Transfer")
      );
    }

    function getProductInfoSettings() {
      const saved = siteConfig.productInfo || {};
      return {
        craftPoints: Array.isArray(saved.craftPoints) && saved.craftPoints.length ? saved.craftPoints : DEFAULT_PRODUCT_INFO.craftPoints,
        sizeRows: Array.isArray(saved.sizeRows) && saved.sizeRows.length ? saved.sizeRows : DEFAULT_PRODUCT_INFO.sizeRows,
        codText: saved.codText || DEFAULT_PRODUCT_INFO.codText,
        exchangeText: saved.exchangeText || DEFAULT_PRODUCT_INFO.exchangeText
      };
    }

    function getDeliverySettings() {
      const saved = siteConfig.delivery || {};
      const charge = Number(saved.charge);
      const freeThreshold = Number(saved.freeThreshold);
      const mode = saved.mode === "free" || saved.mode === "charge" ? saved.mode : DEFAULT_DELIVERY_SETTINGS.mode;
      return {
        mode,
        charge: Number.isFinite(charge) && charge >= 0 ? charge : DEFAULT_DELIVERY_SETTINGS.charge,
        freeThreshold: Number.isFinite(freeThreshold) && freeThreshold >= 0 ? freeThreshold : DEFAULT_DELIVERY_SETTINGS.freeThreshold
      };
    }


    function saveSiteConfig(nextConfig) {
      siteConfig = nextConfig;
      persistStore();
      applySiteConfig();
    }

    function resetSiteConfig() {
      siteConfig = getDefaultSiteConfig();
      persistStore();
      applySiteConfig();
    }

    function applySiteConfig() {
      const delivery = getDeliverySettings();
      FREE_SHIPPING_THRESHOLD = delivery.freeThreshold;
      COD_SHIPPING_FEE = delivery.charge;
      const customFavicon = siteConfig.favicon && siteConfig.favicon !== DEFAULT_FAVICON ? siteConfig.favicon : "";
      const faviconLinks = Array.from(document.querySelectorAll("link[rel~='icon'], link[rel='apple-touch-icon']"));
      if (!faviconLinks.length) {
        const favicon = document.createElement("link");
        favicon.rel = "icon";
        favicon.type = "image/png";
        favicon.href = customFavicon || DEFAULT_FAVICON;
        document.head.appendChild(favicon);
      } else {
        faviconLinks.forEach((favicon) => {
          const rel = (favicon.getAttribute("rel") || "").toLowerCase();
          if (rel.includes("apple-touch-icon")) {
            favicon.href = customFavicon || DEFAULT_FAVICON_FILES["180x180"];
            return;
          }
          if (customFavicon) {
            favicon.href = customFavicon;
            return;
          }
          const sizes = (favicon.getAttribute("sizes") || "").toLowerCase();
          favicon.href = DEFAULT_FAVICON_FILES[sizes] || (sizes === "any" ? DEFAULT_FAVICON_FILES.any : DEFAULT_FAVICON);
        });
      }

      document.querySelectorAll("[data-brand-main]").forEach((el) => { el.textContent = siteConfig.brandName; });
      document.querySelectorAll("[data-brand-sub]").forEach((el) => { el.textContent = siteConfig.brandSub; });
      document.querySelectorAll("[data-top-banner]").forEach((el) => { el.textContent = siteConfig.topBanner; });
      document.querySelectorAll("[data-footer-description]").forEach((el) => { el.textContent = siteConfig.footerDescription; });
      document.querySelectorAll("[data-footer-copyright]").forEach((el) => { el.textContent = siteConfig.footerCopyright; });
      document.querySelectorAll("[data-section]").forEach((el) => {
        el.classList.toggle("hidden", siteConfig.sections[el.dataset.section] === false);
      });
    }

    // =========================================================================
    // 3. CUSTOMER REVIEWS & LOCAL STORE STATE
    // =========================================================================
    let reviews = [
      {
        id: 101,
        name: "Tariq Mahmood (Lahore)",
        product: "Arslan Structured Wool Overcoat",
        rating: 5,
        date: "2 days ago",
        comment: "Ordered via Cash on Delivery to DHA Lahoreâ€”arrived in 48 hours. The wool weight and shoulder drape rival luxury houses."
      },
      {
        id: 102,
        name: "Ayesha Siddiqui (Islamabad)",
        product: "Desert Sand Draped Trench",
        rating: 5,
        date: "1 week ago",
        comment: "Effortlessly chic. Open-parcel inspection gave me complete confidence before paying Rs. 11,400 at my doorstep."
      },
      {
        id: 103,
        name: "Hamza Tariq (Karachi)",
        product: "Atelier 520gsm Boxy Hoodie",
        rating: 5,
        date: "2 weeks ago",
        comment: "Picked the Relaxed Oversized (L/XL) variantâ€”the 520gsm fleece is super plush and holds its boxy cut after washing."
      },
      {
        id: 104,
        name: "Usman Ghani (Gojra)",
        product: "Sienna Full-Grain Leather Tote",
        rating: 5,
        date: "3 weeks ago",
        comment: "Top-notch leather craftsmanship and smooth COD delivery to Gojra. KINU never disappoints."
        }
      ];

    let cart = [];
    let placedOrders = [];
    let productReviews = [];
    let bulkInquiries = [];
    let lastBulkInquiryId = "";
    let complaints = [];
    let lastComplaintId = "";
    let onCartChanged = null;
    const BUY_NOW_STORAGE_KEY = "kinu-buy-now-item";
    const BUY_NOW_STORAGE_TTL_MS = 10 * 60 * 1000;


    function saveCart() {
      const persisted = persistStore();
      notifyCartChanged();
      return persisted;
    }

    function nextOrderSequence(year) {
      let stored = 0;
      try {
        stored = Number(localStorage.getItem(ORDER_SEQUENCE_STORAGE_KEY + year)) || 0;
      } catch (error) {}
      const existing = placedOrders.reduce((max, order) => {
        const match = String(order.orderId || "").match(/^KINU-(\d{4})-(\d+)$/);
        return match && Number(match[1]) === year ? Math.max(max, Number(match[2])) : max;
      }, 0);
      const next = Math.max(stored, existing) + 1;
      try {
        localStorage.setItem(ORDER_SEQUENCE_STORAGE_KEY + year, String(next));
      } catch (error) {}
      return next;
    }

    function generateOrderId() {
      const year = new Date().getFullYear();
      return `KINU-${year}-${String(nextOrderSequence(year)).padStart(3, "0")}`;
    }

    function getDeviceId() {
      let deviceId = "";
      if (typeof localStorage !== "undefined") {
        try {
          deviceId = localStorage.getItem(DEVICE_ID_STORAGE_KEY) || "";
        } catch (error) {
          deviceId = "";
        }
      }
      if (!deviceId) {
        deviceId = typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `DEV-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        if (typeof localStorage !== "undefined") {
          try {
            localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
          } catch (error) {}
        }
      }
      return deviceId;
    }

    function getVisitorSessionId() {
      let sessionId = "";
      try {
        sessionId = sessionStorage.getItem(VISITOR_SESSION_KEY) || "";
        if (!sessionId) {
          sessionId = `SES-${Date.now()}-${Math.random().toString(36).slice(2)}`;
          sessionStorage.setItem(VISITOR_SESSION_KEY, sessionId);
        }
      } catch (error) {
        sessionId = `SES-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      }
      return sessionId;
    }

    function getVisitorContext() {
      const userAgent = navigator.userAgent || "";
      const isTablet = /ipad|tablet/i.test(userAgent);
      const isMobile = !isTablet && /mobile|android|iphone|ipod/i.test(userAgent);
      let browser = "Other";
      if (/Edg\//.test(userAgent)) browser = "Edge";
      else if (/OPR\//.test(userAgent)) browser = "Opera";
      else if (/Firefox\//.test(userAgent)) browser = "Firefox";
      else if (/Chrome\//.test(userAgent)) browser = "Chrome";
      else if (/Safari\//.test(userAgent)) browser = "Safari";
      let os = "Other";
      if (/Windows NT/.test(userAgent)) os = "Windows";
      else if (/Android/.test(userAgent)) os = "Android";
      else if (/iPad/.test(userAgent)) os = "iPadOS";
      else if (/iPhone/.test(userAgent)) os = "iOS";
      else if (/Macintosh/.test(userAgent)) os = "macOS";
      else if (/Linux/.test(userAgent)) os = "Linux";
      let referrer = "";
      try {
        if (document.referrer) referrer = new URL(document.referrer).hostname;
      } catch (error) {}
      const path = window.location.pathname.replace(/^\/+/, "") || "../index.html";
      return {
        device_id: getDeviceId(),
        session_id: getVisitorSessionId(),
        page: document.body.dataset.page || path.replace(/\.html$/, ""),
        path,
        query: window.location.search ? window.location.search.slice(1) : "",
        device_type: isTablet ? "Tablet" : isMobile ? "Mobile" : "Desktop",
        browser,
        os,
        language: navigator.language || "",
        timezone: typeof Intl !== "undefined" && Intl.DateTimeFormat
          ? Intl.DateTimeFormat().resolvedOptions().timeZone || ""
          : "",
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        referrer,
        user_agent: userAgent
      };
    }

    function getVisitorGeo() {
      if (visitorGeoPromise) return visitorGeoPromise;
      try {
        const cached = sessionStorage.getItem(VISITOR_GEO_KEY);
        if (cached) return Promise.resolve(JSON.parse(cached));
      } catch (error) {}
      visitorGeoPromise = fetch("https://ipwho.is/", { cache: "no-store" })
        .then((response) => response.ok ? response.json() : null)
        .then((data) => {
          if (!data || data.success === false) return {};
          const geo = {
            country: data.country || "",
            country_code: data.country_code || "",
            region: data.region || "",
            city: data.city || "",
            ip_timezone: data.timezone && data.timezone.id ? data.timezone.id : ""
          };
          try {
            sessionStorage.setItem(VISITOR_GEO_KEY, JSON.stringify(geo));
          } catch (error) {}
          return geo;
        })
        .catch(() => ({}))
        .finally(() => {
          visitorGeoPromise = null;
        });
      return visitorGeoPromise;
    }

    async function sendVisitorEvent(eventType, extra = {}) {
      if (!window.KINUSUPA || !window.KINUSUPA.isReady()) return false;
      try {
        const context = getVisitorContext();
        const geo = await getVisitorGeo();
        window.KINUSUPA.logVisitor({
          event_type: eventType,
          page: context.page,
          country: geo.country || "",
          city: geo.city || "",
          device: context.device_type,
          browser: context.browser,
          session_id: context.session_id,
          product_id: extra.product_id ? Number(extra.product_id) || null : null,
          data: Object.assign({
            path: context.path,
            device_id: context.device_id,
            os: context.os,
            viewport: context.viewport,
            product_name: extra.product_name || ""
          }, extra),
          created_at: new Date().toISOString()
        });
        return true;
      } catch (error) {
        return false;
      }
    }

    function trackProductView(product) {
      if (!product) return;
      sendVisitorEvent("product_view", {
        product_id: String(product.id || ""),
        product_name: String(product.name || "")
      });
    }

    function initVisitorTracking() {
      if ((document.body.dataset.page || "") === "admin") return;
      let visitSent = false;
      try {
        visitSent = sessionStorage.getItem(VISITOR_VISIT_KEY) === "1";
        sessionStorage.setItem(VISITOR_VISIT_KEY, "1");
      } catch (error) {
        visitSent = true;
      }
      if (!visitSent) sendVisitorEvent("visit");
      if (visitorHeartbeatTimer) clearInterval(visitorHeartbeatTimer);
      visitorHeartbeatTimer = window.setInterval(() => {
        if (!document.hidden) sendVisitorEvent("heartbeat");
      }, 45000);
    }

    function getMyOrders() {
      const deviceId = getDeviceId();
      return placedOrders.filter((order) => order.deviceId === deviceId);
    }

    function saveOrders() {
      persistStore();
      renderOrderBadges();
    }

    function saveProductReviews() {

      persistStore();
    }

    function saveBulkInquiries() {
      persistStore();
    }

    function submitBulkInquiry(data) {
      const now = new Date();
      const sequence = String(Date.now()).slice(-6);
      const inquiry = {
        ...data,
        id: `B2B-${now.getFullYear()}-${sequence}`,
        inquiryDate: now.toISOString(),
        status: "New",
        deviceId: getDeviceId()
      };
      bulkInquiries.unshift(inquiry);
      lastBulkInquiryId = inquiry.id;
      saveBulkInquiries();
      return inquiry;
    }

    function adminSetBulkInquiryStatus(id, status) {
      const inquiry = bulkInquiries.find((item) => item.id === id);
      if (!inquiry) return;
      inquiry.status = status;
      saveBulkInquiries();
    }

    function adminDeleteBulkInquiry(id) {
      if (!confirm("Delete this bulk inquiry?")) return;
      const existed = bulkInquiries.some((item) => item.id === id);
      bulkInquiries = bulkInquiries.filter((item) => item.id !== id);
      saveBulkInquiries();
      if (typeof renderAllAdmin === "function") renderAllAdmin();
      if (existed && typeof showToast === "function") showToast("Bulk inquiry deleted.");
    }

    function adminDeleteAllBulkInquiries() {
      if (!confirm("Delete all bulk inquiries?")) return;
      const count = bulkInquiries.length;
      bulkInquiries = [];
      lastBulkInquiryId = "";
      saveBulkInquiries();
      if (typeof renderAllAdmin === "function") renderAllAdmin();
      if (typeof showToast === "function") showToast(count ? `${count} bulk inquiries deleted.` : "No bulk inquiries to delete.");
    }

    function getBulkInquiryItemSummary(inquiry) {
      return (inquiry.items || []).map((item) => {
        const size = item.size || item.age;
        return `${item.name}${size ? " (" + size + ")" : ""} × ${item.qty}`;
      }).join(", ");
    }

    function saveComplaints() {
      persistStore();
    }

    function submitComplaint(data) {
      const now = new Date();
      const sequence = String(Date.now()).slice(-6);
      const complaint = {
        ...data,
        id: `CMP-${now.getFullYear()}-${sequence}`,
        complaintDate: now.toISOString(),
        status: "New",
        deviceId: getDeviceId()
      };
      complaints.unshift(complaint);
      lastComplaintId = complaint.id;
      saveComplaints();
      return complaint;
    }

    function getMyComplaints() {
      const deviceId = getDeviceId();
      return complaints.filter((complaint) => complaint.deviceId === deviceId);
    }

    function adminSetComplaintStatus(id, status) {
      const complaint = complaints.find((item) => item.id === id);
      if (!complaint) return;
      complaint.status = status;
      saveComplaints();
    }

    function adminDeleteComplaint(id) {
      if (!confirm("Delete this complaint?")) return;
      const existed = complaints.some((item) => item.id === id);
      complaints = complaints.filter((item) => item.id !== id);
      saveComplaints();
      if (typeof renderAllAdmin === "function") renderAllAdmin();
      if (existed && typeof showToast === "function") showToast("Complaint deleted.");
    }

    function adminDeleteAllComplaints() {
      if (!confirm("Delete all complaints?")) return;
      const count = complaints.length;
      complaints = [];
      lastComplaintId = "";
      saveComplaints();
      if (typeof renderAllAdmin === "function") renderAllAdmin();
      if (typeof showToast === "function") showToast(count ? `${count} complaints deleted.` : "No complaints to delete.");
    }

    function getStoreStateSnapshot() {

      return {
        products: PRODUCTS,
        siteConfig,
        cart,
        placedOrders,
        productReviews,
        bulkInquiries,
        complaints,
        lastOrderId,
        lastBulkInquiryId,
        lastComplaintId

      };
    }

    const STORE_CACHE_DB_NAME = "kinu-store-cache";
    const STORE_CACHE_STORE_NAME = "state";
    const STORE_CACHE_KEY = "current";

    function openStoreCache() {
      return new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") {
          reject(new Error("IndexedDB unavailable"));
          return;
        }
        const request = indexedDB.open(STORE_CACHE_DB_NAME, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_CACHE_STORE_NAME)) db.createObjectStore(STORE_CACHE_STORE_NAME);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }

    async function loadStoreStateCache() {
      let db = null;
      try {
        db = await openStoreCache();
        return await new Promise((resolve, reject) => {
          const request = db.transaction(STORE_CACHE_STORE_NAME, "readonly").objectStore(STORE_CACHE_STORE_NAME).get(STORE_CACHE_KEY);
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => reject(request.error);
        });
      } catch (error) {
        return null;
      } finally {
        if (db) db.close();
      }
    }

    async function saveStoreStateCache(state) {
      let db = null;
      try {
        db = await openStoreCache();
        await new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_CACHE_STORE_NAME, "readwrite");
          transaction.objectStore(STORE_CACHE_STORE_NAME).put(state, STORE_CACHE_KEY);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        });
      } catch (error) {
        return;
      } finally {
        if (db) db.close();
      }
    }

    let supabasePushLast = 0;
    let supabasePushTimer = 0;
    let supabasePendingSnapshot = null;

    function flushSupabaseSnapshot() {
      if (!window.KINUSUPA || !window.KINUSUPA.isReady()) {
        supabasePendingSnapshot = null;
        return Promise.resolve(false);
      }
      const snapshot = supabasePendingSnapshot;
      if (!snapshot) return Promise.resolve(false);
      supabasePendingSnapshot = null;
      supabasePushLast = Date.now();
      try {
        return Promise.resolve(window.KINUSUPA.pushSnapshot(snapshot, { force: true }));
      } catch (error) {
        return Promise.resolve(false);
      }
    }

    // Debounced push: latest state wins, network never blocks local saves.
    function scheduleSupabasePush(snapshot) {
      if (!window.KINUSUPA || !window.KINUSUPA.isReady()) return;
      supabasePendingSnapshot = snapshot;
      const throttle = Number((window.SUPABASE_CONFIG || {}).pushThrottleMs) || 2500;
      const elapsed = Date.now() - supabasePushLast;
      if (supabasePushTimer) clearTimeout(supabasePushTimer);
      supabasePushTimer = window.setTimeout(() => {
        supabasePushTimer = 0;
        flushSupabaseSnapshot();
      }, Math.max(500, throttle - elapsed));
    }

    function persistStore() {
      const snapshot = {
        ...getStoreStateSnapshot(),
        adminPasswordHash
      };
      persistQueue = persistQueue
        .catch(() => {})
        .then(() => saveStoreStateCache(snapshot).catch(() => {}));
      scheduleSupabasePush(snapshot);
      return persistQueue;

    }

    async function hashAdminPassword(value) {
      const data = new TextEncoder().encode("kinu-admin-salt:" + String(value));
      const buffer = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buffer)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
    }

    async function verifyAdminPassword(value) {
      return Boolean(adminPasswordHash) && (await hashAdminPassword(value)) === adminPasswordHash;
    }

    async function setAdminPassword(value) {
      adminPasswordHash = await hashAdminPassword(value);
      await persistStore();
    }

    async function applyStoreData(data) {
      if (Array.isArray(data.products)) PRODUCTS = data.products.map(normalizeProductVariants);
      if (data.siteConfig) siteConfig = mergeSiteConfig(data.siteConfig);
      if (Array.isArray(data.cart)) cart = data.cart;
      if (Array.isArray(data.placedOrders)) placedOrders = data.placedOrders;
      if (Array.isArray(data.productReviews)) productReviews = data.productReviews;
      if (Array.isArray(data.bulkInquiries)) bulkInquiries = data.bulkInquiries;
      if (Array.isArray(data.complaints)) complaints = data.complaints;
      if (data.lastOrderId) lastOrderId = data.lastOrderId;
      if (data.lastBulkInquiryId) lastBulkInquiryId = data.lastBulkInquiryId;
      if (data.lastComplaintId) lastComplaintId = data.lastComplaintId;
      adminPasswordHash = data.adminPasswordHash || adminPasswordHash || (await hashAdminPassword(DEFAULT_ADMIN_PASSWORD));
    }

    async function hydrateStore() {
      // 1. Local cache first so the page paints fast and works offline.
      const cached = await loadStoreStateCache();
      if (cached && Object.keys(cached).length) {
        await applyStoreData(cached);
        notifyStoreUpdateCallbacks(false);
      }

      // 2. Supabase is authoritative when it has data.
      let remote = null;
      if (window.KINUSUPA && window.KINUSUPA.isReady()) {
        remote = await window.KINUSUPA.pullSnapshot();
      }
      if (remote && typeof remote === "object" && Object.keys(remote).length) {
        await applyStoreData(remote);
        notifyStoreUpdateCallbacks(false);
        saveStoreStateCache({ ...getStoreStateSnapshot(), adminPasswordHash }).catch(() => {});
      }

      if (!adminPasswordHash) {
        adminPasswordHash = await hashAdminPassword(DEFAULT_ADMIN_PASSWORD);
      }
    }

    // Manual sync API used by the admin Cloud tab.
    window.kinuSupabase = {
      async pushNow() {
        const snapshot = { ...getStoreStateSnapshot(), adminPasswordHash };
        if (supabasePushTimer) { clearTimeout(supabasePushTimer); supabasePushTimer = 0; }
        supabasePendingSnapshot = null;
        if (!window.KINUSUPA || !window.KINUSUPA.isReady()) return false;
        return await window.KINUSUPA.pushSnapshot(snapshot, { force: true });
      },
      async pullNow() {
        if (!window.KINUSUPA || !window.KINUSUPA.isReady()) return null;
        const remote = await window.KINUSUPA.pullSnapshot();
        if (!remote || !Object.keys(remote).length) return null;
        await applyStoreData(remote);
        saveStoreStateCache({ ...getStoreStateSnapshot(), adminPasswordHash }).catch(() => {});
        notifyStoreUpdateCallbacks(true);
        applySiteConfig();
        if (typeof renderAllAdmin === "function") renderAllAdmin();
        return remote;
      },
      status() {
        const supa = window.KINUSUPA;
        return {
          configured: Boolean(supa && supa.isReady()),
          online: Boolean(supa && supa.state.online),
          lastSyncAt: supa ? supa.state.lastSyncAt : 0,
          lastError: supa ? supa.state.lastError : "",
          lastMessage: supa ? supa.state.lastMessage : "",
          pendingPush: Boolean(supabasePendingSnapshot)
        };
      },
      log(action, entity, entityId, detail) {
        if (window.KINUSUPA) return window.KINUSUPA.logActivity(action, entity, entityId, detail);
        return null;
      }
    };


    async function applyStoreStateSnapshot(data) {
      if (Array.isArray(data.products)) PRODUCTS = data.products.map(normalizeProductVariants);

      if (data.siteConfig) siteConfig = mergeSiteConfig(data.siteConfig);
      if (Array.isArray(data.cart)) cart = data.cart;
      if (Array.isArray(data.placedOrders)) placedOrders = data.placedOrders;
      if (Array.isArray(data.productReviews)) productReviews = data.productReviews;
      if (Array.isArray(data.bulkInquiries)) bulkInquiries = data.bulkInquiries;
      if (Array.isArray(data.complaints)) complaints = data.complaints;
      if (data.lastOrderId) lastOrderId = data.lastOrderId;
      if (data.lastBulkInquiryId) lastBulkInquiryId = data.lastBulkInquiryId;
      if (data.lastComplaintId) lastComplaintId = data.lastComplaintId;
      await persistStore();

    }

    function setLastOrderId(orderId) {
      lastOrderId = orderId;
      persistStore();
    }

    function getLastOrderId() {
      return lastOrderId;
    }

    function isCompletedOrder(order) {
      const status = String(order.status || "").toLowerCase();
      const deliveredStage = Array.isArray(order.timeline) && order.timeline.some((stage) => /delivered/i.test(stage.label) && stage.done);
      return Boolean(order.completedAt) || status.includes("delivered") || status.includes("completed") || deliveredStage;
    }

    function getEligibleOrderForProduct(productId) {
      const id = Number(productId);
      return placedOrders.find((order) =>
        isCompletedOrder(order) &&
        order.items.some((item) => Number(item.id) === id) &&
        !productReviews.some((review) => review.productId === id && review.orderId === order.orderId)
      ) || null;
    }

    function getProductReviews(productId, productName) {
      const seeded = reviews
        .filter((review) => review.product === productName)
        .map((review) => ({ ...review, images: [], seeded: true }));
      const custom = productReviews.filter((review) => review.productId === Number(productId));
      return [...custom, ...seeded];
    }

    function notifyCartChanged() {
      renderCartBadges();
      if (typeof onCartChanged === "function") onCartChanged();
    }

    function renderCartBadges() {
      document.querySelectorAll("[data-cart-badge]").forEach((el) => {
        el.textContent = cart.reduce((sum, item) => sum + item.qty, 0);
      });
    }

    function renderOrderBadges() {
      document.querySelectorAll("[data-orders-badge]").forEach((el) => {
        el.textContent = getMyOrders().length;
      });

    }

    function addItemToCart(newItem) {
      const sourceProduct = PRODUCTS.find((product) => product.id === Number(newItem.id));
      if (sourceProduct && sourceProduct.inStock === false) {
        showToast(`${sourceProduct.name} is out of stock.`);
        return;
      }
      const existing = cart.find((item) => item.key === newItem.key);
      if (existing) existing.qty += newItem.qty;
      else cart.push({ ...newItem });
      showToast(`Added "${newItem.name}" (${formatPKR(newItem.unitPrice)}) to bag`);
      return saveCart();
    }

    function stageBuyNowItem(item) {
      if (!item || !item.key) return;
      try {
        sessionStorage.setItem(BUY_NOW_STORAGE_KEY, JSON.stringify({ ...item, __stagedAt: Date.now() }));
      } catch (error) {}
    }

    function readPendingBuyNowItem() {
      let raw = null;
      try {
        raw = sessionStorage.getItem(BUY_NOW_STORAGE_KEY);
      } catch (error) {
        return null;
      }
      if (!raw) return null;
      try {
        const item = JSON.parse(raw);
        const stagedAt = Number(item && item.__stagedAt) || 0;
        if (stagedAt && Date.now() - stagedAt > BUY_NOW_STORAGE_TTL_MS) {
          try { sessionStorage.removeItem(BUY_NOW_STORAGE_KEY); } catch (removeError) {}
          return null;
        }
        if (item && item.__stagedAt) delete item.__stagedAt;
        return item && item.key ? item : null;
      } catch (error) {
        return null;
      }
    }

    function applyPendingBuyNowItemToCart(item) {
      if (!item) return false;
      const sourceProduct = PRODUCTS.find((product) => product.id === Number(item.id));
      if (sourceProduct && sourceProduct.inStock === false) return false;
      const qty = Math.max(1, Number(item.qty) || 1);
      const existing = cart.find((entry) => entry.key === item.key);
      if (existing) existing.qty = Math.max(existing.qty, qty);
      else cart.push({ ...item, qty });
      return true;
    }

    function previewPendingBuyNowItem() {
      return applyPendingBuyNowItemToCart(readPendingBuyNowItem());
    }

    function resumePendingBuyNowItem() {
      const item = readPendingBuyNowItem();
      if (!item) return Promise.resolve(false);
      if (!applyPendingBuyNowItemToCart(item)) {
        const sourceProduct = PRODUCTS.find((product) => product.id === Number(item.id));
        if (sourceProduct && sourceProduct.inStock === false) showToast(`${sourceProduct.name} is out of stock.`);
        try { sessionStorage.removeItem(BUY_NOW_STORAGE_KEY); } catch (removeError) {}
        return Promise.resolve(false);
      }
      return saveCart().then(() => {
        try { sessionStorage.removeItem(BUY_NOW_STORAGE_KEY); } catch (removeError) {}
        return true;
      });
    }

    function updateCartQty(index, delta) {
      if (!cart[index]) return;
      cart[index].qty += delta;
      if (cart[index].qty <= 0) cart.splice(index, 1);
      saveCart();
    }

    function removeCartItem(index) {
      cart.splice(index, 1);
      saveCart();
    }

    function clearCart() {
      cart = [];
      saveCart();
    }

    function getCartTotals() {
      const totalCount = cart.reduce((sum, item) => sum + item.qty, 0);
      const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
      const delivery = getDeliverySettings();
      FREE_SHIPPING_THRESHOLD = delivery.freeThreshold;
      COD_SHIPPING_FEE = delivery.charge;
      const shippingBeforeCoupon = subtotal === 0 || delivery.mode === "free" ? 0 : delivery.charge;
      const coupon = null;
      const couponDiscount = 0;
      const shipping = shippingBeforeCoupon;
      const spinCoupon = getActiveSpinCoupon();
      let spinDiscount = 0;
      if (spinCoupon && subtotal > 0) {
        if (spinCoupon.type === "percent") spinDiscount = Math.round(subtotal * spinCoupon.value / 100);
        else if (spinCoupon.type === "fixed") spinDiscount = Number(spinCoupon.value) || 0;
        else if (spinCoupon.type === "free_delivery") spinDiscount = Math.min(shipping, delivery.charge);
      }
      spinDiscount = Math.max(0, Math.min(subtotal, spinDiscount));
      const grandTotal = Math.max(0, subtotal - spinDiscount + shipping);

      return { totalCount, subtotal, shippingBeforeCoupon, shipping, coupon, couponDiscount, spinCoupon, spinDiscount, grandTotal };
    }

    function findProduct(productId) {
      return PRODUCTS.find((p) => p.id === Number(productId)) || null;
    }

    function openProductDetailPage(productId) {
            window.location.href = sitePagePath("product.html?id=" + productId);
    }

    function showToast(message) {
      const toast = document.getElementById("toast-notification");
      const label = document.getElementById("toast-message");
      if (!toast || !label) return;
      label.textContent = message;
      toast.classList.remove("opacity-0", "translate-y-3");
      toast.classList.add("opacity-100", "translate-y-0");
      if (window.toastTimeout) clearTimeout(window.toastTimeout);
      window.toastTimeout = setTimeout(() => {
        toast.classList.remove("opacity-100", "translate-y-0");
        toast.classList.add("opacity-0", "translate-y-3");
      }, 3200);
    }

    function escapeHTML(str) {
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function normalizeWhatsAppNumber(value) {
      let number = String(value || "").replace(/\D/g, "");
      if (!number) return "";
      if (number.startsWith("00")) number = number.slice(2);
      else if (number.startsWith("0")) number = "92" + number.slice(1);
      return number;
    }

    function getOrderDetailsLines(order, heading) {
      const lines = [
        "KINU",
        heading,
        "",
        "Order Reference: " + order.orderId,
        "Order Date: " + order.orderDate,
        "Status: " + (order.status || "Pending Verification"),
        "Payment: " + (isOnlineTransferOrder(order)
          ? "Online Transfer - " + ((order.payment && order.payment.provider) || "Mobile Wallet") + " (" + ((order.payment && order.payment.status) || "Pending Verification") + ")"
          : "Cash on Delivery"),
        "",
        "CUSTOMER DETAILS",
        "Name: " + (order.customer.fullName || "Not provided"),
        "Phone: " + (order.customer.phone || "Not provided"),
        "Email: " + (order.customer.email || "Not provided"),
        "City: " + (order.customer.city || "Not provided"),
        "Address: " + (order.customer.address || "Not provided"),
        "Landmark: " + (order.customer.landmark || "Not provided"),
        "",
        "ORDER ITEMS"
      ];

      (order.items || []).forEach((item, idx) => {
        lines.push((idx + 1) + ". " + item.name);
        lines.push("   Variants: " + getCartVariantLabel(item));

        lines.push("   Quantity: " + item.qty);
        lines.push("   Unit Price: " + formatPKR(item.unitPrice));
        lines.push("   Line Total: " + formatPKR(item.unitPrice * item.qty));
      });

      lines.push("");
      lines.push("CHARGES");
      lines.push("Subtotal: " + formatPKR(order.subtotal));
      const coupon = order.coupon || (order.shippingBeforeCoupon > 0 && order.shipping === 0 ? { code: "KINUFREE", amount: order.shippingBeforeCoupon } : null);
      if (coupon) {
        lines.push("Nationwide COD Delivery: " + formatPKR(order.shippingBeforeCoupon || COD_SHIPPING_FEE || 250));
        lines.push("Coupon " + coupon.code + " (auto-applied): -" + formatPKR(coupon.amount || order.shippingBeforeCoupon || 0));
        lines.push("Delivery After Coupon: FREE");
      } else {
        lines.push("Nationwide COD Delivery: " + (order.shipping === 0 ? "FREE" : formatPKR(order.shipping)));
      }
      if (order.spinCoupon) {
        lines.push("Spin Reward " + order.spinCoupon.code + ": " + (Number(order.spinDiscount) > 0 ? "-" + formatPKR(order.spinDiscount) : order.spinCoupon.label));
      }
      lines.push(isOnlineTransferOrder(order)
        ? "Total Paid Online: " + formatPKR(order.grandTotal)
        : "Total Payable on Delivery: " + formatPKR(order.grandTotal));
      if (isOnlineTransferOrder(order) && order.payment) {
        lines.push("");
        lines.push("ONLINE PAYMENT");
        lines.push("Provider: " + (order.payment.provider || "Online Transfer"));
        lines.push("Account Title: " + (order.payment.accountTitle || "KINU"));
        lines.push("Account Number: " + (order.payment.accountNumber || "Shared on WhatsApp"));
        lines.push("Payment Status: " + ((order.payment && order.payment.status) || "Pending Verification"));
        lines.push("Payment Screenshot: Attached in order record");
      }
      return lines;
    }

    function buildOrderWhatsAppLink(order) {
      const number = normalizeWhatsAppNumber(siteConfig.whatsappBusiness || BUSINESS_WHATSAPP_NUMBER);
      if (!number || !order) return "";
      const online = isOnlineTransferOrder(order);
      const lines = getOrderDetailsLines(order, online ? "ONLINE PAYMENT VERIFICATION" : "COD ORDER VERIFICATION");
      lines.push("");
      lines.push(online ? "Please verify this online payment order." : "Please confirm this Cash on Delivery order.");

      return "https://wa.me/" + number + "?text=" + encodeURIComponent(lines.join("\n"));
    }

    function openOrderWhatsApp(orderId) {
      const order = placedOrders.find((item) => item.orderId === orderId);
      const link = buildOrderWhatsAppLink(order);
      if (!link) {
        showToast("Business WhatsApp number is not configured.");
        return;
      }
      window.open(link, "_blank", "noopener");
    }

    function buildCustomerWhatsAppLink(orderId) {
      const order = placedOrders.find((item) => item.orderId === orderId);
      if (!order) return "";
      const number = normalizeWhatsAppNumber(order.customer.phone);
      if (!number) return "";
      const online = isOnlineTransferOrder(order);
      const lines = getOrderDetailsLines(order, online ? "ONLINE PAYMENT ORDER" : "COD ORDER CONFIRMATION");
      lines.push("");
      lines.push("Thank you for shopping with KINU.");
      lines.push(online
        ? "Payment screenshot received. Verification is pending and will complete within 5 minutes."
        : "Your order is confirmed. Payment will be collected in cash on delivery.");
      lines.push("Please reply to this message if any detail needs correction.");
      return "https://wa.me/" + number + "?text=" + encodeURIComponent(lines.join("\n"));
    }

    function sendCustomerWhatsApp(orderId) {
      const link = buildCustomerWhatsAppLink(orderId);
      if (!link) {
        showToast("Customer WhatsApp number is missing or invalid.");
        return;
      }
      window.open(link, "_blank", "noopener");
    }

    function getOrderStatusIndex(order) {
      const exact = ORDER_STATUS_STEPS.indexOf(order.status);
      if (exact >= 0) return exact;
      const status = String(order.status || "").toLowerCase();
      if (status.includes("payment pending")) return 0;
      if (status.includes("payment verified")) return 1;
      if (status.includes("pending verification")) return 2;
      if (status.includes("verified")) return 3;
      if (status.includes("prepar")) return 4;
      if (status.includes("courier")) return 5;
      if (status.includes("out for delivery")) return 6;
      if (status.includes("delivered") || status.includes("completed")) return 7;
      return 0;
    }

    function setOrderStatus(orderId, status) {
      if (!ORDER_STATUS_STEPS.includes(status)) return false;
      const order = placedOrders.find((item) => item.orderId === orderId);
      if (!order) return false;

      const statusIndex = ORDER_STATUS_STEPS.indexOf(status);
      order.status = status;
      if (status === "Delivered - Pay Cash") order.completedAt = new Date().toISOString();
      else delete order.completedAt;

      if (status.startsWith("Delivered")) order.completedAt = new Date().toISOString();
      if (order.payment && typeof order.payment === "object") {
        if (status === "Payment Pending") order.payment.status = "Pending";
        if (status === "Payment Verified") {
          order.payment.status = "Verified";
          order.payment.verifiedAt = new Date().toISOString();
        }
      }

      if (Array.isArray(order.timeline)) {
        order.timeline.forEach((stage) => {
          const stageIndex = ORDER_STATUS_STEPS.indexOf(stage.label);
          stage.done = stageIndex >= 0 && stageIndex <= statusIndex;
        });
      }
      saveOrders();
      return true;
    }

    function deleteOrder(orderId) {
      const index = placedOrders.findIndex((order) => order.orderId === orderId);
      if (index < 0) return false;
      const [removed] = placedOrders.splice(index, 1);
      productReviews = productReviews.filter((review) => review.orderId !== removed.orderId);
      if (lastOrderId === removed.orderId) lastOrderId = "";
      saveOrders();
      saveProductReviews();
      return true;
    }

    function deleteAllOrders() {
      if (placedOrders.length === 0) return 0;
      const deletedIds = new Set(placedOrders.map((order) => order.orderId));
      const count = placedOrders.length;
      placedOrders = [];
      productReviews = productReviews.filter((review) => !deletedIds.has(review.orderId));
      lastOrderId = "";
      saveOrders();
      saveProductReviews();
      return count;
    }

    function getSalesSummary() {

      const totalOrders = placedOrders.length;
      const revenue = placedOrders.reduce((sum, order) => sum + Number(order.grandTotal || 0), 0);
      const itemsSold = placedOrders.reduce((sum, order) => sum + (order.items || []).reduce((qty, item) => qty + Number(item.qty || 0), 0), 0);
      const pending = placedOrders.filter((order) => !isCompletedOrder(order)).length;
      const delivered = placedOrders.filter((order) => isCompletedOrder(order)).length;
      const productCounts = {};

      placedOrders.forEach((order) => {
        (order.items || []).forEach((item) => {
          productCounts[item.name] = (productCounts[item.name] || 0) + Number(item.qty || 0);
        });
      });

      const topProducts = Object.entries(productCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, qty]) => ({ name, qty }));

      return { totalOrders, revenue, itemsSold, pending, delivered, topProducts };
    }

    let receiptPaymentCountdownId = null;

    function startReceiptPaymentCountdown(order) {
      const panel = document.getElementById("receipt-payment-pending");
      const clock = document.getElementById("receipt-payment-countdown");
      const note = document.getElementById("receipt-payment-wait-text");
      if (receiptPaymentCountdownId) {
        clearInterval(receiptPaymentCountdownId);
        receiptPaymentCountdownId = null;
      }
      if (!panel || !isOnlineTransferOrder(order) || order.status !== "Payment Pending") {
        if (panel) panel.classList.add("hidden");
        return;
      }
      panel.classList.remove("hidden");
      const payment = order.payment || {};
      const submittedAt = Date.parse(payment.submittedAt || order.createdAt || "") || Date.now();
      const deadline = submittedAt + 5 * 60 * 1000;
      const pad = (value) => String(value).padStart(2, "0");
      if (note) note.textContent = "We received your payment screenshot. Please wait 5 minutes while our team verifies it.";
      const tick = () => {
        const remaining = Math.max(0, deadline - Date.now());
        if (clock) {
          const total = Math.ceil(remaining / 1000);
          clock.textContent = `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
        }
        if (remaining <= 0) {
          if (note) note.textContent = "Verification is taking a little longer. Check tracking for the latest update.";
          if (clock) clock.textContent = "00:00";
          if (receiptPaymentCountdownId) {
            clearInterval(receiptPaymentCountdownId);
            receiptPaymentCountdownId = null;
          }
        }
      };
      tick();
      if (deadline > Date.now()) receiptPaymentCountdownId = setInterval(tick, 1000);
    }

    function renderReceipt(order) {
      if (!order) return;
      const set = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
      };
      set("receipt-order-id", order.orderId);
      set("receipt-order-date", order.orderDate);
      set("receipt-customer-name", order.customer.fullName);
      set("receipt-customer-phone", order.customer.phone);
      set("receipt-customer-email", order.customer.email || "No email provided");
      set("receipt-customer-city", `${order.customer.city}, Pakistan`);
      set("receipt-customer-address", order.customer.address);
      set("receipt-customer-landmark", order.customer.landmark ? `Landmark: ${order.customer.landmark}` : "");
      set("receipt-subtotal", formatPKR(order.subtotal));
      set("receipt-shipping", order.shipping === 0 ? "FREE" : formatPKR(order.shipping));
      set("receipt-grand-total", formatPKR(order.grandTotal));

      const online = isOnlineTransferOrder(order);
      const payment = order.payment || {};
      set("receipt-status-badge", online ? `${order.status || "Payment Pending"} - Online Transfer` : "Order Confirmed - COD Scheduled");
      set("receipt-title", online ? "Online Payment Receipt" : "Official COD Receipt");
      set("receipt-subtitle", online ? "KINU - Payment verification pending" : "KINU - Atelier Dispatch Invoice");
      set("receipt-shipping-label", online ? "Nationwide Delivery" : "Nationwide COD Delivery");
      set("receipt-total-label", online ? "Total Paid Online" : "Total Payable on Delivery (COD)");
      set("receipt-payment-method", online
        ? `${payment.provider || "Online Transfer"} - ${payment.accountNumber || "Account details shared on WhatsApp"}`
        : "Cash on Delivery");

      const paymentDetails = document.getElementById("receipt-payment-details");
      if (paymentDetails) paymentDetails.classList.toggle("hidden", !online);
      const screenshot = document.getElementById("receipt-payment-screenshot");
      if (screenshot) {
        if (online && payment.screenshot) {
          screenshot.src = payment.screenshot;
          screenshot.classList.remove("hidden");
        } else {
          screenshot.removeAttribute("src");
          screenshot.classList.add("hidden");
        }
      }
      startReceiptPaymentCountdown(order);

      const tbody = document.getElementById("receipt-items-tbody");
      if (tbody) {
        tbody.innerHTML = order.items.map((item) => `
          <tr>
            <td class="py-3 pr-2">
              <p class="font-semibold text-charcoal">${escapeHTML(item.name)}</p>
              <p class="text-[11px] text-muted">VARIANTS: ${escapeHTML(getCartVariantLabel(item))}</p>

            </td>
            <td class="py-3 text-center font-medium text-charcoal">${item.qty}</td>
            <td class="py-3 text-right font-semibold text-charcoal">${formatPKR(item.unitPrice * item.qty)}</td>
          </tr>
        `).join("");
      }
    }

    document.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      showToast("Right click is disabled on this website.");
    });

    function ensurePreloader() {
      if (document.getElementById("site-preloader")) return;
      const preloader = document.createElement("div");
      preloader.id = "site-preloader";
      preloader.setAttribute("role", "status");
      preloader.setAttribute("aria-live", "polite");
      preloader.innerHTML = `
        <div class="site-preloader-card">
          <img src="${siteAssetPath("images/orange-svgrepo-com.svg")}" alt="" class="site-preloader-orange" />
          <div class="site-preloader-title">KINU</div>
        </div>
      `;
      (document.body || document.documentElement).appendChild(preloader);
    }

    function ensureAIFloatingButton() {
      if ((document.body && document.body.dataset.page) === "lefi-ai") return;
      if (document.getElementById("lefi-ai-floating-btn")) return;
      const button = document.createElement("a");
      button.id = "lefi-ai-floating-btn";
          button.href = sitePagePath("KINUAI.html");
      button.className = "ai-floating-btn group fixed bottom-20 right-5 z-50 w-14 h-14 rounded-full bg-terracotta text-white grid place-items-center shadow-2xl hover:bg-terracottaDark transition";
      button.setAttribute("aria-label", "Open KINU AI");
      button.innerHTML = `
        <span class="ai-floating-ring"></span>
        <i class="fa-solid fa-robot text-lg relative"></i>
        <span class="ai-floating-label">Ask KINU AI</span>
      `;
      (document.body || document.documentElement).appendChild(button);
    }

    function initOpenParcelScroll() {
      const section = document.querySelector("[data-openparcel]");
      if (!section) return;
      const canvas = section.querySelector(".openparcel-canvas");
      const ctx = canvas && canvas.getContext("2d");
      const steps = Array.from(section.querySelectorAll(".openparcel-step"));
      const meter = section.querySelector(".openparcel-meter span");
      const chapterLabels = Array.from(section.querySelectorAll("[data-chapter-label]"));
      const frameNumbers = Array.from(section.querySelectorAll("[data-frame-number]"));
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const rawRoot = section.dataset.frameRoot || "openparcel/frames/";
      const root = rawRoot.endsWith("/") ? rawRoot : `${rawRoot}/`;
      const rootUrl = new URL(root, window.location.href);
      const extensions = ["png", "jpg", "jpeg", "webp"];
      const maxFrames = 600;
      const state = { images: [], active: -1, progress: 0 };

      const pad = (value, width) => String(value).padStart(width, "0");
      const frameUrl = (name) => new URL(name, rootUrl).href;
      const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
      const formatFramePattern = (pattern, value) => pattern.replace(/%0?(\d*)d/g, (match, width) => pad(value, width ? Number.parseInt(width, 10) : 1));

      const loadImage = (src) => new Promise((resolve, reject) => {
        const image = new Image();
        image.decoding = "async";
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(src));
        image.src = src;
      });

      const naturalSort = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

      const readListing = async () => {
        try {
          const response = await fetch(rootUrl.href);
          if (!response.ok) return null;
          const type = response.headers.get("content-type") || "";
          if (!type.includes("html")) return null;
          const html = await response.text();
          const doc = new DOMParser().parseFromString(html, "text/html");
          const links = Array.from(doc.querySelectorAll("a[href]"))
            .map((anchor) => anchor.getAttribute("href"))
            .filter((href) => href && /\.(png|jpe?g|webp)$/i.test(href))
            .map((href) => new URL(href, rootUrl).href);
          const unique = Array.from(new Set(links)).sort(naturalSort);
          return unique.length ? unique : null;
        } catch (error) {
          return null;
        }
      };

      const readManifest = async () => {
        const candidates = ["frames.json", "manifest.json", "frame-manifest.json"];
        for (const name of candidates) {
          const manifestUrl = frameUrl(name);
          try {
            const response = await fetch(manifestUrl);
            if (!response.ok) continue;
            const data = await response.json();
            const list = Array.isArray(data) ? data : data.frames || data.images || data.urls;
            if (!Array.isArray(list) || !list.length) continue;
            return list
              .map((item) => {
                const value = typeof item === "string" ? item : item.src || item.url || item.file || item.path;
                return value ? new URL(value, manifestUrl).href : null;
              })
              .filter(Boolean);
          } catch (error) {}
        }
        return null;
      };

      const loadSources = async (sources) => {
        const frames = [];
        for (const src of sources) {
          const image = await loadImage(src).catch(() => null);
          if (image) frames.push({ src, image });
        }
        return frames;
      };

      const probeFrames = async () => {
        const bases = [
          (n) => `frame_${pad(n, 5)}`,
          (n) => `frame_${pad(n, 4)}`,
          (n) => `frame_${pad(n, 3)}`,
          (n) => `frame_${pad(n, 2)}`,
          (n) => `frame-${pad(n, 5)}`,
          (n) => `frame-${pad(n, 4)}`,
          (n) => `frame-${pad(n, 3)}`,
          (n) => `frame-${pad(n, 2)}`,
          (n) => `frame${pad(n, 5)}`,
          (n) => `frame${pad(n, 4)}`,
          (n) => `frame${pad(n, 3)}`,
          (n) => `frame${pad(n, 2)}`,
          (n) => `ezgif-frame-${pad(n, 4)}`,
          (n) => `ezgif-frame-${pad(n, 3)}`,
          (n) => `frame_${n}`,
          (n) => `frame-${n}`,
          (n) => `frame${n}`,
          (n) => pad(n, 5),
          (n) => pad(n, 4),
          (n) => pad(n, 3),
          (n) => pad(n, 2),
          (n) => `${n}`
        ];

        for (const base of bases) {
          for (const extension of extensions) {
            for (const start of [0, 1]) {
              const firstSrc = frameUrl(`${base(start)}.${extension}`);
              const firstImage = await loadImage(firstSrc).catch(() => null);
              if (!firstImage) continue;
              const frames = [{ src: firstSrc, image: firstImage }];
              let misses = 0;
              for (let index = start + 1; index < start + maxFrames; index += 1) {
                const src = frameUrl(`${base(index)}.${extension}`);
                const image = await loadImage(src).catch(() => null);
                if (!image) {
                  misses += 1;
                  if (misses >= 2) break;
                  continue;
                }
                misses = 0;
                frames.push({ src, image });
              }
              return frames;
            }
          }
        }
        return [];
      };

      const drawFrame = (index) => {
        if (!ctx || !canvas || !state.images.length) return;
        const image = state.images[clamp(index, 0, state.images.length - 1)];
        if (!image || !image.naturalWidth) return;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const width = Math.max(1, Math.round(rect.width * dpr));
        const height = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, rect.width, rect.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        const scale = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
        const drawWidth = image.naturalWidth * scale;
        const drawHeight = image.naturalHeight * scale;
        ctx.drawImage(image, (rect.width - drawWidth) / 2, (rect.height - drawHeight) / 2, drawWidth, drawHeight);
      };

      const updateFrameLabels = (index) => {
        const total = state.images.length;
        const text = total ? `${pad(index + 1, 2)} / ${pad(total, 2)}` : "01 / --";
        frameNumbers.forEach((label) => {
          label.textContent = text;
        });
      };

      const updateStep = (progress) => {
        let active = 0;
        steps.forEach((step, index) => {
          const start = Number.parseFloat(step.dataset.start);
          const threshold = Number.isFinite(start) ? start : index / Math.max(1, steps.length);
          if (progress + 0.0001 >= threshold) active = index;
        });
        steps.forEach((step, index) => {
          const isActive = index === active;
          step.classList.toggle("is-active", isActive);
          if (isActive) step.setAttribute("aria-current", "step");
          else step.removeAttribute("aria-current");
        });
        const activeStep = steps[active];
        if (!activeStep) return;
        const accent = activeStep.dataset.accent || "kinu";
        const chapter = activeStep.dataset.chapter || (accent === "hhc" ? "HHC" : "KINU PK");
        section.dataset.accent = accent;
        chapterLabels.forEach((label) => {
          label.textContent = chapter;
        });
      };

      const updateProgress = () => {
        const rect = section.getBoundingClientRect();
        const travel = Math.max(1, section.offsetHeight - window.innerHeight);
        const progress = clamp(-rect.top / travel, 0, 1);
        state.progress = progress;
        updateStep(progress);
        if (meter) meter.style.transform = `scaleX(${progress})`;
        if (!state.images.length) return;
        const index = Math.round(progress * (state.images.length - 1));
        if (index !== state.active) {
          state.active = index;
          drawFrame(index);
        }
        updateFrameLabels(index);
      };

      let ticking = false;
      const requestUpdate = () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          updateProgress();
        });
      };

      if (!reduceMotion) {
        window.addEventListener("scroll", requestUpdate, { passive: true });
        window.addEventListener("resize", requestUpdate);
      }

      if (typeof ResizeObserver === "function" && canvas) {
        new ResizeObserver(() => drawFrame(state.active)).observe(canvas.parentElement);
      }

      updateProgress();

      const finishFrames = (frames) => {
        if (!frames.length) {
          const title = section.querySelector(".openparcel-fallback-title");
          const text = section.querySelector(".openparcel-fallback-text");
          if (title) title.textContent = "Frames folder not ready";
          if (text) text.textContent = "Add openparcel/frames and refresh";
          return;
        }
        state.images = frames.map((frame) => frame.image);
        state.active = -1;
        section.classList.add("is-frame-ready");
        if (reduceMotion) {
          state.active = state.images.length - 1;
          drawFrame(state.active);
          updateStep(1);
          if (meter) meter.style.transform = "scaleX(1)";
          updateFrameLabels(state.active);
          return;
        }
        updateProgress();
      };

      Promise.resolve()
        .then(async () => {
          const pattern = section.dataset.framePattern;
          const count = Number.parseInt(section.dataset.frameCount || "", 10);
          const start = Number.parseInt(section.dataset.frameStart || "1", 10);
          if (pattern && Number.isFinite(count) && count > 0) {
            const first = Number.isFinite(start) ? start : 1;
            const sources = [];
            for (let index = first; index < first + count; index += 1) {
              sources.push(frameUrl(formatFramePattern(pattern, index)));
            }
            return loadSources(sources);
          }
          const listed = await readListing();
          if (listed) return loadSources(listed);
          const manifest = await readManifest();
          if (manifest) return loadSources(manifest);
          return probeFrames();
        })
        .then(finishFrames)
        .catch(() => finishFrames([]));
    }

    function hidePreloader() {
      const preloader = document.getElementById("site-preloader");
      if (!preloader || preloader.classList.contains("is-hidden")) return;
      preloader.classList.add("is-hidden");
      setTimeout(() => preloader.remove(), 400);
    }

    ensurePreloader();
    const hydrationPromise = hydrateStore();

    document.addEventListener("DOMContentLoaded", () => {
      document.addEventListener("click", (event) => {
        const target = event.target;
        if (!target || typeof target.closest !== "function") return;
        const anchor = target.closest('a[href^="#"]');
        if (!anchor) return;
        const id = anchor.getAttribute("href").slice(1);
        if (!id) return;
        const section = document.getElementById(id);
        if (!section) return;
        event.preventDefault();
        smoothScrollToElement(section);
        try {
          history.replaceState(null, "", `#${id}`);
        } catch (error) {}
      });

      ensureAIFloatingButton();
      initOpenParcelScroll();
      initVisitorTracking();
      applySiteConfig();
      renderCartBadges();
      renderOrderBadges();
      if (storeReadyResolver) storeReadyResolver();

      hydrationPromise.then(() => {
        storeHydrated = true;
        applySiteConfig();
        renderCartBadges();
        renderOrderBadges();
        notifyStoreUpdateCallbacks(true);
        hidePreloader();
      }).catch(() => {
        showToast("Local store load failed.");
        hidePreloader();
      });
    });
