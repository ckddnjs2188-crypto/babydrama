import { StoryEngine, emptyHistory, fill, makeRng, applyJosa, callName, bookPrompts, PROMPT_GUIDE } from "./engine.js";
import { CONFIG } from "./config.js";
const DEV = CONFIG.mode === "dev";   // 공개용(static)에는 서버 API가 없다

const CONTACT = "kkokcalc@gmail.com";   // 문의 메일 주소 (공개 전에 운영자가 정해서 적기, 비어 있으면 바닥글의 '문의'를 숨김)
const HKEY = "fairytale-history-v1";
const MYKEY = "fairytale-mybooks-v1";
const MADEKEY = "fairytale-made-v1";
const MAKE_MAX = 5;   // 시험 운영: 한 기기에서 동화 5편까지 만들기 (2026-12-12 사용자 결정). 다 읽은 편만 센다. 개발 서버는 제한 없음
const madeCount = () => +(localStorage.getItem(MADEKEY) || 0);
const makeLeft = () => DEV ? Infinity : Math.max(0, MAKE_MAX - madeCount());
const FEEDBACK = () => "mailto:" + CONTACT + "?subject=" + encodeURIComponent("동화 나라 의견");
const AGE_LABEL = { "0-2": "아기 첫 이야기 · 0~2살", "3-5": "유아 동화 · 3~5살", "6-8": "어린이 동화 · 6~8살" };
const AGE_CLS = { "0-2": "a02", "3-5": "a35", "6-8": "a68" };
const END_LABEL = { happy: "해피엔딩", lesson: "아쉬운 엔딩", meaning: "마음 깊은 엔딩", comfort: "포근한 엔딩" };
const KIT_COLORS = ["#ffd65a", "#7fdcb6", "#ff9ec7", "#8cc8ff", "#b9a2ff", "#ffb067"];
// 이야기 그림(이모지): 제목 낱말 → 안 맞으면 주제·목표 낱말. 설정에 pic 이 있으면 그것을 쓴다.
// 한 글자 낱말(용·달·별·강·연·숨…)은 '용기'·'달려'·'강낭콩'에도 걸려 엉뚱한 그림이 나와서 쓰지 않는다 (2026-12-05).
// 앞에 있을수록 먼저 (구체적인 물건 → 장소 → 넓은 주제 → 가족)
const PICS = [
  [/반창고|병원|소아과|주사|치과/, "🩹"], [/장화/, "👢"], [/우산/, "☂️"], [/시계/, "⏰"], [/강낭콩/, "🌱"], [/이름표|명찰/, "🏷️"],
  [/무전기|전화/, "📻"], [/베개/, "🛏️"], [/곰 인형|인형/, "🧸"], [/쪽지|편지/, "💌"], [/상자/, "📦"], [/지도/, "🗺️"], [/주머니|가방/, "👝"],
  [/생일|축하|케이크/, "🎂"], [/호랑이/, "🐯"], [/용왕|이무기|여의주|아기 용/, "🐉"], [/도깨비|요술|마법|구슬|선녀/, "🪄"],
  [/기차|자동차|버스|부릉|트럭|비행기/, "🚂"], [/배 위|나룻배|돛단배|종이배|뗏목/, "⛵"], [/나무 배/, "⛵"],
  [/눈사람|첫눈|발자국|겨울|서리|눈 내린|눈썰매/, "⛄"], [/무지개/, "🌈"], [/소나기|장마|빗방울|비구름|비 오/, "☔"],
  [/달님|보름달|초승달|달빛|달이|달을|달의/, "🌙"], [/별님|별빛|별자리|별똥별|별이|별을|별의|은하수/, "⭐"], [/밤하늘|한밤|잠자리|자장|이불|잠투정|하품|꿈/, "🌙"],
  [/구름/, "☁️"], [/연날리기|방패연|가오리연|바람개비/, "🪁"],
  [/씨앗|새싹|텃밭|화분|꽃/, "🌱"], [/숲|나무|단풍|낙엽|도토리/, "🌳"],
  [/바다|파도|산호|바닷속|갯벌|조개/, "🌊"], [/물놀이|대야|개울|냇물|강물|연못|옹달샘|우물/, "💧"],
  [/시장|장터|가게|축제|잔치|풍물|재롱/, "🎪"], [/팥죽|떡|곶감|요리|국자|숟가락|이유식|과일|빵|김밥|도시락/, "🍙"],
  [/학교|교실|반장|선거|짝꿍|운동회|발표/, "🏫"], [/놀이터|그네|미끄럼/, "🎠"], [/도서관|그림책|책방/, "📚"],
  [/등대|모험|동굴|탐험|나침반/, "🧭"], [/목욕|세수|양치|치카/, "🛁"], [/까꿍|숨바꼭질/, "🙈"],
  [/강아지|멍멍/, "🐶"], [/고양이|야옹/, "🐱"], [/토끼/, "🐰"], [/오리|꽥꽥/, "🦆"], [/병아리|닭/, "🐥"], [/동물원|농장|동물/, "🐾"],
  [/목소리|노래|소리/, "🎵"], [/사진|그림/, "🖼️"],
  [/할머니|할아버지|가족|동생|엄마|아빠|식구|이모|삼촌/, "🏠"],
];
// 책방 책마다 다른 표지 색 (제목으로 정함 — 같은 책은 늘 같은 색)
const BOOK_COLORS = ["#ffd65a", "#7fdcb6", "#ff9ec7", "#8cc8ff", "#b9a2ff", "#ffb067", "#a3d977", "#f7a8a8"];
const bookColor = (t) => BOOK_COLORS[[...(t || "")].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) >>> 0, 7) % BOOK_COLORS.length];
const findPic = (txt) => (PICS.find(([re]) => re.test(txt || "")) || [])[1];
const picFor = (txt) => findPic(txt) || "📖";
// 설정(kit) 그림: 직접 정한 pic → 제목 → 주제·목표·문제
const kitPic = (k) => k.pic || findPic(k.title) || findPic([k.theme, k.goal, k.problem].join(" ")) || "📖";
const $ = (id) => document.getElementById(id);
let lib, engine, story, age = "3-5";

// ---------- 잠자리 모드 (2026-12-04: 잠자리 동화로 방향 전환) ----------
// 밤 화면: 저녁 7시~아침 6시엔 저절로 켜진다. 직접 바꾸면 이 탭을 닫을 때까지 그대로.
const NKEY = "fairytale-night", RKEY = "fairytale-reader-v1";
const isEvening = () => { const h = new Date().getHours(); return h >= 19 || h < 6; };
let night = (sessionStorage.getItem(NKEY) ?? (isEvening() ? "on" : "off")) === "on";
let reader = localStorage.getItem(RKEY) || "voice";   // voice: 목소리로 읽어 줌, parent: 어른이 직접 읽음
// 0~2세는 따로 기억하고, 처음엔 '제가 읽을게요'가 기본 (2026-12-07 검토단 C-1-10: 아기에겐 부모 목소리)
const readerFor = (a) => a === "0-2" ? (localStorage.getItem(RKEY + ":0-2") || "parent") : (localStorage.getItem(RKEY) || "voice");
const setReader = (a, v) => localStorage.setItem(a === "0-2" ? RKEY + ":0-2" : RKEY, v);
let sleepTimer = null;
function applyNight() {
  document.body.classList.toggle("night", night);
  const b = $("nightBtn");
  // 버튼 글씨는 '누르면 무엇이 되는지' (C-1-26)
  if (b) { b.firstElementChild.textContent = night ? "☀️" : "🌙"; b.querySelector(".sr").textContent = night ? "낮으로" : "밤으로"; b.setAttribute("aria-label", night ? "낮 화면으로 바꾸기" : "밤 화면으로 바꾸기"); b.title = b.getAttribute("aria-label"); }
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", night ? "#141a3a" : "#6b4fd8");
  const sub = $("ageSub"); if (sub) sub.textContent = night ? "잠들기 전에 한 편만, 천천히 읽어요." : "하나를 콕 눌러 봐!";
}
const BABY_HINT = "아기에겐 엄마 아빠 목소리가 제일 좋아요. 화면은 어른만 보며 읽어 주세요.";
const DEVICE_HINT = "이 기기에 들어 있는 기계 목소리로 읽어 줘요. 기기마다 목소리가 조금씩 달라요.";
function applyReader() {
  document.body.classList.toggle("parent-reads", reader === "parent");
  document.querySelectorAll("[data-reader]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.reader === reader)));
  // 0~2세 어른이 읽을 때 안내, 공개판(static)에서 목소리로 읽을 때는 기기 기계 목소리라고 미리 알림 (2026-12-11, 몰래 바꾸지 않기)
  const h = $("readerHint");
  if (h) {
    const baby = age === "0-2" && reader === "parent", device = !DEV && reader === "voice";
    h.hidden = !(baby || device);
    h.textContent = baby ? BABY_HINT : device ? DEVICE_HINT : "";
  }
  if (typeof drawSetupLine === "function") drawSetupLine();
}
// 다 읽고 나면 화면을 천천히 어둡게 (누르면 다시 켜짐)
function sleepScreen() {
  clearTimeout(sleepTimer);
  if ($("sleep")) return;
  stopSpeaking();
  const o = el("div", "sleep"); o.id = "sleep"; o.setAttribute("role", "button"); o.setAttribute("aria-label", "화면 다시 켜기");
  o.append(el("span", "moonicon", "🌙"), el("p", "", "잘 자요"), el("p", "hint", "화면을 누르면 다시 켜져요"));
  o.addEventListener("click", () => o.remove());
  document.body.append(o);
}
function armSleep() { clearTimeout(sleepTimer); if (night && !$("stepDone").hidden) sleepTimer = setTimeout(sleepScreen, 90000); }

// ---------- 공통 ----------
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
function loadJSON(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } }
function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 용량 초과 등 */ } }
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); }
  catch { const t = el("textarea"); t.value = text; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); }
  if (btn) { const o = btn.textContent; btn.textContent = "복사됨"; btn.classList.add("ok"); setTimeout(() => { btn.textContent = o; btn.classList.remove("ok"); }, 1200); }
}
function safeName(s) { return (s || "동화").replace(/[\\/:*?"<>|]/g, "").slice(0, 40); }

// ---------- 소리 내어 읽기 (브라우저 내장 음성, 무료) ----------
const tts = { voice: null, ok: "speechSynthesis" in window };
// 더 자연스러운 한국어 목소리를 우선: Edge의 SunHi(Natural) → 기타 Natural/Online → Google 한국어 → Windows 내장(Heami)
function pickVoice() {
  if (!tts.ok) return;
  const ko = speechSynthesis.getVoices().filter(v => /ko/i.test(v.lang));
  const rank = (v) => /SunHi/i.test(v.name) && /Natural|Online/i.test(v.name) ? 0 : /Natural|Online/i.test(v.name) ? 1 : /Google/i.test(v.name) ? 2 : 3;
  tts.voice = ko.sort((a, b) => rank(a) - rank(b))[0] || null;
}
if (tts.ok) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
// 1순위: 동화 선생님 목소리 (개발 서버의 /api/tts → Microsoft SunHi 신경망 음성, 연령별로 천천히·부드럽게)
// 2순위: 서버가 없거나 실패하면 브라우저 내장 음성
let player = null;
function stopSpeaking() {
  speakToken++;
  if (player) { player.pause(); player = null; }
  if (tts.ok) speechSynthesis.cancel();
  document.querySelectorAll(".vwait").forEach(x => x.remove());
  document.querySelectorAll(".speak.on").forEach(b => { b.classList.remove("on"); b.textContent = b.dataset.label; });
}
function browserSpeak(text, btn, onEnd) {
  if (!tts.ok) { if (btn) { btn.classList.remove("on"); btn.textContent = btn.dataset.label; } return; }
  const tk = speakToken;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ko-KR"; if (tts.voice) u.voice = tts.voice;
  u.rate = (age === "0-2" ? 0.8 : 0.9) * (night ? 0.9 : 1);
  if (night) u.pitch = 0.95;
  u.onend = () => { if (tk !== speakToken) return; if (btn) { btn.classList.remove("on"); btn.textContent = btn.dataset.label; } if (onEnd) onEnd(); };
  speechSynthesis.speak(u);
}
// 글을 문장 단위로 나눠 읽는다 (문장마다 서버가 끝 억양을 맺고 쉼을 넣음 — 그림책 읽어 주는 리듬, 2026-12-04).
// 아주 짧은 문장(쿵! 등)은 이웃 문장과 붙인다. 첫 문장부터 바로 읽고, 다음 문장은 읽는 동안 미리 만든다
function splitForSpeech(text) {
  const sents = text.match(/[^.!?…]+[.!?…]+["”’']?|[^.!?…]+$/g) || [text];
  const out = [];
  for (const s of sents.map(x => x.trim()).filter(Boolean)) {
    const prev = out[out.length - 1];
    if (prev && (prev.length < 8 || s.length < 6) && (prev + " " + s).length <= 40) out[out.length - 1] += " " + s;
    else out.push(s);
  }
  return out;
}
// 읽을 글을 서버가 쓰는 묶음과 똑같이 나눈다 (미리 만들기와 재생이 같은 캐시를 쓰도록)
function speechParts(text) { return splitForSpeech(text.replace(/[(){}]/g, " ").replace(/\s+/g, " ").trim()); }
// 쪽이 보이면 바로 목소리를 미리 만들어 둔다 (Qwen 소희 목소리는 만드는 데 시간이 걸림)
function prefetchSpeech(text, prio = 1) {
  if (!DEV) return;
  const texts = speechParts(text);
  if (!texts.length) return;
  fetch("api/tts/prefetch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texts, prio }) }).catch(() => {});
}
let speakToken = 0;
let voiceNow = false;   // 이 이야기에서 '지금은 다른 목소리로'를 골랐으면 다시 묻지 않는다 (C-1-03: 한 편에 한 번만)
function speak(text, btn, onEnd) {
  const wasPlaying = btn && btn.classList.contains("on");
  stopSpeaking();
  const token = ++speakToken;
  if (wasPlaying) return;                                   // 다시 누르면 멈춤
  if (!DEV) { if (btn) { btn.classList.add("on"); btn.textContent = "⏸ 멈춤"; } return browserSpeak(text.replace(/[(){}]/g, " ").replace(/\s+/g, " ").trim(), btn, onEnd); }
  const clean = text.replace(/[(){}]/g, " ").replace(/\s+/g, " ").trim();
  if (btn) { btn.classList.add("on"); btn.textContent = "🎙 목소리 준비 중…"; }
  const parts = splitForSpeech(clean);
  let voice = "st";  // 이 쪽 전체가 소희 목소리로 준비돼 있으면 소희, 아니면 바로 읽을 수 있는 목소리로 (한 쪽 안에서 목소리가 바뀌지 않게)
  const url = (t) => `api/tts?age=${encodeURIComponent(age)}&v=${voice}&t=${encodeURIComponent(t)}`;
  const done = () => { if (token !== speakToken) return; player = null; if (btn) { btn.classList.remove("on"); btn.textContent = btn.dataset.label; } if (onEnd) onEnd(); };
  // 재생기는 누른 순간 바로 만든다 (브라우저가 '사용자가 누르지 않은 재생'으로 막지 않게)
  let first = unlockedAudio();
  const make = (i) => { const a = i === 0 ? first : new Audio(); a.preload = "auto"; a.src = url(parts[i]); return a; };
  let next;
  const playAt = (i) => {
    if (token !== speakToken) return;
    if (i >= parts.length) return done();
    const a = next;
    player = a;
    if (i + 1 < parts.length) next = make(i + 1);           // 다음 묶음 미리 만들기
    a.playbackRate = night ? 0.93 : 1;                      // 밤에는 조금 더 느리게 (음 높이는 그대로)
    a.onended = () => playAt(i + 1);
    a.onplaying = () => { if (btn && token === speakToken) btn.textContent = "⏸ 멈춤"; };
    a.onwaiting = () => { if (btn && token === speakToken) btn.textContent = "🎙 목소리 준비 중…"; };
    const fail = () => { if (token === speakToken && player === a) { player = null; browserSpeak(parts.slice(i).join(" "), btn, onEnd); } };
    a.onerror = fail;
    a.play().catch(fail);
  };
  // 서버가 바쁘면 오래 묻지 않고(1.5초) 바로 읽을 수 있는 목소리로
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 1500);
  const start = (v) => { if (token !== speakToken) return; voice = v; next = make(0); playAt(0); };
  fetch("api/tts/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texts: parts }), signal: ctl.signal })
    .then(r => r.json())
    .then(s => {
      clearTimeout(timer);
      if (allReady(s, parts)) return start("q");
      // 녹음한 가족 목소리를 골랐는데 이 쪽이 아직 준비 안 됨 → 몰래 다른 목소리로 읽지 않고, 기다릴지 묻는다
      if (s.active && s.active !== "sohee" && btn && !voiceNow) return waitForVoice(s, parts, btn, token, start, (a) => { first = a; });
      start("st");
    })
    .catch(() => { clearTimeout(timer); start("st"); });
}
const allReady = (s, parts) => !!(s.ready && s.ready.length === parts.length && s.ready.every(Boolean));
function unlockedAudio() {
  const a = new Audio(); a.preload = "auto";
  try { a.play().catch(() => {}); a.pause(); } catch {}
  return a;
}
// 녹음 목소리 준비 기다리기: "엄마 목소리 준비 중 3/7 · 약 2분" + [기다릴게요] [지금은 다른 목소리로]
// 한 번 '기다릴게요'를 고르면 이번에 열어 둔 동안은 다음 쪽부터 바로 기다린다
const SEC_PER_PART = 30;   // 이 PC에서 녹음 목소리 한 문장 만드는 데 걸리는 대략의 시간 (2026-12-04 실측 27~38초)
function waitForVoice(s, parts, btn, token, start, setFirst) {
  const who = `${s.emoji || "🎙"} ${s.name || "녹음한"} 목소리`;
  const box = el("div", "vwait");
  box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite");
  const msg = el("p", "vwmsg");
  const bar = el("div", "vwbar"); const fill = el("span"); bar.append(fill);
  const row = el("div", "vwrow");
  const wait = el("button", "vwgo", "기다릴게요");
  const now = el("button", "vwnow", "지금은 다른 목소리로 읽기");
  row.append(wait, now);
  box.append(msg, bar, row);
  const ctl = btn.closest(".readctl");   // 휴대폰에선 아래 고정 막대 안이라 커지면 선택지를 가린다 → 본문 쪽(선택지·쪽 넘기기 바로 앞)에 둔다
  const anchor = ctl && !ctl.closest(".leaf") ? document.querySelector("#pages .leaf > .choices, #pages .leaf > .leafnav") : ctl;
  if (anchor) anchor.before(box); else btn.after(box);
  liftCover();   // 화면을 가리고 듣는 중이어도, 물어볼 게 있으면 걷는다 (몰래 바꾸지 않기)
  let waiting = false;
  const show = (ready) => {
    const n = ready.filter(Boolean).length, left = parts.length - n;
    const mins = Math.max(1, Math.ceil(left * SEC_PER_PART / 60));
    btn.textContent = `🎙 준비 중 ${n}/${parts.length}`;
    fill.style.width = `${Math.round(n / parts.length * 100)}%`;
    msg.innerHTML = waiting
      ? `<b>${who}</b>를 만들고 있어요. <b>${n}/${parts.length}</b> 문장 준비됨 · 약 ${mins}분 남았어요. 다 되면 바로 읽어 줄게요.`
      : `<b>${who}</b>로 읽으려면 조금 기다려야 해요. 지금 <b>${n}/${parts.length}</b> 문장 준비됨 · 약 ${mins}분 걸려요.`;
  };
  const close = () => box.remove();
  const alive = () => token === speakToken && box.isConnected;
  const poll = async () => {
    if (!alive()) return close();
    let st = null;
    try { st = await (await fetch("api/tts/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texts: parts }) })).json(); } catch {}
    if (!alive()) return close();
    if (st && allReady(st, parts)) { close(); return start("q"); }
    if (st && st.active !== s.active) { close(); return start("st"); }   // 그사이 목소리를 바꿈
    if (st) show(st.ready);
    setTimeout(poll, 3000);
  };
  const goWait = (clicked) => {
    waiting = true; sessionStorage.setItem("fairytale-vwait", "1");
    if (clicked) setFirst(unlockedAudio());   // 누른 순간 재생기를 깨워 둬야 나중에 저절로 읽을 수 있다
    wait.hidden = true; now.textContent = "기다리지 않고 다른 목소리로 읽기";
    fetch("api/tts/prefetch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texts: parts, prio: 0 }) }).catch(() => {});
    show(s.ready || []); poll();
  };
  wait.addEventListener("click", () => goWait(true));
  now.addEventListener("click", () => { voiceNow = true; setFirst(unlockedAudio()); close(); start("st"); });
  show(s.ready || []);
  if (sessionStorage.getItem("fairytale-vwait") === "1") goWait(false);
}
function speakButton(getText, label = "🔊 읽어 줘") {
  const b = el("button", "speak", label);
  b.dataset.label = label;
  b.addEventListener("click", () => speak(getText(), b));
  setTimeout(() => prefetchSpeech(getText(), label.includes("처음부터") ? 2 : 1), 0);
  return b;
}

// ---------- 가족 목소리 (개발 서버에서만. 녹음은 이 PC의 inputs/voice/ 에만 저장) ----------
// 목소리 고르기 화면: 기본(소희) + 녹음한 목소리들. 새 녹음은 서버가 몇 분 동안 준비하고, 다 되면 알림 → 그 목소리로 바뀜
const vrec = { rec: null, chunks: [], wav: null, timer: null, t0: 0, audio: null, id: "", old: "" };
const VREC_MAX = 30;
const VEMOJI = { "엄마": "👩", "아빠": "👨", "할머니": "👵", "할아버지": "👴", "이모": "👩", "삼촌": "👨", "누나": "👧", "형": "👦", "언니": "👧", "오빠": "👦" };
let vstate = null, vpollTimer = null;
async function voiceState() { try { const r = await fetch("api/voice", { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; } }
function vName(id) { return id === "sohee" ? "기본 목소리" : (vstate?.voices.find(v => v.id === id)?.name || "녹음한 목소리"); }
function toast(html, ms = 12000) {
  const t = $("toast"); t.innerHTML = html; t.hidden = false;
  ($("voiceDlg").open ? $("voiceDlg") : document.body).append(t);   // 목소리 창이 열려 있으면 그 위에 보이게
  clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, ms);
  return t;
}
function playGreeting() {
  if (!vstate) return;
  stopSpeaking();
  player = new Audio(`api/tts?v=q&age=${encodeURIComponent(age)}&t=${encodeURIComponent(vstate.greeting)}`);
  player.play().catch(() => {});
}
// 상태를 새로 받아 화면에 반영하고, 준비 중인 목소리가 있으면 몇 초마다 다시 묻는다 (끝나면 알림)
async function voiceRefresh() {
  clearTimeout(vpollTimer);
  const prev = vstate; const st = await voiceState();
  if (!st) return;
  vstate = st;
  for (const v of st.voices) {
    const was = prev?.voices.find(x => x.id === v.id)?.status;
    if (was === "preparing" && v.status === "ready") {
      const t = toast(`<b>${v.emoji} ${v.name} 목소리가 준비됐어요!</b> 이제부터 ${v.name} 목소리로 읽어 줘요. <button class="tbtn">▶ 들어 보기</button>`);
      t.querySelector(".tbtn").addEventListener("click", playGreeting);
      document.title = `🎙 준비 완료 · ${document.title.replace(/^🎙 준비 완료 · /, "")}`;
      setTimeout(() => { document.title = document.title.replace(/^🎙 준비 완료 · /, ""); }, 15000);
    }
    if (was === "preparing" && v.status === "failed") toast(`<b>${v.name} 목소리를 만들지 못했어요.</b> 다시 녹음해 주세요. (${v.error || "알 수 없는 오류"})`);
  }
  $("voiceBtn").textContent = `목소리: ${vName(st.active)} ›`;
  if ($("voiceDlg").open && !$("vPick").hidden) drawVoiceCards();
  if (st.voices.some(v => v.status === "preparing")) vpollTimer = setTimeout(voiceRefresh, 4000);
}
function drawVoiceCards() {
  const box = $("vCards"); box.innerHTML = "";
  const list = [{ id: "sohee", name: "기본 목소리", emoji: "🧚", status: "ready" }, ...vstate.voices];
  for (const v of list) {
    const card = el("div", "vcard");
    const on = v.id === vstate.active;
    const b = el("button", "vpick");
    b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(on));
    b.disabled = v.status !== "ready";
    const sub = v.status === "preparing" ? "목소리 만드는 중… 몇 분 걸릴 수 있어요" : v.status === "failed" ? "만들지 못했어요. 다시 녹음해 주세요" : on ? "지금 이 목소리로 읽어요" : v.id === "sohee" ? "동화 선생님 목소리" : `녹음 ${v.sec ?? "?"}초${v.locked ? " · 🔒" : ""}`;
    b.innerHTML = `<span class="ve" aria-hidden="true">${v.emoji}</span><span class="vn">${v.name}</span><span class="vs">${sub}</span>`;
    if (v.status === "preparing") b.classList.add("busy");
    b.addEventListener("click", async () => {
      const st = await voicePost("api/voice/use", { voice: v.id });
      if (st && !st.error) { vstate = st; drawVoiceCards(); $("voiceBtn").textContent = `목소리: ${vName(st.active)} ›`; $("vMsg").textContent = `${v.name}로 읽어 줘요.`; }
    });
    card.append(b);
    if (v.id !== "sohee") {
      const acts = el("div", "vacts");
      const re = el("button", "", "다시 녹음"); re.addEventListener("click", () => openRecord(v));
      const del = el("button", "", "지우기");
      del.addEventListener("click", async () => {
        let pin = "";
        if (v.locked) { pin = prompt(`${v.name} 목소리의 비밀번호 4자리`) ?? null; if (pin === null) return; }
        else if (!confirm(`${v.name} 목소리 녹음을 지울까요? 되돌릴 수 없어요.`)) return;
        const st = await voicePost("api/voice/delete", { voice: v.id, pin });
        if (st?.error) return ($("vMsg").textContent = st.error);
        vstate = st; drawVoiceCards(); $("voiceBtn").textContent = `목소리: ${vName(st.active)} ›`; $("vMsg").textContent = `${v.name} 목소리를 지웠어요.`;
      });
      acts.append(re, del); card.append(acts);
    }
    box.append(card);
  }
  const add = el("button", "vcard vadd", "");
  add.innerHTML = `<span class="ve" aria-hidden="true">➕</span><span class="vn">새 목소리 녹음하기</span><span class="vs">가족 목소리를 녹음해요</span>`;
  add.addEventListener("click", () => openRecord(null));
  box.append(add);
}
async function openVoice() {
  stopSpeaking();
  await voiceRefresh();
  if (!vstate) return;
  $("vPick").hidden = false; $("vRecView").hidden = true;
  $("vMsg").textContent = vstate.ok ? "" : "이 컴퓨터에는 목소리 본뜨기 도구가 없어서 녹음한 목소리를 쓸 수 없어요.";
  $("voiceDlg").showModal(); drawVoiceCards();
}
function openRecord(v) {
  if (v?.locked) { const p = prompt(`${v.name} 목소리의 비밀번호 4자리`); if (p === null) return; vrec.old = p; } else vrec.old = "";
  vrec.id = v ? v.id : ""; vrec.wav = null;
  $("vRecTitle").textContent = v ? `${v.name} 목소리 다시 녹음하기` : "새 목소리 녹음하기";
  $("vName").value = v && [...$("vName").options].some(o => o.value === v.name) ? v.name : "엄마";
  $("vPin").value = "";
  $("vPinLbl").firstChild.textContent = v?.locked ? "새 비밀번호 (비우면 그대로) " : "비밀번호 숫자 4자리 (선택) ";
  $("vText").textContent = vstate.ref_text;
  $("vRec").textContent = "● 녹음 시작"; $("vRec").disabled = !$("vAgree").checked;
  $("vPlay").disabled = $("vSave").disabled = true;
  $("vRecMsg").textContent = $("vAgree").checked ? "준비되면 '녹음 시작'을 눌러 주세요." : "먼저 아래 허락에 표시해 주세요.";
  $("vPick").hidden = true; $("vRecView").hidden = false;
}
// 녹음(webm 등) → wav (서버에 변환 도구가 없어도 되게 브라우저에서 바꾼다)
async function toWav(blob) {
  const ac = new AudioContext();
  const buf = await ac.decodeAudioData(await blob.arrayBuffer()); ac.close();
  const ch = buf.getChannelData(0), sr = buf.sampleRate, n = ch.length;
  const dv = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); dv.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true);
  dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, "data"); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, ch[i])); dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
  return new Blob([dv], { type: "audio/wav" });
}
function vRecMsg(t) { $("vRecMsg").textContent = t; }
function stopRec() { if (vrec.rec && vrec.rec.state !== "inactive") vrec.rec.stop(); }
async function toggleRec() {
  if (vrec.rec && vrec.rec.state === "recording") return stopRec();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { return vRecMsg("마이크를 쓸 수 없어요. 주소창 옆 마이크 허용을 확인해 주세요."); }
  vrec.chunks = []; vrec.rec = new MediaRecorder(stream);
  vrec.rec.ondataavailable = (e) => e.data.size && vrec.chunks.push(e.data);
  vrec.rec.onstop = async () => {
    clearInterval(vrec.timer); stream.getTracks().forEach(t => t.stop());
    $("vRec").textContent = "● 다시 녹음";
    const sec = (Date.now() - vrec.t0) / 1000;
    if (sec < 5) return vRecMsg("너무 짧아요. 예시 문장을 끝까지 읽어 주세요.");
    try { vrec.wav = await toWav(new Blob(vrec.chunks, { type: vrec.rec.mimeType })); }
    catch { return vRecMsg("녹음을 읽지 못했어요. 다시 녹음해 주세요."); }
    $("vPlay").disabled = $("vSave").disabled = false;
    vRecMsg(`${Math.round(sec)}초 녹음했어요. 들어 보고 괜찮으면 '저장하고 올리기'를 눌러 주세요.`);
  };
  vrec.rec.start(); vrec.t0 = Date.now();
  $("vPlay").disabled = $("vSave").disabled = true;
  const tick = () => { const s = Math.floor((Date.now() - vrec.t0) / 1000); $("vRec").textContent = `■ 다 읽었어요 (${s}초)`; if (s >= VREC_MAX) stopRec(); };
  tick(); vrec.timer = setInterval(tick, 250);
  vRecMsg("녹음 중이에요. 예시 문장을 끝까지 읽고 '다 읽었어요'를 눌러 주세요.");
}
async function saveVoice() {
  if (!vrec.wav) return;
  const pin = $("vPin").value.trim();
  if (pin && !/^\d{4}$/.test(pin)) return vRecMsg("비밀번호는 숫자 4자리로 써 주세요 (안 쓰면 비밀번호 없이 저장해요).");
  const name = $("vName").value;
  const q = new URLSearchParams({ name, emoji: VEMOJI[name] || "🎙", pin, id: vrec.id, old: vrec.old });
  $("vSave").disabled = true; vRecMsg("저장하고 올리는 중…");
  const r = await fetch("api/voice/sample?" + q, { method: "POST", headers: { "Content-Type": "audio/wav" }, body: vrec.wav }).catch(() => null);
  const st = r && await r.json().catch(() => null);
  if (!r || !r.ok) { $("vSave").disabled = false; return vRecMsg((st && st.error) || "저장하지 못했어요."); }
  vstate = st; vrec.wav = null;
  $("vPick").hidden = false; $("vRecView").hidden = true; drawVoiceCards();
  $("vMsg").textContent = `저장했어요. ${name} 목소리를 만드는 중이에요 — 몇 분 걸릴 수 있어요. 창을 닫고 동화를 골라도 돼요. 다 되면 알려 드리고, 그다음부터 ${name} 목소리로 읽어 줘요.`;
  voiceRefresh();
}
async function voicePost(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) }).catch(() => null);
  return r && r.json().catch(() => null);
}
function initVoice() {
  if (!DEV) return;
  voiceRefresh().then(() => { if (vstate) $("voiceBtn").hidden = false; });
  $("voiceBtn").addEventListener("click", openVoice);
  $("vAgree").addEventListener("change", () => { $("vRec").disabled = !$("vAgree").checked; if ($("vAgree").checked) vRecMsg("준비되면 '녹음 시작'을 눌러 주세요."); });
  $("vRec").addEventListener("click", toggleRec);
  $("vPlay").addEventListener("click", () => { if (vrec.audio) vrec.audio.pause(); vrec.audio = new Audio(URL.createObjectURL(vrec.wav)); vrec.audio.play(); });
  $("vSave").addEventListener("click", saveVoice);
  $("vBack").addEventListener("click", () => { stopRec(); $("vPick").hidden = false; $("vRecView").hidden = true; drawVoiceCards(); });
  $("vClose").addEventListener("click", () => $("voiceDlg").close());
  $("voiceDlg").addEventListener("close", () => { stopRec(); if (vrec.audio) vrec.audio.pause(); });
  if (!window.MediaRecorder || !navigator.mediaDevices) $("vAgree").disabled = true;
}

// ---------- 화면 전환 ----------
function showView(v) {
  autoOff(); stopSpeaking(); clearTimeout(sleepTimer); document.querySelectorAll(".confetti").forEach(c => c.remove());
  $("make").hidden = v !== "make"; $("shelf").hidden = v !== "shelf";
  document.querySelectorAll(".tab").forEach(t => t.toggleAttribute("aria-current", t.dataset.go === v));
  if (v === "shelf") openShelf();
  window.scrollTo({ top: 0 });
  guard();
}
function showStep(n) {
  if (n !== 3) autoOff();
  if (n === 1) { drawLastBook(); drawNotice(); }
  clearTimeout(sleepTimer); document.querySelectorAll(".confetti").forEach(c => c.remove());
  ["stepAge", "stepPick", "stepRead", "stepDone"].forEach((id, i) => ($(id).hidden = i + 1 !== n));
  document.body.classList.toggle("reading", n === 3);   // 읽는 중엔 바닥글 숨김
  document.querySelectorAll(".steps li").forEach(li => { const k = +li.dataset.step; li.className = k === n ? "on" : k < n ? "done" : ""; });
  document.querySelector(".steps").hidden = n >= 3;   // 읽기·완성 화면에선 쪽 표시 하나만 남긴다
  window.scrollTo({ top: 0 });
  guard();
}

// ---------- 뒤로 가기 (2026-12-12 사용자 제보: 책 보다가 뒤로 가기 → 사이트를 떠나 404) ----------
// 화면 깊이(0 첫 화면, 1 이야기 고르기·책 목록, 2 읽기·완성·책)만큼 방문 기록 칸을 둔다. 칸은 누를 때(클릭 처리 중)만 만든다:
// 휴대폰 크롬·삼성 인터넷은 누르지 않고 만든 칸을 뒤로 가기에서 건너뛰어 사이트를 떠난다 (갤럭시 제보, 2026-12-12).
let unguarding = false, guardT;
function level() {
  if (!$("shelf").hidden) return $("bookView").hidden ? 1 : 2;
  if (!$("stepAge").hidden) return 0;
  return !$("stepPick").hidden ? 1 : 2;
}
function stLv() { return (history.state && history.state.lv) || 0; }
function guard() { clearTimeout(guardT); guardT = setTimeout(syncGuard, 0); }   // 화면 전환이 다 끝난 뒤 한 번만
function syncGuard() {
  if (unguarding) return;
  const L = level(), cur = stLv();
  if (L > cur) history.pushState({ lv: L }, "");
  else if (L < cur) { unguarding = true; history.back(); }   // 앱 안 버튼으로 얕은 화면에 왔으면 남은 칸을 한 칸씩 치운다
}
function goLevel(t) {   // 뒤로 가기: 깊이 t 화면으로
  if (!$("shelf").hidden) {
    if (t >= 1 && !$("bookView").hidden) { stopSpeaking(); openShelf(); }
    else if (t === 0) { showView("make"); showStep(1); }
    return;
  }
  if (!$("stepRead").hidden) {
    if (confirm("읽던 이야기를 그만두고 이야기 고르기로 갈까요?")) showStep(t >= 1 ? 2 : 1);
    return;
  }
  if (!$("stepDone").hidden || (!$("stepPick").hidden && t === 0)) showStep(1);
}
window.addEventListener("popstate", () => {
  if (unguarding) { unguarding = false; syncGuard(); return; }
  if ($("voiceDlg").open) $("voiceDlg").close();
  const t = stLv();
  if (level() > t) goLevel(t);
  guard();   // 읽기 그만두기를 취소한 경우만 칸을 다시 만든다
});

async function init() {
  if (history.state && (history.state.dn || history.state.lv)) history.replaceState(null, "");   // 새로고침하면 첫 화면부터
  lib = await (await fetch(CONFIG.library, { cache: DEV ? "no-store" : "default" })).json();
  if (!DEV) {
    // 모두의 책: 공개 여부 미정 → 공개용에선 대신 '추천 동화'(미리 만든 나이별 30편, 2026-12-12)
    const allTab = document.querySelector('.shelfTabs [data-src="all"]');
    if (allTab) { allTab.dataset.src = "pick"; allTab.textContent = "추천 동화"; }
    if ("serviceWorker" in navigator) {
      // 새 버전이 깔리면 첫 화면에 있을 때 한 번 새로 고침 (휴대폰이 옛 화면을 계속 쓰던 문제, 2026-12-12)
      const had = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (had && level() === 0) location.reload(); });
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }
  engine = new StoryEngine(lib, loadJSON(HKEY, emptyHistory()));
  applyNight(); applyReader(); initVoice();
  // 바닥글: 문의 메일(정해지면 CONTACT 에 적기), 이 기기 기록 지우기 (2026-12-11)
  const cl = $("contactLink"); if (cl) { if (CONTACT) cl.href = "mailto:" + CONTACT; else { cl.previousSibling?.remove(); cl.remove(); } }
  $("clearDevice")?.addEventListener("click", () => {
    if (!confirm("이 기기에 저장된 아이 이름, 내 책, 읽은 기록을 모두 지울까요? 지우면 되돌릴 수 없어요.")) return;
    for (const s of [localStorage, sessionStorage]) Object.keys(s).filter(k => k.startsWith("fairytale-")).forEach(k => s.removeItem(k));
    location.reload();
  });
  $("nightBtn").addEventListener("click", () => { night = !night; sessionStorage.setItem(NKEY, night ? "on" : "off"); applyNight(); stopSpeaking(); armSleep(); });
  document.querySelectorAll("[data-reader]").forEach(b => b.addEventListener("click", () => { reader = b.dataset.reader; setReader(age, reader); applyReader(); stopSpeaking(); }));
  document.addEventListener("pointerdown", () => { if (sleepTimer) armSleep(); });
  document.addEventListener("keydown", (e) => {   // 읽는 중 ← → 로 쪽 넘기기 (이미 읽은 쪽 사이에서만)
    if ($("stepRead").hidden || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || "")) return;
    if (e.key === "ArrowLeft" && cur > 0) { cur--; drawLeaf(-1); }
    if (e.key === "ArrowRight" && cur < leaves.length - 1) { cur++; drawLeaf(1); }
  });
  document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", (e) => { e.preventDefault(); showView(b.dataset.go); if (b.dataset.go === "make") showStep(1); }));
  document.querySelectorAll(".age").forEach(b => b.addEventListener("click", () => { age = b.dataset.age; openPicker(); }));
  document.querySelector("[data-back=age]").addEventListener("click", () => showStep(1));
  $("reroll").addEventListener("click", renderKits);
  $("surprise").addEventListener("click", () => startStory(null));
  let t; $("hero").addEventListener("input", () => { clearTimeout(t); t = setTimeout(renderKits, 300); });
  const sv = loadJSON(SKEY, null);
  if (sv) { $("hero").value = sv.name || ""; if (sv.parent) $("parent").value = sv.parent; }
  $("setupEdit").addEventListener("click", () => { setupOpen = true; drawSetupLine(); $("hero").focus(); });
  $("parent").addEventListener("change", drawSetupLine);
  drawLastBook(); drawNotice();
  initShelf();
}

// ---------- 2단계: 이야기 고르기 ----------
// 고르기 화면: 처음엔 이름·읽어 주기를 다 묻고, 다음부터는 한 줄로 접는다 (C-1-09)
const SKEY = "fairytale-setup-v1";
let setupOpen = false;
function openPicker() {
  if (makeLeft() <= 0) { showStep(1); return; }
  $("parentField").hidden = age !== "0-2";
  reader = readerFor(age); applyReader();
  const saved = loadJSON(SKEY, null);
  setupOpen = !saved;
  drawSetupLine();
  renderKits(); showStep(2);
}
const VOICE_WORD = DEV ? "목소리로 읽기" : "기기 목소리로 읽기";
function drawSetupLine() {
  const line = $("setupLine"); if (!line) return;
  line.hidden = setupOpen; $("setup").hidden = !setupOpen;
  if (setupOpen) return;
  const name = $("hero").value.trim() || "이름은 이야기가 정해요";
  const who = age === "0-2" ? (reader === "parent" ? `${$("parent").value}가 읽어 줘요` : VOICE_WORD) : (reader === "parent" ? "제가 읽을게요" : VOICE_WORD);
  const voice = reader === "voice" && DEV && vstate ? ` · ${vName(vstate.active)}` : "";
  $("setupText").textContent = `${name} · ${who}${voice}`;
}
// 첫 화면: 지난번 읽은 책 다시 읽기 (C-1-14). 다시 온 사람에겐 소개·안심 글을 접는다 (C-1-04)
function drawLastBook() {
  const last = loadJSON(MYKEY, [])[0];
  const b = $("lastBook");
  $("intro").hidden = $("trust").hidden = !!last;
  if (!last) { b.hidden = true; return; }
  const d = new Date(last.at || 0), y = new Date(); y.setDate(y.getDate() - 1);
  const when = d.toDateString() === new Date().toDateString() ? "아까 읽은" : d.toDateString() === y.toDateString() ? "어제 읽은" : "지난번 읽은";
  b.replaceChildren(el("span", "lbwhen", `${when} 이야기 또 읽기`), el("span", "lbtitle", `「${last.title}」`));
  b.hidden = false;
  b.onclick = () => { showView("shelf"); openBook({ _full: last }); };
}
// 첫 화면 공지: 환영 + 시험 운영(5편) + 의견 메일. 다 만들면 나이 고르기 대신 안내 (2026-12-12)
function drawNotice() {
  const box = $("notice"); if (!box) return;
  const left = makeLeft();
  $("ages").hidden = left <= 0;
  if (left === Infinity) { box.hidden = true; return; }
  box.hidden = false; box.innerHTML = "";
  const mail = () => { const a = el("a", "fb", "의견 보내기"); a.href = FEEDBACK(); return a; };
  if (left > 0) {
    box.append(el("b", "", "동화 나라에 오신 걸 환영해요!"));
    box.append(el("p", "", `지금은 시험 운영 중이라 한 기기에서 동화를 ${MAKE_MAX}편까지 만들 수 있어요. 남은 이야기는 ${left}편이에요.`));
    box.append(el("p", "", "읽어 보시고 좋았던 점, 아쉬운 점을 메일로 편하게 알려 주세요. 하나하나 읽고 고칠게요."));
  } else {
    box.append(el("b", "", `${MAKE_MAX}편을 모두 만들었어요. 고마워요!`));
    box.append(el("p", "", "만든 동화와 추천 동화 90편은 책방에서 언제든 읽을 수 있어요. 써 보신 느낌을 메일로 알려 주시면 큰 힘이 돼요."));
    const sh = el("button", "fun", "책방에서 읽기"); sh.addEventListener("click", () => showView("shelf"));
    box.append(sh);
  }
  if (CONTACT) box.append(mail());
}
function saveSetup() { saveJSON(SKEY, { name: $("hero").value.trim(), parent: $("parent").value }); }
function renderKits() {
  const box = $("kitCards"); box.innerHTML = "";
  const name = $("hero").value.trim() || "나";
  engine.suggestKits(age, 3).forEach((k, i) => {
    const b = el("button", "kit"); b.style.setProperty("--c", KIT_COLORS[(i + k.id.length) % KIT_COLORS.length]);
    b.append(el("span", "pic", kitPic(k)));
    b.append(el("h3", "", fill(k.title || "{HERO}의 이야기", { HERO: name })));
    const teaser = k.problem || (k.sequence ? `${k.refrain}` : "");
    b.append(el("p", "", teaser));
    b.addEventListener("click", () => startStory(k.id));
    box.append(b);
  });
}

// ---------- 3단계: 읽기 (한 쪽씩 넘기는 책) ----------
const PAPER_COUNT = 6;   // 쪽마다 바뀌는 종이 색 (낮·밤 색은 style.css 의 [data-p])
const paperFor = (i) => String(i % PAPER_COUNT);
let leaves = [], cur = 0;
let storyEngine = null, ctx = null;   // 이 이야기 전용 엔진, 다시 만들기 재료(씨앗·고른 길)   // 지금까지 펼친 쪽들, 보고 있는 쪽 번호

// 따옴표 안에서는 자르지 않고 문장 단위로 나눈다
function sentences(s) {
  const out = []; let buf = "", q = false;
  const flush = () => { if (buf.trim()) out.push(buf.trim()); buf = ""; };
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]; buf += ch;
    if (ch === "“" || (ch === '"' && !q)) { q = true; continue; }
    if (ch === "”" || (ch === '"' && q)) { q = false; if (/[.!?…]/.test(s[i - 1] || "") && /\s/.test(s[i + 1] ?? " ")) flush(); continue; }
    if (!q && /[.!?…]/.test(ch) && /\s/.test(s[i + 1] ?? " ")) flush();
  }
  flush();
  return out;
}
// 글 덩어리 → 짧은 문단 (아기 책은 한 문장씩, 나머지는 두 문장씩)
function paragraphs(text, perPara) {
  const box = el("div", "text");
  String(text || "").split(/\n+/).map(t => t.trim()).filter(Boolean).forEach(block => {
    const ss = sentences(block);
    for (let i = 0; i < ss.length; i += perPara) box.append(el("p", "", ss.slice(i, i + perPara).join(" ")));
  });
  return box;
}

// 이야기 끝에 붙는 '잘 자' 쪽 (밤 화면일 때). 문장은 library/slots.json 의 goodnight.
// 씨앗으로 고르므로 이름만 바꿔 다시 만든 판(모두의 책)도 같은 문장이 된다.
function goodnightText(s, seed) {
  const gn = ((lib.slots || {}).goodnight || {})[s.age];
  if (!gn) return "";
  const body = s.pages.map(p => [p.lead, p.text].join(" ")).join(" ");
  const last = s.pages.length ? s.pages[s.pages.length - 1].text : "";
  const hasFriend = s.slots.FRIEND && body.includes(s.slots.FRIEND);
  let pool = [...(hasFriend ? gn.friend || [] : []), ...(gn.plain || [])];
  const KEYS = ["잘 자", "사랑해", "토닥", "쌔근", "새근", "불을 끌", "달님", "별"];   // 마지막 쪽에 이미 나온 말은 되풀이하지 않게
  const fresh = pool.filter(t => !KEYS.some(k => t.includes(k) && last.includes(k)));
  if (fresh.length) pool = fresh;
  // 이름이 문장 속 낱말과 같으면("별" → "별 하나가 별의 창문을") 그 문장은 빼기
  const noClash = pool.filter(t => !t.replace(/\{[^{}]*\}/g, " ").includes(s.slots.HERO));
  if (noClash.length) pool = noClash;
  if (!pool.length) return "";
  const rng = makeRng((seed ^ 0x5bd1e995) >>> 0);
  return fill(pool[Math.floor(rng() * pool.length)], s.slots);
}
function addGoodnight(rec, text) {
  if (!text) return rec;
  return { ...rec, bedtime: true, text: rec.text + "\n\n" + text,
    pages: [...rec.pages, { lead: "", text, follow: "", chosen: "", endingType: null, goodnight: true }] };
}

function startStory(kitId) {
  if (makeLeft() <= 0) { showStep(1); return; }
  const seed = (Math.random() * 4294967296) >>> 0;
  saveSetup();
  ctx = { seed, kitId, heroName: $("hero").value.trim(), parent: $("parent").value, histSnap: JSON.parse(JSON.stringify(engine.history)), picks: [], goodnight: "" };
  storyEngine = new StoryEngine(lib, engine.history, makeRng(seed));   // 기록(history)은 같은 것을 써서 신선도가 이어진다
  story = storyEngine.newStory({ age, heroName: ctx.heroName, parent: ctx.parent, kitId });
  $("make").classList.toggle("baby", age === "0-2");
  $("storyTitle").textContent = `${kitPic(story.kit)} ${story.title}`;
  leaves = []; cur = 0; voiceNow = false; autoOff();
  showStep(3);
  advance();
}
function totalPages() { return Math.max(story.frame.length - (story.skipped || []).length + (night || ctx.goodnight ? 1 : 0), leaves.length); }
function openGoodnight() {
  ctx.goodnight = goodnightText(story, ctx.seed);
  if (!ctx.goodnight) return finish();
  leaves.push({ page: { lead: "", text: ctx.goodnight, follow: "", choices: [], goodnight: true }, chosen: null });
  cur = leaves.length - 1;
  drawLeaf(1);
}
function advance() {
  const page = storyEngine.next(story);
  if (!page) return finish();
  leaves.push({ page, chosen: null });
  cur = leaves.length - 1;
  drawLeaf(leaves.length > 1 ? 1 : 0);
}
function drawLeaf(dir = 0) {
  stopSpeaking();
  const L = leaves[cur], page = L.page, live = cur === leaves.length - 1;
  const leaf = el("section", "leaf" + (dir > 0 ? " turn-in" : dir < 0 ? " turn-back" : ""));
  leaf.dataset.p = paperFor(cur);
  if (page.goodnight) leaf.classList.add("goodnight");
  leaf.setAttribute("aria-label", `${cur + 1}쪽`);
  if (page.goodnight) leaf.append(el("span", "moonicon", "🌙"));
  if (page.lead) leaf.append(el("p", "lead", page.lead));
  leaf.append(paragraphs(page.text, age === "0-2" ? 1 : 2));
  if (page.follow) leaf.append(el("p", "follow", page.follow));
  leaf.append(readCtl(page));
  if (page.choices.length) {
    const box = el("div", "choices");
    box.append(el("p", "ask", age === "0-2" ? "어디를 볼까?" : "나라면 어떻게 할까?"));
    page.choices.forEach((c, i) => {
      const b = el("button");
      b.append(el("span", "num", String(i + 1)), el("span", "", c.label));
      if (L.chosen !== null) { b.disabled = true; if (L.chosen === i) b.classList.add("picked"); }
      b.addEventListener("click", () => {
        box.querySelectorAll("button").forEach(x => (x.disabled = true));
        b.classList.add("picked"); L.chosen = i;
        ctx.picks.push(c.idx);
        storyEngine.choose(story, c.idx);
        clearTimeout(auto.waitTimer);
        setTimeout(() => { advance(); speakLeafSoon(); }, 280);
      });
      box.append(b);
    });
    leaf.append(box);
  }
  // 아래: ◀ 앞 쪽 · 쪽 점 · 다음 쪽 ▶ (진행 표시는 여기 한 곳)
  const nav = el("nav", "leafnav"); nav.setAttribute("aria-label", "쪽 넘기기");
  const prev = el("button", "turn-prev", "◀ 앞 쪽"); prev.disabled = cur === 0;
  prev.addEventListener("click", () => { autoOff(); cur--; drawLeaf(-1); });
  const dots = el("span", "dots"); dots.setAttribute("aria-label", `${totalPages()}쪽 중 ${cur + 1}쪽`);
  const tp = totalPages();
  dots.setAttribute("aria-label", `${tp}쪽 중 ${cur + 1}쪽`);
  for (let i = 0; i < tp; i++) dots.append(el("i", i === cur ? "cur" : i < leaves.length ? "on" : ""));
  let next;
  const go = (fn) => () => { autoOff(); fn(); };
  if (!live) { next = el("button", "turn-next", "다음 쪽 ▶"); next.addEventListener("click", go(() => { cur++; drawLeaf(1); })); }
  else if (page.goodnight) { next = el("button", "turn-next finish", "다 읽었어요"); next.addEventListener("click", go(finish)); }
  else if (!page.choices.length && story.done && night && !ctx.goodnight) { next = el("button", "turn-next", "다음 쪽 ▶"); next.addEventListener("click", go(openGoodnight)); }
  else if (!page.choices.length && story.done) { next = el("button", "turn-next finish", "다 읽었어요"); next.addEventListener("click", go(finish)); }
  else if (!page.choices.length) { next = el("button", "turn-next", "다음 쪽 ▶"); next.addEventListener("click", go(advance)); }
  else { next = el("span", "turn-hint", age === "0-2" ? "하나를 고르면 넘어가요" : "위에서 하나를 고르면 넘어가요"); }
  nav.append(prev, dots, next);
  leaf.append(nav);
  $("pages").replaceChildren(leaf);
  placeCtl();
  window.scrollTo({ top: 0, behavior: dir ? "smooth" : "auto" });
}

// ---------- 끝까지 읽어 주기 (C-1-03, 2026-12-07 검토단) ----------
// 버튼 하나: 누르면 3~8세는 쪽을 넘기며 끝까지 읽고, 갈림길에선 선택지를 한 번 읽고 멈춰 기다린다.
// 0~2세는 그 쪽만 읽는다 (부모가 넘기며 눈 맞추기). 3분 안에 안 고르면 멈추고, 밤이면 화면을 끈다.
// '화면 가리고 듣기': 화면을 검게 가리고 소리만 (밤엔 처음부터). 갈림길에선 가림막이 천천히 걷힌다.
const auto = { on: false, cover: false, waitTimer: null };
const AUTO_WAIT_MS = 180000;
function leafSpeech(page) {
  const parts = [page.lead, page.text];
  if (page.choices.length) parts.push(age === "0-2" ? "어디를 볼까?" : "나라면 어떻게 할까?", ...page.choices.map((c, i) => `${i + 1}번, ${c.label}.`));
  return parts.filter(Boolean).join(" ");
}
// 휴대폰(720px 이하)에선 읽기 막대가 화면 아래 고정이다. 쪽 넘김 효과(transform)가 도는 0.5초 동안
// 쪽 안에 있으면 막대가 쪽 아래로 끌려가 '◀ 앞 쪽'을 덮는다 → 휴대폰에선 쪽 바깥(#pages 안, 쪽 다음)에 둔다.
// 넓은 화면에선 본문 아래·선택지 위 제자리. 화면을 돌려 폭이 바뀌어도 읽기를 끊지 않고 자리만 옮긴다.
const mqPhone = matchMedia("(max-width: 720px)");
function placeCtl() {
  const leaf = document.querySelector("#pages .leaf"), bar = document.querySelector("#pages .readctl");
  if (!leaf || !bar) return;
  if (mqPhone.matches) { if (bar.parentElement === leaf) leaf.after(bar); }
  else if (bar.parentElement !== leaf) leaf.insertBefore(bar, leaf.querySelector(":scope > .choices, :scope > .leafnav"));
}
mqPhone.addEventListener("change", placeCtl);
const ctlObs = new ResizeObserver(es => { for (const e of es) document.documentElement.style.setProperty("--ctlh", Math.ceil(e.target.getBoundingClientRect().height) + "px"); });
function readCtl(page) {
  const bar = el("div", "readctl");
  const stat = el("p", "rstat"); stat.setAttribute("aria-live", "polite");
  const btn = el("button", "speak", "🔊 읽어 줘"); btn.dataset.label = "🔊 읽어 줘";
  btn.addEventListener("click", () => {
    if (btn.classList.contains("on") || auto.on) { autoOff(); stopSpeaking(); return setStat(); }
    auto.on = age !== "0-2";
    if (auto.on && night) auto.cover = true;
    speakLeaf();
  });
  const cov = el("button", "coverbtn", "화면 가리고 듣기");
  cov.addEventListener("click", () => { auto.cover = true; showCover(); if (!btn.classList.contains("on")) btn.click(); });
  bar.append(stat, btn, cov);
  ctlObs.disconnect(); ctlObs.observe(bar);   // 아래 막대 높이만큼 글 아래 여백 (막대가 앞 쪽 버튼을 가리지 않게)
  setTimeout(() => prefetchSpeech(leafSpeech(page), 1), 0);
  return bar;
}
function setStat(mode) {
  const st = document.querySelector("#pages .rstat"); if (!st) return;
  st.textContent = mode === "pick" ? "골라 주면 이어서 읽어요" : auto.on ? `${cur + 1}/${totalPages()}쪽 읽는 중` : "";
}
function autoOff() { auto.on = false; clearTimeout(auto.waitTimer); liftCover(); }
function speakLeaf() {
  const L = leaves[cur]; if (!L) return;
  const btn = document.querySelector("#pages .speak");
  setStat();
  if (auto.on && auto.cover) showCover();
  speak(leafSpeech(L.page), btn, () => { if (auto.on) setTimeout(autoNext, 900); });
}
function speakLeafSoon() { if (auto.on) setTimeout(() => { if (auto.on && !$("stepRead").hidden) speakLeaf(); }, 450); }
function autoNext() {
  if (!auto.on || $("stepRead").hidden) return;
  const L = leaves[cur], page = L.page, live = cur === leaves.length - 1;
  if (!live) { cur++; drawLeaf(1); return speakLeafSoon(); }
  if (page.choices.length && L.chosen === null) {          // 갈림길: 멈춰 기다림
    liftCover(); setStat("pick");
    clearTimeout(auto.waitTimer);
    auto.waitTimer = setTimeout(() => { autoOff(); setStat(); if (night) sleepScreen(); }, AUTO_WAIT_MS);
    return;
  }
  if (story.done && night && !ctx.goodnight && !page.goodnight) { openGoodnight(); return speakLeafSoon(); }
  if (page.goodnight || story.done) { autoOff(); finish(); if (night) setTimeout(sleepScreen, 1500); return; }
  advance(); speakLeafSoon();
}
function showCover() {
  if ($("lcover")) return;
  const o = el("div", "lcover"); o.id = "lcover"; o.setAttribute("role", "button"); o.setAttribute("aria-label", "화면 다시 보기");
  o.append(el("span", "moonicon", "🌙"), el("p", "", "듣는 중이에요"), el("p", "hint", "화면을 누르면 다시 보여요"));
  o.addEventListener("click", () => { auto.cover = false; liftCover(); });
  document.body.append(o);
}
function liftCover() { const o = $("lcover"); if (!o) return; o.id = ""; o.classList.add("lift"); setTimeout(() => o.remove(), 1000); }

// ---------- 4단계: 완성 ----------
function confetti() {
  const c = el("div", "confetti");
  const colors = ["#ffd65a", "#ff9ec7", "#7fdcb6", "#8cc8ff", "#b9a2ff", "#ffb067"];
  for (let i = 0; i < 40; i++) {
    const p = el("i"); p.style.left = Math.random() * 100 + "vw"; p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.8 + "s"; p.style.animationDuration = 2 + Math.random() * 1.5 + "s";
    c.append(p);
  }
  document.body.append(c); setTimeout(() => c.remove(), 3200);   // 글 뒤로 떨어진다 (style.css .confetti z-index)
}
async function finish() {
  autoOff();
  const rec = addGoodnight(storyEngine.finish(story, "user"), ctx.goodnight);
  rec.pic = kitPic(story.kit);
  saveJSON(HKEY, engine.history);
  const mine = loadJSON(MYKEY, []);
  mine.unshift({ ...rec, id: "mine:" + Date.now() });
  saveJSON(MYKEY, mine.slice(0, 60));
  if (!DEV) localStorage.setItem(MADEKEY, String(madeCount() + 1));
  const left = makeLeft();
  const done = $("stepDone"); done.innerHTML = "";
  const quiet = night || isEvening() || !!ctx.goodnight;   // 저녁(7시~)이거나 '잘 자' 쪽을 읽었으면 색종이·"짜잔" 없이 (C-1-08)
  // 5편을 다 만들었으면 '또 만들래' 대신 '책방에서 읽기' (2026-12-12 사용자 결정)
  const again = left > 0
    ? el("button", night ? "linkbtn" : "fun purple", night ? "또 만들래" : "또 만들래!")
    : el("button", night ? "linkbtn" : "fun purple", "책방에서 읽기");
  again.addEventListener("click", () => left > 0 ? openPicker() : showView("shelf"));
  if (night) {
    // 밤: '화면 끄고 잘 자기' 하나만 크게. 다른 길은 작은 글씨로, 올리기·내려받기는 접은 책 안에 (C-1-02)
    const card = el("section", "nightcard");
    card.append(el("span", "moonicon", "🌙"), el("h2", "", "오늘 이야기 끝"), el("p", "", `${callName(rec.hero)}, 잘 자요. 내일 밤에 또 만나요.`));
    const off = el("button", "fun sleepbtn", "화면 끄고 잘 자기"); off.addEventListener("click", sleepScreen);
    card.append(off, el("p", "hint", "가만히 두면 1분 반 뒤에 화면이 저절로 어두워져요."));
    const fold = el("details", "bookfold");
    fold.append(el("summary", "", `오늘 읽은 책 다시 보기 (${rec.pages.length}쪽)`), renderBook(rec, true));
    if (DEV) fold.append(shareBox(rec));
    fold.append(grownCorner(rec));
    const links = el("div", "donelinks nightlinks"); links.append(again);
    done.append(card, links, quotaNote(left), fold);
  } else {
    const book = renderBook(rec, true, { quiet, foldPages: true });
    const btns = el("div", "donebtns");
    const links = el("div", "donelinks");
    const other = el("button", "linkbtn", "다른 나이로"); other.addEventListener("click", () => showStep(1));
    const shelf = el("button", "linkbtn", "책방에 가 볼래"); shelf.addEventListener("click", () => showView("shelf"));
    if (left > 0) links.append(other, shelf);   // 다 만들었으면 큰 버튼이 이미 책방으로 간다
    btns.append(again, links);
    // 순서: 표지 → 부모용 해설 → 버튼 → 접은 전체 글 (C-1-08)
    const fold = book.querySelector(".pagesfold");
    book.insertBefore(btns, fold);
    done.append(book);
    book.insertBefore(quotaNote(left), fold);
    if (DEV) done.append(shareBox(rec));   // 공개용(static)엔 올릴 서버가 없다
    done.append(grownCorner(rec));
  }
  showStep(4);
  if (night) armSleep(); else if (!quiet) confetti();
}

// 완성 화면: 몇 편 더 만들 수 있는지 + 의견 메일 (시험 운영, 2026-12-12)
function quotaNote(left) {
  const box = el("p", "quotanote");
  if (left === Infinity) { box.hidden = true; return box; }
  box.append(left > 0 ? `앞으로 ${left}편 더 만들 수 있어요. ` : `${MAKE_MAX}편을 모두 만들었어요. 만든 동화와 추천 동화는 책방에서 언제든 읽을 수 있어요. `);
  if (CONTACT) { const a = el("a", "", "의견 보내기"); a.href = FEEDBACK(); box.append(a); }
  return box;
}

// ---------- 모두의 책에 올리기: 어른이 고르고, 올릴 때는 이름을 바꾼다 ----------
// 같은 씨앗·같은 고른 길로 이야기를 다른 이름으로 다시 만든다 (조사 은/는·이/가도 엔진이 다시 맞춤).
// 다시 만든 이야기가 원래와 한 장면이라도 다르면 그 이름은 버리고 다른 이름으로 (최대 8번).
function anonymize(rec) {
  if (!ctx.heroName) return { rec, name: rec.hero, auto: true };   // 이름을 안 썼으면 이미 엔진이 고른 이름
  const kitWords = JSON.stringify([story.kit.places, story.kit.friends, story.kit.goal, story.kit.item, story.kit.helper, story.kit.rival, story.kit.problem, story.kit.rule, story.kit.sequence]);
  const pool = lib.slots.names.filter(n => n !== ctx.heroName && !n.includes(ctx.heroName) && !ctx.heroName.includes(n) && !kitWords.includes(n));
  for (let t = 0; t < 8 && pool.length; t++) {
    const name = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    const e2 = new StoryEngine(lib, JSON.parse(JSON.stringify(ctx.histSnap)), makeRng(ctx.seed));
    const s2 = e2.newStory({ age: rec.age, heroName: name, parent: ctx.parent, kitId: ctx.kitId });
    let pi = 0, ok = true;
    for (let guard = 0; guard < 40; guard++) {
      const pg = e2.next(s2);
      if (!pg) break;
      if (pg.choices.length) { if (pi >= ctx.picks.length) { ok = false; break; } e2.choose(s2, ctx.picks[pi++]); }
      else if (s2.done) break;
    }
    if (!ok || pi !== ctx.picks.length) continue;
    const r2 = e2.finish(s2, "user");
    const body = rec.pages.filter(p => !p.goodnight);
    const same = JSON.stringify(r2.path) === JSON.stringify(rec.path) && r2.pages.length === body.length
      && r2.pages.every((p, i) => p.chosen === body[i].chosen);
    // 같은 길이면 다른 점은 이름 칸뿐이다 (본문에 남은 같은 글자는 '하늘'처럼 원래 이야기 낱말)
    if (same) return { rec: { ...addGoodnight(r2, ctx.goodnight ? goodnightText(s2, ctx.seed) : ""), pic: rec.pic, shared: "anon" }, name, auto: false };
  }
  return null;
}
function shareBox(rec) {
  const box = el("section", "share");
  box.append(el("p", "who", "어른이 정해 주세요"));
  box.append(el("h3", "", "모두의 책에 올릴까요?"));
  const a = anonymize(rec);
  if (!a) { box.append(el("p", "", "이 동화는 이름을 바꿔 올릴 수 없어서 내 책에만 담았어요.")); return box; }
  box.append(el("p", "", a.auto
    ? `다른 친구들도 이 동화를 읽을 수 있어요. 주인공 이름(${a.name})은 자동으로 정해진 이름이라 그대로 올라가요.`
    : applyJosa(`다른 친구들도 이 동화를 읽을 수 있어요. 올릴 때 주인공 이름은 '${a.name}'{으로/로} 바뀌어요. 내 책에는 '${rec.hero}' 그대로 남아요.`)));
  const row = el("div", "sharebtns");
  const yes = el("button", "fun mint", a.auto ? "올리기" : applyJosa(`'${a.name}'{으로/로} 바꿔서 올리기`));
  const no = el("button", "fun", "올리지 않을래요");
  yes.addEventListener("click", async () => {
    yes.disabled = no.disabled = true;
    try {
      const r = await fetch("api/completed", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a.rec) });
      if (!r.ok) throw new Error(r.status);
      row.replaceWith(el("p", "done", applyJosa(`올렸어요! 모두의 책에서 '${a.rec.title}'{으로/로} 볼 수 있어요.`)));
    } catch { yes.disabled = no.disabled = false; row.after(el("p", "err", "올리지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.")); }
  });
  no.addEventListener("click", () => row.replaceWith(el("p", "done", "올리지 않았어요. 내 책에만 있어요.")));
  row.append(yes, no);
  box.append(row);
  return box;
}

// 완성된 동화를 책처럼 (완성 화면·책방 공용)
// 그림 한 장: 읽는 쪽 근처만 받기(lazy), 못 받으면 그림 칸을 지우고 글만
function artFig(src, alt, cls = "art") {
  const f = el("figure", cls), img = document.createElement("img");
  img.src = src; img.alt = alt; img.loading = "lazy"; img.decoding = "async";
  img.addEventListener("error", () => f.remove());
  f.append(img); return f;
}

function renderBook(rec, fresh, opt = {}) {
  const book = el("article", "book" + (rec.age === "0-2" ? " baby" : ""));
  const cover = el("header", "cover " + (AGE_CLS[rec.age] || "a35"));
  if (rec.cover_art) cover.append(artFig(rec.cover_art, `${rec.title} 표지 그림`, "coverart"));   // 추천 동화 그림 (2026-12-12 시안)
  else cover.append(el("span", "bigpic", findPic(rec.title) || rec.pic || "📖"));
  cover.append(el("p", "tada", fresh ? (opt.quiet || night ? "오늘 이야기 끝" : "짜잔! 동화가 완성됐어요") : AGE_LABEL[rec.age] || ""));
  cover.append(el("h2", "", rec.title));
  cover.append(el("p", "by", `주인공 ${rec.hero}`));   // 결말 이름은 표지에 쓰지 않는다 — 어른용 해설 칸으로 (C-1-07)
  const list = rec.pages || (rec.text || "").split("\n\n").map(t => ({ text: t }));
  cover.append(speakButton(() => [rec.title, ...list.map(p => [p.lead, p.text].filter(Boolean).join(" ")), "끝"].join(". "), "🔊 처음부터 읽어 줘"));
  book.append(cover);
  // 부모용 해설은 표지 바로 아래 (숫자·결말 종류는 접힌 '자세히' 안에)
  if (rec.explain) {
    const ex = el("div", "explain");
    ex.append(el("b", "", rec.explain.summary));
    const more = el("details", "exmore");
    more.append(el("summary", "", "자세히 (어른용)"));
    const ul = el("ul");
    if (END_LABEL[rec.ending_type]) ul.append(el("li", "", `결말: ${END_LABEL[rec.ending_type]}`));
    (rec.explain.lines || []).forEach(l => ul.append(el("li", "", l)));
    more.append(ul); ex.append(more);
    book.append(ex);
  }
  const pages = el("div", "bookpages");
  list.forEach((p, i) => {
    const bp = el("section", "bp");
    bp.dataset.p = paperFor(i);
    if (p.goodnight) bp.classList.add("goodnight");
    bp.append(el("span", "no", p.goodnight ? "🌙" : `${i + 1}쪽`));
    if (p.art) bp.append(artFig(p.art, p.art_alt || `${i + 1}쪽 그림`));   // 그림이 없는 쪽은 지금처럼 글만
    if (p.lead) bp.append(el("p", "lead", p.lead));
    bp.append(paragraphs(p.text, rec.age === "0-2" ? 1 : 2));
    if (p.follow) bp.append(el("p", "follow", p.follow));
    if (p.chosen) bp.append(el("span", "picked", `내가 고른 길 · ${p.chosen}`));
    pages.append(bp);
  });
  if (opt.foldPages) {
    const f = el("details", "pagesfold bookfold");
    f.append(el("summary", "", `오늘 읽은 글 다시 보기 (${list.length}쪽)`), pages, el("p", "the-end", "— 끝 —"));
    book.append(f);
  } else book.append(pages, el("p", "the-end", "— 끝 —"));
  return book;
}

// ---------- 어른용: 내려받기·인쇄 ----------
// 그림 생성은 하지 않기로 함 (2026-12-03, CLAUDE.md) → 그림 프롬프트 칸은 숨긴다. 다시 쓰려면 true.
const SHOW_PROMPTS = false;
function grownCorner(rec) {
  const d = el("details", "grown");
  if (SHOW_PROMPTS) { d.append(el("summary", "", "👨‍👩‍👧 어른용 · 그림 프롬프트와 내려받기"), renderPrompts(rec)); return d; }
  d.append(el("summary", "", "어른용: 내려받기와 인쇄"));
  const acts = el("div", "actions");
  const dl = el("button", "", "동화 글 내려받기"); dl.addEventListener("click", () => download(`${safeName(rec.title)}.txt`, storyText(rec)));
  const pr = el("button", "", "인쇄 / PDF로 저장"); pr.addEventListener("click", () => window.print());
  acts.append(dl, pr); d.append(acts);
  return d;
}
function promptsText(rec, styles) {
  const out = [`# ${rec.title} — 그림 프롬프트`, "", `그리는 순서: ${PROMPT_GUIDE}`, ""];
  styles.forEach(st => {
    const p = bookPrompts(rec, st);
    out.push(`## ${p.style} 스타일`, "", "### 캐릭터 시트 (먼저)", p.character, "", "### 표지", p.cover, "");
    p.pages.forEach(pg => out.push(`### ${pg.n}쪽`, pg.prompt, ""));
  });
  return out.join("\n");
}
function storyText(rec) {
  const list = rec.pages || [{ text: rec.text }];
  return [`# ${rec.title}`, `주인공 ${rec.hero} · ${AGE_LABEL[rec.age] || ""} · ${END_LABEL[rec.ending_type] || ""}`, "",
    ...list.flatMap((p, i) => [`[${i + 1}쪽]`, p.lead || "", p.text, p.follow || "", p.chosen ? `(고른 길: ${p.chosen})` : "", ""]),
    "— 끝 —", "", rec.explain ? rec.explain.summary : ""].join("\n");
}
function upgradeOld(rec) {
  if (rec.scenes || !rec.images || !rec.images.length) return rec;
  const look = (rec.images[0].split("Main character: ")[1] || "").split(", same design")[0];
  return { ...rec, look_en: look || "the child hero", scenes: rec.images.map(i => i.split("Scene: ")[1] || i) };
}
function renderPrompts(rec) {
  rec = upgradeOld(rec);
  const wrap = el("section", "prompts");
  wrap.append(el("h3", "", "그림 프롬프트"));
  wrap.append(el("p", "sub", "그림체를 고르고 복사해서 이미지 AI(Gemini 등)에 붙여넣으세요."));
  const acts = el("div", "actions");
  const dlStory = el("button", "", "동화 글 내려받기");
  dlStory.addEventListener("click", () => download(`${safeName(rec.title)}.txt`, storyText(rec)));
  const pr = el("button", "", "인쇄 / PDF로 저장");
  pr.addEventListener("click", () => window.print());
  if (!rec.scenes) { wrap.append(el("p", "guide", "이 동화는 예전 방식으로 저장되어 그림 프롬프트가 없어요.")); acts.append(dlStory, pr); wrap.append(acts); return wrap; }
  const seg = el("div", "seg");
  const keys = ["comic", "animation", "live", "all"];
  const label = { comic: ["만화", "웹툰·만화"], animation: ["애니메이션", "3D 영화풍"], live: ["실사", "가족 영화풍"], all: ["세 가지 모두", "한 번에 받기"] };
  let cur = "animation";
  const guide = el("p", "guide", `그리는 순서: ${PROMPT_GUIDE}`);
  const list = el("div", "plist");
  const btns = {};
  keys.forEach(k => { const b = el("button"); b.append(label[k][0], el("small", "", label[k][1])); b.addEventListener("click", () => { cur = k; draw(); }); btns[k] = b; seg.append(b); });
  const item = (title, text) => {
    const it = el("div", "pitem"); const h = el("div", "ph"); h.append(el("span", "", title));
    const c = el("button", "copy", "복사"); c.addEventListener("click", () => copy(text, c));
    h.append(c); it.append(h, el("pre", "", text)); return it;
  };
  const dlStyle = el("button", "main");
  function draw() {
    keys.forEach(k => btns[k].classList.toggle("on", k === cur));
    list.innerHTML = "";
    const styles = cur === "all" ? ["comic", "animation", "live"] : [cur];
    styles.forEach(st => {
      const p = bookPrompts(rec, st); const pre = cur === "all" ? `[${p.style}] ` : "";
      list.append(item(`${pre}① 캐릭터 시트`, p.character), item(`${pre}② 표지`, p.cover));
      p.pages.forEach(pg => list.append(item(`${pre}${pg.n}쪽 장면`, pg.prompt)));
    });
    dlStyle.textContent = cur === "all" ? "세 가지 스타일 한 파일로 받기" : `${label[cur][0]} 프롬프트 받기`;
  }
  dlStyle.addEventListener("click", () => {
    const styles = cur === "all" ? ["comic", "animation", "live"] : [cur];
    download(`${safeName(rec.title)}_그림프롬프트_${cur === "all" ? "전체" : label[cur][0]}.txt`, promptsText(rec, styles));
  });
  const copyAll = el("button", "", "보이는 프롬프트 모두 복사");
  copyAll.addEventListener("click", () => copy(promptsText(rec, cur === "all" ? ["comic", "animation", "live"] : [cur]), copyAll));
  acts.append(dlStyle, copyAll, dlStory, pr);
  wrap.append(seg, guide, list, acts);
  draw();
  return wrap;
}

// ---------- 동화책방 ----------
const shelf = { src: "mine", age: "", end: "", q: "", page: 1 };
let featured = null;   // 공개판 추천 동화 (처음 열 때 한 번 받음)
function initShelf() {
  if (!DEV && !loadJSON(MYKEY, []).length) {   // 내 책이 아직 없으면 추천 동화부터 보여 준다
    const pt = document.querySelector('.shelfTabs [data-src="pick"]');
    if (pt) { shelf.src = "pick"; markChips(".shelfTabs", pt); }
  }
  document.querySelectorAll(".shelfTabs .chip").forEach(b => b.addEventListener("click", () => { shelf.src = b.dataset.src; markChips(".shelfTabs", b); openShelf(); }));
  document.querySelectorAll("#ageFilter .chip").forEach(b => b.addEventListener("click", () => { shelf.age = b.dataset.age; markChips("#ageFilter", b); openShelf(); }));
  document.querySelectorAll("#endFilter .chip").forEach(b => b.addEventListener("click", () => { shelf.end = b.dataset.end; markChips("#endFilter", b); openShelf(); }));
  let t; $("shelfSearch").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { shelf.q = e.target.value.trim(); openShelf(); }, 250); });
  $("more").addEventListener("click", () => { shelf.page++; loadShelf(true); });
}
function markChips(sel, on) { document.querySelectorAll(`${sel} .chip`).forEach(c => c.classList.toggle("on", c === on)); }
function setShelfList(show) {
  ["books", "shelfInfo"].forEach(id => ($(id).hidden = !show));
  if (!show) $("pickNote").hidden = true;
  document.querySelector("#shelf .filters").hidden = !show; document.querySelector(".shelfTabs").hidden = !show;
  $("bookView").hidden = show;
  guard();
}
function openShelf() { shelf.page = 1; setShelfList(true); loadShelf(false); }
async function loadShelf(append) {
  const box = $("books");
  if (!append) box.innerHTML = "";
  let items = [], total = 0;
  if (shelf.src === "mine") {
    let mine = loadJSON(MYKEY, []);
    mine = mine.filter(r => (!shelf.age || r.age === shelf.age) && (!shelf.end || r.ending_type === shelf.end) && (!shelf.q || r.title.includes(shelf.q) || (r.hero || "").includes(shelf.q)));
    total = mine.length; items = mine.slice((shelf.page - 1) * 24, shelf.page * 24).map(r => ({ ...r, preview: (r.text || "").slice(0, 60), _full: r }));
  } else if (shelf.src === "pick") {
    if (!featured) { try { featured = await (await fetch(CONFIG.featured)).json(); } catch { featured = null; } }
    if (!featured) { $("shelfInfo").textContent = "추천 동화를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."; $("more").hidden = true; return; }
    const list = featured.filter(r => (!shelf.age || r.age === shelf.age) && (!shelf.end || r.ending_type === shelf.end) && (!shelf.q || r.title.includes(shelf.q)));
    total = list.length; items = list.slice((shelf.page - 1) * 24, shelf.page * 24).map(r => ({ ...r, _full: r }));
  } else {
    try {
      const qs = new URLSearchParams({ page: shelf.page, size: 24, ...(shelf.age && { age: shelf.age }), ...(shelf.end && { ending: shelf.end }), ...(shelf.q && { q: shelf.q }) });
      const res = await (await fetch(`api/stories?${qs}`)).json();
      items = res.items; total = res.total;
    } catch {
      $("shelfInfo").textContent = "모두의 책은 개발 서버에서만 볼 수 있어요. (내 책은 언제나 볼 수 있어요)";
      $("more").hidden = true; return;
    }
  }
  $("shelfInfo").textContent = total ? `책 ${total}권` : "";
  $("pickNote").hidden = shelf.src !== "pick";
  if (!total) box.append(el("p", "empty", shelf.src === "mine" ? "아직 내 책이 없어요. '동화 만들기'에서 한 권 만들어 볼까? 📖" : "찾는 책이 없어요."));
  items.forEach(r => {
    const c = el("button", "bookcard " + (AGE_CLS[r.age] || "a35"));
    c.style.setProperty("--c", bookColor(r.title));
    if (r.cover_art) {   // 그림 있는 추천 동화: 표지 그림 + 눈에 띄는 띠 (2026-12-12 사용자 요청)
      c.classList.add("hasart");
      const th = document.createElement("img"); th.className = "thumb"; th.src = r.cover_art; th.alt = ""; th.loading = "lazy"; th.decoding = "async";
      th.addEventListener("error", () => th.replaceWith(el("span", "pic", findPic(r.title) || r.pic || "📖")));
      c.append(el("span", "artflag", "그림이 있어요!"), th);
    } else c.append(el("span", "pic", findPic(r.title) || r.pic || "📖"));
    c.append(el("b", "", r.title), el("span", "pv", (r.preview || "").replace(/\n/g, " ") + "…"));
    const ft = el("span", "ft"); ft.append(el("span", "badge", END_LABEL[r.ending_type] || ""), el("span", "badge", `${r.age}살`));
    c.append(ft);
    c.addEventListener("click", () => openBook(r));
    box.append(c);
  });
  $("more").hidden = shelf.page * 24 >= total;
}
async function openBook(r) {
  let rec = r._full;
  if (!rec) { try { rec = await (await fetch(`api/story?id=${encodeURIComponent(r.id)}`)).json(); } catch { return; } }
  age = rec.age;
  setShelfList(false); $("more").hidden = true;
  const v = $("bookView"); v.innerHTML = "";
  const back = el("button", "back", "◀ 책방으로"); back.addEventListener("click", () => { stopSpeaking(); openShelf(); });
  v.append(back, renderBook(rec, false), grownCorner(rec));
  if (String(rec.id || "").startsWith("mine:")) {
    const del = el("button", "linkbtn", "내 책장에서 빼기");
    del.addEventListener("click", () => {
      if (!confirm(applyJosa(`'${rec.title}'{을/를} 내 책장에서 뺄까요? 뺀 책은 다시 볼 수 없어요.`))) return;
      saveJSON(MYKEY, loadJSON(MYKEY, []).filter(x => x.id !== rec.id)); stopSpeaking(); openShelf();
    });
    v.append(del);
  }
  window.scrollTo({ top: 0 });
}

init();
