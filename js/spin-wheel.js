(function () {
  "use strict";

  const SEEN_STORAGE_KEY = "kinu-spin-seen-v3";
  const USED_STORAGE_KEY = "kinu-spin-last-used-v3";
  const REWARD_STORAGE_KEY = "kinu-spin-reward-v3";
  const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;
  const SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;
  const REWARD_TTL_MS = SPIN_COOLDOWN_MS;
  const SPIN_DURATION_MS = 4100;

  const PRIZES = [
    { label: "Free Delivery", lines: ["FREE", "DELIVERY"], code: "SPINFREE", type: "free_delivery", value: 0, color: "#EF476F", text: "#FFFDF8" },
    { label: "7% Off", lines: ["7%", "OFF"], code: "SPIN7", type: "percent", value: 7, color: "#118AB2", text: "#FFFDF8" },
    { label: "Rs. 100 Off", lines: ["Rs. 100", "OFF"], code: "SPIN100", type: "fixed", value: 100, color: "#06D6A0", text: "#141414" },
    { label: "5% Off", lines: ["5%", "OFF"], code: "SPIN5", type: "percent", value: 5, color: "#FFD166", text: "#141414" },
    { label: "Rs. 200 Off", lines: ["Rs. 200", "OFF"], code: "SPIN200", type: "fixed", value: 200, color: "#9B5DE5", text: "#FFFDF8" },
    { label: "10% Off", lines: ["10%", "OFF"], code: "SPIN10", type: "percent", value: 10, color: "#F15BB5", text: "#FFFDF8" },
    { label: "Rs. 300 Off", lines: ["Rs. 300", "OFF"], code: "SPIN300", type: "fixed", value: 300, color: "#00BBF9", text: "#141414" },
    { label: "Rs. 500 Off", lines: ["Rs. 500", "OFF"], code: "SPIN500", type: "fixed", value: 500, color: "#8AC926", text: "#141414" }
  ];

  const WINNING_INDEX = 0;

  let modal = null;
  let canvas = null;
  let ctx = null;
  let spinButton = null;
  let stage = null;
  let rotation = 0;
  let spinning = false;
  let audioContext = null;

  function random() {
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const values = new Uint32Array(1);
      window.crypto.getRandomValues(values);
      return values[0] / 4294967296;
    }
    return Math.random();
  }

  function pktDateKey(timestamp) {
    const date = new Date((typeof timestamp === "number" ? timestamp : Date.now()) + PKT_OFFSET_MS);
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  }

  function todayKey() {
    return pktDateKey(Date.now());
  }

  function formatPkt(timestamp) {
    try {
      return `${new Intl.DateTimeFormat("en-PK", {
        timeZone: "Asia/Karachi",
        day: "2-digit",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true
      }).format(new Date(timestamp))} PKT`;
    } catch (error) {
      return new Date(timestamp).toLocaleString();
    }
  }

  function formatRemaining(milliseconds) {
    const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    if (hours > 0) return `${hours}h ${minutes}m`;
    const seconds = totalSeconds % 60;
    return `${minutes}m ${seconds}s`;
  }

  function hasSeenToday() {
    try {
      return localStorage.getItem(SEEN_STORAGE_KEY) === todayKey();
    } catch (error) {
      return false;
    }
  }

  function purgeLegacySpinState() {
    try {
      ["kinu-spin-seen-v1", "kinu-spin-reward-v1", "kinu-spin-seen-v2", "kinu-spin-used-v2", "kinu-spin-reward-v2"].forEach((key) => {
        localStorage.removeItem(key);
      });
    } catch (error) {}
  }

  function markSeenToday() {
    try {
      localStorage.setItem(SEEN_STORAGE_KEY, todayKey());
    } catch (error) {}
  }

  function getLastSpinAt() {
    try {
      const value = Number(localStorage.getItem(USED_STORAGE_KEY));
      return Number.isFinite(value) && value > 0 ? value : 0;
    } catch (error) {
      return 0;
    }
  }

  function getNextSpinAt() {
    const lastSpinAt = getLastSpinAt();
    return lastSpinAt ? lastSpinAt + SPIN_COOLDOWN_MS : 0;
  }

  function canSpinNow() {
    return Date.now() >= getNextSpinAt();
  }

  function markSpunNow() {
    try {
      localStorage.setItem(USED_STORAGE_KEY, String(Date.now()));
    } catch (error) {}
  }

  function refreshSpinButtons() {
    const ready = canSpinNow();
    const nextSpinAt = getNextSpinAt();
    const label = ready
      ? "Spin to win free delivery"
      : `Next spin in ${formatRemaining(nextSpinAt - Date.now())} (${formatPkt(nextSpinAt)})`;
    document.querySelectorAll("[data-spin-trigger]").forEach((button) => {
      button.classList.remove("hidden");
      button.classList.toggle("spin-cooling", !ready);
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-disabled", String(!ready));
      button.title = label;
    });
  }

  function savePrize(prize) {
    const reward = {
      code: prize.code,
      label: prize.label,
      type: prize.type,
      value: prize.value,
      wonAt: Date.now(),
      expiresAt: Date.now() + REWARD_TTL_MS
    };
    if (typeof saveSpinReward === "function") {
      return saveSpinReward(prize);
    }
    try {
      localStorage.setItem(REWARD_STORAGE_KEY, JSON.stringify(reward));
    } catch (error) {}
    return reward;
  }

  function drawWheel() {
    if (!canvas || !ctx) return;
    const size = canvas.width;
    const center = size / 2;
    const radius = center - 8;
    const segment = (Math.PI * 2) / PRIZES.length;
    ctx.clearRect(0, 0, size, size);

    PRIZES.forEach((prize, index) => {
      const start = -Math.PI / 2 - segment / 2 + index * segment;
      ctx.beginPath();
      ctx.moveTo(center, center);
      ctx.arc(center, center, radius, start, start + segment);
      ctx.closePath();
      ctx.fillStyle = prize.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255, 253, 248, 0.65)";
      ctx.stroke();

      ctx.save();
      ctx.translate(center, center);
      ctx.rotate(start + segment / 2);
      ctx.fillStyle = prize.text;
      ctx.font = "700 25px Inter, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lineHeight = 29;
      const firstLine = -((prize.lines.length - 1) * lineHeight) / 2;
      prize.lines.forEach((line, lineIndex) => {
        ctx.fillText(line, radius * 0.63, firstLine + lineIndex * lineHeight);
      });
      ctx.restore();
    });

    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#FFFDF8";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(center, center, radius - 8, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255, 253, 248, 0.9)";
    ctx.stroke();
  }

  function getAudioContext() {
    if (audioContext) {
      if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
      return audioContext;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    audioContext = new AudioCtor();
    return audioContext;
  }

  function playTone(frequency, startAt, duration, volume, type, endFrequency) {
    const context = getAudioContext();
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type || "sine";
    oscillator.frequency.setValueAtTime(frequency, startAt);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startAt + duration);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), startAt + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.02);
  }

  function playNoise(startAt, duration, volume, filterType, startFrequency, endFrequency) {
    const context = getAudioContext();
    if (!context) return;
    const sampleCount = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, sampleCount, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < sampleCount; index += 1) {
      const fade = 1 - index / sampleCount;
      data[index] = (Math.random() * 2 - 1) * fade * fade;
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = buffer;
    filter.type = filterType || "bandpass";
    filter.frequency.setValueAtTime(startFrequency || 400, startAt);
    filter.frequency.exponentialRampToValueAtTime(endFrequency || 1600, startAt + duration);
    filter.Q.value = 1.1;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), startAt + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    source.start(startAt);
    source.stop(startAt + duration + 0.03);
  }

  function playSpinStart() {
    const context = getAudioContext();
    if (!context) return;
    const startAt = context.currentTime + 0.02;
    playNoise(startAt, 0.85, 0.09, "bandpass", 220, 1800);
    playTone(180, startAt, 0.5, 0.08, "sawtooth", 520);
    playTone(90, startAt, 0.35, 0.1, "sine");
  }

  function scheduleSpinTicks(durationMs) {
    const context = getAudioContext();
    if (!context) return;
    const startAt = context.currentTime + 0.04;
    let offset = 0;
    let interval = 0.042;
    while (offset < durationMs / 1000 - 0.3) {
      playTone(560 + random() * 160, startAt + offset, 0.026, 0.045, "square");
      offset += interval;
      interval *= 1.065;
    }
  }

  function playVfxWin() {
    const context = getAudioContext();
    if (!context) return;
    const startAt = context.currentTime + 0.03;
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
      playTone(frequency, startAt + index * 0.1, 0.24, 0.16, "sine");
    });
    [1567.98, 2093, 2637.02].forEach((frequency, index) => {
      playTone(frequency, startAt + 0.36 + index * 0.055, 0.34, 0.075, "triangle");
    });
    playTone(82, startAt, 0.42, 0.18, "sine", 44);
    playNoise(startAt + 0.08, 0.7, 0.05, "highpass", 2200, 5200);
  }

  function openModal() {
    if (!modal) return;
    modal.classList.remove("hidden");
    window.setTimeout(() => spinButton && spinButton.focus({ preventScroll: true }), 80);
  }

  function closeModal() {
    if (!modal || spinning) return;
    modal.classList.add("hidden");
  }

  function spinWheel() {
    if (spinning) return;
    if (!canSpinNow()) {
      const nextSpinAt = getNextSpinAt();
      if (typeof showToast === "function") {
        showToast(`Next spin in ${formatRemaining(nextSpinAt - Date.now())} (${formatPkt(nextSpinAt)}).`);
      }
      refreshSpinButtons();
      return;
    }
    spinning = true;
    spinButton.disabled = true;
    spinButton.querySelector("span").textContent = "SPINNING";
    if (stage) stage.classList.remove("is-winner");

    const prize = PRIZES[WINNING_INDEX];
    const segmentDegrees = 360 / PRIZES.length;
    const target = (360 - WINNING_INDEX * segmentDegrees) % 360;
    const current = ((rotation % 360) + 360) % 360;
    const delta = ((target - current) + 360) % 360;
    const jitter = (random() - 0.5) * 9;
    const finalRotation = rotation + 360 * 6 + delta + jitter;
    const duration = (typeof prefersReducedMotion === "function" && prefersReducedMotion()) ? 2100 : SPIN_DURATION_MS;

    rotation = finalRotation;
    playSpinStart();
    scheduleSpinTicks(duration);
    canvas.style.transition = "none";
    canvas.style.transform = `rotate(${current}deg)`;
    void canvas.offsetWidth;
    canvas.style.transition = `transform ${duration}ms cubic-bezier(0.13, 0.82, 0.16, 1)`;
    canvas.style.transform = `rotate(${finalRotation}deg)`;

    window.setTimeout(() => {
      spinning = false;
      spinButton.disabled = true;
      spinButton.querySelector("span").textContent = "WON";
      markSpunNow();
      refreshSpinButtons();
      if (stage) stage.classList.add("is-winner");
      playVfxWin();
      if (navigator.vibrate) navigator.vibrate([35, 45, 80]);
      const reward = savePrize(prize);
      if (typeof notifyCartChanged === "function") notifyCartChanged();
      if (typeof showToast === "function") {
        const until = reward && reward.expiresAt ? formatPkt(reward.expiresAt) : "";
        showToast(`You won Free Delivery! ${prize.code} applied${until ? ` until ${until}` : ""}.`);
      }
    }, duration + 160);
  }

  function whenPreloaderHidden() {
    return new Promise((resolve) => {
      const check = () => {
        const preloader = document.getElementById("site-preloader");
        if (!preloader || preloader.classList.contains("is-hidden") || !preloader.isConnected) {
          resolve();
          return;
        }
        window.setTimeout(check, 250);
      };
      check();
    });
  }

  function showWhenVisible() {
    if (!canSpinNow()) return;
    if (document.visibilityState === "visible") {
      markSeenToday();
      openModal();
      return;
    }
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", onVisible);
      if (!canSpinNow()) return;
      markSeenToday();
      openModal();
    };
    document.addEventListener("visibilitychange", onVisible);
  }

  function init() {
    modal = document.getElementById("spin-wheel-modal");
    canvas = document.getElementById("spin-wheel-canvas");
    spinButton = document.getElementById("spin-wheel-btn");
    stage = document.getElementById("spin-wheel-stage");
    if (!modal || !canvas || !spinButton) return;

    purgeLegacySpinState();
    ctx = canvas.getContext("2d");
    drawWheel();

    spinButton.addEventListener("click", spinWheel);
    document.getElementById("spin-close-btn").addEventListener("click", closeModal);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && modal && !modal.classList.contains("hidden")) closeModal();
    });
    document.querySelectorAll("[data-spin-trigger]").forEach((button) => {
      button.addEventListener("click", () => {
        if (!canSpinNow()) {
          const nextSpinAt = getNextSpinAt();
          if (typeof showToast === "function") {
            showToast(`Next spin in ${formatRemaining(nextSpinAt - Date.now())} (${formatPkt(nextSpinAt)}).`);
          }
          refreshSpinButtons();
          return;
        }
        markSeenToday();
        openModal();
      });
    });
    refreshSpinButtons();
    window.setInterval(refreshSpinButtons, 30000);

    if (!canSpinNow() || hasSeenToday()) return;

    whenPreloaderHidden().then(() => {
      window.setTimeout(showWhenVisible, 700);
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
