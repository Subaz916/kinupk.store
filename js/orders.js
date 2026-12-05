    function openInvoice(orderId) {
      const order = getMyOrders().find((item) => item.orderId === orderId);
      if (!order) return;
      renderReceipt(order);
      document.getElementById("order-invoice-view").classList.remove("hidden");
      smoothScrollToElement(document.getElementById("order-invoice-view"), 88);
    }

    function renderOrdersList() {
      const listEl = document.getElementById("my-orders-list");
      if (!listEl) return;

      const myOrders = getMyOrders();
      if (myOrders.length === 0) {
        listEl.innerHTML = `
          <div class="text-center py-16 bg-sand/50 rounded-3xl border border-charcoal/10 space-y-3">
            <p class="font-serif text-2xl font-semibold text-charcoal">No Orders Yet</p>
            <p class="text-xs sm:text-sm text-muted max-w-sm mx-auto">Orders placed on this device will appear here with their official invoice and tracking reference.</p>
            <a href="../index.html" class="inline-block mt-2 px-6 py-3 rounded-full bg-terracotta text-white text-xs font-semibold hover:bg-terracottaDark">Start Shopping</a>
          </div>`;
        return;
      }

      listEl.innerHTML = myOrders.map((ord) => `
        <div class="p-4 sm:p-5 rounded-2xl bg-sand/70 border border-charcoal/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-sm font-bold text-terracotta">${ord.orderId}</span>
              <span class="px-2.5 py-0.5 rounded-full ${isCompletedOrder(ord) ? "bg-emerald-900/10 text-emerald-900" : ord.status === "Payment Pending" ? "bg-amber-100 text-amber-800" : "bg-emerald-900/10 text-emerald-900"} text-[10px] font-bold uppercase">${escapeHTML(ord.status || "Pending Verification")}</span>
            </div>
            <p class="text-xs text-muted">${ord.orderDate} &bull; Delivering to <strong class="text-charcoal">${escapeHTML(ord.customer.city)}</strong></p>
            <p class="text-xs font-semibold text-charcoal">${ord.items.length} ${ord.items.length === 1 ? "item" : "items"} &bull; ${isOnlineTransferOrder(ord) ? "Paid Online" : "Payable"}: ${formatPKR(ord.grandTotal)}</p>
          </div>
          <div class="flex flex-wrap gap-2 shrink-0">
            <button onclick="window.location.href='../pages/track-order.html?id=${ord.orderId}'" class="px-4 py-2.5 rounded-full bg-sand hover:bg-charcoal/10 text-charcoal text-xs font-semibold transition">Track</button>
            ${isCompletedOrder(ord) && ord.items[0] ? `<button onclick="window.location.href='../pages/product.html?id=${ord.items[0].id}'" class="px-4 py-2.5 rounded-full bg-terracotta hover:bg-terracottaDark text-white text-xs font-semibold transition">Write Review</button>` : ""}
            <button onclick="openInvoice('${ord.orderId}')" class="px-4 py-2.5 rounded-full bg-terracotta hover:bg-terracottaDark text-white text-xs font-semibold transition">View Invoice</button>
          </div>
        </div>`).join("");
    }

    document.addEventListener("DOMContentLoaded", async () => {
      await storeReady;
      renderOrdersList();
      const requestedId = new URLSearchParams(window.location.search).get("id");
      if (requestedId) openInvoice(requestedId);
      if (!storeHydrated) onStoreUpdated(() => {
        renderOrdersList();
        if (requestedId) openInvoice(requestedId);
      });
    });
