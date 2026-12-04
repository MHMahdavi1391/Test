/**
 * دستیار محلی — موتور پاسخ‌گویی مبتنی بر کلیدواژه
 * دانش از dictionary.txt در همان پوشه خوانده می‌شود.
 *
 * فرمت هر خط در dictionary.txt:
 * کلیدواژه1, کلیدواژه2, کلیدواژه3 = پاسخ کامل
 *
 * مثال:
 * پایتخت فرانسه, پاریس, فرانسه = پایتخت فرانسه پاریس است.
 */

const DICTIONARY_URL = "dictionary.txt";

let dictionary = [];   // [{ keywords: ["a","b"], answer: "..." }]
let isReady = false;

// ---------- DOM ----------
const chatEl = document.getElementById("chat");
const formEl = document.getElementById("composer");
const inputEl = document.getElementById("input");

// ---------- Utilities ----------
function normalize(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[ىي]/g, "ی")
    .replace(/[ك]/g, "ک")
    .replace(/[أإآ]/g, "ا")
    .replace(/[ؤ]/g, "و")
    .replace(/[ة]/g, "ه")
    .replace(/[\u064B-\u0652]/g, "") // حذف اعراب
    .replace(/\s+/g, " ");
}

function tokenize(text) {
  return normalize(text)
    .split(/[\s،,.;:!?؟\-_/\\()\[\]{}«»"']+/)
    .filter((t) => t.length > 0);
}

// ---------- Dictionary loading ----------
async function loadDictionary() {
  try {
    const res = await fetch(DICTIONARY_URL, { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const raw = await res.text();
    dictionary = parseDictionary(raw);
    isReady = true;
    addMessage("bot", `لغت‌نامه بارگذاری شد (${dictionary.length} مدخل). آماده‌ام.`);
  } catch (err) {
    addMessage(
      "bot",
      "⚠️ فایل dictionary.txt پیدا نشد یا قابل خواندن نبود. " +
        "مطمئن شو فایل در همان پوشه index.html قرار دارد."
    );
    console.error(err);
  }
}

function parseDictionary(raw) {
  const entries = [];
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue; // خط خالی یا کامنت

    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;

    const keysPart = trimmed.slice(0, eq).trim();
    const answer = trimmed.slice(eq + 1).trim();
    if (!keysPart || !answer) continue;

    const keywords = keysPart
      .split(",")
      .map((k) => normalize(k))
      .filter((k) => k.length > 0);

    if (keywords.length) entries.push({ keywords, answer });
  }
  return entries;
}

// ---------- Matching engine ----------
function findBestAnswer(userText) {
  if (!dictionary.length) return null;

  const tokens = tokenize(userText);
  if (!tokens.length) return null;

  let best = null;
  let bestScore = 0;

  for (const entry of dictionary) {
    let score = 0;
    for (const kw of entry.keywords) {
      const kwTokens = tokenize(kw);

      if (kwTokens.length === 1) {
        // کلیدواژه تک‌کلمه‌ای
        if (tokens.includes(kwTokens[0])) score += 2;
      } else {
        // کلیدواژه چندکلمه‌ای: اگر تمام کلماتش در ورودی باشند
        if (kwTokens.every((t) => tokens.includes(t))) score += 3;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }

  // آستانه: حداقل یک تطابق
  return bestScore > 0 ? best.answer : null;
}

// ---------- Management commands ----------
function handleCommand(text) {
  const t = normalize(text);

  if (t === "/help" || t === "help" || t === "راهنما") {
    return (
      "📖 راهنمای مدیریت لغت‌نامه:\n\n" +
      "• مشاهده تعداد مدخل‌ها: /count\n" +
      "• جستجوی کلیدواژه: /find کلمه\n" +
      "• افزودن مدخل جدید: /add کلیدواژه1, کلیدواژه2 = پاسخ\n" +
      "• حذف مدخل (بر اساس کلیدواژه): /remove کلمه\n\n" +
      "برای ویرایش کامل، فایل dictionary.txt را در ویرایشگر متن باز کن. " +
      "هر خط یک مدخل است: کلیدواژه‌ها با کاما، سپس =، سپس پاسخ."
    );
  }

  if (t === "/count" || t === "تعداد") {
    return `📚 تعداد مدخل‌های فعلی: ${dictionary.length}`;
  }

  const findMatch = text.match(/^\/find\s+(.+)$/i);
  if (findMatch) {
    const q = normalize(findMatch[1]);
    const results = dictionary.filter((e) =>
      e.keywords.some((k) => k.includes(q))
    );
    if (!results.length) return `❌ چیزی برای «${findMatch[1]}» پیدا نشد.`;
    return (
      `🔍 ${results.length} نتیجه:\n\n` +
      results
        .slice(0, 5)
        .map((e) => `• [${e.keywords.join("، ")}] → ${e.answer.slice(0, 80)}...`)
        .join("\n")
    );
  }

  const addMatch = text.match(/^\/add\s+(.+?)\s*=\s*(.+)$/i);
  if (addMatch) {
    const keywords = addMatch[1]
      .split(",")
      .map((k) => normalize(k))
      .filter(Boolean);
    const answer = addMatch[2].trim();
    if (!keywords.length || !answer) return "❌ فرمت درست نیست. مثال: /add سلام, درود = سلام! چطور می‌تونم کمک کنم؟";
    dictionary.push({ keywords, answer });
    return `✅ مدخل جدید اضافه شد (${keywords.length} کلیدواژه). برای ذخیره دائمی، این خط را در dictionary.txt هم بگذار:\n${addMatch[1]} = ${answer}`;
  }

  const removeMatch = text.match(/^\/remove\s+(.+)$/i);
  if (removeMatch) {
    const q = normalize(removeMatch[1]);
    const before = dictionary.length;
    dictionary = dictionary.filter((e) => !e.keywords.some((k) => k === q));
    const removed = before - dictionary.length;
    if (!removed) return `❌ مدخلی با کلیدواژه «${removeMatch[1]}» پیدا نشد.`;
    return `🗑️ ${removed} مدخل حذف شد. (برای حذف دائمی از فایل هم پاکش کن.)`;
  }

  return null;
}

// ---------- UI ----------
function addMessage(role, text) {
  const wrapper = document.createElement("div");
  wrapper.className = `message ${role}`;

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  // رندر سادهٔ کد داخل backtick
  bubble.innerHTML = escapeHtml(text).replace(/`([^`]+)`/g, "<code>$1</code>");

  wrapper.appendChild(bubble);
  chatEl.appendChild(wrapper);
  chatEl.scrollTop = chatEl.scrollHeight;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function respond(userText) {
  const cmd = handleCommand(userText);
  if (cmd !== null) {
    addMessage("bot", cmd);
    return;
  }

  if (!isReady) {
    addMessage("bot", "⏳ هنوز لغت‌نامه بارگذاری نشده. چند لحظه صبر کن.");
    return;
  }

  const answer = findBestAnswer(userText);
  if (answer) {
    addMessage("bot", answer);
  } else {
    addMessage(
      "bot",
      "متأسفم، پاسخی برای این سؤال در لغت‌نامه پیدا نکردم. " +
        "می‌توانی با دستور `/add` مدخل جدید اضافه کنی، " +
        "یا فایل dictionary.txt را ویرایش کنی و صفحه را دوباره بارگذاری کنی."
    );
  }
}

// ---------- Events ----------
formEl.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = inputEl.value.trim();
  if (!text) return;
  addMessage("user", text);
  inputEl.value = "";
  setTimeout(() => respond(text), 80);
});

// ---------- Init ----------
loadDictionary();