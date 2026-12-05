    const COD_TRACK_STAGES = [
      { label: "Pending Verification", detail: "COD details received. Phone number and delivery address are being verified.", note: "Check WhatsApp to confirm your order." },
      { label: "Order Verified", detail: "Verification complete. Your COD order is confirmed for dispatch." },
      { label: "Preparing Parcel", detail: "Atelier is packing your selected variants." },
      { label: "Handed to Courier", detail: "TCS / Leopards pickup pending." },
      { label: "Out for Delivery", detail: "Courier will call before arrival." },
      { label: "Delivered - Pay Cash", detail: "Open-parcel inspection allowed before payment." },
      { label: "Place Product Review", detail: "After delivery, publish a verified review with photos under your product." }
    ];

    const ONLINE_TRACK_STAGES = [
      { label: "Payment Pending", detail: "Payment screenshot received. Verification usually takes 5 minutes.", note: "Check WhatsApp for verification updates." },
      { label: "Payment Verified", detail: "Our team verified your online transfer." },
      { label: "Order Verified", detail: "Order details are confirmed for dispatch." },
      { label: "Preparing Parcel", detail: "Atelier is packing your selected variants." },
      { label: "Handed to Courier", detail: "TCS / Leopards pickup pending." },
      { label: "Out for Delivery", detail: "Courier will call before arrival." },
      { label: "Delivered - Payment Complete", detail: "Payment is complete. Open-parcel inspection allowed." },
      { label: "Place Product Review", detail: "After delivery, publish a verified review with photos under your product." }
    ];

    const COD_TRACK_ICONS = ["fa-clock", "fa-user-check", "fa-box-open", "fa-truck", "fa-route", "fa-hand-holding-dollar", "fa-star"];
    const ONLINE_TRACK_ICONS = ["fa-clock", "fa-check-double", "fa-user-check", "fa-box-open", "fa-truck", "fa-route", "fa-hand-holding-dollar", "fa-star"];

    function getTrackStages(order) {
      const online = isOnlineTransferOrder(order);
      const stages = online ? ONLINE_TRACK_STAGES : COD_TRACK_STAGES;
      const icons = online ? ONLINE_TRACK_ICONS : COD_TRACK_ICONS;
      const statusIndex = stages.findIndex((stage) => stage.label === order.status);
      return stages.map((stage, idx) => {
        let done = statusIndex >= 0
          ? idx <= statusIndex
          : Array.isArray(order.timeline) && order.timeline.some((entry) => entry.label === stage.label && entry.done);
        if (stage.label === "Place Product Review" && productReviews.some((review) => review.orderId === order.orderId)) done = true;
        return { ...stage, icon: icons[idx] || "fa-circle", done };
      });
    }

    function showTrackedOrder(order) {
      const result = document.getElementById("track-result");

      if (!order) {
        result.innerHTML = `
          <div class="track-empty text-center py-14 bg-sand/50 rounded-3xl border border-charcoal/10 space-y-3">
            <div class="track-empty-icon mx-auto w-14 h-14 rounded-full bg-white border border-charcoal/10 flex items-center justify-center shadow-sm">
              <i class="fa-solid fa-magnifying-glass text-terracotta text-xl"></i>
            </div>
            <p class="font-serif text-2xl font-semibold text-charcoal">No matching order found</p>
            <p class="text-xs sm:text-sm text-muted max-w-md mx-auto">Orders placed on this device appear here. Check the reference on your receipt, or open My Orders to see all saved invoices.</p>
            <a href="../pages/orders.html" class="inline-flex items-center gap-2 mt-2 px-6 py-3 rounded-full bg-terracotta text-white text-xs font-semibold hover:bg-terracottaDark transition">
              <i class="fa-regular fa-clipboard"></i> Open My Orders
            </a>
          </div>`;
        result.classList.remove("hidden");
        return;
      }

      const stages = getTrackStages(order);

      result.innerHTML = `
        <div class="track-card bg-ivory rounded-3xl border border-charcoal/10 shadow-sm p-5 sm:p-8 space-y-6 overflow-hidden">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-charcoal/10 pb-5">
            <div>
              <p class="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta flex items-center gap-2">
                <i class="fa-solid fa-receipt"></i> Order Reference
              </p>
              <p class="font-mono text-lg sm:text-2xl font-bold text-charcoal mt-0.5">${order.orderId}</p>
              <p class="text-xs text-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <i class="fa-regular fa-calendar"></i> ${order.orderDate}
                <span>&bull;</span>
                <i class="fa-solid fa-location-dot text-terracotta"></i> ${escapeHTML(order.customer.city)}, Pakistan
              </p>
            </div>
            <span class="track-status self-start inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-900/10 text-emerald-900 text-xs font-semibold">
              <span class="track-status-ring"></span>${escapeHTML(order.status || (isOnlineTransferOrder(order) ? "Payment Pending" : "COD Confirmed"))}
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-sm">
            <div class="track-stat">
              <p class="text-xs text-muted uppercase tracking-wider flex items-center gap-1.5"><i class="fa-solid fa-shirt"></i> Items</p>
              <p class="font-semibold text-charcoal mt-0.5">${order.items.length} piece(s)</p>
            </div>
            <div class="track-stat">
              <p class="text-xs text-muted uppercase tracking-wider flex items-center gap-1.5"><i class="fa-solid fa-hand-holding-dollar"></i> ${isOnlineTransferOrder(order) ? "Total Paid Online" : "Payable on Delivery"}</p>
              <p class="font-semibold text-terracotta mt-0.5">${formatPKR(order.grandTotal)}</p>
            </div>
            <div class="track-stat">
              <p class="text-xs text-muted uppercase tracking-wider flex items-center gap-1.5"><i class="fa-regular fa-user"></i> Recipient</p>
              <p class="font-semibold text-charcoal truncate mt-0.5">${escapeHTML(order.customer.fullName)}</p>
            </div>
          </div>

          <div class="track-timeline pt-2">
            ${stages.map((stage, idx) => `
              <div class="track-stage flex gap-4" style="--stage-delay: ${idx * 0.12}s">
                <div class="flex flex-col items-center">
                  <span class="track-stage-dot ${stage.done ? "is-done" : ""} shrink-0">
                    <i class="fa-solid ${stage.done ? "fa-check" : stage.icon || "fa-circle"} text-[10px]"></i>
                  </span>
                  <span class="track-stage-line w-px flex-1 ${stage.done ? "is-done" : ""}"></span>
                </div>
                <div class="pb-6">
                  <p class="text-sm font-semibold ${stage.done ? "text-charcoal" : "text-muted"} flex flex-wrap items-center gap-2">
                    ${escapeHTML(stage.label)}
                    ${stage.done ? '<span class="track-done-tag">Complete</span>' : '<span class="track-pending-tag">Pending</span>'}
                  </p>
                  <p class="text-xs text-muted mt-0.5">${escapeHTML(stage.detail)}</p>
                  ${stage.note ? `<button type="button" onclick="openOrderWhatsApp('${order.orderId}')" class="mt-1.5 inline-flex items-center gap-1.5 text-xs text-terracotta font-semibold underline underline-offset-2 hover:text-terracottaDark transition"><i class="fa-brands fa-whatsapp"></i> ${escapeHTML(stage.note)}</button>` : ""}
                </div>
              </div>`).join("")}
          </div>

          <div class="flex flex-col sm:flex-row gap-3 pt-2 border-t border-charcoal/10">
            <a href="../pages/orders.html?id=${order.orderId}" class="track-action flex-1 py-3.5 rounded-full bg-terracotta hover:bg-terracottaDark text-white text-xs sm:text-sm font-semibold text-center transition inline-flex items-center justify-center gap-2">
              <i class="fa-solid fa-file-invoice"></i> View Invoice
            </a>
            <a href="../index.html" class="track-action flex-1 py-3.5 rounded-full bg-sand hover:bg-charcoal hover:text-ivory text-charcoal text-xs sm:text-sm font-semibold text-center transition inline-flex items-center justify-center gap-2" style="--stage-delay: 0.08s">
              <i class="fa-solid fa-arrow-left"></i> Continue Shopping
            </a>
          </div>
        </div>`;

      result.classList.remove("hidden");
      smoothScrollToElement(result, 88);
    }

    document.addEventListener("DOMContentLoaded", async () => {
      await storeReady;
      const form = document.getElementById("track-form");
      const btn = document.getElementById("track-submit-btn");
      if (!storeHydrated) {
        btn.disabled = true;
        onStoreUpdated(() => { btn.disabled = false; });
      }

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const query = document.getElementById("track-query").value.trim().toLowerCase();
        if (!query) return;

        btn.classList.add("is-searching");
        btn.disabled = true;

        setTimeout(() => {
          const order = placedOrders.find((o) =>
            o.orderId.toLowerCase() === query || o.customer.phone.replace(/\D/g, "") === query.replace(/\D/g, "")
          );
          showTrackedOrder(order);
          btn.classList.remove("is-searching");
          btn.disabled = false;
        }, 550);
      });

      const requestedId = new URLSearchParams(window.location.search).get("id");
      const initialId = requestedId || getLastOrderId();
      if (initialId) {
        const order = placedOrders.find((o) => o.orderId === initialId);
        if (order) {
          document.getElementById("track-query").value = order.orderId;
          showTrackedOrder(order);
        }
      }
    });
