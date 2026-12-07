/**
 * 독서 책장 — 구글 시트 저장소 (Google Apps Script)
 *
 * 학생이 학번 + 비밀번호로 들어와 자기 책장을 이 시트에 저장해요.
 * 선생님은 시트의 '학생' 탭(한 명당 한 줄 요약)과 '책 목록' 탭(책 한 권당 한 줄)을 보면 돼요.
 * '원본' 탭은 사이트가 쓰는 저장 칸이라 고치지 마세요. (비밀번호 초기화만 예외: 아래 참고)
 *
 * 설치: README.md의 "구글 시트에 저장하기"를 따라 하세요.
 *
 * 비밀번호를 잊은 학생: '원본' 탭에서 그 학생 줄의 B칸(비밀번호)을 지우면,
 * 학생이 다음에 들어올 때 새로 적은 비밀번호가 새 비밀번호가 돼요. 기록은 그대로 남아요.
 */

/* ===== 설정 ===== */
const ID_PATTERN = /^\d{4,8}$/;     // 학번 형식: 숫자 4~8자리 (예: 20315)
const ALLOW_SIGNUP = true;          // false로 바꾸면 '학생' 탭에 미리 적어 둔 학번만 들어올 수 있어요
const TOKEN_HOURS = 24 * 30;        // 한 번 들어오면 이 시간(30일) 동안 다시 묻지 않음. 사이트에서 '로그인 유지'를 끄면 창을 닫을 때 끝
const MAX_FAIL = 5;                 // 비밀번호를 이만큼 틀리면
const LOCK_MINUTES = 10;            // 이 시간 동안 잠김

/* ===== 탭 이름과 머리줄 ===== */
const RAW = "원본", STU = "학생", BOOKS = "책 목록";
const RAW_H = ["학번", "비밀번호(암호화됨)", "소금", "입장 열쇠", "열쇠 만료", "마지막 저장", "기록 →"];
const STU_H = ["학번", "이름", "학년·반·번호", "다 읽음", "읽는 중", "읽고 싶음", "올해 목표", "마지막 저장"];
const BOOK_H = ["학번", "이름", "제목", "지은이", "출판사", "장르", "상태", "시작한 날", "다 읽은 날", "쪽수", "별점", "한 줄 평", "마음에 남은 문장"];
const DATA_COL = 7;                 // 원본 탭에서 기록이 시작하는 칸 (G)
const CHUNK = 40000;                // 한 칸에 넣는 글자 수 (구글 시트 한 칸 한도 5만 자)

function doGet() { return out({ ok: true, app: "reading-shelf" }); }

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: "bad_request" }); }
  try {
    switch (req.action) {
      case "login": return out(login(req));
      case "resume": return out(resume(req));
      case "save": return out(saveData(req));
      case "logout": return out(logout(req));
      case "search": return out(search(req));
      default: return out({ ok: false, error: "bad_request" });
    }
  } catch (err) {
    return out({ ok: false, error: "server", detail: String(err && err.message || err) });
  }
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ===== 들어오기 ===== */
function login(req) {
  const id = String(req.id || "").trim(), pin = String(req.pin || "");
  if (!ID_PATTERN.test(id)) return { ok: false, error: "bad_id" };
  if (pin.length < 4 || pin.length > 30) return { ok: false, error: "bad_pin" };
  const cache = CacheService.getScriptCache(), failKey = "fail:" + id;
  const fails = Number(cache.get(failKey) || 0);
  if (fails >= MAX_FAIL) return { ok: false, error: "locked", minutes: LOCK_MINUTES };

  return withLock(() => {
    const raw = sheet(RAW, RAW_H);
    let row = findRow(raw, id), created = false, reset = false;
    if (!row) {
      if (!ALLOW_SIGNUP && !findRow(sheet(STU, STU_H), id)) return { ok: false, error: "no_student" };
      row = raw.getLastRow() + 1;
      raw.getRange(row, 1).setNumberFormat("@");
      raw.getRange(row, 1, 1, 3).setValues([[id, "", ""]]);
      created = true;
    }
    const cells = raw.getRange(row, 1, 1, 5).getValues()[0];
    if (!cells[1]) {                                   // 새 학생이거나 선생님이 비밀번호를 지움
      const salt = Utilities.getUuid();
      raw.getRange(row, 2, 1, 2).setValues([[digest(salt, pin), salt]]);
      reset = !created;
    } else if (digest(cells[2], pin) !== cells[1]) {
      const n = fails + 1;
      cache.put(failKey, String(n), LOCK_MINUTES * 60);
      return n >= MAX_FAIL ? { ok: false, error: "locked", minutes: LOCK_MINUTES } : { ok: false, error: "wrong_pin", left: MAX_FAIL - n };
    }
    cache.remove(failKey);
    const token = Utilities.getUuid();
    raw.getRange(row, 4, 1, 2).setValues([[token, new Date(Date.now() + TOKEN_HOURS * 3600e3)]]);
    return { ok: true, id, token, created, reset, data: readData(raw, row), savedAt: stamp(raw.getRange(row, 6).getValue()) };
  });
}

function resume(req) {
  const raw = sheet(RAW, RAW_H), row = checkToken(raw, req);
  if (!row) return { ok: false, error: "expired" };
  return { ok: true, id: String(req.id), data: readData(raw, row), savedAt: stamp(raw.getRange(row, 6).getValue()) };
}

function logout(req) {
  return withLock(() => {
    const raw = sheet(RAW, RAW_H), row = checkToken(raw, req);
    if (row) raw.getRange(row, 4, 1, 2).clearContent();
    return { ok: true };
  });
}

/* ===== 예스24 책 찾기 =====
 * 예스24 인증키는 이 파일에 적지 말고 '프로젝트 설정(톱니바퀴) → 스크립트 속성'에
 * 이름 YES24_API_KEY 로 넣어 주세요. (사이트 코드에 넣으면 누구나 볼 수 있어요)
 * 들어온 학생만 쓸 수 있고, 학생 화면에는 책 정보만 돌려줘요. */
const YES24_URL = "https://apis.yes24.com/v1/goods/itemList";
function search(req) {
  const key = PropertiesService.getScriptProperties().getProperty("YES24_API_KEY");
  if (!key) return { ok: false, error: "no_key" };
  const q = String(req.q || "").trim().slice(0, 100);
  if (!q) return { ok: false, error: "bad_request" };
  if (!checkToken(sheet(RAW, RAW_H), req)) return { ok: false, error: "expired" };
  const url = YES24_URL + "?query=" + encodeURIComponent(q) + "&category=BOOK&pageSize=12&detail=Y";
  const res = UrlFetchApp.fetch(url, { headers: { "X-Api-Key": key }, muteHttpExceptions: true });
  let body;
  try { body = JSON.parse(res.getContentText()); } catch (err) { return { ok: false, error: "search_fail" }; }
  if (res.getResponseCode() !== 200 || !body.success) return { ok: false, error: "search_fail", detail: String(body.errorCode || res.getResponseCode()) };
  const items = (body.data && body.data.items) || [];
  return {
    ok: true,
    list: items.filter((b) => b.adultYn !== "Y").map((b) => ({
      title: String(b.title || ""), author: String(b.author || ""), publisher: String(b.publisher || ""),
      year: String(b.publishDate || "").slice(0, 4), isbn: String(b.isbn13 || ""), pages: Number(b.pages) || "",
      cover: String(b.cover || ""), spine: String(b.sideCover || ""), link: String(b.link || ""), kind: String(b.goodsSortNm || ""),
    })),
  };
}

/* ===== 저장 ===== */
function saveData(req) {
  return withLock(() => {
    const raw = sheet(RAW, RAW_H), row = checkToken(raw, req);
    if (!row) return { ok: false, error: "expired" };
    const id = String(req.id);
    const json = JSON.stringify(req.data || {});
    // 기록(JSON)을 4만 자씩 나눠 G칸부터 오른쪽으로. 앞에 | 를 붙여 수식·숫자로 바뀌지 않게 함
    const parts = [];
    for (let i = 0; i < json.length; i += CHUNK) parts.push("|" + json.slice(i, i + CHUNK));
    const last = raw.getLastColumn();
    if (last >= DATA_COL) raw.getRange(row, DATA_COL, 1, last - DATA_COL + 1).clearContent();
    if (raw.getMaxColumns() < DATA_COL + parts.length - 1) raw.insertColumnsAfter(raw.getMaxColumns(), DATA_COL + parts.length - 1 - raw.getMaxColumns());
    raw.getRange(row, DATA_COL, 1, parts.length).setValues([parts]);
    const now = new Date();
    raw.getRange(row, 6).setValue(now);

    // 선생님용 요약: 학생 탭 한 줄
    const s = req.summary || {};
    const stu = sheet(STU, STU_H);
    const line = [id, s.name, s.klass, s.done, s.reading, s.wish, s.goal].map(safe).concat([now]);
    let r = findRow(stu, id);
    if (!r) { r = stu.getLastRow() + 1; stu.getRange(r, 1).setNumberFormat("@"); }
    stu.getRange(r, 1, 1, STU_H.length).setValues([line]);

    // 선생님용 책 목록: 이 학생 줄을 지우고 새로 씀
    const bs = sheet(BOOKS, BOOK_H);
    const n = bs.getLastRow() - 1;
    const keep = n > 0 ? bs.getRange(2, 1, n, BOOK_H.length).getValues().filter((v) => String(v[0]) !== id) : [];
    const mine = (Array.isArray(req.list) ? req.list : []).map((b) =>
      [id, s.name, b.title, b.author, b.publisher, b.genre, b.status, b.start, b.end, b.pages, b.rating, b.oneLine, b.quote].map(safe));
    const rows = keep.concat(mine);
    if (n > 0) bs.getRange(2, 1, n, BOOK_H.length).clearContent();
    if (rows.length) {
      bs.getRange(2, 1, rows.length, 1).setNumberFormat("@");
      bs.getRange(2, 1, rows.length, BOOK_H.length).setValues(rows);
    }
    return { ok: true, savedAt: stamp(now) };
  });
}

/* ===== 도우미 ===== */
function withLock(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, error: "busy" };
  try { return fn(); } finally { lock.releaseLock(); }
}
function sheet(name, header) {
  const ss = SpreadsheetApp.getActive();
  let s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    s.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight("bold");
    s.setFrozenRows(1);
  }
  return s;
}
function findRow(s, id) {
  const n = s.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = s.getRange(2, 1, n, 1).getValues();
  for (let i = 0; i < n; i++) if (String(ids[i][0]).trim() === id) return i + 2;
  return 0;
}
function checkToken(raw, req) {
  const id = String(req.id || ""), token = String(req.token || "");
  if (!ID_PATTERN.test(id) || !token) return 0;
  const row = findRow(raw, id);
  if (!row) return 0;
  const [t, exp] = raw.getRange(row, 4, 1, 2).getValues()[0];
  return t && t === token && exp && new Date(exp).getTime() > Date.now() ? row : 0;
}
function readData(raw, row) {
  const last = raw.getLastColumn();
  if (last < DATA_COL) return null;
  const parts = raw.getRange(row, DATA_COL, 1, last - DATA_COL + 1).getValues()[0];
  const json = parts.filter((p) => p !== "").map((p) => String(p).replace(/^\|/, "")).join("");
  if (!json) return null;
  try { return JSON.parse(json); } catch (err) { return null; }
}
function digest(salt, pin) {
  let h = salt + ":" + pin;
  for (let i = 0; i < 300; i++) h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h, Utilities.Charset.UTF_8));
  return h;
}
// 학생이 적은 글이 =, +, -, @ 로 시작하면 시트가 수식으로 읽지 않게 앞에 ' 를 붙임
function safe(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return v;
  const s = String(v).slice(0, 5000);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
function stamp(d) { return d instanceof Date ? d.toISOString() : ""; }
