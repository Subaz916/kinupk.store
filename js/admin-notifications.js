(function () {
  "use strict";

  const PASSWORD_KEY = "kinu-admin-session-password";
  const SW_URL = "../sw.js";
  const SW_SCOPE = "../";
  const SOUND_URL = "../shopify_sale_sound.mp3";

  const els = {};
  let refreshing = false;
  let sound = null;

  function ready() {
    els.badge = document.getElementById("admin-push-status-badge");
    els.permission = document.getElementById("admin-push-permission");
    els.count = document.getElementById("admin-push-count");
    els.message = document.getElementById("admin-push-message");
    els.enable = document.getElementById("admin-push-enable-btn");
    els.test = document.getElementById("admin-push-test-btn");
    els.disable = document.getElementById("admin-push-disable-btn");
  }

  function supported() {
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  }

  function password() {
    try {
      return sessionStorage.getItem(PASSWORD_KEY) || "";
    } catch (error) {
      return "";
    }
  }

  function apiUrl() {
    const config = window.KINUSUPA && window.KINUSUPA.config;
    if (!config || !config.url) return "";
    return String(config.url).replace(/\/+$/, "") + "/functions/v1/manage-push-subscription";
  }

  async function api(action, body) {
    const url = apiUrl();
    const adminPassword = password();
    const config = window.KINUSUPA && window.KINUSUPA.config;
    if (!url || !config) throw new Error("Supabase URL is not configured.");
    if (!adminPassword) throw new Error("Login to admin first.");
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-kinu-admin-password": adminPassword,
        Authorization: "Bearer " + config.anonKey,
        apikey: config.anonKey
      },
      body: JSON.stringify(Object.assign({ action }, body || {}))
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Notification request failed (" + response.status + ").");
    return data;
  }

  function setMessage(text, tone) {
    if (!els.message) return;
    els.message.textContent = text;
    els.message.className = "text-[10px] " + (tone === "error" ? "text-red-700" : tone === "ok" ? "text-emerald-700" : "text-muted");
  }

  function setBadge(text, tone) {
    if (!els.badge) return;
    els.badge.textContent = text;
    els.badge.className = "px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider " + (tone === "ok" ? "bg-emerald-100 text-emerald-800" : tone === "warn" ? "bg-amber-100 text-amber-800" : tone === "error" ? "bg-red-100 text-red-800" : "bg-sand text-charcoal");
  }

  function setBusy(busy) {
    const buttons = [els.enable, els.test, els.disable].filter(Boolean);
    buttons.forEach((button) => { button.disabled = busy; button.classList.toggle("opacity-50", busy); });
  }

  function urlBase64ToUint8Array(value) {
    const base64 = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4 || 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function registration() {
    if (!supported()) throw new Error("Push notifications are not supported in this browser.");
    const reg = await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
    await navigator.serviceWorker.ready;
    return reg;
  }

  async function currentSubscription() {
    try {
      const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
      if (!reg || !reg.pushManager) return null;
      return await reg.pushManager.getSubscription();
    } catch (error) {
      return null;
    }
  }

  function deviceInfo() {
    const ua = navigator.userAgent || "";
    let label = "Android device";
    if (/Windows/i.test(ua)) label = "Windows Chrome";
    else if (/Macintosh|Mac OS X/i.test(ua)) label = "Mac Chrome";
    else if (/iPhone|iPad|iPod/i.test(ua)) label = "iOS device";
    else if (/Android/i.test(ua)) label = "Android device";
    return {
      label,
      userAgent: ua,
      platform: navigator.platform || "",
      permission: Notification.permission
    };
  }

  async function saveSubscription(subscription) {
    if (!subscription) return null;
    return api("subscribe", { subscription: subscription.toJSON ? subscription.toJSON() : subscription, device: deviceInfo() });
  }

  async function refreshStatus() {
    if (!els.badge || refreshing) return;
    if (!supported()) {
      setBadge("Unsupported", "warn");
      if (els.permission) els.permission.textContent = "unavailable";
      setMessage("Use a modern Chrome or Android browser with PWA support.", "error");
      return;
    }
    if (!password()) {
      setBadge("Login required", "warn");
      if (els.permission) els.permission.textContent = Notification.permission;
      setMessage("Login to admin first, then enable notifications.", "");
      return;
    }
    refreshing = true;
    try {
      const local = await currentSubscription();
      const data = await api("status", { endpoint: local ? local.endpoint : "" });
      const subscribed = Boolean(local);
      const configured = Boolean(data.vapidConfigured);
      if (els.permission) els.permission.textContent = Notification.permission;
      if (els.count) els.count.textContent = String(data.registeredCount || 0);
      if (!configured) {
        setBadge("VAPID missing", "error");
        setMessage("Supabase VAPID secrets are not configured yet.", "error");
      } else if (subscribed) {
        setBadge("Enabled on this device", "ok");
        setMessage("This device will receive new order alerts. Keep the admin installed for background delivery.", "ok");
      } else if (Notification.permission === "denied") {
        setBadge("Blocked", "error");
        setMessage("Notifications are blocked. Allow notifications for this site in browser settings.", "error");
      } else {
        setBadge("Not enabled", "warn");
        setMessage("Enable notifications on this device to receive new order alerts.", "");
      }
    } catch (error) {
      setBadge("Check failed", "error");
      setMessage(String(error.message || error), "error");
    } finally {
      refreshing = false;
    }
  }

  async function enable() {
    if (!els.enable) return;
    setBusy(true);
    setMessage("Requesting notification permission...", "");
    try {
      if (!supported()) throw new Error("Push notifications are not supported in this browser.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notification permission was not granted.");
      const status = await api("status", {});
      if (!status.vapidPublicKey || !status.vapidConfigured) throw new Error("VAPID keys are not configured on Supabase.");
      const reg = await registration();
      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(status.vapidPublicKey)
        });
      }
      await saveSubscription(subscription);
      setBadge("Enabled on this device", "ok");
      setMessage("Notifications enabled. Send a test to confirm.", "ok");
      await refreshStatus();
    } catch (error) {
      setBadge("Enable failed", "error");
      setMessage(String(error.message || error), "error");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (!els.disable) return;
    setBusy(true);
    setMessage("Removing this device...", "");
    try {
      const subscription = await currentSubscription();
      if (subscription) {
        await api("unsubscribe", { endpoint: subscription.endpoint });
        await subscription.unsubscribe();
      }
      setBadge("Not enabled", "warn");
      setMessage("Notifications disabled on this device.", "");
      await refreshStatus();
    } catch (error) {
      setBadge("Disable failed", "error");
      setMessage(String(error.message || error), "error");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    if (!els.test) return;
    setBusy(true);
    setMessage("Sending test notification...", "");
    try {
      const subscription = await currentSubscription();
      if (!subscription) throw new Error("Enable notifications first.");
      const result = await api("test", { endpoint: subscription.endpoint });
      if (!result.successCount) throw new Error("Test push did not reach any device. Check VAPID secrets and subscription.");
      setBadge("Enabled on this device", "ok");
      setMessage("Test sent. Check your notification shade.", "ok");
    } catch (error) {
      setBadge("Test failed", "error");
      setMessage(String(error.message || error), "error");
    } finally {
      setBusy(false);
    }
  }

  function playSound() {
    try {
      if (!sound) sound = new Audio(SOUND_URL);
      sound.currentTime = 0;
      const promise = sound.play();
      if (promise && promise.catch) promise.catch(() => {});
    } catch (error) {}
  }

  function onServiceWorkerMessage(event) {
    const data = event.data;
    if (!data || !data.type) return;
    if (data.type === "KINU_PUSH_RECEIVED") {
      playSound();
      if (typeof showToast === "function") showToast(data.orderId ? "New order received: " + data.orderId : "New order received.");
      window.setTimeout(() => {
        if (window.KinuAdminOrdersLive) window.KinuAdminOrdersLive.refresh();
      }, 500);
      refreshStatus();
    }
    if (data.type === "KINU_PUSH_SUBSCRIPTION_CHANGED" && data.subscription) {
      saveSubscription({ toJSON: () => data.subscription }).catch(() => {});
      refreshStatus();
    }
    if (data.type === "KINU_NOTIFICATION_CLICK") {
      if (typeof switchAdminTab === "function") switchAdminTab("orders");
      refreshStatus();
    }
  }

  function onAdminUnlocked() {
    refreshStatus();
  }

  async function init() {
    ready();
    if (!els.badge) return;
    if (els.enable) els.enable.addEventListener("click", enable);
    if (els.test) els.test.addEventListener("click", test);
    if (els.disable) els.disable.addEventListener("click", disable);
    if (supported()) {
      navigator.serviceWorker.addEventListener("message", onServiceWorkerMessage);
      try { await registration(); } catch (error) {}
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refreshStatus();
    });
    window.setInterval(() => {
      if (!document.hidden && els.badge && els.badge.offsetParent !== null) refreshStatus();
    }, 45000);
    refreshStatus();
  }

  window.KinuAdminNotifications = {
    onAdminUnlocked,
    refresh: refreshStatus,
    enable,
    disable,
    test
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
