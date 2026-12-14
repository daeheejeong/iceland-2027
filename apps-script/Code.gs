/**
 * 아이슬란드 여행 페이지용 시트 연결 (준비물, 비용관리)
 * 시트의 확장 프로그램 > Apps Script 에 붙여 넣고 웹 앱으로 배포해요.
 * 일행 암호는 코드에 적지 않고, 프로젝트 설정 > 스크립트 속성 PASSCODE 에 넣어요.
 */
var PREP_SHEET = '준비물';
var EXP_SHEET = '아이슬란드 비용관리';
var PREP_HEAD = 4;          // 준비물 머리글 줄
var EXP_LAST_FORMULA = 200; // G·I 계산식이 미리 들어간 마지막 줄
var PEOPLE = ['서영', '대희', '채영', '상운'];
var PREP_STATES = ['', '챙길 것', '완료'];

function doGet(e) { return out_({ ok: true, hello: 'iceland-2027' }); }

function doPost(e) {
  var req;
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return out_({ ok: false, error: 'bad_request' }); }
  var gate = checkPass_(req.pass);
  if (gate) return out_({ ok: false, error: gate });
  try {
    switch (req.action) {
      case 'ping': return out_({ ok: true });
      case 'load': return out_({ ok: true, prep: readPrep_(), exp: readExp_(), lists: lists_() });
      case 'prep': return out_(withLock_(function () { return setPrep_(req); }));
      case 'addPrep': return out_(withLock_(function () { return addPrep_(req); }));
      case 'delPrep': return out_(withLock_(function () { return delPrep_(req); }));
      case 'addExp': return out_(withLock_(function () { return addExp_(req); }));
      case 'updExp': return out_(withLock_(function () { return updExp_(req); }));
      case 'delExp': return out_(withLock_(function () { return delExp_(req); }));
    }
    return out_({ ok: false, error: 'bad_action' });
  } catch (err) {
    return out_({ ok: false, error: 'server', detail: String(err && err.message || err).slice(0, 200) });
  }
}

/* ---------- 암호 ---------- */
function checkPass_(pass) {
  var want = PropertiesService.getScriptProperties().getProperty('PASSCODE');
  if (!want) return 'setup';
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('fails') || 0);
  if (fails >= 30) return 'locked';               // 10분에 30번 넘게 틀리면 잠시 잠금
  if (String(pass || '') !== String(want)) { cache.put('fails', String(fails + 1), 600); return 'pass'; }
  return '';
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'busy' };
  try { var r = fn(); SpreadsheetApp.flush(); return r; }
  finally { lock.releaseLock(); }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function sheet_(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('탭을 찾지 못했어요: ' + name);
  return sh;
}
function str_(v) { return v === null || v === undefined ? '' : String(v).trim(); }

/* ---------- 준비물: A 구분, B 품목, C 수량, D~G 서영·대희·채영·상운, H 반입 확인, I 메모 ---------- */
function readPrep_() {
  var sh = sheet_(PREP_SHEET), last = sh.getLastRow();
  if (last <= PREP_HEAD) return [];
  var v = sh.getRange(PREP_HEAD + 1, 1, last - PREP_HEAD, 9).getDisplayValues(), rows = [];
  for (var i = 0; i < v.length; i++) {
    var r = v[i];
    if (!str_(r[1])) continue;
    rows.push({ row: PREP_HEAD + 1 + i, cat: str_(r[0]), name: str_(r[1]), qty: str_(r[2]),
      who: [str_(r[3]), str_(r[4]), str_(r[5]), str_(r[6])], check: str_(r[7]), memo: str_(r[8]) });
  }
  return rows;
}

function findPrepRow_(sh, row, name) {
  if (row > PREP_HEAD && row <= sh.getLastRow() && str_(sh.getRange(row, 2).getDisplayValue()) === name) return row;
  var last = sh.getLastRow();
  if (last <= PREP_HEAD) return 0;
  var names = sh.getRange(PREP_HEAD + 1, 2, last - PREP_HEAD, 1).getDisplayValues();
  for (var i = 0; i < names.length; i++) if (str_(names[i][0]) === name) return PREP_HEAD + 1 + i;
  return 0;
}

function setPrep_(req) {
  var sh = sheet_(PREP_SHEET), name = str_(req.name);
  var row = findPrepRow_(sh, Number(req.row), name);
  if (!row) return { ok: false, error: 'moved' };
  var who = req.who || [];
  if (who.length !== 4) return { ok: false, error: 'bad_request' };
  var vals = [];
  for (var i = 0; i < 4; i++) {
    var s = str_(who[i]);
    if (PREP_STATES.indexOf(s) < 0) return { ok: false, error: 'bad_request' };
    vals.push(s);
  }
  sh.getRange(row, 4, 1, 4).setValues([vals]);
  return { ok: true, row: row };
}

// 새 품목: 같은 구분의 마지막 줄 바로 아래에 넣고, 구분이 없거나 처음 보는 구분이면 맨 아래에 붙여요
function addPrep_(req) {
  var sh = sheet_(PREP_SHEET), cat = str_(req.cat), name = str_(req.name), qty = str_(req.qty);
  if (!name || name.length > 100 || cat.length > 40 || qty.length > 40) return { ok: false, error: 'bad_request' };
  if (findPrepRow_(sh, 0, name)) return { ok: false, error: 'dup' };
  var last = sh.getLastRow(), at = 0;
  if (cat && last > PREP_HEAD) {
    var cats = sh.getRange(PREP_HEAD + 1, 1, last - PREP_HEAD, 1).getDisplayValues();
    for (var i = cats.length - 1; i >= 0; i--) if (str_(cats[i][0]) === cat) { at = PREP_HEAD + 1 + i; break; }
  }
  var row;
  if (at) { sh.insertRowAfter(at); row = at + 1; }
  else { row = Math.max(last, PREP_HEAD) + 1; at = row - 1; }
  if (at > PREP_HEAD) {
    var src = sh.getRange(at, 1, 1, 9), dst = sh.getRange(row, 1, 1, 9);
    src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    src.copyTo(dst, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  }
  sh.getRange(row, 1, 1, 9).setValues([[cat, name, qty, '', '', '', '', '', '']]);
  return { ok: true, row: row };
}

// 품목 줄을 통째로 지워요 (준비물 탭은 계산식이 없어서 줄을 지워도 돼요)
function delPrep_(req) {
  var sh = sheet_(PREP_SHEET), name = str_(req.name);
  if (!name) return { ok: false, error: 'bad_request' };
  var row = findPrepRow_(sh, Number(req.row), name);
  if (!row) return { ok: false, error: 'moved' };
  sh.deleteRow(row);
  return { ok: true };
}

/* ---------- 비용관리: A~O ---------- */
var EXP_COLS = ['cat', 'title', 'bearer', 'payer', 'cur', 'amt', 'est', 'paid', 'settle', 'state', 'date', 'pay', 'payDetail', 'booking', 'memo'];

function readExp_() {
  var sh = sheet_(EXP_SHEET), last = Math.max(sh.getLastRow(), 2);
  var rng = sh.getRange(2, 1, last - 1, 15), disp = rng.getDisplayValues(), raw = rng.getValues(), rows = [];
  for (var i = 0; i < disp.length; i++) {
    if (!str_(disp[i][0]) && !str_(disp[i][1]) && !str_(disp[i][5])) continue;
    var o = { row: i + 2 };
    for (var c = 0; c < 15; c++) o[EXP_COLS[c]] = str_(disp[i][c]);
    o.amtN = num_(raw[i][5]); o.estN = num_(raw[i][6]); o.paidN = num_(raw[i][7]); o.settleN = num_(raw[i][8]);
    o.date = dateStr_(raw[i][10], disp[i][10]);
    rows.push(o);
  }
  return rows;
}
function num_(v) { var n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; }
function dateStr_(raw, disp) {
  if (raw instanceof Date) return Utilities.formatDate(raw, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  return str_(disp);
}

function lists_() {
  var sh = sheet_(EXP_SHEET), out = {};
  [['cat', 1], ['state', 10], ['pay', 12], ['payDetail', 13]].forEach(function (p) {
    try {
      var dv = sh.getRange(2, p[1]).getDataValidation();
      if (dv && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) out[p[0]] = dv.getCriteriaValues()[0];
    } catch (e) {}
  });
  out.people = PEOPLE;
  return out;
}

function lastExpRow_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return 1;
  var a = sh.getRange(2, 1, last - 1, 2).getDisplayValues();
  for (var i = a.length - 1; i >= 0; i--) if (str_(a[i][0]) || str_(a[i][1])) return i + 2;
  return 1;
}

function cleanExp_(f) {
  var cat = str_(f.cat), title = str_(f.title) || cat;
  var bearer = str_(f.bearer), payer = str_(f.payer), cur = str_(f.cur).toUpperCase() || 'ISK';
  var amt = Number(f.amt);
  if (!cat || !(amt > 0) || !payer || !bearer) return null;
  if (bearer !== '공통' && PEOPLE.indexOf(bearer) < 0) return null;
  if (PEOPLE.indexOf(payer) < 0) return null;
  if (!/^[A-Z]{3}$/.test(cur)) return null;
  var date = str_(f.date);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return { cat: cat, title: title.slice(0, 120), bearer: bearer, payer: payer, cur: cur, amt: Math.round(amt * 100) / 100,
    date: date, pay: str_(f.pay), payDetail: str_(f.payDetail), memo: f.memo === undefined ? undefined : str_(f.memo).slice(0, 300) };
}
function autoState_(f) { return f.bearer === f.payer ? '정산 불필요' : '미정산'; }

/* G(예상 원화), I(정산 대상)는 계산식이라 건드리지 않아요. 200줄을 넘으면 바로 윗줄 계산식을 이어 붙여요 */
function ensureFormulas_(sh, row) {
  if (row <= EXP_LAST_FORMULA) return;
  [7, 9].forEach(function (c) {
    if (sh.getRange(row, c).getFormula()) return;
    var f = sh.getRange(row - 1, c).getFormulaR1C1();
    if (f) sh.getRange(row, c).setFormulaR1C1(f);
  });
}
function writeExp_(sh, row, f, state) {
  sh.getRange(row, 1, 1, 6).setValues([[f.cat, f.title, f.bearer, f.payer, f.cur, f.amt]]);
  sh.getRange(row, 10, 1, 4).setValues([[state, f.date, f.pay, f.payDetail]]);
  if (f.memo !== undefined) sh.getRange(row, 15).setValue(f.memo);
  ensureFormulas_(sh, row);
}

function addExp_(req) {
  var f = cleanExp_(req.exp || {});
  if (!f) return { ok: false, error: 'bad_request' };
  var sh = sheet_(EXP_SHEET), row = lastExpRow_(sh) + 1;
  writeExp_(sh, row, f, autoState_(f));
  return { ok: true, row: row };
}

/* 고치거나 지우기 전에, 화면에서 본 줄이 아직 그 자리에 있는지 A·B·F로 확인해요 */
function sameRow_(sh, row, was) {
  if (!(row >= 2) || !was) return false;
  var d = sh.getRange(row, 1, 1, 6).getDisplayValues()[0], raw = sh.getRange(row, 6).getValue();
  return str_(d[0]) === str_(was.cat) && str_(d[1]) === str_(was.title) && num_(raw) === Number(was.amtN || 0);
}

function updExp_(req) {
  var f = cleanExp_(req.exp || {});
  if (!f) return { ok: false, error: 'bad_request' };
  var sh = sheet_(EXP_SHEET), row = Number(req.row);
  if (!sameRow_(sh, row, req.was)) return { ok: false, error: 'changed' };
  var now = str_(sh.getRange(row, 10).getDisplayValue());
  var state = now === '정산 완료' ? now : autoState_(f);
  writeExp_(sh, row, f, state);
  return { ok: true, row: row };
}

function delExp_(req) {
  var sh = sheet_(EXP_SHEET), row = Number(req.row);
  if (!sameRow_(sh, row, req.was)) return { ok: false, error: 'changed' };
  // 줄을 지우지 않고 값만 비워요. G·I 계산식은 남겨 둬요
  sh.getRange(row, 1, 1, 6).clearContent();
  sh.getRange(row, 8).clearContent();
  sh.getRange(row, 10, 1, 6).clearContent();
  return { ok: true };
}
