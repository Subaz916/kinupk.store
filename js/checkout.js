    let pendingPaymentScreenshot = null;
    let pendingScreenshotPreviewUrl = "";

    function getCheckoutPaymentMethod() {
      const online = document.getElementById("payment-method-online");
      return online && online.checked ? "online" : "cod";
    }

    function getCheckoutProviderKey() {
      const selected = document.querySelector('input[name="online-provider"]:checked');
      return selected ? selected.value : "easypaisa";
    }

    function getCheckoutProvider() {
      const accounts = getPaymentAccounts();
      const key = getCheckoutProviderKey();
      return accounts[key] || accounts.easypaisa;
    }

    function updateCheckoutPaymentUI() {
      const online = getCheckoutPaymentMethod() === "online";
      const panel = document.getElementById("online-payment-panel");
      const codCard = document.getElementById("payment-cod-card");
      const onlineCard = document.getElementById("payment-online-card");
      const codBadge = document.getElementById("payment-cod-badge");
      const onlineBadge = document.getElementById("payment-online-badge");
      const submitLabel = document.querySelector("#place-order-btn span");

      if (panel) panel.classList.toggle("hidden", !online);
      if (codCard) {
        codCard.classList.toggle("border-terracotta", !online);
        codCard.classList.toggle("border-charcoal/15", online);
        codCard.classList.toggle("ring-2", !online);
        codCard.classList.toggle("ring-terracotta/20", !online);
      }
      if (onlineCard) {
        onlineCard.classList.toggle("border-terracotta", online);
        onlineCard.classList.toggle("border-charcoal/15", !online);
        onlineCard.classList.toggle("ring-2", online);
        onlineCard.classList.toggle("ring-terracotta/20", online);
      }
      if (codBadge) codBadge.classList.toggle("hidden", online);
      if (onlineBadge) onlineBadge.classList.toggle("hidden", !online);
      if (submitLabel) submitLabel.textContent = online ? "I Have Sent Payment - Place Order" : "Confirm Cash on Delivery Order";
      renderOnlinePaymentAccount();
    }

    function renderOnlinePaymentAccount() {
      const provider = getCheckoutProvider();
      const { grandTotal } = getCartTotals();
      const label = document.getElementById("online-provider-label");
      const title = document.getElementById("online-account-title");
      const number = document.getElementById("online-account-number");
      const amount = document.getElementById("online-account-amount");
      const warning = document.getElementById("online-account-warning");
      const copyBtn = document.getElementById("online-copy-account-btn");
      const hasNumber = Boolean(provider && provider.accountNumber);
      if (label) label.textContent = `${provider.name} Account`;
      if (title) title.textContent = provider.accountTitle || "KINU";
      if (number) {
        number.textContent = hasNumber ? provider.accountNumber : "Set in Admin";
        number.classList.toggle("text-amber-300", !hasNumber);
      }
      if (amount) amount.textContent = formatPKR(grandTotal);
      if (warning) warning.classList.toggle("hidden", hasNumber);
      if (copyBtn) {
        copyBtn.disabled = !hasNumber;
        copyBtn.classList.toggle("opacity-50", !hasNumber);
        copyBtn.classList.toggle("cursor-not-allowed", !hasNumber);
      }
    }

    async function copyCheckoutText(text) {
      if (!text) return false;
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (error) {}
      }
      const input = document.createElement("textarea");
      input.value = text;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      let copied = false;
      try {
        copied = document.execCommand("copy");
      } catch (error) {}
      input.remove();
      return copied;
    }

    function compressPaymentScreenshot(file) {
      return new Promise((resolve, reject) => {
        if (!file || !file.type.startsWith("image/")) {
          reject(new Error("Please attach an image screenshot."));
          return;
        }
        if (file.size > 10 * 1024 * 1024) {
          reject(new Error("Screenshot is too large. Use an image under 10 MB."));
          return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read the screenshot."));
        reader.onload = () => {
          const image = new Image();
          image.onerror = () => reject(new Error("Could not load the screenshot."));
          image.onload = () => {
            const maxSide = 1400;
            const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
            const width = Math.max(1, Math.round(image.naturalWidth * scale));
            const height = Math.max(1, Math.round(image.naturalHeight * scale));
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(image, 0, 0, width, height);
            resolve({
              dataUrl: canvas.toDataURL("image/jpeg", 0.78),
              name: file.name || "payment-screenshot.jpg"
            });
          };
          image.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    function resetPaymentScreenshotPreview() {
      pendingPaymentScreenshot = null;
      if (pendingScreenshotPreviewUrl) {
        URL.revokeObjectURL(pendingScreenshotPreviewUrl);
        pendingScreenshotPreviewUrl = "";
      }
      const input = document.getElementById("online-screenshot");
      if (input) input.value = "";
      const name = document.getElementById("online-screenshot-name");
      if (name) name.textContent = "No screenshot attached yet.";
      const preview = document.getElementById("online-screenshot-preview");
      if (preview) preview.classList.add("hidden");
      const image = document.getElementById("online-screenshot-preview-img");
      if (image) image.removeAttribute("src");
    }

    function getCheckoutTimeline(online) {
      if (online) {
        return [
          { label: "Payment Pending", detail: "Payment screenshot received. Verification usually takes 5 minutes.", note: "Keep your transaction ID ready.", done: false },
          { label: "Payment Verified", detail: "Our team verified your online transfer.", done: false },
          { label: "Order Verified", detail: "Order details are confirmed for dispatch.", done: false },
          { label: "Preparing Parcel", detail: "Atelier is packing your selected variants.", done: false },
          { label: "Handed to Courier", detail: "TCS / Leopards pickup pending.", done: false },
          { label: "Out for Delivery", detail: "Courier will call before arrival.", done: false },
          { label: "Delivered - Payment Complete", detail: "Payment is complete. Open-parcel inspection allowed.", done: false },
          { label: "Place Product Review", detail: "After delivery, publish a verified review with photos under your product.", done: false }
        ];
      }
      return [
        { label: "Pending Verification", detail: "COD details received. Phone number and delivery address are being verified.", note: "Check WhatsApp to confirm your order.", done: false },
        { label: "Order Verified", detail: "Verification complete. Your COD order is confirmed for dispatch.", done: false },
        { label: "Preparing Parcel", detail: "Atelier is packing your selected variants.", done: false },
        { label: "Handed to Courier", detail: "TCS / Leopards pickup pending.", done: false },
        { label: "Out for Delivery", detail: "Courier will call before arrival.", done: false },
        { label: "Delivered - Pay Cash", detail: "Open-parcel inspection allowed before payment.", done: false },
        { label: "Place Product Review", detail: "After delivery, publish a verified review with photos under your product.", done: false }
      ];
    }

    function renderCheckoutSummary() {
      const itemsContainer = document.getElementById("checkout-summary-items");
          const { subtotal, shippingBeforeCoupon, shipping, coupon, couponDiscount, spinCoupon, spinDiscount, grandTotal } = getCartTotals();

      if (cart.length === 0) {
        itemsContainer.innerHTML = `
          <div class="text-center py-8 space-y-3">
            <p class="font-serif text-xl font-semibold text-charcoal">Your bag is empty</p>
            <a href="../index.html" class="inline-block px-6 py-3 rounded-full bg-terracotta text-white text-xs font-semibold hover:bg-terracottaDark">Browse Collection</a>
          </div>`;
      } else {
        itemsContainer.innerHTML = cart.map((item) => `
          <div class="flex items-center justify-between gap-3 py-2.5 border-b border-charcoal/10 last:border-b-0">
            <div class="flex items-center gap-3 min-w-0">
              <img src="${item.image}" alt="${item.name}" class="w-12 h-14 rounded-lg object-cover shrink-0 bg-ivory" />
              <div class="min-w-0">
                <p class="text-xs sm:text-sm font-semibold text-charcoal truncate">${item.name}</p>
                <p class="text-[11px] text-muted truncate">VARIANTS: ${getCartVariantLabel(item)}</p>
                <p class="text-[11px] font-medium text-charcoal mt-0.5">Qty: ${item.qty} &times; ${formatPKR(item.unitPrice)}</p>
              </div>
            </div>
            <span class="text-xs sm:text-sm font-bold text-charcoal shrink-0">${formatPKR(item.unitPrice * item.qty)}</span>
          </div>`).join("");
      }

      document.getElementById("checkout-subtotal").textContent = formatPKR(subtotal);
      const shippingEl = document.getElementById("checkout-shipping");
      const shippingOriginalEl = document.getElementById("checkout-shipping-original");
      const couponRowEl = document.getElementById("checkout-coupon-row");
      const couponCodeEl = document.getElementById("checkout-coupon-code");
      const couponDiscountEl = document.getElementById("checkout-coupon-discount");
      const spinRowEl = document.getElementById("checkout-spin-row");
      const spinCodeEl = document.getElementById("checkout-spin-code");
      const spinDiscountEl = document.getElementById("checkout-spin-discount");
      if (shippingOriginalEl) shippingOriginalEl.textContent = shippingBeforeCoupon > 0 ? formatPKR(shippingBeforeCoupon) : "";
      shippingEl.textContent = subtotal === 0 ? "Rs. 0" : shipping === 0 ? "Free Delivery" : formatPKR(shipping);
      shippingEl.classList.toggle("text-emerald-700", subtotal > 0 && shipping === 0);
      shippingEl.classList.toggle("text-charcoal", !(subtotal > 0 && shipping === 0));
      if (couponRowEl) couponRowEl.style.display = coupon ? "flex" : "none";
      if (couponCodeEl) couponCodeEl.textContent = coupon ? coupon.code : "";
      if (couponDiscountEl) couponDiscountEl.textContent = coupon ? `- ${formatPKR(couponDiscount)}` : "";
      if (spinRowEl) spinRowEl.style.display = spinCoupon && spinDiscount > 0 ? "flex" : "none";
      if (spinCodeEl) spinCodeEl.textContent = spinCoupon ? spinCoupon.code : "";
      if (spinDiscountEl) spinDiscountEl.textContent = spinCoupon && spinDiscount > 0 ? `- ${formatPKR(spinDiscount)}` : "";
      document.getElementById("checkout-grand-total").textContent = formatPKR(grandTotal);
      renderOnlinePaymentAccount();
    }

    document.addEventListener("DOMContentLoaded", async () => {
      await storeReady;
      if (typeof previewPendingBuyNowItem === "function") previewPendingBuyNowItem();
      renderCheckoutSummary();
      updateCheckoutPaymentUI();
      const finishCheckoutHydration = async () => {
        if (typeof resumePendingBuyNowItem === "function") await resumePendingBuyNowItem();
        renderCheckoutSummary();
        updateCheckoutPaymentUI();
      };
      if (storeHydrated) finishCheckoutHydration();
      else onStoreUpdated(finishCheckoutHydration);

      const phoneInput = document.getElementById("cod-phone");
      phoneInput.addEventListener("input", (e) => {
        let digits = e.target.value.replace(/\D/g, "").slice(0, 11);
        e.target.value = digits.length > 4 ? digits.slice(0, 4) + "-" + digits.slice(4) : digits;
      });

      document.querySelectorAll('input[name="payment-method"]').forEach((radio) => {
        radio.addEventListener("change", updateCheckoutPaymentUI);
      });
      document.querySelectorAll('input[name="online-provider"]').forEach((radio) => {
        radio.addEventListener("change", renderOnlinePaymentAccount);
      });

      document.getElementById("online-copy-account-btn").addEventListener("click", async () => {
        const provider = getCheckoutProvider();
        if (!provider.accountNumber) {
          showToast("Account number is not set yet. Please contact us on WhatsApp.");
          return;
        }
        const copied = await copyCheckoutText(provider.accountNumber);
        showToast(copied ? `${provider.name} account number copied.` : "Could not copy. Please select the number manually.");
      });

      document.getElementById("online-screenshot").addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        resetPaymentScreenshotPreview();
        if (!file) return;
        if (!file.type.startsWith("image/")) {
          showToast("Please attach an image screenshot.");
          return;
        }
        if (file.size > 10 * 1024 * 1024) {
          showToast("Screenshot is too large. Use an image under 10 MB.");
          return;
        }
        pendingPaymentScreenshot = file;
        pendingScreenshotPreviewUrl = URL.createObjectURL(file);
        const name = document.getElementById("online-screenshot-name");
        const preview = document.getElementById("online-screenshot-preview");
        const image = document.getElementById("online-screenshot-preview-img");
        if (name) name.textContent = file.name;
        if (image) image.src = pendingScreenshotPreviewUrl;
        if (preview) preview.classList.remove("hidden");
      });

      document.getElementById("cod-order-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (cart.length === 0) {
          showToast("Your shopping bag is empty.");
          return;
        }
        const unavailable = cart.find((item) => {
          const source = PRODUCTS.find((product) => product.id === Number(item.id));
          return source && source.inStock === false;
        });
        if (unavailable) {
          showToast(`${unavailable.name} is out of stock. Remove it to continue.`);
          return;
        }

        const fullName = document.getElementById("cod-fullname").value.trim();
        const phone = document.getElementById("cod-phone").value.trim();
        const email = document.getElementById("cod-email").value.trim();
        const city = document.getElementById("cod-city").value.trim();
        const address = document.getElementById("cod-address").value.trim();
        const landmark = document.getElementById("cod-landmark").value.trim();

        if (phone.replace(/\D/g, "").length < 10) {
          showToast("Please enter a valid 11-digit Pakistani mobile number (e.g., 0300-1234567).");
          phoneInput.focus();
          return;
        }

        const online = getCheckoutPaymentMethod() === "online";
        const provider = getCheckoutProvider();
        if (online && !provider.accountNumber) {
          showToast("Online transfer account details are not set. Please choose COD or contact us on WhatsApp.");
          return;
        }
        if (online && !pendingPaymentScreenshot) {
          showToast("Attach your payment screenshot before placing the order.");
          document.getElementById("online-screenshot").focus();
          return;
        }

        const submitBtn = document.getElementById("place-order-btn");
        const submitLabel = submitBtn.querySelector("span");
        submitBtn.disabled = true;
        if (submitLabel) submitLabel.textContent = online ? "Reading Payment Screenshot..." : "Confirming COD Dispatch...";

        let compressedScreenshot = null;
        if (online) {
          try {
            compressedScreenshot = await compressPaymentScreenshot(pendingPaymentScreenshot);
          } catch (error) {
            submitBtn.disabled = false;
            updateCheckoutPaymentUI();
            showToast(error.message || "Could not read the payment screenshot.");
            return;
          }
          if (submitLabel) submitLabel.textContent = "Placing Order - Payment Pending...";
        }

        setTimeout(() => {
      const { subtotal, shippingBeforeCoupon, shipping, coupon, couponDiscount, spinCoupon, spinDiscount, grandTotal } = getCartTotals();
          const orderId = generateOrderId();
          const orderDate = new Date().toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" });
          const payment = online
            ? {
                method: "Online Transfer",
                provider: provider.name,
                providerKey: provider.id,
                accountTitle: provider.accountTitle || "KINU",
                accountNumber: provider.accountNumber,
                screenshot: compressedScreenshot ? compressedScreenshot.dataUrl : "",
                screenshotName: compressedScreenshot ? compressedScreenshot.name : "",
                status: "Pending",
                submittedAt: new Date().toISOString()
              }
            : { method: "Cash on Delivery", status: "COD" };
          const newOrder = {
            orderId,
            deviceId: getDeviceId(),
            orderDate,
            customer: { fullName, phone, email, city, address, landmark },
            items: JSON.parse(JSON.stringify(cart)),
            subtotal,
            shippingBeforeCoupon,
            shipping,
            coupon,
            couponDiscount,
            spinCoupon,
            spinDiscount,
            grandTotal,
            paymentMethod: online ? "Online Transfer" : "Cash on Delivery",
            payment,
            status: online ? "Payment Pending" : "Pending Verification",
            timeline: getCheckoutTimeline(online)
          };

          placedOrders.unshift(newOrder);
          saveOrders();
          setLastOrderId(orderId);
          if (spinCoupon) clearSpinReward();
          clearCart();
          document.getElementById("cod-order-form").reset();
          resetPaymentScreenshotPreview();
          submitBtn.disabled = false;
          updateCheckoutPaymentUI();

          renderReceipt(newOrder);
          document.getElementById("checkout-form-view").classList.add("hidden");
          document.getElementById("order-receipt-view").classList.remove("hidden");
          smoothScrollTop();
          showToast(online
            ? `Order ${orderId} placed. Payment pending - wait about 5 minutes.`
            : `Order ${orderId} confirmed for Cash on Delivery!`);
        }, online ? 700 : 650);
      });
    });
