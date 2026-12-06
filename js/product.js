    const pdpState = {
      product: null,
      selectedImageIdx: 0,
      selection: {},
      qty: 1,
      descExpanded: false
    };

    function getPDPGroups() {
      return getActiveVariantGroups(pdpState.product);
    }

    function ensurePDPSelection() {
      const selection = pdpState.selection || (pdpState.selection = {});
      getPDPGroups().forEach((group) => {
        if (!Number.isInteger(selection[group.type]) || selection[group.type] < 0 || selection[group.type] >= group.options.length) {
          selection[group.type] = 0;
        }
      });
    }

    function getPDPSelectedEntries() {
      ensurePDPSelection();
      return getPDPGroups().map((group) => ({
        group,
        option: group.options[pdpState.selection[group.type]] || group.options[0]
      }));
    }

    function getCurrentPDPUnitPrice() {
      if (!pdpState.product) return 0;
      return getVariantSelectionPrice(pdpState.product, getPDPSelectedEntries());
    }

    function renderPDPGallery() {
      const { product, selectedImageIdx } = pdpState;
      const mainImg = document.getElementById("pdp-main-img");
      mainImg.src = product.images[selectedImageIdx] || product.images[0];
      mainImg.alt = product.name;
      document.getElementById("pdp-thumbnails").innerHTML = product.images.map((imgUrl, idx) => `
        <button type="button" onclick="selectPDPImage(${idx})"
          class="aspect-[3/4] rounded-2xl overflow-hidden border-2 transition ${
            idx === selectedImageIdx ? "border-terracotta shadow-md" : "border-transparent opacity-70 hover:opacity-100"
          }">
          <img src="${imgUrl}" alt="Angle ${idx + 1}" class="w-full h-full object-cover" />
        </button>`).join("");
    }

    function renderPDPVariantsAndPricing() {
      const { product, qty } = pdpState;
      ensurePDPSelection();
      const groups = getPDPGroups();
      const entries = getPDPSelectedEntries();
      const container = document.getElementById("pdp-variant-groups");
      if (container) {
        if (!groups.length) {
          container.innerHTML = "";
          container.classList.add("hidden");
        } else {
          container.classList.remove("hidden");
          container.innerHTML = groups.map((group) => {
            const def = variantGroupDef(group.type);
            const selected = entries.find((entry) => entry.group.type === group.type);
            const buttons = group.options.map((option, idx) => {
              const active = idx === pdpState.selection[group.type];
              const optionPrice = getVariantOptionPrice(product, option);
              const priceLabel = optionPrice === product.basePrice ? "Included" : formatPKR(optionPrice);
              const swatch = group.type === "color" && option.hex
                ? `<span class="inline-block w-3 h-3 rounded-full border border-charcoal/20 mr-1 align-middle" style="background:${escapeHTML(option.hex)}"></span>`
                : "";
              return `
                <button type="button" onclick="selectPDPVariant('${group.type}', ${idx})"
                  class="p-3 rounded-2xl border text-left transition ${
                    active ? "border-terracotta bg-terracotta/10 ring-1 ring-terracotta" : "border-charcoal/15 bg-sand/50 hover:border-charcoal"
                  }">
                  <span class="block text-xs font-bold text-charcoal">${swatch}${escapeHTML(option.label)}</span>
                  <span class="block text-[11px] font-medium ${active ? "text-terracotta" : "text-muted"} mt-0.5">${priceLabel}</span>
                </button>`;
            }).join("");
            return `
              <div class="space-y-2.5" data-pdp-group="${group.type}">
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="font-semibold uppercase tracking-wider text-charcoal">${def ? def.label : group.type} :</span>
                  <span class="font-medium text-terracotta">${escapeHTML(selected ? selected.option.label : "")}</span>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">${buttons}</div>
              </div>`;
          }).join("");
        }
      }

      const unitPrice = getCurrentPDPUnitPrice();
      const totalDelta = unitPrice - product.basePrice;
      const codes = entries.map((entry) => entry.option.code).filter(Boolean);
      const dynamicSKU = codes.length ? `${product.sku}-${codes.join("-")}` : product.sku;

      document.getElementById("pdp-sku-label").textContent = `SKU: ${dynamicSKU}`;
      document.getElementById("pdp-dynamic-price").textContent = formatPKR(unitPrice);
      document.getElementById("pdp-compare-price").textContent = formatPKR(Math.max(unitPrice, (Number(product.comparePrice) || 0) + totalDelta));
      document.getElementById("pdp-qty-val").textContent = qty;
      document.getElementById("pdp-add-to-bag-btn").textContent = `Add to Cart — ${formatPKR(unitPrice * qty)}`;
    }

    function getPDPProductUrl(product) {
      const customUrl = product.url || product.productUrl || product.link;
      if (customUrl) return customUrl;
      return window.location.href.split("?")[0].split("#")[0] + "?id=" + encodeURIComponent(product.id);
    }

    function setupPDPCopyUrl(product) {
      const block = document.getElementById("pdp-copy-url-block");
      const input = document.getElementById("pdp-copy-url");
      const button = document.getElementById("pdp-copy-url-btn");
      if (!block || !input || !button) return;
      block.classList.remove("hidden");
      const url = getPDPProductUrl(product);
      input.value = url;
      button.addEventListener("click", async () => {
        const original = button.innerHTML;
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(url);
          } else {
            input.focus();
            input.select();
            if (!document.execCommand("copy")) throw new Error("Copy command failed");
          }
          button.innerHTML = '<i class="fa-solid fa-check mr-1"></i>Copied';
          showToast("Product link copied.");
        } catch (error) {
          input.focus();
          input.select();
          showToast("Copy failed. Select the link and copy it.");
        }
        setTimeout(() => {
          button.innerHTML = original;
        }, 1400);
      });
    }

    const pdpSharePreviewState = { url: "", filename: "" };

    function getPDPShareImageSource(product) {
      return product.images[pdpState.selectedImageIdx] || product.images[0] || "";
    }

    function getPDPSizeAgeLabels(product) {
      const groups = getActiveVariantGroups(product);
      const group = groups.find((item) => item.type === "size") || groups.find((item) => item.type === "age");
      if (!group) return [];
      return group.options.map((option) => String(option.label || "").trim()).filter(Boolean);
    }

    function loadPDPShareImage(src) {
      return new Promise((resolve) => {
        if (!src) { resolve(null); return; }
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });
    }

    function drawPDPRoundedRect(ctx, x, y, width, height, radius) {
      const r = Math.min(radius, width / 2, height / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + width, y, x + width, y + height, r);
      ctx.arcTo(x + width, y + height, x, y + height, r);
      ctx.arcTo(x, y + height, x, y, r);
      ctx.arcTo(x, y, x + width, y, r);
      ctx.closePath();
    }

    function drawPDPWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
      const words = String(text || "").trim().split(/\s+/).filter(Boolean);
      const lines = [];
      let current = "";
      words.forEach((word) => {
        const test = current ? current + " " + word : word;
        if (ctx.measureText(test).width > maxWidth && current) {
          lines.push(current);
          current = word;
        } else {
          current = test;
        }
      });
      if (current) lines.push(current);
      const visible = lines.slice(0, maxLines);
      if (lines.length > maxLines && visible.length) {
        let last = visible[visible.length - 1];
        while (last.length && ctx.measureText(last + "...").width > maxWidth) last = last.slice(0, -1);
        visible[visible.length - 1] = last + "...";
      }
      visible.forEach((line, idx) => ctx.fillText(line, x, y + idx * lineHeight));
      return y + visible.length * lineHeight;
    }

    function fitPDPText(ctx, text, maxWidth) {
      let value = String(text || "");
      if (ctx.measureText(value).width <= maxWidth) return value;
      while (value.length && ctx.measureText(value + "...").width > maxWidth) value = value.slice(0, -1);
      return value + "...";
    }

    function drawPDPGlow(ctx, x, y, radius, color) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, color);
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }

    function drawPDPNeonCard(ctx, x, y, width, height, radius, borderColor) {
      ctx.save();
      ctx.shadowColor = borderColor;
      ctx.shadowBlur = 26;
      ctx.shadowOffsetY = 0;
      drawPDPRoundedRect(ctx, x, y, width, height, radius);
      ctx.fillStyle = "#141414";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = borderColor;
      ctx.stroke();
      ctx.restore();
    }

    function drawPDPLabels(ctx, labels, x, y, maxWidth) {
      ctx.font = "600 22px Inter, Arial, sans-serif";
      ctx.textBaseline = "alphabetic";
      let cursorX = x;
      let cursorY = y;
      const gap = 12;
      const height = 46;
      labels.forEach((label) => {
        const value = fitPDPText(ctx, label, maxWidth - 38);
        const width = Math.ceil(ctx.measureText(value).width) + 38;
        if (cursorX + width > x + maxWidth) {
          cursorX = x;
          cursorY += height + gap;
        }
        ctx.save();
        ctx.shadowColor = "rgba(255, 122, 26, 0.28)";
        ctx.shadowBlur = 14;
        drawPDPRoundedRect(ctx, cursorX, cursorY, width, height, height / 2);
        ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(255, 122, 26, 0.72)";
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = "#FFFDF8";
        ctx.fillText(value, cursorX + 19, cursorY + 30);
        cursorX += width + gap;
      });
      return cursorY + height;
    }

    function drawPDPTrackedText(ctx, text, x, y, spacing) {
      let cursorX = x;
      String(text || "").split("").forEach((char) => {
        ctx.fillText(char, cursorX, y);
        cursorX += ctx.measureText(char).width + spacing;
      });
      return cursorX;
    }

    function drawPDPSoftCard(ctx, x, y, width, height, radius) {
      ctx.save();
      ctx.shadowColor = "rgba(20, 20, 20, 0.16)";
      ctx.shadowBlur = 34;
      ctx.shadowOffsetY = 14;
      drawPDPRoundedRect(ctx, x, y, width, height, radius);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.restore();
    }

    function drawPDPPill(ctx, text, x, y, background, color, maxWidth) {
      ctx.font = "700 20px Inter, Arial, sans-serif";
      const label = fitPDPText(ctx, String(text || "").toUpperCase(), maxWidth || 420);
      const width = Math.ceil(ctx.measureText(label).width) + 34;
      const height = 42;
      drawPDPRoundedRect(ctx, x, y, width, height, height / 2);
      ctx.fillStyle = background;
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillText(label, x + 17, y + 28);
      return x + width;
    }

    async function createPDPShareBlob(product) {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Image generation failed.");

      const background = ctx.createLinearGradient(0, 0, 0, canvas.height);
      background.addColorStop(0, "#141414");
      background.addColorStop(0.52, "#1E1815");
      background.addColorStop(1, "#0D0C0B");
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      drawPDPGlow(ctx, 930, 390, 390, "rgba(255, 122, 26, 0.32)");
      drawPDPGlow(ctx, 120, 1220, 360, "rgba(242, 239, 233, 0.1)");
      drawPDPGlow(ctx, 930, 1650, 330, "rgba(168, 70, 34, 0.24)");
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 1;
      for (let x = 80; x < canvas.width; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 230);
        ctx.lineTo(x, 1830);
        ctx.stroke();
      }
      for (let y = 310; y < 1830; y += 80) {
        ctx.beginPath();
        ctx.moveTo(64, y);
        ctx.lineTo(1016, y);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = "#FFFDF8";
      ctx.font = "700 54px Georgia, serif";
      ctx.shadowColor = "rgba(255, 122, 26, 0.55)";
      ctx.shadowBlur = 20;
      drawPDPTrackedText(ctx, "KINU", 64, 112, 5);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#FF7A1A";
      ctx.font = "700 22px Inter, Arial, sans-serif";
      drawPDPTrackedText(ctx, "MUHAMMAD SUBHAN", 66, 164, 3);
      drawPDPPill(ctx, product.inStock === false ? "Out of stock" : "COD available", 800, 72, "#FF7A1A", "#FFFFFF", 220);
      const headerLine = ctx.createLinearGradient(64, 0, 1016, 0);
      headerLine.addColorStop(0, "#FF7A1A");
      headerLine.addColorStop(0.5, "#FFFFFF");
      headerLine.addColorStop(1, "#C85A32");
      ctx.fillStyle = headerLine;
      ctx.fillRect(64, 200, 952, 4);

      drawPDPNeonCard(ctx, 54, 246, 592, 780, 46, "rgba(255, 122, 26, 0.72)");
      const image = await loadPDPShareImage(getPDPShareImageSource(product));
      const boxX = 64;
      const boxY = 256;
      const boxW = 572;
      const boxH = 760;
      drawPDPRoundedRect(ctx, boxX, boxY, boxW, boxH, 36);
      ctx.fillStyle = "#141414";
      ctx.fill();
      if (image) {
        ctx.save();
        drawPDPRoundedRect(ctx, boxX, boxY, boxW, boxH, 36);
        ctx.clip();
        const imageRatio = image.width / image.height;
        const boxRatio = boxW / boxH;
        let sx = 0;
        let sy = 0;
        let sw = image.width;
        let sh = image.height;
        if (imageRatio > boxRatio) {
          sh = image.height;
          sw = sh * boxRatio;
          sx = (image.width - sw) / 2;
        } else {
          sw = image.width;
          sh = sw / boxRatio;
          sy = (image.height - sh) / 2;
        }
        ctx.drawImage(image, sx, sy, sw, sh, boxX, boxY, boxW, boxH);
        const shade = ctx.createLinearGradient(0, boxY + boxH - 260, 0, boxY + boxH);
        shade.addColorStop(0, "rgba(20, 20, 20, 0)");
        shade.addColorStop(1, "rgba(20, 20, 20, 0.82)");
        ctx.fillStyle = shade;
        ctx.fillRect(boxX, boxY + boxH - 260, boxW, 260);
        ctx.restore();
      } else {
        ctx.fillStyle = "#B9B4C7";
        ctx.font = "600 28px Inter, Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Product image unavailable", boxX + boxW / 2, boxY + boxH / 2);
        ctx.textAlign = "left";
      }
      drawPDPPill(ctx, product.category || "Collection", boxX + 20, boxY + 20, "rgba(20, 20, 20, 0.82)", "#FFFDF8", 270);
      drawPDPPill(ctx, String(product.sku || `LB-${product.id}`), boxX + 20, boxY + 72, "#FF7A1A", "#141414", 250);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 22px Inter, Arial, sans-serif";
      drawPDPTrackedText(ctx, "SELECTED PIECE", boxX + 24, boxY + boxH - 28, 2);

      drawPDPNeonCard(ctx, 666, 246, 360, 780, 46, "rgba(255, 122, 26, 0.62)");
      const panelX = 696;
      let panelY = 300;
      ctx.fillStyle = "#FF7A1A";
      ctx.font = "700 20px Inter, Arial, sans-serif";
      drawPDPTrackedText(ctx, "PRODUCT", panelX, panelY, 2);
      panelY += 46;
      ctx.fillStyle = "#FFFDF8";
      ctx.font = "700 42px Georgia, serif";
      panelY = drawPDPWrappedText(ctx, String(product.name || "").toUpperCase(), panelX, panelY, 300, 48, 3) + 20;
      drawPDPPill(ctx, "KINU Originals", panelX, panelY, "rgba(255, 255, 255, 0.08)", "#FFFDF8", 300);
      panelY += 66;
      ctx.fillStyle = "#FF7A1A";
      ctx.font = "700 18px Inter, Arial, sans-serif";
      drawPDPTrackedText(ctx, "PRICE", panelX, panelY, 2);
      panelY += 44;
      ctx.fillStyle = "#FF7A1A";
      ctx.font = "700 52px Inter, Arial, sans-serif";
      ctx.shadowColor = "rgba(255, 122, 26, 0.48)";
      ctx.shadowBlur = 18;
      ctx.fillText(formatPKR(product.basePrice), panelX, panelY);
      ctx.shadowBlur = 0;
      panelY += 44;
      const comparePrice = Number(product.comparePrice) || 0;
      if (comparePrice > Number(product.basePrice)) {
        ctx.fillStyle = "#B9B4C7";
        ctx.font = "500 24px Inter, Arial, sans-serif";
        ctx.fillText(`Was ${formatPKR(comparePrice)}`, panelX, panelY + 4);
      }
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(panelX, panelY + 48, 300, 2);
      ctx.fillStyle = "#FF7A1A";
      ctx.font = "700 18px Inter, Arial, sans-serif";
      drawPDPTrackedText(ctx, "DETAILS", panelX, panelY + 88, 2);
      const details = String(product.description || "").trim();
      const shortDetails = details.length > 150 ? details.slice(0, 147) + "..." : details;
      if (shortDetails) {
        ctx.fillStyle = "#D8D3E0";
        ctx.font = "500 22px Inter, Arial, sans-serif";
        drawPDPWrappedText(ctx, shortDetails, panelX, panelY + 128, 300, 28, 3);
      }
      drawPDPRoundedRect(ctx, panelX, 952, 300, 50, 25);
      ctx.fillStyle = "#FF7A1A";
      ctx.fill();
      ctx.fillStyle = "#141414";
      ctx.font = "700 20px Inter, Arial, sans-serif";
      ctx.fillText("COD AVAILABLE", panelX + 60, 984);

      drawPDPNeonCard(ctx, 54, 1054, 972, 392, 44, "rgba(255, 122, 26, 0.62)");
      ctx.fillStyle = "#FF7A1A";
      ctx.font = "700 22px Inter, Arial, sans-serif";
      drawPDPTrackedText(ctx, "AVAILABLE SIZES OR AGES", 94, 1110, 2);
      ctx.fillStyle = "#FF7A1A";
      ctx.fillRect(94, 1126, 90, 4);
      const labels = getPDPSizeAgeLabels(product);
      if (labels.length) {
        drawPDPLabels(ctx, labels, 94, 1160, 884);
      } else {
        ctx.fillStyle = "#FFFDF8";
        ctx.font = "600 30px Inter, Arial, sans-serif";
        ctx.fillText("Ready stock", 94, 1210);
      }

      drawPDPNeonCard(ctx, 54, 1468, 972, 336, 44, "rgba(255, 122, 26, 0.55)");
      ctx.fillStyle = "#FF7A1A";
      ctx.font = "700 20px Inter, Arial, sans-serif";
      drawPDPTrackedText(ctx, "ORDER LINK", 94, 1520, 2);
      ctx.fillStyle = "#FFFDF8";
      ctx.font = "600 26px Inter, Arial, sans-serif";
      drawPDPWrappedText(ctx, getPDPProductUrl(product), 94, 1572, 884, 34, 2);
      ctx.fillStyle = "#D8D3E0";
      ctx.font = "500 22px Inter, Arial, sans-serif";
      drawPDPWrappedText(ctx, "Cash on Delivery available. Share this image on WhatsApp.", 94, 1660, 884, 30, 2);
      ctx.fillStyle = "#FF7A1A";
      ctx.font = "700 22px Inter, Arial, sans-serif";
      drawPDPTrackedText(ctx, "KINU", 94, 1745, 2);

      ctx.fillStyle = "#FF7A1A";
      ctx.fillRect(0, 1830, canvas.width, 90);
      ctx.fillStyle = "#141414";
      ctx.font = "700 22px Inter, Arial, sans-serif";
      drawPDPTrackedText(ctx, "CASH ON DELIVERY AVAILABLE", 70, 1871, 2);
      ctx.font = "600 16px Inter, Arial, sans-serif";
      drawPDPWrappedText(ctx, "KINU", 70, 1902, 940, 20, 1);

      return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Image generation failed.")), "image/png");
      });
    }

    function pdpBlobToFile(blob, filename) {
      if (typeof File !== "function") return null;
      return new File([blob], filename, { type: blob.type || "image/png" });
    }

    function downloadPDPBlob(blob, filename) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function closePDPSharePreview() {
      const modal = document.getElementById("pdp-share-modal");
      if (!modal) return;
      modal.classList.add("hidden");
      modal.classList.remove("flex");
      if (pdpSharePreviewState.url) URL.revokeObjectURL(pdpSharePreviewState.url);
      pdpSharePreviewState.url = "";
    }

    function openPDPSharePreview(product, blob, filename) {
      const modal = document.getElementById("pdp-share-modal");
      const preview = document.getElementById("pdp-share-preview-img");
      const previewLink = document.getElementById("pdp-share-preview-link");
      const downloadBtn = document.getElementById("pdp-share-download-btn");
      const nativeBtn = document.getElementById("pdp-share-native-btn");
      const whatsappLink = document.getElementById("pdp-share-whatsapp-link");
      const closeBtn = document.getElementById("pdp-share-close-btn");
      if (!modal || !preview || !previewLink || !downloadBtn || !nativeBtn || !whatsappLink || !closeBtn) return;

      closePDPSharePreview();
      const previewUrl = URL.createObjectURL(blob);
      const productUrl = getPDPProductUrl(product);
      pdpSharePreviewState = { url: previewUrl, filename };
      preview.src = previewUrl;
      previewLink.href = productUrl;
      whatsappLink.href = "https://wa.me/?text=" + encodeURIComponent(productUrl);

      const file = pdpBlobToFile(blob, filename);
      const canShareFile = Boolean(file && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file], text: productUrl }));
      nativeBtn.classList.toggle("hidden", !canShareFile);
      nativeBtn.onclick = async () => {
        try {
          await navigator.share({ files: [file], text: productUrl });
          closePDPSharePreview();
        } catch (error) {
          if (!error || error.name !== "AbortError") showToast("Sharing failed. Use Download Image.");
        }
      };
      downloadBtn.onclick = () => downloadPDPBlob(blob, filename);
      closeBtn.onclick = closePDPSharePreview;
      modal.onclick = (event) => { if (event.target === modal) closePDPSharePreview(); };
      modal.classList.remove("hidden");
      modal.classList.add("flex");
    }

    function setupPDPWhatsAppShare(product) {
      const button = document.getElementById("pdp-whatsapp-btn");
      if (!button) return;
      button.addEventListener("click", async () => {
        const original = button.innerHTML;
        button.disabled = true;
        button.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>Preparing';
        try {
          const blob = await createPDPShareBlob(product);
          const filename = `kinu-product-${product.id}.png`;
          const file = pdpBlobToFile(blob, filename);
          const productUrl = getPDPProductUrl(product);
          if (file && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file], text: productUrl })) {
            try {
              await navigator.share({ files: [file], text: productUrl });
              showToast("Product image and link ready for WhatsApp.");
            } catch (error) {
              if (!error || error.name !== "AbortError") throw error;
            }
          } else {
            downloadPDPBlob(blob, filename);
            openPDPSharePreview(product, blob, filename);
            showToast("Image downloaded. Open WhatsApp with the product link.");
          }
        } catch (error) {
          showToast("Image generation failed.");
        } finally {
          button.disabled = false;
          button.innerHTML = original;
        }
      });
    }

    const pdpReviewState = { eligibleOrder: null, images: [], rating: 5 };

    function renderPDPReviews() {
      const list = getProductReviews(pdpState.product.id, pdpState.product.name);
      document.getElementById("pdp-product-reviews").innerHTML = list.map((rev) => `
        <article class="p-4 sm:p-5 rounded-2xl bg-sand/60 border border-charcoal/10 space-y-2">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h4 class="text-sm font-bold text-charcoal">${escapeHTML(rev.name)}</h4>
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-900/10 text-emerald-900 text-[10px] font-bold uppercase tracking-wider">
                  <i class="fa-solid fa-check"></i> Verified Buyer
                </span>
              </div>
              <p class="text-[11px] text-muted mt-0.5">${escapeHTML(rev.orderId || rev.date || "Verified order")}</p>
            </div>
            <span class="text-terracotta text-xs tracking-wider shrink-0">${"★".repeat(rev.rating)}${"☆".repeat(5 - rev.rating)}</span>
          </div>
          <p class="text-xs sm:text-sm text-charcoal/85 leading-relaxed">${escapeHTML(rev.comment)}</p>
          ${rev.images && rev.images.length ? `
            <div class="grid grid-cols-3 gap-2 pt-1">
              ${rev.images.map((src) => `<img src="${src}" alt="Customer photo" class="w-full aspect-square object-cover rounded-xl border border-charcoal/10 cursor-zoom-in" onclick="window.open(this.src, '_blank')" />`).join("")}
            </div>` : ""}
        </article>`).join("");
    }

    function setPDPReviewStars(val) {
      pdpReviewState.rating = val;
      document.getElementById("pdp-review-rating-value").value = val;
      document.getElementById("pdp-selected-rating-label").textContent = `${val} out of 5`;
      document.querySelectorAll(".pdp-star-btn").forEach((btn) => {
        const on = Number(btn.dataset.val) <= val;
        btn.classList.toggle("text-terracotta", on);
        btn.classList.toggle("text-charcoal/25", !on);
      });
    }

    function renderPDPReviewAccess() {
      const order = getEligibleOrderForProduct(pdpState.product.id);
      pdpReviewState.eligibleOrder = order;
      const formWrap = document.getElementById("pdp-review-form-wrap");
      const locked = document.getElementById("pdp-review-locked");
      const lockedTitle = document.getElementById("pdp-review-locked-title");
      const lockedText = document.getElementById("pdp-review-locked-text");

      if (order) {
        formWrap.classList.remove("hidden");
        locked.classList.add("hidden");
        document.getElementById("pdp-reviewer-name").value = order.customer.fullName || "";
      } else {
        formWrap.classList.add("hidden");
        locked.classList.remove("hidden");
        const alreadyReviewed = placedOrders.some((placed) =>
          isCompletedOrder(placed) &&
          placed.items.some((item) => Number(item.id) === pdpState.product.id) &&
          productReviews.some((review) => review.orderId === placed.orderId && review.productId === pdpState.product.id)
        );
        lockedTitle.textContent = alreadyReviewed ? "You Already Reviewed This Piece" : "Review Unlocks After Delivery";
        lockedText.innerHTML = alreadyReviewed
          ? "Your verified review is published above. Thank you for shopping with KINU."
          : "Review unlocks when the store owner updates your COD order to delivered. Then return here to upload photos and publish your verified review.";
      }
    }

    function renderPDPReviewPreview() {
      document.getElementById("pdp-review-image-preview").innerHTML = pdpReviewState.images.map((src, idx) => `
        <div class="relative aspect-square rounded-xl overflow-hidden border border-charcoal/15 bg-sand">
          <img src="${src}" alt="Review preview ${idx + 1}" class="w-full h-full object-cover" />
          <button type="button" onclick="removePDPReviewImage(${idx})" class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-charcoal/80 text-ivory text-[10px] hover:bg-terracotta flex items-center justify-center">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>`).join("");
    }

    function removePDPReviewImage(idx) {
      pdpReviewState.images.splice(idx, 1);
      renderPDPReviewPreview();
    }

    function compressReviewImage(file) {
      return new Promise((resolve, reject) => {
        if (!file.type.startsWith("image/")) { reject(new Error("Only image files are allowed.")); return; }
        if (file.size > 5 * 1024 * 1024) { reject(new Error("Each image must be under 5MB.")); return; }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read image."));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("Could not load image."));
          img.onload = () => {
            const maxSide = 900;
            const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", 0.78));
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    async function handlePDPReviewImages(e) {
      const files = Array.from(e.target.files || []).slice(0, 3);
      try {
        const images = [];
        for (const file of files) images.push(await compressReviewImage(file));
        pdpReviewState.images = images;
        renderPDPReviewPreview();
      } catch (err) {
        showToast(err.message);
        e.target.value = "";
      }
    }

    async function submitPDPReview(e) {
      e.preventDefault();
      const order = pdpReviewState.eligibleOrder;
      if (!order) {
        showToast("Review unlocks after your COD order is marked delivered.");
        return;
      }

      const name = document.getElementById("pdp-reviewer-name").value.trim();
      const comment = document.getElementById("pdp-review-comment").value.trim();
      if (!name || !comment) {
        showToast("Add your name and review text.");
        return;
      }

      productReviews.unshift({
        id: Date.now(),
        productId: pdpState.product.id,
        product: pdpState.product.name,
        orderId: order.orderId,
        name,
        rating: pdpReviewState.rating,
        date: new Date().toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" }),
        comment,
        images: [...pdpReviewState.images]
      });
      saveProductReviews();
      const reviewedOrder = placedOrders.find((placed) => placed.orderId === order.orderId);
      if (reviewedOrder && Array.isArray(reviewedOrder.timeline)) {
        reviewedOrder.timeline.forEach((stage) => {
          if (/review/i.test(stage.label)) stage.done = true;
        });
        saveOrders();
      }
      document.getElementById("pdp-review-comment").value = "";
      document.getElementById("pdp-review-images").value = "";
      pdpReviewState.images = [];
      renderPDPReviewPreview();
      renderPDPReviews();
      renderPDPReviewAccess();
      setPDPReviewStars(5);
      showToast("Thank you! Your verified review is now shown under this product.");
    }

    function selectPDPImage(idx) { pdpState.selectedImageIdx = idx; renderPDPGallery(); }
    function selectPDPVariant(type, idx) {
      if (!pdpState.selection) pdpState.selection = {};
      pdpState.selection[type] = idx;
      renderPDPVariantsAndPricing();
    }

    function selectPDPAge(idx) { selectPDPVariant("age", idx); }

    function currentPDPSelection() {
      const { product, qty } = pdpState;
      const entries = getPDPSelectedEntries();
      const unitPrice = getCurrentPDPUnitPrice();
      const codes = entries.map((entry) => entry.option.code).filter(Boolean);
      const key = codes.length ? `${product.sku}-${codes.join("-")}` : product.sku;
      const summary = entries
        .map((entry) => `${(variantGroupDef(entry.group.type) || {}).label || entry.group.type}: ${entry.option.label}`)
        .join(" / ");
      return {
        key, id: product.id, sku: key, name: product.name, unitPrice,
        image: product.images[0], ageLabel: summary || "Standard", variantSummary: summary, qty,
        variants: entries.map((entry) => ({ type: entry.group.type, label: entry.option.label, code: entry.option.code }))
      };
    }

    function renderProductInfoPanels() {
      const globalInfo = getProductInfoSettings();
      const productInfo = pdpState.product && pdpState.product.productInfo ? pdpState.product.productInfo : {};
      const info = {
        ...globalInfo,
        craftPoints: Array.isArray(productInfo.craftPoints) && productInfo.craftPoints.length ? productInfo.craftPoints : globalInfo.craftPoints,
        sizeRows: Array.isArray(productInfo.sizeRows) && productInfo.sizeRows.length ? productInfo.sizeRows : globalInfo.sizeRows,
        codText: productInfo.codText || globalInfo.codText,
        exchangeText: productInfo.exchangeText || globalInfo.exchangeText
      };
      const delivery = getDeliverySettings();
      const craftText = document.getElementById("pdp-craft-text");
      if (craftText) craftText.textContent = productInfo.craftText || (pdpState.product ? pdpState.product.description : "");
      const craftPoints = document.getElementById("pdp-craft-points");
      if (craftPoints) {
        craftPoints.innerHTML = info.craftPoints.map((point) => `<li>${escapeHTML(point)}</li>`).join("");
      }

      const sizeBody = document.getElementById("pdp-sizeguide-body");
      if (sizeBody) {
        sizeBody.innerHTML = info.sizeRows.map((row) => `
          <tr>
            <td class="p-2.5 font-medium">${escapeHTML(row.fit)}</td>
            <td class="p-2.5">${escapeHTML(row.chest)}</td>
            <td class="p-2.5">${escapeHTML(row.length)}</td>
            <td class="p-2.5">${escapeHTML(row.shoulder)}</td>
          </tr>`).join("");
      }

      const codPolicy = document.getElementById("pdp-cod-policy-text");
      if (codPolicy) {
        const freeLine = delivery.mode === "free"
          ? "Free delivery on all orders."
          : delivery.freeThreshold > 0
            ? `Free delivery on orders above ${formatPKR(delivery.freeThreshold)} (flat ${formatPKR(delivery.charge)} below ${formatPKR(delivery.freeThreshold)}).`
            : `Flat ${formatPKR(delivery.charge)} delivery on every order.`;
        codPolicy.innerHTML = `
          <p><strong class="text-charcoal">Nationwide Cash on Delivery:</strong> ${escapeHTML(info.codText)} ${freeLine}</p>
          <p><strong class="text-charcoal">7-Day Hassle-Free Exchange:</strong> ${escapeHTML(info.exchangeText)}</p>`;
      }
    }

    let pdpInfoInitialized = false;

    function initPDPInfoPanels() {
      renderProductInfoPanels();
      if (pdpInfoInitialized) return;
      pdpInfoInitialized = true;

      document.querySelectorAll(".pdp-info-tab").forEach((tabBtn) => {
        tabBtn.addEventListener("click", () => {
          const target = tabBtn.dataset.pdptab;
          document.querySelectorAll(".pdp-info-tab").forEach((b) => {
            b.classList.remove("border-terracotta", "text-charcoal");
            b.classList.add("border-transparent", "text-muted");
          });
          tabBtn.classList.remove("border-transparent", "text-muted");
          tabBtn.classList.add("border-terracotta", "text-charcoal");
          document.querySelectorAll(".pdp-tab-panel").forEach((panel) => {
            panel.classList.add("hidden", "is-hidden");
          });
          const panel = document.getElementById(`pdp-tab-${target}`);
          if (panel) panel.classList.remove("hidden", "is-hidden");
        });
      });
    }

    let pdpInitialized = false;
    let pdpOfferTimerId = null;
    const PDP_OFFER_WINDOW_MS = 2 * 60 * 60 * 1000;
    const PDP_OFFER_STORAGE_PREFIX = "kinu-offer-deadline-";

    function setupPDPDescription() {
      const text = document.getElementById("pdp-short-desc");
      const toggle = document.getElementById("pdp-desc-toggle");
      if (!text || !toggle) return;
      pdpState.descExpanded = false;

      const measure = () => {
        text.classList.remove("is-clamped");
        const lineHeight = Number.parseFloat(getComputedStyle(text).lineHeight) || 24;
        const canCollapse = text.scrollHeight > lineHeight * 2 + 2;
        toggle.classList.toggle("hidden", !canCollapse);
        toggle.classList.toggle("flex", canCollapse);
        text.classList.toggle("is-clamped", canCollapse && !pdpState.descExpanded);
        const label = toggle.querySelector("span");
        const icon = toggle.querySelector("i");
        if (label) label.textContent = pdpState.descExpanded ? "Show less" : "Show more";
        if (icon) icon.classList.toggle("rotate-180", pdpState.descExpanded);
      };

      toggle.onclick = () => {
        pdpState.descExpanded = !pdpState.descExpanded;
        measure();
      };

      measure();
      requestAnimationFrame(measure);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure).catch(() => {});
    }

    function getPDPOfferDeadline(productId) {
      const key = PDP_OFFER_STORAGE_PREFIX + String(productId || "default");
      const now = Date.now();
      let deadline = 0;
      try {
        deadline = Number(localStorage.getItem(key)) || 0;
      } catch (error) {}
      if (!deadline || deadline <= now) {
        deadline = now + PDP_OFFER_WINDOW_MS;
        try {
          localStorage.setItem(key, String(deadline));
        } catch (error) {}
      }
      return { key, deadline };
    }

    function startPDPOfferTimer(productId) {
      const card = document.getElementById("pdp-offer-timer");
      if (!card) return;
      const hoursEl = document.getElementById("pdp-offer-hours");
      const minutesEl = document.getElementById("pdp-offer-minutes");
      const secondsEl = document.getElementById("pdp-offer-seconds");
      const progressEl = document.getElementById("pdp-offer-progress");
      if (!hoursEl || !minutesEl || !secondsEl) return;

      card.classList.remove("hidden");
      if (pdpOfferTimerId) clearInterval(pdpOfferTimerId);

      const store = getPDPOfferDeadline(productId);
      let deadline = store.deadline;

      const pad = (value) => String(value).padStart(2, "0");
      const tick = () => {
        let remaining = deadline - Date.now();
        if (remaining <= 0) {
          deadline = Date.now() + PDP_OFFER_WINDOW_MS;
          try {
            localStorage.setItem(store.key, String(deadline));
          } catch (error) {}
          remaining = deadline - Date.now();
        }
        const totalSeconds = Math.max(0, Math.ceil(remaining / 1000));
        hoursEl.textContent = pad(Math.floor(totalSeconds / 3600));
        minutesEl.textContent = pad(Math.floor((totalSeconds % 3600) / 60));
        secondsEl.textContent = pad(totalSeconds % 60);
        if (progressEl) {
          const percent = Math.max(0, Math.min(100, (remaining / PDP_OFFER_WINDOW_MS) * 100));
          progressEl.style.width = `${percent}%`;
        }
      };

      tick();
      pdpOfferTimerId = setInterval(tick, 1000);
    }

    function updatePDPSearchMetadata(product) {
      document.title = `${product.name} | KINU`;
      const description = document.querySelector('meta[name="description"]');
      if (description) description.setAttribute("content", `${product.name} by KINU. View details, sizes, price, and COD delivery options.`);
      const canonical = document.querySelector('link[rel="canonical"]');
      if (canonical) canonical.href = getPDPProductUrl(product);
    }

    function initPDPPage() {
      const product = findProduct(new URLSearchParams(window.location.search).get("id"));
      if (!product) {
        if (!storeHydrated) {
          onStoreUpdated(initPDPPage);
          return;
        }
        const titleEl = document.getElementById("pdp-title");
        if (titleEl) titleEl.textContent = "Product not found";
        const descEl = document.getElementById("pdp-short-desc");
        if (descEl) descEl.textContent = "Open a product from the store to see live details, sizing, and delivery policy.";
        ["pdp-add-to-bag-btn", "pdp-buy-cod-btn", "pdp-qty-minus", "pdp-qty-plus"].forEach((id) => {
          const btn = document.getElementById(id);
          if (btn) btn.disabled = true;
        });
        const copyBlock = document.getElementById("pdp-copy-url-block");
        if (copyBlock) copyBlock.classList.add("hidden");
        return;
      }
      if (pdpInitialized) return;
      pdpInitialized = true;

      ["pdp-add-to-bag-btn", "pdp-buy-cod-btn", "pdp-qty-minus", "pdp-qty-plus"].forEach((id) => {
        const btn = document.getElementById(id);
        if (btn) {
          btn.disabled = false;
          btn.classList.remove("opacity-50", "cursor-not-allowed");
        }
      });

      Object.assign(pdpState, { product, selectedImageIdx: 0, selection: {}, qty: 1 });
      updatePDPSearchMetadata(product);
      trackProductView(product);

      document.getElementById("pdp-breadcrumb-cat").textContent = product.category;
      document.getElementById("pdp-breadcrumb-name").textContent = product.name;
      document.getElementById("pdp-category-label").textContent = product.category;
      document.getElementById("pdp-title").textContent = product.name;
      document.getElementById("pdp-short-desc").textContent = product.description;
      document.getElementById("pdp-craft-text").textContent = product.description;
      setupPDPDescription();
      startPDPOfferTimer(product.id);

      const badgeEl = document.getElementById("pdp-badge");
      if (product.inStock === false) {
        badgeEl.textContent = "OUT";
        badgeEl.classList.remove("hidden");
        badgeEl.classList.remove("bg-terracottaDark");
        badgeEl.classList.add("bg-red-700");
      } else if (product.badge) {
        badgeEl.textContent = product.badge;
        badgeEl.classList.remove("hidden");
        badgeEl.classList.remove("bg-red-700");
        badgeEl.classList.add("bg-terracottaDark");
      } else {
        badgeEl.classList.add("hidden");
      }

      setupPDPCopyUrl(product);
      setupPDPWhatsAppShare(product);
      renderPDPGallery();
      renderPDPVariantsAndPricing();
      renderPDPReviews();
      renderProductInfoPanels();
      renderPDPReviewAccess();
      setPDPReviewStars(5);
      renderPDPReviewPreview();

      document.querySelectorAll(".pdp-star-btn").forEach((btn) => {
        btn.addEventListener("click", () => setPDPReviewStars(Number(btn.dataset.val)));
      });
      document.getElementById("pdp-review-images").addEventListener("change", handlePDPReviewImages);
      document.getElementById("pdp-review-form").addEventListener("submit", submitPDPReview);

      document.getElementById("pdp-qty-minus").addEventListener("click", () => {
        if (pdpState.qty > 1) { pdpState.qty -= 1; renderPDPVariantsAndPricing(); }
      });
      document.getElementById("pdp-qty-plus").addEventListener("click", () => {
        pdpState.qty += 1; renderPDPVariantsAndPricing();
      });
      const addBtn = document.getElementById("pdp-add-to-bag-btn");
      const buyBtn = document.getElementById("pdp-buy-cod-btn");
      if (product.inStock === false) {
        [addBtn, buyBtn].forEach((btn) => {
          btn.disabled = true;
          btn.classList.add("opacity-50", "cursor-not-allowed");
        });
      }
      addBtn.addEventListener("click", () => addItemToCart(currentPDPSelection()));
      buyBtn.addEventListener("click", () => {
        if (!pdpState.product || product.inStock === false) return;
        const selection = currentPDPSelection();
        if (typeof stageBuyNowItem === "function") stageBuyNowItem(selection);
        else addItemToCart(selection);
        window.location.href = "../pages/checkout.html";
      });

    }

    document.addEventListener("DOMContentLoaded", () => {
      initPDPInfoPanels();
      if (!storeHydrated) onStoreUpdated(initPDPInfoPanels);
    });

    document.addEventListener("DOMContentLoaded", async () => {
      await storeReady;
      initPDPPage();
    });
