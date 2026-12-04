    function renderCheckoutSummary() {
      const itemsContainer = document.getElementById("checkout-summary-items");
      const { subtotal, shippingBeforeCoupon, shipping, coupon, couponDiscount, grandTotal } = getCartTotals();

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
      if (shippingOriginalEl) shippingOriginalEl.textContent = shippingBeforeCoupon > 0 ? formatPKR(shippingBeforeCoupon) : "";
      shippingEl.textContent = subtotal === 0 ? "Rs. 0" : shipping === 0 ? "Free Delivery" : formatPKR(shipping);
      shippingEl.classList.toggle("text-emerald-700", subtotal > 0 && shipping === 0);
      shippingEl.classList.toggle("text-charcoal", !(subtotal > 0 && shipping === 0));
      if (couponRowEl) couponRowEl.style.display = coupon ? "flex" : "none";
      if (couponCodeEl) couponCodeEl.textContent = coupon ? coupon.code : "";
      if (couponDiscountEl) couponDiscountEl.textContent = coupon ? `- ${formatPKR(couponDiscount)}` : "";
      document.getElementById("checkout-grand-total").textContent = formatPKR(grandTotal);
    }

    document.addEventListener("DOMContentLoaded", async () => {
      await storeReady;
      renderCheckoutSummary();
      if (!storeHydrated) onStoreUpdated(renderCheckoutSummary);

      const phoneInput = document.getElementById("cod-phone");
      phoneInput.addEventListener("input", (e) => {
        let digits = e.target.value.replace(/\D/g, "").slice(0, 11);
        e.target.value = digits.length > 4 ? digits.slice(0, 4) + "-" + digits.slice(4) : digits;
      });

      document.getElementById("cod-order-form").addEventListener("submit", (e) => {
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

        const submitBtn = document.getElementById("place-cod-order-btn");
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<span>Confirming COD Dispatch...</span>`;

        setTimeout(() => {
          const { subtotal, shippingBeforeCoupon, shipping, coupon, couponDiscount, grandTotal } = getCartTotals();
          const orderId = generateOrderId();
          const orderDate = new Date().toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" });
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
            grandTotal,
            status: "Pending Verification",
            timeline: [
              { label: "Pending Verification", detail: "COD details received. Phone number and delivery address are being verified.", note: "Check WhatsApp to confirm your order.", done: false },
              { label: "Order Verified", detail: "Verification complete. Your COD order is confirmed for dispatch.", done: false },
              { label: "Preparing Parcel", detail: "Atelier is packing your selected variants.", done: false },
              { label: "Handed to Courier", detail: "TCS / Leopards pickup pending.", done: false },
              { label: "Out for Delivery", detail: "Courier will call before arrival.", done: false },
              { label: "Delivered — Pay Cash", detail: "Open-parcel inspection allowed before payment.", done: false },
              { label: "Place Product Review", detail: "After delivery, publish a verified review with photos under your product.", done: false }
            ]
          };

          placedOrders.unshift(newOrder);
          saveOrders();
          setLastOrderId(orderId);
          clearCart();
          document.getElementById("cod-order-form").reset();
          submitBtn.disabled = false;
          submitBtn.innerHTML = `<span>Confirm Cash on Delivery Order</span>`;

          renderReceipt(newOrder);
          document.getElementById("checkout-form-view").classList.add("hidden");
          document.getElementById("order-receipt-view").classList.remove("hidden");
          smoothScrollTop();
          showToast(`Order ${orderId} confirmed for Cash on Delivery!`);
        }, 650);
      });
    });
