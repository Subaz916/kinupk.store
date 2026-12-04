(function () {
      const CEO_NAME = "Muhammad Subhan";
      const CEO_ROLE = "CEO of KINU";
      const WHATSAPP_NUMBER = "+92 335 0060190";
      const WHATSAPP_LINK = "https://wa.me/923350060190?text=";

      function buildWhatsAppLink(question) {
        const cleanQuestion = String(question || "").trim().slice(0, 500);
        const message = "Hello Muhammad Subhan, I need help from KINU support." + (cleanQuestion ? `\n\nQuestion: ${cleanQuestion}` : "");
        return WHATSAPP_LINK + encodeURIComponent(message);
      }

      const chatLog = document.getElementById("ai-chat-log");
      const form = document.getElementById("ai-chat-form");
      const input = document.getElementById("ai-chat-input");
      const sendBtn = document.getElementById("ai-send-btn");
      const voiceToggle = document.getElementById("ai-voice-toggle");
      const voiceSelect = document.getElementById("ai-voice-select");

      let voiceEnabled = true;
      let voiceChoice = "auto";
      let activeVoiceNote = null;
      let voiceNoteCount = 0;
      let voiceTimer = null;
      let voiceElapsed = 0;
      let voiceTickStart = 0;
      const voiceTextMap = new Map();

      try {
        voiceEnabled = localStorage.getItem("lefi-ai-voice") !== "off";
      } catch (error) {
        voiceEnabled = true;
      }

      try {
        localStorage.removeItem("lefi-ai-voice-uri");
      } catch (error) {}
      voiceChoice = "auto";

      function safeHTML(value) {
        return typeof escapeHTML === "function" ? escapeHTML(value) : String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
      }

      function money(value) {
        const amount = Number(value) || 0;
        return typeof formatPKR === "function" ? formatPKR(amount) : "Rs. " + amount.toLocaleString("en-PK");
      }

      function scrollToBottom() {
        chatLog.scrollTop = chatLog.scrollHeight;
      }

      function messageTime() {
        return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      }

      function htmlToSpeechText(html) {
        const holder = document.createElement("div");
        holder.innerHTML = html;
        holder.querySelectorAll("script, style, .ai-voice-note").forEach((node) => node.remove());
        return (holder.textContent || "").replace(/\s+/g, " ").trim();
      }

      function escapeRegExp(value) {
        return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      }

      function translateToHindi(text) {
        let result = String(text || "").replace(/\s+/g, " ").trim();
        if (!result) return "";

        const patterns = [
          [/You have (\d+) orders? saved on this device\./gi, "आपके इस डिवाइस पर $1 ऑर्डर सहेजे गए हैं।"],
          [/(\d+) of (\d+) status steps complete/gi, "$1 में से $2 स्थिति चरण पूरे"],
          [/(\d+) product lines? under review\./gi, "$1 उत्पाद लाइनें समीक्षाधीन हैं।"]
        ];

        const phrases = [
          ["Assalam-o-Alaikum! I am KINU AI. Ask me to track my order, check delivery charges, understand COD payment, or contact our CEO.", "अस्सलाम-ओ-अलाइकुम! मैं KINU AI हूँ। आप मुझसे कह सकते हैं: मेरा ऑर्डर ट्रैक करें, डिलीवरी शुल्क देखें, COD भुगतान समझें, या हमारे सीईओ से संपर्क करें।"],
          ["For custom questions, complaints, or anything outside my built-in answers, contact our leadership directly.", "मेरे निर्मित उत्तरों से बाहर किसी भी कस्टम प्रश्न, शिकायत या मदद के लिए, कृपया हमारे नेतृत्व से सीधे संपर्क करें।"],
          ["I do not have a built-in answer for that question yet.", "मेरे पास उस प्रश्न का निर्मित उत्तर अभी नहीं है।"],
          ["Direct CEO Support", "सीईओ की सीधी मदद"],
          ["CEO of KINU", "KINU के सीईओ"],
          ["Chat on WhatsApp", "व्हाट्सएप पर बात करें"],
          ["Found your order. Here is the full form with status, items, delivery details, and total.", "आपका ऑर्डर मिल गया। यहाँ स्थिति, आइटम, डिलीवरी विवरण और कुल राशि के साथ पूरा विवरण है।"],
          ["I could not find an order on this device. Orders are saved per device, so open the same browser used when you placed the order.", "मुझे इस डिवाइस पर कोई ऑर्डर नहीं मिला। ऑर्डर डिवाइस के अनुसार सहेजे जाते हैं, इसलिए उसी ब्राउज़र में खोलें जिससे आपने ऑर्डर दिया था।"],
          ["Found your bulk inquiry. Here is the full ticket with products, receive method, contact details, and current status.", "आपकी बल्क पूछताछ मिल गई। यहाँ उत्पादों, प्राप्ति विधि, संपर्क विवरण और वर्तमान स्थिति के साथ पूरा टिकट है।"],
          ["I could not find a bulk inquiry on this device. Bulk tickets are saved per device, so open the same browser used when you submitted the inquiry.", "मुझे इस डिवाइस पर कोई बल्क पूछताछ नहीं मिली। बल्क टिकट डिवाइस के अनुसार सहेजे जाते हैं, इसलिए उसी ब्राउज़र में खोलें जिससे आपने पूछताछ जमा की थी।"],
          ["Delivery is FREE on all orders.", "सभी ऑर्डरों पर डिलीवरी मुफ्त है।"],
          ["Nationwide COD dispatch is available across Pakistan.", "पाकिस्तान भर में राष्ट्रीय स्तर पर COD डिस्पैच उपलब्ध है।"],
          ["Delivery is handled through TCS / Leopards Courier. The courier calls before arrival.", "डिलीवरी TCS / Leopards Courier के माध्यम से की जाती है। कूरियर आने से पहले कॉल करता है।"],
          ["The courier calls before arrival.", "कूरियर आने से पहले कॉल करता है।"],
          ["Standard delivery charge is", "मानक डिलीवरी शुल्क है"],
          ["Orders above", "जिन ऑर्डरों की राशि"],
          ["ship FREE", "हैं, वे मुफ्त भेजे जाते हैं"],
          ["Delivery charges are shown at checkout.", "डिलीवरी शुल्क चेकआउट पर दिखाए जाते हैं।"],
          ["Live prices are shown in PKR on each product page and in your cart.", "हर उत्पाद पेज और आपके कार्ट में कीमतें PKR में दिखाई जाती हैं।"],
          ["Cash on Delivery (COD) means you pay in cash at your doorstep.", "कैश ऑन डिलीवरी (COD) का अर्थ है कि आप दरवाजे पर नकद भुगतान करते हैं।"],
          ["We do not ask for card details on this website.", "हम इस वेबसाइट पर कार्ड विवरण नहीं मांगते।"],
          ["After you place an order, our team may confirm your phone number and address on WhatsApp before dispatch.", "ऑर्डर देने के बाद, हमारी टीम डिस्पैच से पहले व्हाट्सएप पर आपका फ़ोन नंबर और पता कनफर्म कर सकती है।"],
          ["Bulk orders are handled directly by KINU support.", "थोक ऑर्डर सीधे KINU सपोर्ट द्वारा संभाले जाते हैं।"],
          ["Browse products from the store, open a product, choose the required AGE option when shown, then use Add to Cart or Buy with COD.", "स्टोर से उत्पाद देखें, उत्पाद खोलें, जब AGE विकल्प दिखे तो आवश्यक आयु चुनें, फिर Add to Cart या Buy with COD का उपयोग करें।"],
          ["Reviews unlock after your COD order is marked delivered.", "आपके COD ऑर्डर को डिलीवर कर दिए जाने के बाद रिव्यू खुलते हैं।"],
          ["Open that product, upload photos, add your rating, and publish a verified review.", "उस उत्पाद को खोलें, फ़ोटो अपलोड करें, रेटिंग जोड़ें और वेरिफ़ाइड रिव्यू प्रकाशित करें।"],
          ["You can read how your information is handled on the Privacy & Policy page.", "आपकी जानकारी कैसे संभाली जाती है, यह आप Privacy & Policy पेज पर पढ़ सकते हैं।"],
          ["To place an order: open a product, choose the available option, set quantity, then select Add to Cart or Buy with COD.", "ऑर्डर देने के लिए: उत्पाद खोलें, उपलब्ध विकल्प चुनें, मात्रा तय करें, फिर Add to Cart या Buy with COD चुनें।"],
          ["At checkout, enter your delivery details and confirm.", "चेकआउट पर अपना डिलीवरी विवरण दर्ज करें और कनफर्म करें।"],
          ["You're welcome. If you need anything else, just ask. For custom help, I can connect you with our CEO on WhatsApp.", "आपका स्वागत है। अगर आपको और कुछ चाहिए, तो बस पूछें। कस्टम मदद के लिए मैं आपको व्हाट्सएप पर हमारे सीईओ से जोड़ सकता हूँ।"],
          ["Goodbye! Shop confidently with KINU.", "अलविदा! KINU से भरोसे के साथ खरीदारी करें।"],
          ["I can help with order tracking, full order status, COD payment, delivery charges, products, sizes, reviews, privacy, complaints, and direct CEO support.", "मैं ऑर्डर ट्रैकिंग, पूरा ऑर्डर स्टेटस, COD भुगतान, डिलीवरी शुल्क, उत्पाद, साइज़, रिव्यू, गोपनीयता, शिकायतें और सीईओ की सीधी मदद में मदद कर सकता हूँ।"],
          ["Say track my order for the full status, or open the order page.", "पूरा स्टेटस जानने के लिए कहें: मेरा ऑर्डर ट्रैक करें, या ऑर्डर पेज खोलें।"],
          ["Owner will contact you with final bulk pricing.", "मालिक अंतिम थोक मूल्य के साथ आपसे संपर्क करेंगे।"],
          ["Inquiry submitted", "पूछताछ जमा"],
          ["Bulk request saved with booking reference.", "बुकिंग संदर्भ के साथ बल्क अनुरोध सहेजा गया।"],
          ["Complaint Desk", "शिकायत डेस्क"],
          ["Register Complaint", "शिकायत दर्ज करें"],
          ["Open Complaint Form", "शिकायत फ़ॉर्म खोलें"],
          ["Complaint registered with reference.", "संदर्भ के साथ शिकायत दर्ज की गई।"],
          ["Your complaint is saved with the KINU admin panel.", "आपकी शिकायत KINU एडमिन पैनल में सहेजी गई है।"],
          ["Bulk desk received", "बल्क डेस्क को प्राप्त"],
          ["Request is visible to the KINU bulk desk.", "अनुरोध KINU बल्क डेस्क को दिख रहा है।"],
          ["Owner reviewing products", "मालिक उत्पादों की समीक्षा कर रहे हैं"],
          ["Owner contacted you", "मालिक ने आपसे संपर्क किया"],
          ["A team member reaches out on phone or WhatsApp.", "टीम का सदस्य फ़ोन या व्हाट्सएप पर संपर्क करता है।"],
          ["Inquiry closed", "पूछताछ बंद"],
          ["Bulk inquiry completed.", "बल्क पूछताछ पूरी हुई।"],
          ["Open Full Order Page", "पूरा ऑर्डर पेज खोलें"],
          ["Open Full Bulk Ticket", "पूरा बल्क टिकट खोलें"],
          ["Other bulk inquiries on this device", "इस डिवाइस पर अन्य बल्क पूछताछ"],
          ["Other orders on this device", "इस डिवाइस पर अन्य ऑर्डर"],
          ["Status timeline is not available.", "स्थिति समयरेखा उपलब्ध नहीं है।"],
          ["No customer details recorded.", "कोई ग्राहक विवरण दर्ज नहीं है।"],
          ["No items recorded.", "कोई आइटम दर्ज नहीं है।"],
          ["No products recorded.", "कोई उत्पाद दर्ज नहीं है।"],
          ["Date unavailable", "तारीख उपलब्ध नहीं"],
          ["Not provided", "प्रदान नहीं किया गया"],
          ["Total Payable on Delivery", "डिलीवरी पर देय कुल राशि"],
          ["Customer & Delivery", "ग्राहक और डिलीवरी"],
          ["Business & Contact", "व्यवसाय और संपर्क"],
          ["Payment Summary", "भुगतान सारांश"],
          ["Receive Method", "प्राप्ति विधि"],
          ["Requested Products", "अनुरोधित उत्पाद"],
          ["Bulk Inquiry Found", "बल्क पूछताछ मिली"],
          ["Order Found", "ऑर्डर मिला"],
          ["Inquiry progress", "पूछताछ प्रगति"],
          ["Order progress", "ऑर्डर प्रगति"],
          ["Live Status", "लाइव स्थिति"],
          ["Pending Verification", "सत्यापन लंबित"],
          ["Out for Delivery", "डिलीवरी के लिए बाहर"],
          ["Store URL", "स्टोर लिंक"],
          ["Open Privacy & Policy", "गोपनीयता और नीति खोलें"],
          ["Privacy & Policy", "गोपनीयता और नीति"],
          ["Check My Orders", "मेरे ऑर्डर देखें"],
          ["Open My Orders", "मेरे ऑर्डर खोलें"],
          ["View All Products", "सभी उत्पाद देखें"],
          ["Open Store", "स्टोर खोलें"],
          ["Try: track my order", "पूछें: मेरा ऑर्डर ट्रैक करें"],
          ["track my bulk inquiry", "मेरी बल्क पूछताछ ट्रैक करें"],
          ["track my order", "मेरा ऑर्डर ट्रैक करें"],
          ["delivery charges", "डिलीवरी शुल्क"],
          ["COD payment", "COD भुगतान"],
          ["contact our CEO", "हमारे सीईओ से संपर्क करें"],
          ["Add to Cart", "कार्ट में जोड़ें"],
          ["Buy with COD", "COD के साथ खरीदें"],
          ["Cash on Delivery", "कैश ऑन डिलीवरी"],
          ["Delivery", "डिलीवरी"],
          ["Subtotal", "उपयोग"],
          ["Landmark", "लैंडमार्क"],
          ["WhatsApp", "व्हाट्सएप"],
          ["Business", "व्यवसाय"],
          ["Contacted", "संपर्क किया गया"],
          ["Contact", "संपर्क"],
          ["Verified", "सत्यापित"],
          ["Processing", "प्रक्रियाधीन"],
          ["Dispatched", "भेजा गया"],
          ["Delivered", "डिलीवर"],
          ["Cancelled", "रद्द"],
          ["Returned", "वापस"],
          ["Closed", "बंद"],
          ["Pricing", "मूल्य"],
          ["Method", "विधि"],
          ["Shop", "दुकान"],
          ["Name", "नाम"],
          ["Phone", "फ़ोन"],
          ["Email", "ईमेल"],
          ["City", "शहर"],
          ["Address", "पता"],
          ["Items", "आइटम"],
          ["Notes", "नोट्स"],
          ["Owner", "मालिक"],
          ["Review", "समीक्षा"],
          ["Reviews", "रिव्यू"],
          ["Orders", "ऑर्डर"],
          ["Order", "ऑर्डर"],
          ["Stage", "चरण"],
          ["Qty", "मात्रा"],
          ["FREE", "मुफ्त"],
          ["New", "नया"]
        ];

        patterns.forEach(([pattern, hindi]) => {
          result = result.replace(pattern, hindi);
        });

        phrases.sort((a, b) => b[0].length - a[0].length).forEach(([phrase, hindi]) => {
          result = result.replace(new RegExp(escapeRegExp(phrase), "gi"), hindi);
        });

        result = result.replace(/\bRs\.\s*/g, "रुपये ");
        result = result.replace(/\bPKR\b/g, "पीकेआर");
        return result.replace(/\s+/g, " ").trim();
      }

      function voiceKey(voice) {
        return String(voice.voiceURI || voice.name || "");
      }

      function isFemaleVoice(voice) {
        const name = String(voice.name || voice.voiceURI || "").toLowerCase();
        return /(female|chitra|kavya|meera|zira|aria|jenny|samantha|victoria|susan|hazel|heera|amma|nora|emma)/.test(name);
      }

      function isMaleVoice(voice) {
        const name = String(voice.name || voice.voiceURI || "").toLowerCase();
        if (isFemaleVoice(voice)) return false;
        return /(male|hemant|ravi|rahul|arjun|vikram|amit|abhishek|kiran|aryan|david|mark|george|richard|guy|ryan|daniel|alex)/.test(name);
      }

      function romanizeHindi(text) {
        let result = String(text || "");
        const words = [
          ["ऑर्डरों", "orders"], ["ऑर्डर", "order"], ["आइटमों", "items"], ["आइटम", "item"],
          ["डिलीवरी", "delivery"], ["कूरियर", "courier"], ["व्हाट्सएप", "whatsapp"],
          ["नंबर", "number"], ["फ़ोन", "phone"], ["ईमेल", "email"], ["पता", "pata"],
          ["शुल्क", "shulk"], ["रुपये", "rupaye"], ["मुफ्त", "muft"], ["स्टेटस", "status"],
          ["चेकआउट", "checkout"], ["कनफर्म", "confirm"], ["कार्ट", "cart"],
          ["उत्पाद", "utpaad"], ["कलेक्शन", "collection"], ["साइज़", "size"],
          ["बल्क", "bulk"], ["टिकट", "ticket"], ["पूछताछ", "puchhtachh"],
          ["कीमत", "keemat"], ["भुगतान", "bhugtaan"], ["गोपनीयता", "gopniyata"],
          ["नीति", "neeti"], ["रिव्यू", "review"], ["समीक्षा", "samiksha"],
          ["सीईओ", "CEO"], ["मालिक", "malik"], ["समीक्षाधीन", "samikshadheen"]
        ];
        const compounds = [
          ["क्ष", "ksh"], ["त्र", "tr"], ["ज्ञ", "gya"], ["श्र", "shr"], ["ख्य", "khy"], ["ग्य", "gy"]
        ];
        words.forEach(([find, value]) => {
          result = result.split(find).join(value);
        });
        compounds.forEach(([find, value]) => {
          result = result.split(find).join(value);
        });
        const map = {
          "अ": "a", "आ": "aa", "इ": "i", "ई": "ii", "उ": "u", "ऊ": "uu", "ए": "e", "ऐ": "ai", "ओ": "o", "ऑ": "o", "ऒ": "o", "औ": "au",
          "ऋ": "ri", "ॠ": "rii", "ऌ": "li", "ॡ": "lii",
          "ा": "aa", "ि": "i", "ी": "ii", "ु": "u", "ू": "uu", "ृ": "ri", "ॄ": "rii", "ॢ": "li", "ॣ": "lii",
          "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ं": "n", "ँ": "n", "़": "", "्": "",
          "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng",
          "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny",
          "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
          "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
          "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
          "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h",
          "०": "0", "१": "1", "२": "2", "३": "3", "४": "4", "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
          "।": ".", "॥": "."
        };
        const consonants = "कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह";
        const markers = "ािीुूृॄॢॣेैोौंँ़्";
        const chars = result.split("");
        const output = [];
        chars.forEach((char, index) => {
          if (Object.prototype.hasOwnProperty.call(map, char)) {
            output.push(map[char]);
            return;
          }
          if (consonants.includes(char)) {
            output.push(map[char] || char);
            const next = chars[index + 1] || "";
            const nextIsMarker = next && markers.includes(next);
            const nextIsBoundary = !next || /[\s.,!?;:()'"\-]/.test(next);
            if (!nextIsMarker && !nextIsBoundary) output.push("a");
            return;
          }
          output.push(char);
        });
        return output.join("").replace(/\s+/g, " ").trim();
      }

      function pickVoice() {
        if (!("speechSynthesis" in window)) return null;
        const voices = window.speechSynthesis.getVoices() || [];
        let chosen = null;

        if (voiceChoice && voiceChoice !== "auto") {
          chosen = voices.find((voice) => voiceKey(voice) === voiceChoice || voice.name === voiceChoice) || null;
        }

        let romanize = false;

        if (!chosen) {
          chosen = voices.find((voice) => /^hi[-_]?/i.test(voice.lang) && voice.localService && isFemaleVoice(voice))
            || voices.find((voice) => /^hi[-_]?/i.test(voice.lang) && isFemaleVoice(voice))
            || voices.find((voice) => /^hi[-_]?/i.test(voice.lang) && voice.localService)
            || voices.find((voice) => /^hi[-_]?/i.test(voice.lang))
            || null;
        }

        if (!chosen) {
          chosen = voices.find((voice) => voice.localService && isFemaleVoice(voice))
            || voices.find((voice) => isFemaleVoice(voice))
            || null;
          romanize = Boolean(chosen);
        }

        if (!chosen) return null;
        if (voiceChoice && voiceChoice !== "auto") romanize = !/^hi[-_]?/i.test(chosen.lang || "");
        return { voice: chosen, romanize };
      }

      function voiceSortScore(voice) {
        let score = 0;
        if (!isFemaleVoice(voice)) score += 10;
        if (!voice.localService) score += 5;
        if (!/^hi[-_]?/i.test(voice.lang || "")) score += 2;
        return score;
      }

      function populateVoiceSelect() {
        if (!voiceSelect || !("speechSynthesis" in window)) return;
        const voices = window.speechSynthesis.getVoices() || [];
        voiceSelect.innerHTML = "";
        const auto = document.createElement("option");
        auto.value = "auto";
        auto.textContent = "Auto Female Hindi";
        voiceSelect.appendChild(auto);
        voices.slice().sort((a, b) => voiceSortScore(a) - voiceSortScore(b)).forEach((voice) => {
          const gender = isMaleVoice(voice) ? "[M]" : isFemaleVoice(voice) ? "[F]" : "[?]";
          const option = document.createElement("option");
          option.value = voiceKey(voice);
          option.textContent = gender + " " + voice.name + " (" + voice.lang + ")";
          voiceSelect.appendChild(option);
        });
        const hasChoice = voices.some((voice) => voiceKey(voice) === voiceChoice);
        voiceSelect.value = hasChoice ? voiceChoice : "auto";
      }

      function formatVoiceTime(seconds) {
        const total = Math.max(0, Math.round(Number(seconds) || 0));
        return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
      }

      function estimateVoiceDuration(text) {
        const words = String(text).trim().split(/\s+/).filter(Boolean).length;
        return Math.max(3, Math.min(180, Math.ceil(words / 2.1) + 1));
      }

      function setVoiceProgress(note, seconds) {
        if (!note) return;
        const duration = Math.max(1, Number(note.dataset.duration) || 1);
        const elapsed = Math.max(0, Math.min(duration, Number(seconds) || 0));
        const ratio = elapsed / duration;
        const bars = note.querySelectorAll(".ai-voice-bar");
        bars.forEach((bar, index) => bar.classList.toggle("is-played", index < Math.round(ratio * bars.length)));
        const time = note.querySelector(".ai-voice-time");
        if (time) time.textContent = formatVoiceTime(duration - elapsed);
      }

      function clearVoiceTimer() {
        if (voiceTimer) window.clearInterval(voiceTimer);
        voiceTimer = null;
        voiceElapsed = 0;
      }

      function startVoiceTimer(note, duration) {
        clearVoiceTimer();
        voiceTickStart = Date.now();
        voiceTimer = window.setInterval(() => {
          voiceElapsed = Math.min((Date.now() - voiceTickStart) / 1000, duration);
          setVoiceProgress(note, voiceElapsed);
        }, 200);
      }

      function pauseVoiceTimer() {
        const duration = activeVoiceNote ? Number(activeVoiceNote.dataset.duration) || 0 : 0;
        voiceElapsed = Math.min((Date.now() - voiceTickStart) / 1000, duration);
        if (voiceTimer) window.clearInterval(voiceTimer);
        voiceTimer = null;
      }

      function resumeVoiceTimer(note) {
        if (voiceTimer) window.clearInterval(voiceTimer);
        const duration = Number(note.dataset.duration) || 0;
        voiceTickStart = Date.now() - voiceElapsed * 1000;
        voiceTimer = window.setInterval(() => {
          voiceElapsed = Math.min((Date.now() - voiceTickStart) / 1000, duration);
          setVoiceProgress(note, voiceElapsed);
        }, 200);
      }

      function setVoiceNoteState(note, state) {
        if (!note) return;
        const playIcon = note.querySelector("[data-voice-play] i");
        note.dataset.state = state;
        note.classList.toggle("is-speaking", state === "speaking");
        note.classList.toggle("is-paused", state === "paused");
        if (playIcon) playIcon.className = state === "speaking" ? "fa-solid fa-pause" : "fa-solid fa-play";
      }

      function updateVoiceToggle() {
        if (!voiceToggle) return;
        const icon = voiceToggle.querySelector("i");
        const label = voiceToggle.querySelector("span");
        voiceToggle.classList.toggle("is-off", !voiceEnabled);
        voiceToggle.setAttribute("aria-pressed", String(voiceEnabled));
        if (icon) icon.className = voiceEnabled ? "fa-solid fa-volume-high" : "fa-solid fa-volume-xmark";
        if (label) label.textContent = voiceEnabled ? "Voice On" : "Voice Off";
      }

      function stopVoice() {
        if (!("speechSynthesis" in window)) return;
        window.speechSynthesis.cancel();
        clearVoiceTimer();
        if (activeVoiceNote) {
          setVoiceNoteState(activeVoiceNote, "ready");
          setVoiceProgress(activeVoiceNote, 0);
        }
        activeVoiceNote = null;
      }

      function speakAnswer(text, note) {
        if (!note || !text) return;
        if (!voiceEnabled) {
          setVoiceNoteState(note, "off");
          return;
        }
        if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance !== "function") {
          setVoiceNoteState(note, "unsupported");
          return;
        }
        try {
          window.speechSynthesis.cancel();
          clearVoiceTimer();
          if (activeVoiceNote && activeVoiceNote !== note) {
            setVoiceNoteState(activeVoiceNote, "ready");
            setVoiceProgress(activeVoiceNote, 0);
          }
          const duration = Number(note.dataset.duration) || estimateVoiceDuration(text);
          setVoiceProgress(note, 0);
          const selection = pickVoice();
          const spokenText = selection && selection.romanize ? romanizeHindi(text) : text;
          const utterance = new SpeechSynthesisUtterance(spokenText);
          utterance.lang = selection && selection.voice && selection.voice.lang ? selection.voice.lang : "hi-IN";
          utterance.rate = 0.94;
          utterance.pitch = 1;
          if (selection && selection.voice) utterance.voice = selection.voice;
          utterance.onstart = () => {
            setVoiceNoteState(note, "speaking");
            startVoiceTimer(note, duration);
          };
          utterance.onend = () => {
            clearVoiceTimer();
            setVoiceProgress(note, duration);
            if (activeVoiceNote === note) activeVoiceNote = null;
            setVoiceNoteState(note, "ready");
          };
          utterance.onerror = () => {
            clearVoiceTimer();
            setVoiceProgress(note, 0);
            if (activeVoiceNote === note) activeVoiceNote = null;
            setVoiceNoteState(note, "unsupported");
          };
          activeVoiceNote = note;
          window.speechSynthesis.speak(utterance);
        } catch (error) {
          setVoiceNoteState(note, "unsupported");
        }
      }

      function voiceNoteMarkup(englishText, speechText) {
        const id = "voice-note-" + (++voiceNoteCount);
        voiceTextMap.set(id, speechText);
        const duration = estimateVoiceDuration(speechText);
        const heights = [6, 10, 14, 8, 18, 12, 7, 15, 20, 9, 13, 17, 6, 11, 16, 8, 14, 19, 10, 7, 15, 12, 18, 9];
        const bars = heights.map((height, index) => `<span class="ai-voice-bar" style="height:${height}px;--voice-index:${index}"></span>`).join("");
        const preview = englishText.length > 180 ? englishText.slice(0, 180) + "..." : englishText;
        return `
          <div class="ai-voice-note mt-3" data-voice-id="${id}" data-state="ready" data-duration="${duration}">
            <div class="ai-voice-main">
              <button type="button" data-voice-play class="ai-voice-play" aria-label="Play voice answer"><i class="fa-solid fa-play"></i></button>
              <div class="ai-voice-track" aria-hidden="true">${bars}</div>
              <span class="ai-voice-time">${formatVoiceTime(duration)}</span>
            </div>
            <p class="ai-voice-text">${safeHTML(preview)}</p>
          </div>`;
      }

      function handleVoicePlay(note) {
        if (!note) return;
        const id = note.dataset.voiceId;
        const text = id ? voiceTextMap.get(id) || "" : "";
        if (!voiceEnabled) {
          voiceEnabled = true;
          try {
            localStorage.setItem("lefi-ai-voice", "on");
          } catch (error) {}
          updateVoiceToggle();
        }
        if (!("speechSynthesis" in window)) {
          setVoiceNoteState(note, "unsupported");
          return;
        }
        if (activeVoiceNote === note && window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
          resumeVoiceTimer(note);
          setVoiceNoteState(note, "speaking");
          return;
        }
        if (activeVoiceNote === note && window.speechSynthesis.speaking) {
          window.speechSynthesis.pause();
          pauseVoiceTimer();
          setVoiceNoteState(note, "paused");
          return;
        }
        speakAnswer(text, note);
      }

      function handleVoiceStop(note) {
        if (!note || !("speechSynthesis" in window)) return;
        if (activeVoiceNote === note) {
          window.speechSynthesis.cancel();
          clearVoiceTimer();
          activeVoiceNote = null;
        }
        setVoiceProgress(note, 0);
        setVoiceNoteState(note, "ready");
      }

      function appendUserMessage(text) {
        const row = document.createElement("div");
        row.className = "ai-message ai-message-user flex items-start justify-end gap-3";
        row.innerHTML = `
          <div class="kinu-ai-message-stack min-w-0 max-w-[86%] flex flex-col items-end">
            <span class="kinu-ai-message-meta kinu-ai-message-meta-user">You <span>${messageTime()}</span></span>
            <div class="ai-bubble ai-bubble-user rounded-2xl px-4 py-3 text-sm leading-relaxed">${safeHTML(text)}</div>
          </div>
          <div class="ai-message-icon ai-message-icon-user w-9 h-9 rounded-xl bg-terracotta text-white grid place-items-center text-xs shrink-0">
            <i class="fa-solid fa-user"></i>
          </div>`;
        chatLog.appendChild(row);
        scrollToBottom();
      }

      function appendBotMessage(html) {
        const row = document.createElement("div");
        const englishText = htmlToSpeechText(html);
        const hindiText = translateToHindi(englishText);
        row.className = "ai-message ai-message-bot flex items-start gap-3";
        row.innerHTML = `
          <div class="ai-message-icon w-9 h-9 rounded-xl bg-charcoal text-ivory grid place-items-center text-xs shrink-0">
            <i class="fa-solid fa-robot"></i>
          </div>
          <div class="kinu-ai-message-stack min-w-0 max-w-[92%] flex flex-col items-start">
            <span class="kinu-ai-message-meta">KINU AI <span>${messageTime()}</span></span>
            <div class="ai-bubble ai-bubble-bot rounded-2xl px-4 py-3 text-sm leading-relaxed">
              ${html}
              ${hindiText ? voiceNoteMarkup(englishText, hindiText) : ""}
            </div>
          </div>`;
        chatLog.appendChild(row);
        scrollToBottom();
        const note = row.querySelector(".ai-voice-note");
        if (note) speakAnswer(hindiText, note);
      }

      function showTyping() {
        const row = document.createElement("div");
        row.className = "ai-message ai-message-bot flex items-start gap-3";
        row.innerHTML = `
          <div class="ai-message-icon w-9 h-9 rounded-xl bg-charcoal text-ivory grid place-items-center text-xs shrink-0">
            <i class="fa-solid fa-robot"></i>
          </div>
          <div class="kinu-ai-message-stack min-w-0 max-w-[92%] flex flex-col items-start">
            <span class="kinu-ai-message-meta">KINU AI <span>Typing</span></span>
            <div class="ai-bubble ai-bubble-bot ai-typing rounded-2xl px-4 py-3 flex items-center gap-1.5">
              <span class="ai-typing-dot"></span><span class="ai-typing-dot"></span><span class="ai-typing-dot"></span>
            </div>
          </div>`;
        chatLog.appendChild(row);
        scrollToBottom();
        return row;
      }

      function getMyOrdersSafe() {
        try {
          if (typeof getMyOrders !== "function") return [];
          return getMyOrders().slice();
        } catch (error) {
          return [];
        }
      }

      function normalizeOrderId(value) {
        return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      }

      function extractOrderId(text) {
        const match = String(text).match(/\b(?:KINU[\s-]*\d{4}[\s-]*\d{3,8}|LB[\s-]*AS[\s-]*2026[\s-]*\d{3,6}|\d{4,6})\b/i);
        return match ? match[0] : "";
      }

      function getMyBulkInquiriesSafe() {
        try {
          const all = Array.isArray(bulkInquiries) ? bulkInquiries.slice() : [];
          const deviceId = typeof getDeviceId === "function" ? getDeviceId() : "";
          if (!deviceId) return all;
          const mine = all.filter((item) => !item.deviceId || item.deviceId === deviceId);
          return mine.length ? mine : all;
        } catch (error) {
          return [];
        }
      }

      function getMyComplaintsSafe() {
        try {
          if (typeof getMyComplaints !== "function") return [];
          return getMyComplaints().slice();
        } catch (error) {
          return [];
        }
      }

      function updateSnapshot() {
        const orderCount = document.getElementById("ai-order-count");
        const bulkCount = document.getElementById("ai-bulk-count");
        if (orderCount) orderCount.textContent = String(getMyOrdersSafe().length);
        if (bulkCount) bulkCount.textContent = String(getMyBulkInquiriesSafe().length);
      }

      function extractBulkInquiryId(text) {
        const source = String(text);
        const full = source.match(/\bB2B[\s-]*\d{4}[\s-]*\d{3,8}\b/i);
        if (full) return full[0];
        const short = source.match(/\b\d{3,8}\b/);
        return short ? short[0] : "";
      }

      function isBulkTrackQuestion(text) {
        const q = String(text).toLowerCase();
        if (extractBulkInquiryId(q)) return true;
        const bulkWord = /(bulk|b2b|inquiry|wholesale)/.test(q);
        const trackWord = /(track|status|where|update|check|reference|ticket|my|latest|last|id)/.test(q);
        const numericId = /\b\d{3,8}\b/.test(q);
        return bulkWord && (trackWord || numericId);
      }

      function safeWebUrl(value) {
        try {
          const url = new URL(String(value || ""));
          return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
        } catch (error) {
          return "";
        }
      }

      function deliveryAnswer() {
        let settings = { mode: "charge", charge: 250, freeThreshold: 5000 };
        try {
          if (typeof getDeliverySettings === "function") settings = getDeliverySettings();
        } catch (error) {}
        if (settings.mode === "free") {
          return "<p><strong>Delivery is FREE on all orders.</strong> Nationwide COD dispatch is available across Pakistan.</p>";
        }
        const charge = money(settings.charge || 0);
        const threshold = Number(settings.freeThreshold) || 0;
        if (threshold > 0) {
          return `<p>Standard delivery charge is <strong>${charge}</strong>. Orders above <strong>${money(threshold)}</strong> ship <strong>FREE</strong>.</p><p class="mt-2 text-xs text-muted">Delivery is handled through TCS / Leopards Courier. The courier calls before arrival.</p>`;
        }
        return `<p>Standard delivery charge is <strong>${charge}</strong>. The courier calls before arrival.</p>`;
      }

      function ceoCard(reason, question) {
        return `
          <div class="ai-ceo-card">
            <div class="ai-ceo-kicker"><i class="fa-solid fa-crown"></i> Direct CEO Support</div>
            <p>${reason}</p>
            <div class="ai-ceo-person">
              <div class="ai-ceo-avatar">MS</div>
              <div>
                <p class="ai-ceo-name font-semibold">${CEO_NAME}</p>
                <p class="text-[11px] text-muted">${CEO_ROLE}</p>
              </div>
            </div>
            <p class="ai-ceo-number"><i class="fa-brands fa-whatsapp"></i> ${WHATSAPP_NUMBER}</p>
            <a href="${buildWhatsAppLink(question)}" target="_blank" rel="noopener" class="ai-whatsapp-btn">
              <i class="fa-brands fa-whatsapp"></i>
              Chat on WhatsApp
            </a>
          </div>`;
      }

      function complaintCard() {
        return `
          <div class="mt-4 rounded-2xl border border-charcoal/10 bg-ivory p-4 text-charcoal">
            <div class="mb-2 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-terracotta"><i class="fa-solid fa-triangle-exclamation"></i> Complaint Desk</div>
            <p class="text-xs leading-relaxed text-muted">Register Complaint with your order details, issue type, full details, and an optional photo. The KINU admin panel receives it instantly.</p>
            <form data-complaint-form class="mt-4 space-y-3 text-left text-charcoal">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label class="block text-[11px] font-semibold text-charcoal">
                  <span class="block mb-1.5">Full Name</span>
                  <input name="fullName" type="text" required maxlength="120" placeholder="Your name" class="complaint-field w-full px-3 py-2.5 rounded-xl border border-charcoal/15 bg-white text-xs text-charcoal outline-none focus:border-terracotta transition" />
                </label>
                <label class="block text-[11px] font-semibold text-charcoal">
                  <span class="block mb-1.5">Phone / WhatsApp</span>
                  <input name="phone" type="tel" required maxlength="30" placeholder="03xx xxxxxxx" class="complaint-field w-full px-3 py-2.5 rounded-xl border border-charcoal/15 bg-white text-xs text-charcoal outline-none focus:border-terracotta transition" />
                </label>
                <label class="block text-[11px] font-semibold text-charcoal">
                  <span class="block mb-1.5">Order ID <span class="font-normal text-muted">(optional)</span></span>
                  <input name="orderId" type="text" maxlength="60" placeholder="KINU-2026-001" class="complaint-field w-full px-3 py-2.5 rounded-xl border border-charcoal/15 bg-white text-xs text-charcoal outline-none focus:border-terracotta transition" />
                </label>
                <label class="block text-[11px] font-semibold text-charcoal">
                  <span class="block mb-1.5">Complaint Type</span>
                  <select name="type" required class="complaint-field w-full px-3 py-2.5 rounded-xl border border-charcoal/15 bg-white text-xs text-charcoal outline-none focus:border-terracotta transition">
                    <option value="Delivery">Delivery</option>
                    <option value="Product Quality">Product Quality</option>
                    <option value="Size / Fit">Size / Fit</option>
                    <option value="Payment / COD">Payment / COD</option>
                    <option value="Return / Exchange">Return / Exchange</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
              </div>
              <label class="block text-[11px] font-semibold text-charcoal">
                <span class="block mb-1.5">Subject</span>
                <input name="subject" type="text" required maxlength="160" placeholder="Short summary" class="complaint-field w-full px-3 py-2.5 rounded-xl border border-charcoal/15 bg-white text-xs text-charcoal outline-none focus:border-terracotta transition" />
              </label>
              <label class="block text-[11px] font-semibold text-charcoal">
                <span class="block mb-1.5">Full Details</span>
                <textarea name="details" rows="4" required maxlength="3000" placeholder="Explain what happened..." class="complaint-field w-full px-3 py-2.5 rounded-xl border border-charcoal/15 bg-white text-xs text-charcoal outline-none focus:border-terracotta transition resize-y"></textarea>
              </label>
              <label class="block text-[11px] font-semibold text-charcoal">
                <span class="block mb-1.5">Photo <span class="font-normal text-muted">(optional)</span></span>
                <input name="photo" type="file" accept="image/*" class="complaint-field w-full text-[11px] text-charcoal file:mr-2 file:px-3 file:py-1.5 file:rounded-full file:border-0 file:bg-charcoal file:text-ivory file:text-[10px] file:font-semibold hover:file:bg-terracotta transition" />
              </label>
              <button type="submit" data-complaint-submit class="w-full py-2.5 rounded-full bg-terracotta text-white text-[11px] font-semibold hover:bg-terracottaDark transition"><i class="fa-solid fa-paper-plane mr-1"></i> Submit Complaint</button>
            </form>
          </div>`;
      }

      async function handleComplaintSubmit(event, complaintForm) {
        event.preventDefault();
        const submitBtn = complaintForm.querySelector("[data-complaint-submit]");
        const originalHTML = submitBtn ? submitBtn.innerHTML : "";
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Submitting';
        }
        try {
          const fieldValue = (name) => {
            const field = complaintForm.querySelector(`[name="${name}"]`);
            return field ? String(field.value || "").trim() : "";
          };
          const photoInput = complaintForm.querySelector('[name="photo"]');
          const photoFile = photoInput && photoInput.files && photoInput.files[0] ? photoInput.files[0] : null;
          const photoUrl = "";
          const complaint = submitComplaint({
            fullName: fieldValue("fullName"),
            phone: fieldValue("phone"),
            orderId: fieldValue("orderId"),
            type: fieldValue("type"),
            subject: fieldValue("subject"),
            details: fieldValue("details"),
            photoUrl,
            photoName: photoFile ? photoFile.name : ""
          });
          complaintForm.querySelectorAll("input, select, textarea, button").forEach((node) => {
            node.disabled = true;
          });
          const receipt = document.createElement("p");
          receipt.className = "mt-3 text-[11px] font-semibold text-terracotta";
          receipt.textContent = `Submitted: ${complaint.id}`;
          complaintForm.appendChild(receipt);
          appendBotMessage(`<p><strong>Complaint registered with reference.</strong></p><p class="mt-2">Your complaint is saved with the KINU admin panel.</p><p class="mt-2 font-mono text-xs text-terracotta">${safeHTML(complaint.id)}</p>`);
          showToast(`Complaint registered: ${complaint.id}`);
        } catch (error) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalHTML;
          }
          showToast("Complaint failed. Try again.");
        }
      }

      function renderOrderCard(order, orders) {
        const customer = order.customer || {};
        const timeline = Array.isArray(order.timeline) ? order.timeline : [];
        const doneCount = timeline.filter((stage) => stage && stage.done).length;
        const percent = timeline.length ? Math.round((doneCount / timeline.length) * 100) : 0;
        const variant = (item) => item.ageLabel || item.age || item.size || item.variantLabel || "";
        const items = (Array.isArray(order.items) ? order.items : []).map((item) => `
          <li class="ai-order-item">
            <span class="min-w-0">
              <strong class="block truncate">${safeHTML(item.name || "Product")}</strong>
              <span class="text-[11px] text-muted">${variant(item) ? safeHTML(variant(item)) + " • " : ""}Qty ${Number(item.qty) || 1}</span>
            </span>
            <span class="font-semibold shrink-0">${money((Number(item.unitPrice) || 0) * (Number(item.qty) || 1))}</span>
          </li>`).join("") || '<li class="text-muted">No items recorded.</li>';
        const customerRows = [
          ["Name", customer.fullName],
          ["Phone", customer.phone],
          ["Email", customer.email],
          ["City", customer.city],
          ["Address", customer.address],
          ["Landmark", customer.landmark]
        ].filter((row) => row[1]).map((row) => `<div><span>${row[0]}</span><strong>${safeHTML(row[1])}</strong></div>`).join("");
        const timelineRows = timeline.map((stage, index) => `
          <li class="${stage && stage.done ? "is-done" : ""}">
            <span class="ai-step-dot">${stage && stage.done ? '<i class="fa-solid fa-check"></i>' : index + 1}</span>
            <span>
              <strong>${safeHTML(stage && stage.label ? stage.label : "Stage " + (index + 1))}</strong>
              ${stage && stage.detail ? `<em>${safeHTML(stage.detail)}</em>` : ""}
              ${stage && stage.note ? `<small>${safeHTML(stage.note)}</small>` : ""}
            </span>
          </li>`).join("") || '<li class="text-muted">Status timeline is not available.</li>';
        const otherOrders = orders.filter((entry) => entry.orderId !== order.orderId).slice(0, 4).map((entry) => `
          <button type="button" class="ai-order-switch" data-ai-order-id="${safeHTML(entry.orderId)}">
            <i class="fa-regular fa-file-lines"></i>
            ${safeHTML(entry.orderId)}
          </button>`).join("");
        return `
          <div class="ai-order-card">
            <div class="ai-order-head">
              <div>
                <span class="ai-order-label">Order Found</span>
                <p class="ai-order-id">${safeHTML(order.orderId || "Order")}</p>
                <p class="text-[11px] text-muted"><i class="fa-regular fa-calendar mr-1"></i>${safeHTML(order.orderDate || "Date unavailable")}</p>
              </div>
              <span class="ai-status-pill"><i class="fa-solid fa-circle-dot"></i>${safeHTML(order.status || "Pending Verification")}</span>
            </div>

            <div class="ai-progress-wrap">
              <div class="ai-progress-label"><span>Order progress</span><span>${percent}%</span></div>
              <div class="ai-progress-track"><span style="width:${percent}%"></span></div>
              <p class="text-[10px] text-muted mt-1.5">${doneCount} of ${timeline.length} status steps complete</p>
            </div>

            <div class="ai-order-block">
              <p class="ai-order-title"><i class="fa-solid fa-user"></i> Customer & Delivery</p>
              <div class="ai-order-grid">${customerRows || "<div><span>No customer details recorded.</span></div>"}</div>
            </div>

            <div class="ai-order-block">
              <p class="ai-order-title"><i class="fa-solid fa-bag-shopping"></i> Items</p>
              <ul class="ai-order-items">${items}</ul>
            </div>

            <div class="ai-order-block">
              <p class="ai-order-title"><i class="fa-solid fa-receipt"></i> Payment Summary</p>
              <div class="ai-order-grid ai-order-totals">
                <div><span>Subtotal</span><strong>${money(order.subtotal)}</strong></div>
                <div><span>Delivery</span><strong>${Number(order.shipping) === 0 ? "FREE" : money(order.shipping)}</strong></div>
                <div class="ai-total-highlight"><span>Total Payable on Delivery</span><strong>${money(order.grandTotal)}</strong></div>
              </div>
            </div>

            <div class="ai-order-block">
              <p class="ai-order-title"><i class="fa-solid fa-route"></i> Live Status</p>
              <ol class="ai-timeline">${timelineRows}</ol>
            </div>

            ${otherOrders ? `<div class="ai-order-other"><span>Other orders on this device</span><div>${otherOrders}</div></div>` : ""}

            <a href="../pages/orders.html?id=${encodeURIComponent(order.orderId || "")}" class="ai-order-open">
              <i class="fa-solid fa-arrow-up-right-from-square"></i>
              Open Full Order Page
            </a>
          </div>`;
      }

      function renderBulkInquiryCard(inquiry, inquiries) {
        const items = Array.isArray(inquiry.items) ? inquiry.items : [];
        const status = String(inquiry.status || "New");
        const storeUrl = safeWebUrl(inquiry.storeUrl);
        const address = inquiry.address || {};
        const addressText = [address.street, address.city, address.state, address.pincode].filter(Boolean).join(", ");
        const receiveText = [inquiry.receiveType, inquiry.deliveryMethod, inquiry.pickupMethod, inquiry.pickupLocation, inquiry.pickupTiming].filter(Boolean).join(" • ");
        const itemRows = items.map((item) => {
          const size = item.size || item.age || "";
          return `<li class="ai-order-item">
            <span class="min-w-0">
              <strong class="block truncate">${safeHTML(item.name || "Product")}</strong>
              <span class="text-[11px] text-muted">${size ? safeHTML(size) + " • " : ""}Qty ${Number(item.qty) || 1}</span>
            </span>
          </li>`;
        }).join("") || '<li class="text-muted">No products recorded.</li>';
        const contactRows = [
          ["Business", inquiry.businessType],
          ["Shop", inquiry.shopName],
          ["Contact", inquiry.contactName],
          ["Phone", inquiry.phone],
          ["WhatsApp", inquiry.whatsapp]
        ].filter((row) => row[1]).map((row) => `<div><span>${row[0]}</span><strong>${safeHTML(row[1])}</strong></div>`).join("");
        const storeRow = storeUrl ? `<div class="sm:col-span-2"><span>Store URL</span><strong><a href="${safeHTML(storeUrl)}" target="_blank" rel="noopener" class="text-terracotta underline">${safeHTML(storeUrl)}</a></strong></div>` : "";
        const steps = [
          { label: "Inquiry submitted", detail: "Bulk request saved with booking reference.", done: true },
          { label: "Bulk desk received", detail: "Request is visible to the KINU bulk desk.", done: true },
          { label: "Owner reviewing products", detail: `${items.length} product line${items.length === 1 ? "" : "s"} under review.`, done: true },
          { label: "Owner contacted you", detail: "A team member reaches out on phone or WhatsApp.", done: status === "Contacted" || status === "Closed" },
          { label: "Inquiry closed", detail: "Bulk inquiry completed.", done: status === "Closed" }
        ];
        const doneCount = steps.filter((step) => step.done).length;
        const percent = Math.round((doneCount / steps.length) * 100);
        const timelineRows = steps.map((step, index) => `
          <li class="${step.done ? "is-done" : ""}">
            <span class="ai-step-dot">${step.done ? '<i class="fa-solid fa-check"></i>' : index + 1}</span>
            <span>
              <strong>${step.label}</strong>
              <em>${step.detail}</em>
            </span>
          </li>`).join("");
        const otherInquiries = inquiries.filter((entry) => entry.id !== inquiry.id).slice(0, 4).map((entry) => `
          <button type="button" class="ai-order-switch" data-ai-bulk-id="${safeHTML(entry.id)}">
            <i class="fa-regular fa-file-lines"></i>
            ${safeHTML(entry.id)}
          </button>`).join("");
        return `
          <div class="ai-order-card">
            <div class="ai-order-head">
              <div>
                <span class="ai-order-label">Bulk Inquiry Found</span>
                <p class="ai-order-id">${safeHTML(inquiry.id || "Inquiry")}</p>
                <p class="text-[11px] text-muted"><i class="fa-regular fa-calendar mr-1"></i>${safeHTML(inquiry.inquiryDate ? new Date(inquiry.inquiryDate).toLocaleString() : "Date unavailable")}</p>
              </div>
              <span class="ai-status-pill"><i class="fa-solid fa-circle-dot"></i>${safeHTML(status)}</span>
            </div>

            <div class="ai-progress-wrap">
              <div class="ai-progress-label"><span>Inquiry progress</span><span>${percent}%</span></div>
              <div class="ai-progress-track"><span style="width:${percent}%"></span></div>
              <p class="text-[10px] text-muted mt-1.5">${doneCount} of ${steps.length} status steps complete</p>
            </div>

            <div class="ai-order-block">
              <p class="ai-order-title"><i class="fa-solid fa-store"></i> Business & Contact</p>
              <div class="ai-order-grid">${contactRows || "<div><span>No contact details recorded.</span></div>"}${storeRow}</div>
            </div>

            <div class="ai-order-block">
              <p class="ai-order-title"><i class="fa-solid fa-truck"></i> Receive Method</p>
              <div class="ai-order-grid"><div><span>Method</span><strong>${safeHTML(receiveText || "Not provided")}</strong></div>${addressText ? `<div class="sm:col-span-2"><span>Address</span><strong>${safeHTML(addressText)}</strong></div>` : ""}</div>
            </div>

            <div class="ai-order-block">
              <p class="ai-order-title"><i class="fa-solid fa-boxes-stacked"></i> Requested Products</p>
              <ul class="ai-order-items">${itemRows}</ul>
            </div>

            <div class="ai-order-block">
              <p class="ai-order-title"><i class="fa-solid fa-receipt"></i> Pricing</p>
              <p class="text-[11px] text-muted">Owner will contact you with final bulk pricing.</p>
            </div>

            ${inquiry.notes ? `<div class="ai-order-block"><p class="ai-order-title"><i class="fa-regular fa-note-sticky"></i> Notes</p><p class="text-[11px] text-muted">${safeHTML(inquiry.notes)}</p></div>` : ""}

            <div class="ai-order-block">
              <p class="ai-order-title"><i class="fa-solid fa-route"></i> Live Status</p>
              <ol class="ai-timeline">${timelineRows}</ol>
            </div>

            ${otherInquiries ? `<div class="ai-order-other"><span>Other bulk inquiries on this device</span><div>${otherInquiries}</div></div>` : ""}

          </div>`;
      }

      function bulkTrackAnswer(text) {
        const inquiries = getMyBulkInquiriesSafe();
        if (!inquiries.length) {
          return "<p>I could not find a bulk inquiry on this device. Bulk tickets are saved per device, so open the same browser used when you submitted the inquiry.</p>";
        }
        const requested = extractBulkInquiryId(text);
        const target = requested
          ? inquiries.find((item) => normalizeOrderId(item.id).includes(normalizeOrderId(requested))) || inquiries[0]
          : inquiries[0];
        return `<p>Found your bulk inquiry. Here is the full ticket with products, receive method, contact details, and current status.</p>${renderBulkInquiryCard(target, inquiries)}`;
      }

      function trackAnswer(text) {
        const orders = getMyOrdersSafe();
        if (!orders.length) {
          return `<p>I could not find an order on this device. Orders are saved per device, so open the same browser used when you placed the order.</p>
            <a href="../pages/orders.html" class="ai-inline-link"><i class="fa-regular fa-clipboard"></i> Open My Orders</a>`;
        }
        const requested = extractOrderId(text);
        const target = requested
          ? orders.find((order) => normalizeOrderId(order.orderId).includes(normalizeOrderId(requested))) || orders[0]
          : orders[0];
        return `<p>Found your order. Here is the full form with status, items, delivery details, and total.</p>${renderOrderCard(target, orders)}`;
      }

      function getAIResponse(text) {
        const q = String(text).toLowerCase().trim();

        if (/^(hi|hello|hey|salam|assalam|assalamo|good morning|good evening)/.test(q)) {
          return "<p>Assalam-o-Alaikum! I am KINU AI. Ask me to <strong>track my order</strong>, check <strong>delivery charges</strong>, understand <strong>COD payment</strong>, or contact our CEO.</p>";
        }

        if (isBulkTrackQuestion(q)) {
          return bulkTrackAnswer(q);
        }

        if (/(track|tracking|status|where.*order|order.*status|kahan|kaha|order kahan)/.test(q)) {
          return trackAnswer(q);
        }

        if (/(my orders|all orders|order list|previous order|purchase)/.test(q)) {
          const count = getMyOrdersSafe().length;
          return `<p>You have <strong>${count}</strong> order${count === 1 ? "" : "s"} saved on this device.</p><p class="mt-2">Say <strong>track my order</strong> for the full status, or open the order page.</p><a href="../pages/orders.html" class="ai-inline-link"><i class="fa-regular fa-clipboard"></i> Open My Orders</a>`;
        }

        if (/(my complaints|track complaint|complaint status)/.test(q)) {
          const complaints = getMyComplaintsSafe();
          if (!complaints.length) {
            return "<p>You have no complaints saved on this device. Say <strong>register complaint</strong> to open the complaint form.</p>";
          }
          const latest = complaints[0];
          return `<p>You have <strong>${complaints.length}</strong> complaint${complaints.length === 1 ? "" : "s"} saved on this device.</p><p class="mt-2">Latest reference: <strong>${safeHTML(latest.id)}</strong> &bull; ${safeHTML(latest.status || "New")}.</p><p class="mt-2 text-xs text-muted">The KINU admin team can review and update the status.</p>`;
        }

        if (/(complain|complaint|register.*problem|report.*(issue|problem))/i.test(q)) {
          return complaintCard();
        }

        if (/(whatsapp|number|contact|human|person|ceo|founder|co-?founder|arslan|support|custom|problem|issue)/.test(q)) {
          return ceoCard("<p>For custom questions, complaints, or anything outside my built-in answers, contact our leadership directly.</p>", text);
        }

        if (/(delivery|shipping|courier|tcs|leopards|how long|days|dispatch)/.test(q)) {
          return deliveryAnswer();
        }

        if (/(cod|cash on delivery|pay|payment|card|online payment|cash)/.test(q)) {
          return "<p><strong>Cash on Delivery (COD)</strong> means you pay in cash at your doorstep. We do not ask for card details on this website.</p><p class='mt-2 text-xs text-muted'>After you place an order, our team may confirm your phone number and address on WhatsApp before dispatch.</p>";
        }

        if (/(b2b|bulk|wholesale|reseller|dealer|shop owner|business)/.test(q)) {
          return "<p>Bulk orders are handled directly by KINU support. For pricing and availability, use the <strong>Talk to CEO</strong> option on this page.</p><button type='button' data-ai-suggestion='contact CEO' class='ai-inline-link'><i class='fa-solid fa-headset'></i> Talk to CEO</button>";
        }

        if (/(product|collection|new arrivals|featured|size chart|fit|age)/.test(q)) {
          return "<p>Browse products from the store, open a product, choose the required <strong>AGE</strong> option when shown, then use <strong>Add to Cart</strong> or <strong>Buy with COD</strong>.</p><a href='../pages/all-products.html' class='ai-inline-link'><i class='fa-solid fa-shirt'></i> View All Products</a>";
        }

        if (/(price|cost|rate|discount|sale|rs|pkr)/.test(q)) {
          let deliveryLine = "Delivery charges are shown at checkout.";
          try {
            if (typeof getDeliverySettings === "function") {
              const settings = getDeliverySettings();
              deliveryLine = settings.mode === "free"
                ? "Delivery is FREE on all orders."
                : `Delivery is ${money(settings.charge || 0)}${Number(settings.freeThreshold) > 0 ? `, FREE above ${money(settings.freeThreshold)}` : ""}.`;
            }
          } catch (error) {}
          return `<p>Live prices are shown in PKR on each product page and in your cart. ${deliveryLine}</p>`;
        }

        if (/(review|feedback|photo|rating)/.test(q)) {
          return "<p>Reviews unlock after your COD order is marked delivered. Open that product, upload photos, add your rating, and publish a verified review.</p><a href='../pages/orders.html' class='ai-inline-link'><i class='fa-regular fa-clipboard'></i> Check My Orders</a>";
        }

        if (/(privacy|policy|data|personal information|safe|secure)/.test(q)) {
          return "<p>You can read how your information is handled on the Privacy & Policy page.</p><a href='../pages/privacy-policy.html' class='ai-inline-link'><i class='fa-solid fa-shield-halved'></i> Open Privacy & Policy</a>";
        }

        if (/(order|checkout|buy|purchase)/.test(q)) {
          return "<p>To place an order: open a product, choose the available option, set quantity, then select <strong>Add to Cart</strong> or <strong>Buy with COD</strong>. At checkout, enter your delivery details and confirm.</p><a href='../index.html' class='ai-inline-link'><i class='fa-solid fa-store'></i> Open Store</a>";
        }

        if (/(thanks|thank you|shukria|welcome)/.test(q)) {
          return "<p>You're welcome. If you need anything else, just ask. For custom help, I can connect you with our CEO on WhatsApp.</p>";
        }

        if (/(bye|goodbye|allah hafiz)/.test(q)) {
          return "<p>Goodbye! Shop confidently with KINU.</p>";
        }

        if (/(help|what can you do|options|commands)/.test(q)) {
          return "<p>I can help with order tracking, full order status, COD payment, delivery charges, products, sizes, reviews, privacy, complaints, and direct CEO support.</p><p class='mt-2 text-xs text-terracotta font-semibold'>Try: track my order</p>";
        }

        return ceoCard("<p>I do not have a built-in answer for that question yet.</p>", text);
      }

      function sendMessage(rawText) {
        const text = String(rawText || "").trim();
        if (!text) return;
        appendUserMessage(text);
        input.value = "";
        const typing = showTyping();
        const delay = 420 + Math.floor(Math.random() * 320);
        setTimeout(() => {
          typing.remove();
          appendBotMessage(getAIResponse(text));
        }, delay);
      }

      async function waitForStore() {
        try {
          if (typeof storeReady !== "undefined") await storeReady;
        } catch (error) {}
        if (typeof storeHydrated !== "undefined" && !storeHydrated && typeof onStoreUpdated === "function") {
          await Promise.race([
            new Promise((resolve) => onStoreUpdated(resolve)),
            new Promise((resolve) => setTimeout(resolve, 2500))
          ]);
        }
      }

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        sendMessage(input.value);
      });

      chatLog.addEventListener("submit", (event) => {
        const complaintForm = event.target.closest("[data-complaint-form]");
        if (!complaintForm) return;
        handleComplaintSubmit(event, complaintForm);
      });

      document.querySelectorAll("[data-ai-suggestion]").forEach((chip) => {
        chip.addEventListener("click", () => sendMessage(chip.dataset.aiSuggestion));
      });

      if (voiceToggle) {
        voiceToggle.addEventListener("click", () => {
          voiceEnabled = !voiceEnabled;
          try {
            localStorage.setItem("lefi-ai-voice", voiceEnabled ? "on" : "off");
          } catch (error) {}
          updateVoiceToggle();
          if (!voiceEnabled) stopVoice();
        });
      }

      if (voiceSelect) {
        voiceSelect.addEventListener("change", () => {
          voiceChoice = voiceSelect.value;
          try {
            localStorage.setItem("lefi-ai-voice-uri", voiceChoice);
          } catch (error) {}
          const note = activeVoiceNote;
          if (note) {
            stopVoice();
            handleVoicePlay(note);
          }
        });
      }

      if ("speechSynthesis" in window && typeof window.speechSynthesis.addEventListener === "function") {
        window.speechSynthesis.addEventListener("voiceschanged", populateVoiceSelect);
      }

      chatLog.addEventListener("click", (event) => {
        const voicePlay = event.target.closest("[data-voice-play]");
        if (voicePlay) {
          handleVoicePlay(voicePlay.closest(".ai-voice-note"));
          return;
        }
        const voiceStop = event.target.closest("[data-voice-stop]");
        if (voiceStop) {
          handleVoiceStop(voiceStop.closest(".ai-voice-note"));
          return;
        }
        const orderButton = event.target.closest("[data-ai-order-id]");
        if (orderButton) {
          sendMessage("track order " + orderButton.dataset.aiOrderId);
          return;
        }
        const bulkButton = event.target.closest("[data-ai-bulk-id]");
        if (bulkButton) sendMessage("track bulk inquiry " + bulkButton.dataset.aiBulkId);
      });

      document.addEventListener("DOMContentLoaded", async () => {
        updateVoiceToggle();
        populateVoiceSelect();
        sendBtn.disabled = true;
        input.placeholder = "Loading your store data...";
        await waitForStore();
        updateSnapshot();
        if (typeof onStoreUpdated === "function") onStoreUpdated(updateSnapshot);
        sendBtn.disabled = false;
        input.placeholder = "Ask about your order, delivery, COD...";
        input.focus();
      });
    })();
