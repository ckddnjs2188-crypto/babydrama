// 라이브러리 기반 동화 엔진 — AI 없이 키트 + 스토리렛을 조합해 이야기와 선택지를 만든다.
// 데이터 형식: library/schema.md

export const FRAMES = {
  "0-2": ["opening", "repeat", "repeat", "repeat", "repeat", "twist", "comfort"],
  "3-5": ["opening", "call", "trial", "trial", "crisis", "resolution", "ending"],
  "6-8": ["opening", "call", "trial", "midpoint", "trial", "crisis", "climax", "ending"],
};
const CHOICE_COUNT = { "3-5": 3, "6-8": 3 };
const PLACE_SHIFT_BEATS = new Set(["call", "midpoint", "climax"]);

// ---------- 한국어 조사 ----------
const JOSA = {
  "이/가": ["이", "가"], "은/는": ["은", "는"], "을/를": ["을", "를"], "와/과": ["과", "와"],
  "아/야": ["아", "야"], "이랑/랑": ["이랑", "랑"], "이에요/예요": ["이에요", "예요"], "으로/로": ["으로", "로"],
};
function lastHangulJong(str) {
  for (let i = str.length - 1; i >= 0; i--) {
    const code = str.charCodeAt(i) - 0xac00;
    if (code >= 0 && code <= 11171) return code % 28;
    if (/[0-9A-Za-z]/.test(str[i])) return null;
  }
  return null;
}
export function applyJosa(text) {
  return text.replace(/\{(이\/가|은\/는|을\/를|와\/과|아\/야|이랑\/랑|이에요\/예요|으로\/로)\}/g, (m, key, offset, whole) => {
    const jong = lastHangulJong(whole.slice(0, offset));
    const [withJ, withoutJ] = JOSA[key];
    if (jong === null) return withoutJ;
    if (key === "으로/로") return jong === 0 || jong === 8 ? "로" : "으로";
    return jong > 0 ? withJ : withoutJ;
  });
}
// 부르는 말: 하늘 → 하늘아, 지우 → 지우야, 하늘이 → 하늘아 (이름 끝 '이'가 받침 뒤에 붙은 애칭이면 떼고 '아')
export function callName(name) {
  const n = (name || "").trim();
  if (!n || !/[가-힣]$/.test(n)) return n;   // 한글이 아닌 이름(Tom)엔 아/야를 붙이지 않는다
  if (n.length >= 3 && n.endsWith("이") && /[가-힣]/.test(n[n.length - 2]) && (n.charCodeAt(n.length - 2) - 0xac00) % 28 > 0) return n.slice(0, -1) + "아";
  return applyJosa(n + "{아/야}");
}
export function fill(template, slots) {
  if (!template) return "";
  if (slots.HERO) template = template.replace(/\{HERO\}\{아\/야\}/g, callName(slots.HERO));
  const withSlots = template.replace(/\{([A-Z_]+)\}/g, (m, k) => (slots[k] !== undefined && slots[k] !== null ? slots[k] : m));
  // KEY_CHOICE 는 엔진이 따옴표로 감싸므로, 글에도 따옴표가 있으면 겹친 따옴표를 하나로 줄인다
  return fixArticles(fixPositions(applyJosa(withSlots).replace(/''+/g, "'")));
}
// 영어 그림 프롬프트: 빈칸 앞뒤 관사가 겹치는 것 정리 ("onto a a golden path" → "onto a golden path", "the a forest" → "the forest")
function fixArticles(text) {
  return text.replace(/\b(a|an|the) (a|an|the)\b/gi, (m, x, y) => (x.toLowerCase() === "the" ? x : y))
    .replace(/\b([Aa]) (?=[aeiAEI]|[oO](?!ne))/g, "$1n ");  // a apple → an apple (u·one 은 그대로: a unicorn, a one-eyed)
}

// ---------- 무작위 ----------
export function makeRng(seed) {
  if (seed === undefined) return Math.random;
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 긴 명사구의 짧은 이름: "달토끼가 잃어버린 떡방아 공이" → "떡방아 공이"
export function shortName(phrase) {
  if (!phrase) return phrase;
  const w = phrase.trim().split(/\s+/);
  if (w.length <= 2) return phrase;
  return w[w.length - 1].length <= 2 ? w.slice(-2).join(" ") : w[w.length - 1];
}
// 이야기 안에서 목표·물건·도우미·라이벌·동료는 처음 한 번만 긴 이름, 그다음부터 짧은 이름
// (키트에 짧은 이름이 있을 때만 줄인다 — 추정은 "한 자루"처럼 깨질 수 있어 쓰지 않음)
function mention(s, tpl) {
  if (!tpl) return tpl;
  const k = s.kit;
  const shorts = { GOAL: k.goal_short, ITEM: k.item_short, HELPER: k.helper_short, RIVAL: k.rival_short,
    FRIEND: (k.friends_short || [])[s.friendIndex] };
  return tpl.replace(/\{(GOAL|ITEM|HELPER|RIVAL|FRIEND)\}/g, (m, key) => {
    s.mentions[key] = (s.mentions[key] || 0) + 1;
    const full = s.slots[key];
    return s.mentions[key] === 1 || !shorts[key] ? full : shorts[key];
  });
}
// 장면 글에 긴 이름이 빈칸이 아니라 글자로 직접 쓰인 경우도, 이야기에서 두 번째부터는 짧은 이름으로 바꾼다
function shortenLiterals(s, text) {
  if (!text) return text;
  const k = s.kit;
  const pairs = [[k.helper, k.helper_short], [k.rival, k.rival_short], [k.goal, k.goal_short], [k.item, k.item_short],
    ...(k.friends || []).map((f, i) => [f, (k.friends_short || [])[i]])]
    .filter(([full, short]) => full && short && full !== short && full.trim().split(/\s+/).length >= 3);
  s.litSeen = s.litSeen || {};
  for (const [full, short] of pairs) {
    let idx = text.indexOf(full);
    while (idx >= 0) {
      if (!s.litSeen[full]) { s.litSeen[full] = true; idx = text.indexOf(full, idx + full.length); continue; } // 첫 등장은 그대로
      text = text.slice(0, idx) + short + text.slice(idx + full.length);
      idx = text.indexOf(full, idx + short.length);
    }
  }
  return text;
}
// 장소 이름 끝의 위치말과 템플릿의 위치말이 겹치면 뒤쪽 하나만 남긴다 ("장작더미 옆 옆 오솔길" → "장작더미 옆 오솔길", "장작더미 옆 끝에" → "장작더미 끝에")
const POS = "옆|앞|뒤|밑|아래|위|안|속|끝|근처|쪽";
const POS_DUP = new RegExp(` (${POS}) (${POS})(?=[에의을를은는도으로까서\\s,.!?…]|$)`, "g");
function fixPositions(text) { return text ? text.replace(POS_DUP, (m, a, b) => " " + b) : text; }
// 글에 도우미·라이벌이 이미 나왔으면 '처음 만나는' 공용 장면이 다시 끼어들지 않도록 표시한다
function noteMeetings(s, text) {
  if (!text || !s.flags) return;
  const k = s.kit;
  const named = (full, short) => (full && text.includes(full)) || (short && short.length >= 2 && text.includes(short));
  if (named(k.helper, k.helper_short)) s.flags.add("helper_met");
  if (named(k.rival, k.rival_short)) s.flags.add("rival_met");
}
function render(s, tpl) {
  const out = shortenLiterals(s, fill(mention(s, tpl), s.slots));
  noteMeetings(s, out);
  return out;
}
function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function weightedPick(items, weightFn, rng) {
  const ws = items.map(weightFn);
  const total = ws.reduce((x, y) => x + y, 0);
  if (total <= 0) return pick(items, rng);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

// ---------- 그림 프롬프트 스타일 (만화 / 애니메이션 / 실사) ----------
export const STYLES = {
  comic: { label: "만화", desc: "웹툰·만화 그림체", lock: {
    "0-2": "cute simple baby picture-book cartoon, bold rounded outlines, flat bright primary colors, one big subject on a plain solid background, no text",
    default: "full-color Korean webtoon comic illustration, clean confident line art, soft cel shading, expressive faces, bright warm palette, single panel, no text, no speech bubbles",
  } },
  animation: { label: "애니메이션", desc: "3D 애니메이션 영화풍", lock: {
    "0-2": "soft simple 3D animated style for babies, rounded toy-like shapes, vivid primary colors, plain solid background, gentle lighting, no text",
    default: "warm 3D animated feature film style, soft rounded shapes, expressive large eyes, cinematic warm lighting, rich storybook detail, no text",
  } },
  live: { label: "실사", desc: "가족 영화 같은 실사풍", lock: {
    "0-2": "soft photorealistic photo, gentle studio light, plain pastel background, cozy and safe, a fictional baby character, no text",
    default: "photorealistic cinematic family-film still, natural soft light, shallow depth of field, real textures, warm color grading, wholesome mood, the child is a fictional character, no text",
  } },
};
export function styleLock(age, style) { const s = STYLES[style] || STYLES.animation; return s.lock[age] || s.lock.default; }
// 저장된 이야기 기록 하나로 스타일별 프롬프트 묶음을 만든다 (책방에서 다시 받기에도 사용)
export function bookPrompts(rec, style) {
  const lock = styleLock(rec.age, style);
  const look = rec.look_en || "the child hero";
  const ratio = rec.age === "0-2" ? "square 1:1" : "16:9";
  const pages = (rec.scenes || []).map((sc, i) => ({ n: i + 1,
    prompt: `${lock}, ${ratio}. Main character: ${look}, exactly the same design on every page. Scene: ${sc}` }));
  return {
    style: STYLES[style].label,
    character: `${lock}. Character sheet of ${look}: front, three-quarter and back views side by side, neutral pose, plain white background, even lighting.${rec.friend_en ? ` Also the companion: ${rec.friend_en}.` : ""}`,
    cover: `${lock}, vertical 3:4 picture-book cover. ${look} in the center${rec.friend_en ? ` with ${rec.friend_en}` : ""}${rec.place_en ? `, setting: ${rec.place_en}` : ""}${rec.goal_en ? `, ${rec.goal_en} glowing softly in the background` : ""}. Empty space at the top for the title. No text.`,
    pages,
  };
}
export const PROMPT_GUIDE = "① 캐릭터 시트를 먼저 만들어 저장 ② 장면마다 캐릭터 시트 그림을 참조로 올리고 그 장면 프롬프트를 붙여넣기 ③ 표지는 마지막에";

// ---------- 기록 (진부함 방지) ----------
export function emptyHistory() { return { storylets: {}, kits: {}, names: {}, recent: [], recentKits: [], recentKitsByAge: {}, stories: 0 }; }
function bump(h, id) { h.storylets[id] = (h.storylets[id] || 0) + 1; h.recent.push(id); if (h.recent.length > 400) h.recent.shift();
  (h.lastSeen = h.lastSeen || {})[id] = h.stories; }   // 몇 번째 이야기에서 마지막으로 썼나 (7편 연속 반복 줄이기)
// 최근 7편 안에 쓴 장면은 아주 낮은 무게: 어제 쓴 장면일수록 더 낮게. '최근 장면 쉬기' 조건이 후보 부족으로 풀렸을 때
// 가장 오래전에 쓴 장면부터 나오게 한다 (2026-12-11, 같은 아이가 일주일 동안 읽을 때 같은 문단이 나오던 것)
const SEVEN_NIGHTS = 7;
function staleness(h, id) { const ls = (h.lastSeen || {})[id]; if (ls === undefined) return 1; const since = (h.stories || 0) - ls; return since >= SEVEN_NIGHTS ? 1 : 0.01 * Math.pow(3, since); }
function recentCount(list, id) { let c = 0; for (const x of list) if (x === id) c++; return c; }

// 이름 끝말이 이런 흔한 낱말이면 '같은 이름 인물' 검사에서 뺀다 (친구·동생이 나오는 장면을 통째로 막지 않게)
const COMMON_NOUNS = new Set(["친구", "친구들", "동생", "당번", "아이", "꼬마"]);

// '○○로 가는 길' 장면의 목적지: 지금 장소 다음의, 아직 가 보지 않은 장소 (없으면 null)
function travelTarget(s) {
  const t = s.placeIndex + 1;
  return t < s.placesKo.length && !(s.visited || new Set()).has(t) ? t : null;
}

// ---------- 엔진 ----------
export class StoryEngine {
  constructor(lib, history, rng) {
    this.lib = lib;
    this.history = history || emptyHistory();
    this.rng = rng || Math.random;
  }

  _kitWeight(age, k) {
    const h = this.history;
    const recent = (h.recentKitsByAge || {})[age] || [];
    const rc = recentCount(recent, k.id);
    return 1 / (1 + 6 * rc) / (1 + 0.6 * (h.kits[k.id] || 0));
  }

  // 시나리오 고르기 화면용: 신선한 설정 n개를 겹치지 않게 뽑는다
  suggestKits(age, n = 3) {
    const pool = this.lib.kits[age].slice();
    const out = [];
    while (out.length < n && pool.length) {
      const k = weightedPick(pool, x => this._kitWeight(age, x), this.rng);
      out.push(k);
      pool.splice(pool.indexOf(k), 1);
    }
    return out;
  }

  newStory({ age, heroName, parent, kitId }) {
    const rng = this.rng;
    const kits = this.lib.kits[age];
    const kit = kitId ? kits.find(k => k.id === kitId) : weightedPick(kits, k => this._kitWeight(age, k), rng);
    const look = pick(this.lib.slots.hero_looks, rng);
    // 자동 이름은 이번 설정의 낱말(장소·물건·친구 등)과 겹치지 않게 ("마루" ↔ "할머니 집 마루")
    const kitWords = JSON.stringify([kit.places, kit.friends, kit.goal, kit.item, kit.helper, kit.rival, kit.problem, kit.rule, kit.sequence]);
    const names = this.lib.slots.names.filter(n => !kitWords.includes(n));
    const name = heroName && heroName.trim() ? heroName.trim() : weightedPick(names.length ? names : this.lib.slots.names, n => 1 / (1 + 3 * (this.history.names[n] || 0)), rng);
    const en = kit.en || {};
    const fi = Math.floor(rng() * (kit.friends || [""]).length);
    const placesKo = kit.places || ["마을"];
    const placesEn = en.places || placesKo;
    const s = {
      age, kit, look, frame: FRAMES[age], beatIndex: 0, flags: new Set(),
      values: { together: 0, brave: 0, wise: 0, kind: 0, honest: 0 },
      used: new Set(), path: [], choices: [], pages: [], mentions: {}, motifs: new Set(), friendIndex: fi,
      placeTypes: kit.place_types && kit.place_types.length === placesKo.length ? kit.place_types : placesKo.map(() => "outdoor"), pendingResult: "", placeIndex: 0, placesKo, placesEn,
      // 읽어 주는 사람(예: 할머니)이 가족 설정의 순서에도 있으면 두 번 나오지 않게 뺀다
      seq: age === "0-2" ? shuffle(kit.sequence.filter(o => o.obj !== (parent || "엄마") || kit.sequence.length <= 6), rng) : [], seqFound: [], nextObj: null, done: false,
      slots: {
        HERO: name, HERO_EN: `${look.en} (the hero)`,
        PARENT: parent || "엄마", PARENT_EN: { 엄마: "mom", 아빠: "dad", 할머니: "grandma", 할아버지: "grandpa" }[parent || "엄마"] || "mom",
        FRIEND: (kit.friends || [])[fi] || "", FRIEND_EN: (en.friends || [])[fi] || (kit.friends || [])[fi] || "",
        HELPER: kit.helper || "", HELPER_EN: en.helper || kit.helper || "",
        RIVAL: kit.rival || "", RIVAL_EN: en.rival || kit.rival || "",
        ITEM: kit.item || "", ITEM_EN: en.item || kit.item || "",
        GOAL: kit.goal || "", GOAL_EN: en.goal || kit.goal || "",
        PROBLEM: kit.problem || "", RULE: kit.rule || "", REFRAIN: kit.refrain || "",
        VIRTUE_LABEL: (this.lib.slots.value_labels || {})[kit.virtue] || "",
        PLACE: placesKo[0], PLACE_EN: placesEn[0],
      },
    };
    s.title = fill(kit.title || "{HERO}의 이야기", s.slots);
    // 이 설정 전용 장면들이 쓸 소재(호랑이·안개 등)는 미리 예약 → 앞의 공용 장면이 같은 소재를 먼저 써 버리지 않게
    for (const x of Object.values(this.lib.storylets[age] || {}).flat()) {
      if (x.kits && x.kits.includes(kit.id)) for (const mo of x.motifs || []) s.motifs.add(mo);
    }
    return s;
  }

  _candidates(s, beat) {
    const pool = (this.lib.storylets[s.age] || {})[beat] || [];
    const theme = s.kit.theme;
    // 이번 이야기의 동료·도우미·라이벌과 같은 이름의 '지나가는 인물'이 나오는 조각은 피한다
    const names = [s.slots.FRIEND, s.slots.HELPER, s.slots.RIVAL]
      .filter(Boolean).map(n => n.trim().split(/\s+/).pop()).filter(n => n.length >= 2 && !COMMON_NOUNS.has(n));
    const goalIsObject = (s.kit.goal_kind || "object") === "object";
    // 반드시 지키는 조건: 깃발, 라이벌 유무, 결말 종류, 한 번만 쓰기
    const base = pool.filter(x => {
      if (s.used.has(x.id)) return false;
      if (x.kits && !x.kits.includes(s.kit.id)) return false;   // 특정 설정 전용 장면
      if (x.requires_rival && !s.kit.rival) return false;
      const req = x.requires || {};
      for (const f of req.flags_all || []) if (!s.flags.has(f)) return false;
      for (const f of req.flags_none || []) if (s.flags.has(f)) return false;
      if (beat === "ending" && x.ending_type !== s.endingType) return false;
      return true;
    });
    // 이 설정 전용 규칙 장면·결말은 다른 '될 수 있으면' 조건보다 우선한다
    const ownBase = base.filter(x => x.kits);
    // (전용 장면끼리 깃발로 이어지므로 — 예: 전용 call 이 동료를 합류시키고 전용 crisis 가 그 동료를 전제 — 자리마다 전용이 있으면 전용을 쓴다)
    if (ownBase.length) return ownBase;
    // 될 수 있으면 지키는 조건 — 덜 중요한 것부터 나열. 후보가 없으면 앞에서부터 하나씩 푼다
    const recent = new Set((this.history.recent || []).slice(-60));
    const ks = s.kit.season && s.kit.season !== "any" ? s.kit.season : null;
    const soft = [
      x => !recent.has(x.id),                                    // 최근 이야기들에서 쓴 공용 장면은 잠시 쉬게 함
      x => goalIsObject || !x.goal_object,                       // 목표가 물건이 아니면 '손에 쥐는' 장면 제외
      x => !names.some(n => x.text.includes(n)),                 // 이름 겹치는 지나가는 인물 제외
      x => { const th = x.themes || ["any"]; return th.includes("any") || th.includes(theme); },
      x => x.kits || !(x.motifs || []).some(m => s.motifs.has(m)), // 같은 소재 장면 두 번 금지 (전용 장면은 예외)
      x => !ks || !x.season || x.season === "any" || x.season === ks,  // 계절 맞추기 (여름 이야기에 목도리 X)
      x => x.kits || x.setting !== "outdoor" || (s.placeTypes || []).includes("outdoor"), // 실내뿐인 이야기에 안개·천둥 같은 바깥 장면 X
      x => x.kits || !s.kit.urban || !x.wild,                      // 도시 동네·유치원 이야기에 풀숲·산딸기 같은 들판 장면 X
      x => x.kits || !x.departure || s.placeIndex === 0,             // '현관을 나서려는데' 장면은 아직 첫 장소에 있을 때만
      x => x.kits || !s.kit.newborn_sibling || !x.sibling,           // 갓난아기 동생 이야기에 걸어 다니는 동생 장면 X
      x => x.kits || !s.kit.rainy || !x.sunny,                      // 비 오는 이야기에 햇볕 쨍쨍한 장면 X
      x => x.kits || !s.kit.bedtime || !x.sunny,                    // 잠자리(밤) 이야기에 햇볕 쨍쨍한 장면 X
      x => x.kits || !(x.place_refs || []).length || x.place_refs.every(g => (s.kit.place_groups || []).includes(g)), // 글에 박힌 장소(놀이터·학교 등)가 이야기 장소와 맞는 장면
      x => x.kits || !x.travel || (travelTarget(s) !== null && !(x.setting === "outdoor" && s.placeTypes[s.placeIndex] === "indoor" && s.placeTypes[travelTarget(s)] === "indoor")),        // '○○로 가는 길' 장면은 아직 안 가 본 다음 장소가 있을 때만 (그곳을 목적지로 채움)
      x => !(s.kit.scale === "local" && x.scale === "journey"),       // 동네 하루 이야기에 먼 길·산·벼랑 장면 X
      x => x.kits || !(s.kit.realistic && x.animals),                // 사람만 나오는 요즘 생활 이야기에 말하는 동물 장면 X
      x => x.kits || !s.kit.underwater || !x.land,                   // 바닷속 이야기에 땅 위 장면(도토리 시합·개울 건너기 등) X
      x => x.kits || s.kit.trial_style !== "daily" || x.trial_style !== "adventure", // 감정·일상 이야기에 굴·비탈·안개 같은 모험 시련 X (C-1-05)
      x => !x.era || x.era === "any" || !s.kit.era || s.kit.era === "any" || x.era === s.kit.era, // 옛날·요즘 배경 섞지 않기 (가장 중요)
    ];
    const pick = rules => base.filter(x => rules.every(r => r(x)));
    const CHEAP = 5; // 앞의 5개(쉬게 하기·소재·물건·이름·주제)는 풀어도 이야기가 어긋나지 않는 조건
    for (let drop = 0; drop <= CHEAP; drop++) {
      const c = pick(soft.slice(drop));
      if (c.length) { s.relaxed = (s.relaxed || 0) + (drop > 0 ? 1 : 0); return c; }
    }
    // 배경 조건(계절·장소·규모 등)은 한꺼번에 풀지 않고 하나씩만 풀어 본다 — 덜 중요한 것부터
    const hard = soft.slice(CHEAP);
    for (let i = 0; i < hard.length; i++) {
      const c = pick(hard.filter((_, j) => j !== i));
      if (c.length) { s.relaxed = (s.relaxed || 0) + 1; return c; }
    }
    for (let drop = 2; drop <= hard.length; drop++) {
      const c = pick(hard.slice(drop));
      if (c.length) { s.relaxed = (s.relaxed || 0) + 1; return c; }
    }
    return base;
  }

  // 장면 성격(실내/실외)에 맞게 장소를 옮긴다
  _fitPlace(s, setting) {
    if (!setting || setting === "any") return;
    const types = s.placeTypes;
    if (types[s.placeIndex] === setting) return;
    let i = types.findIndex((t, j) => t === setting && j > s.placeIndex);
    if (i < 0) i = types.findIndex(t => t === setting);
    if (i < 0) return;
    s.placeIndex = i;
    s.slots.PLACE = s.placesKo[i];
    s.slots.PLACE_EN = s.placesEn[i] || s.slots.PLACE;
  }

  _pickStorylet(s, beat) {
    let cands = this._candidates(s, beat);
    if (!cands.length) return null;
    const h = this.history;
    const here = s.placeTypes[s.placeIndex];
    return weightedPick(cands, x => {
      const q = (x.quality || 3) / 3;
      const rc = recentCount(h.recent, x.id);
      const fit = !x.setting || x.setting === "any" || x.setting === here ? 1.5 : 1; // 지금 장소에 맞는 장면 우선
      const own = x.kits ? 4 : 1; // 이 설정 전용으로 쓴 장면을 우선 (규칙 장면·결말이 구체적)
      return own * fit * q * staleness(h, x.id) / (1 + 3 * rc) / (1 + 0.15 * (h.storylets[x.id] || 0));
    }, this.rng);
  }

  _decideEnding(s) {
    const virtue = s.kit.virtue;
    const v = s.values[virtue] || 0;
    // 이 설정 전용 규칙 장면(crisis)이 있었다면, 그 장면에서 규칙대로 했는지가 결말을 정한다
    // (전용 결말은 규칙 행동을 구체적으로 묘사하므로, 실제 선택과 어긋나면 안 된다)
    const ruleChoice = s.choices.find(c => c.atRuleScene);
    if (ruleChoice) {
      const did = ruleChoice.value === virtue;
      if (s.age === "3-5") s.endingType = did ? "happy" : "lesson";
      // 6-8: 규칙대로 했으면 언제나 해피 (의미·아쉬움 결말은 '놓친 규칙'을 말하므로 실제 선택과 어긋나면 안 됨)
      //      안 했으면 그 마음을 여러 번(3+) 고른 경우 의미, 아니면 아쉬움
      else s.endingType = did ? "happy" : (v >= 3 ? "meaning" : "lesson");
      s.slots.KEY_CHOICE = `'${ruleChoice.label}'`;
      return;
    }
    if (s.age === "3-5") s.endingType = v >= 2 ? "happy" : "lesson";
    else s.endingType = v >= 3 ? "happy" : v === 2 ? "meaning" : "lesson";
    const virtueChoices = s.choices.filter(c => c.value === virtue);
    const others = s.choices.filter(c => c.value !== virtue);
    const key = s.endingType === "happy" ? virtueChoices[virtueChoices.length - 1] : (others[others.length - 1] || s.choices[s.choices.length - 1]);
    s.slots.KEY_CHOICE = key ? `'${key.label}'` : "";
  }

  // 다음 쪽을 만든다. 반환: page 객체 (선택지가 있으면 choose()를 기다림)
  next(s) {
    if (s.done) return null;
    const beat = s.frame[s.beatIndex];
    if (!beat) { s.done = true; return null; }
    if (s.travelHold) {  // 앞 쪽이 '가는 길' 장면이라 목적지를 빈칸에 넣어 두었으면 지금 장소로 되돌린다
      s.slots.PLACE = s.placesKo[s.placeIndex];
      s.slots.PLACE_EN = s.placesEn[s.placeIndex] || s.slots.PLACE;
      s.travelHold = false;
    }
    if (PLACE_SHIFT_BEATS.has(beat) && s.placesKo.length > 1) {
      s.placeIndex = Math.min(s.placeIndex + 1, s.placesKo.length - 1);
      s.slots.PLACE = s.placesKo[s.placeIndex];
      s.slots.PLACE_EN = s.placesEn[s.placeIndex] || s.slots.PLACE;
    }
    if (s.age === "0-2" && beat === "repeat") {
      const obj = s.nextObj || s.seq.find(o => !s.seqFound.includes(o));
      s.nextObj = null;
      s.seqFound.push(obj);
      Object.assign(s.slots, { OBJ: obj.obj, SOUND: obj.sound, ACTION: obj.action, HIDE: obj.hide,
        OBJ_EN: (obj.en || {}).obj || obj.obj, HIDE_EN: (obj.en || {}).hide || obj.hide });
    }
    if (s.age === "0-2") {
      s.slots.OBJS = s.seqFound.map(o => o.obj).join(", ");
      s.slots.OBJS_EN = s.seqFound.map(o => (o.en || {}).obj || o.obj).join(", ");
    }
    // 전용 규칙 장면(crisis)이 이미 목표를 마무리했다면, 그 뒤의 공용 '마무리 직전' 장면(resolution/climax)은 건너뛴다
    // (예: 팥죽을 이미 끓였는데 "팥을 얻으면 무엇을 할 거니?"라고 묻는 어긋남 방지)
    if ((beat === "resolution" || beat === "climax") && s.choices.some(c => c.atRuleScene)) {
      const own = ((this.lib.storylets[s.age] || {})[beat] || []).some(x => x.kits && x.kits.includes(s.kit.id));
      if (!own) { (s.skipped = s.skipped || []).push(beat); s.beatIndex++; return this.next(s); }
    }
    if (beat === "ending") this._decideEnding(s);
    const st = this._pickStorylet(s, beat);
    if (!st) { s.beatIndex++; return this.next(s); }
    s.used.add(st.id);
    s.path.push(st.id);
    for (const m of st.motifs || []) s.motifs.add(m);
    const target = !st.kits && st.travel ? travelTarget(s) : null;
    if (target !== null) {  // 가는 길 장면: 빈칸 {PLACE} = 목적지 (선택 결과 글까지 같은 목적지로 — 다음 쪽에서 되돌림)
      s.slots.PLACE = s.placesKo[target];
      s.slots.PLACE_EN = s.placesEn[target] || s.slots.PLACE;
      s.travelHold = true;
    } else if (s.age !== "0-2") this._fitPlace(s, st.setting);
    for (const f of st.set_flags || []) s.flags.add(f);
    // 아기 그림책: 반복 문형이 매 쪽 들리도록, 문형이 없는 '반복' 쪽은 문형을 앞에 붙인다 (물음 → 짜잔)
    let tpl = st.text;
    if (s.age === "0-2" && beat === "repeat" && s.kit.refrain && !tpl.includes("{REFRAIN}") && !tpl.includes(s.kit.refrain)) tpl = "{REFRAIN}\n" + tpl;
    const page = {
      beat, id: st.id, n: s.pages.length + 1, own: !!st.kits,
      lead: s.pendingResult,
      text: render(s, tpl),
      follow: st.follow ? render(s, st.follow) : "",
      image: this.imagePrompt(s, st),
      scene: fill(st.image || "", s.slots),
      endingType: beat === "ending" ? s.endingType : null,
      choices: [],
    };
    s.pendingResult = "";
    const isLast = s.beatIndex === s.frame.length - 1;
    if (s.age === "0-2") {
      if (s.frame[s.beatIndex + 1] === "repeat") {
        // 아직 안 보여 준 자리를 먼저 (같은 자리가 계속 되풀이되지 않게)
        s.shown = s.shown || new Map();
        const left = shuffle(s.seq.filter(o => !s.seqFound.includes(o)), this.rng)
          .sort((a, b) => (s.shown.get(a) || 0) - (s.shown.get(b) || 0)).slice(0, 2);
        left.forEach(o => s.shown.set(o, (s.shown.get(o) || 0) + 1));
        page.choices = left.map((o, i) => ({ idx: i, label: fill(`${o.hide} 볼까? (${o.sound}?)`, s.slots), value: "any", _obj: o }));
      }
    } else if (!isLast && st.choices && st.choices.length) {
      page.choices = this._pickChoices(s, st).map((c, i) => ({ idx: i, label: render(s, c.label), value: c.value, _c: c }));
    }
    page.place = s.placeIndex;
    if (target !== null) page.target = target;
    (s.visited = s.visited || new Set()).add(s.placeIndex);  // 이 쪽에서 머문 장소 (다녀온 곳으로 '가는 길' 장면을 다시 쓰지 않게)
    s.pages.push(page);
    s.current = page;
    if (!page.choices.length) s.beatIndex++;
    if (s.beatIndex >= s.frame.length) s.done = true;
    return page;
  }

  _pickChoices(s, st) {
    const n = CHOICE_COUNT[s.age] || 3;
    const virtue = s.kit.virtue;
    // 전용 규칙 장면에서는 규칙 행동(정답 가치) 선택지를 반드시 보여 준다 — 공정한 선택
    const ruleScene = st.kits && (st.beat === "crisis" || this.lib.storylets[s.age].crisis?.includes(st));
    // 규칙 장면에서 '가치가 아닌 친절·함께' 선택지는 빼고 보여 준다 — 달래 주기·감싸 주기를 골랐는데 아쉬운 결말이 되면
    // 아이에게 "친절하면 손해"로 읽힌다 (C-1-01, 2026-12-07 검토단). 남는 게 모자라면 원래대로
    let src = st.choices;
    if (ruleScene) { const f = src.filter(c => c.value === virtue || !["kind", "together"].includes(c.value)); if (f.length >= Math.min(n, 2)) src = f; }
    const pool = shuffle(src, this.rng);
    const out = [];
    const v = pool.find(c => c.value === virtue);
    if (v && (ruleScene || this.rng() < 0.85)) out.push(v);
    for (const c of pool) { if (out.length >= n) break; if (!out.includes(c)) out.push(c); }
    return shuffle(out, this.rng);
  }

  choose(s, idx) {
    const page = s.current;
    const ch = page.choices[idx];
    if (!ch) throw new Error("bad choice");
    if (s.age === "0-2") {
      s.nextObj = ch._obj;
      s.choices.push({ label: ch.label, value: "any" });
    } else {
      const c = ch._c;
      s.values[c.value] = (s.values[c.value] || 0) + 1;
      for (const f of c.set_flags || []) s.flags.add(f);
      s.choices.push({ label: ch.label, value: c.value, at: page.id, atRuleScene: page.beat === "crisis" && !!page.own });
      s.pendingResult = render(s, c.result || "");
    }
    page.chosen = idx;
    s.beatIndex++;
    if (s.beatIndex >= s.frame.length) s.done = true;
  }

  imagePrompt(s, st) {
    const style = this.lib.slots.style_locks[s.age];
    const scene = fill(st.image || "", s.slots);
    return `${style}. Main character: ${s.look.en}, same design on every page. Scene: ${scene}`;
  }

  // 이야기 전체에 쓰는 그림 프롬프트: 캐릭터 시트(먼저 만들어 모든 장면의 참조로) + 표지
  storyPrompts(s) {
    const style = this.lib.slots.style_locks[s.age];
    const friend = s.slots.FRIEND_EN ? ` Also show the companion: ${s.slots.FRIEND_EN}.` : "";
    return {
      character: `${style}. Character sheet of ${s.look.en}: front view, three-quarter view and back view side by side, neutral standing pose, plain white background, even lighting.${friend} Use this as the reference for every page.`,
      cover: `${style}. Picture-book cover, vertical 3:4. ${s.look.en} in the center${s.slots.FRIEND_EN ? ` with ${s.slots.FRIEND_EN}` : ""}, setting: ${s.placesEn[0] || ""}${s.slots.GOAL_EN ? `, a hint of ${s.slots.GOAL_EN} glowing in the background` : ""}. Leave empty space at the top for the title. No text.`,
      how_to: "1) 캐릭터 시트를 먼저 만들고 저장 2) 장면마다 캐릭터 시트 그림을 참조로 올리고 그 장면 프롬프트를 붙여넣기 3) 표지는 마지막에",
    };
  }

  // 결말 해설 (사용자에게 보여줌)
  explain(s) {
    if (s.age === "0-2") return { summary: fill("{HERO}{이/가} {OBJS}{와/과} 함께 놀았어요.", s.slots), lines: [] };
    const labels = this.lib.slots.value_labels;
    const v = s.kit.virtue;
    const count = s.values[v] || 0;
    // 부모가 읽는 말로 (개발용 말 '규칙 장면'·'고른 횟수/선택' 쓰지 않음, 2026-12-05)
    const H = s.slots.HERO;
    const lines = [`이야기 속 약속: ${s.slots.RULE}`];
    if (count > 0) lines.push(applyJosa(`${H}{은/는} '${labels[v]}' 마음을 ${count}번 골랐어요.`));
    const rc = s.choices.find(c => c.atRuleScene);
    if (rc) {
      const did = rc.value === v;
      const pick = rc.label || s.slots.KEY_CHOICE;
      const summary = did
        ? applyJosa(`가장 중요한 순간에 ${H}{이/가} '${pick}' 쪽을 골라서, 이야기가 밝게 끝났어요.`)
        : applyJosa(`가장 중요한 순간에 ${H}{은/는} '${pick}' 쪽을 골랐어요. 다음엔 '${labels[v]}' 마음으로 골라 보면 다르게 끝나요.`);
      return { summary, lines };
    }
    return { summary: applyJosa(`'${labels[v]}' 마음을 고를수록 이야기가 밝게 끝나요.`), lines };
  }

  // 이야기 한 편이 끝났을 때 기록하고 저장용 레코드를 만든다
  finish(s, mode = "user") {
    const h = this.history;
    for (const id of s.path) bump(h, id);
    h.kits[s.kit.id] = (h.kits[s.kit.id] || 0) + 1;
    h.recentKits.push(s.kit.id); if (h.recentKits.length > 10) h.recentKits.shift();
    h.recentKitsByAge = h.recentKitsByAge || {};
    const ra = (h.recentKitsByAge[s.age] = h.recentKitsByAge[s.age] || []);
    ra.push(s.kit.id); if (ra.length > Math.max(3, Math.floor(this.lib.kits[s.age].length * 0.6))) ra.shift();
    h.names[s.slots.HERO] = (h.names[s.slots.HERO] || 0) + 1;
    h.stories++;
    return {
      at: new Date().toISOString(), mode, age: s.age, kit: s.kit.id, title: s.title,
      hero: s.slots.HERO, look: s.look.ko, path: s.path, skipped: s.skipped || [], choices: s.choices.map(c => ({ label: c.label, value: c.value, ...(c.atRuleScene ? { rule_scene: true } : {}) })),
      values: s.values, ending_type: s.endingType || "comfort",
      text: s.pages.map(p => [p.lead, p.text, p.chosen !== undefined ? `▶ ${p.choices[p.chosen].label}` : ""].filter(Boolean).join("\n")).join("\n\n"),
      images: s.pages.map(p => p.image),
      story_prompts: this.storyPrompts(s),
      // 스타일별 프롬프트를 나중에도 만들 수 있게 장면 묘사(스타일 없음)를 따로 저장
      scenes: s.pages.map(p => p.scene), look_en: s.look.en, friend_en: s.slots.FRIEND_EN || "",
      place_en: s.placesEn[0] || "", goal_en: s.slots.GOAL_EN || "", kit_title: s.kit.title,
      pages: s.pages.map(p => ({ lead: p.lead, text: p.text, follow: p.follow, chosen: p.chosen !== undefined ? p.choices[p.chosen].label : "", endingType: p.endingType, place: p.place, ...(p.target !== undefined ? { target: p.target } : {}) })),
      explain: this.explain(s),
    };
  }
}

// 자동 진행 (자체 생성용): 무작위로 골라 끝까지
export function autoPlay(engine, opts) {
  const s = engine.newStory(opts);
  let guard = 0;
  while (!s.done && guard++ < 50) {
    const p = engine.next(s);
    if (!p) break;
    if (p.choices.length) engine.choose(s, Math.floor(engine.rng() * p.choices.length));
  }
  return { story: s, record: engine.finish(s, "selfplay") };
}
