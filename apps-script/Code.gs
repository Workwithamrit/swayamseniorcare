/**
 * Swayam Senior Care - Google Sheet backend (Google Apps Script web app)
 *
 * This file is safe to share: it holds no bank details, phone numbers or customer data.
 * Your private seed data (vendors, bank details, logo, payment QR) goes in a second
 * Apps Script file called Private.gs. See apps-script/Private.example.gs and SETUP.md.
 *
 * Quick setup (full steps in SETUP.md):
 *  1) In a NEW Google Sheet: Extensions > Apps Script. Replace the default code with this file.
 *  2) Optional: add a second file Private.gs (+ > Script) with your private seed data.
 *  3) Project Settings > Script properties > add TOKEN = <a long passcode>.
 *  4) Run checkSetup, then run seed (authorise when asked).
 *  5) Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone. Copy the /exec URL.
 *  6) Open the website, paste the /exec URL and the passcode, click Connect.
 *
 * Every request must carry the TOKEN passcode, otherwise it is rejected.
 */

// Bump when SCHEMA changes; the app warns when the deployed script is older than it expects.
var API_VERSION = 19;

var SCHEMA = {
  vendors: ['id','desk','name','company','category','services','city','area','phone','kyc','active','notes','areas','r_GDA','r_GNM','r_SEMI','r_BASIC','r_ICU','r_PHYSIO','r_EQUIP','r_DIAG','r_THERAPY'],
  leads: ['id','created','name','phone','address','area','nok_name','nok_relation','nok_phone','service','shift','gender_pref','language','religion','food','expected_stay','expected_start','notes','status','age','height','weight','clinical','email','service_req','assess_at','intake_sent','intake_raw','services','source_id','priority','gender','nok_gender','nok2_name','nok2_relation','nok2_phone','nok2_gender'],
  customers: ['id','lead_id','name','phone','address','service','shift','vendor_id','eval_start','eval_days','start_date','first_days','rate_customer','rate_vendor','status','end_date','notes','nok_name','nok_relation','nok_phone','email','source_id','pinned_note','age','gender','logs_sheet','fam_link','fam_on','nok_gender','nok2_name','nok2_relation','nok2_phone','nok2_gender','cust_no','nok_login','nok2_login','nok_pass','nok2_pass','last_pdf'],
  deliveries: ['id','customer_id','date','shifts','assignment_id'],
  invoices: ['id','number','customer_id','date','due_date','type','period_from','period_to','qty','rate','amount','description','notes','order_id','lines'],
  payments: ['id','direction','customer_id','invoice_id','date','amount','ref','mode','notes','vendor_id','receipt_no','payer','voucher_no','vinv_no','vinv_date','vinv_amount','lines'],
  staff: ['id','vendor_id','name','type','gender','age','phone','alt_phone','aadhaar','address','languages','religion','food','exp_years','emergency_name','emergency_phone','status','joined','notes','photo','id_front','id_back','prof_link','prof_on','carer_id','passkey'],
  assignments: ['id','customer_id','staff_id','vendor_id','shift','start_date','end_date','rate_vendor','notes','link','link_on','interval','chart'],
  feedback: ['id','customer_id','date','source','stage','staff_id','vendor_id','r1','r2','r3','r4','r5','overall','decision','comment','action'],
  sources: ['id','created','name','channel','org','contact','phone','email','area','notes','active'],
  activities: ['id','date','ref','ref_id','kind','text','next_date'],
  orders: ['id','number','customer_id','date','start_date','end_date','closed','notes'],
  order_lines: ['id','order_id','name','service','uom','qty','rate','vendor_id','vrate','notes','offering_id','kind','units','months'],
  care_logs: ['id','customer_id','assignment_id','staff_id','kind','chart','created','edited','temp','temp_unit','pulse','rr','bp','spo2','o2','cbg','insulin','iv','po','drain','urine','notes','task','bowel','mood','appetite','sleep','mobility','signed','ettt','cline','foley','rt','stool','pos','tags','carer','intv','deleted','deleted_by'],
  vendor_offerings: ['id','vendor_id','service','name','uom','price','notes','offering_id','gst_pct','one_time_charge','valid_from','check_flag','source'],
  // Product catalogue (care services, equipment rent and sale). Lives in its own Google Sheet, see OFFERINGS_SHEET_ID.
  offerings: ['id','section','category','name','mode','unit','min_period','swayam_price','floor_price','markup_pct','selected_vendor_id','selected_vendor_price','margin_rs','margin_pct','vendor_gst_pct','notes','active','short_term_price','long_term_price','image_url'],
  // Purchase orders to vendors (one per vendor per customer order) and equipment returns
  vendor_orders: ['id','number','order_id','vendor_id','date','status','notes','lines','total'],
  returns: ['id','order_id','line_id','date','qty','balance','source','note','deposit'],
  files: ['id','owner','owner_id','name','mime','size','drive_id','created','by','notes'],
  // WhatsApp vendor queue: one requirement, many vendor messages (status Sent / Interested / Declined / No response)
  vendor_reqs: ['id','created','ref','ref_id','service','pgender','age','condition','shift','cgender','special','message','status','area'],
  outreach: ['id','req_id','vendor_id','sent_at','status','remind_on','reminded_at','updated','notes'],
  settings: ['id','json']
};

// Used only when Private.gs does not define PRIVATE_SETTINGS. Fill bank details later in the app's Settings tab.
var DEFAULT_SEED_SETTINGS = {
  company: 'Swayam Senior Care', prefix: 'SSC', dueDays: 3, evalDays: 2, firstDays: 15,
  signatory: 'Authorised signatory, Swayam Senior Care',
  bank: { name: '', bank: '', branch: '', account: '', ifsc: '', swift: '' },
  rates: { GDA: { vendor: 900, short: 1400, long: 1350 } }
};

/** Reads the optional private seed data from Private.gs, falling back to empty defaults. */
function seedData_() {
  return {
    vendors: typeof PRIVATE_VENDORS !== 'undefined' ? PRIVATE_VENDORS : [],
    settings: typeof PRIVATE_SETTINGS !== 'undefined' ? PRIVATE_SETTINGS : DEFAULT_SEED_SETTINGS,
    assets: typeof PRIVATE_ASSETS !== 'undefined' ? PRIVATE_ASSETS : {}
  };
}

/**
 * The Google Sheet that holds the data. Uses the Sheet this script was opened from
 * (Extensions > Apps Script). For a standalone script, add a Script property SHEET_ID
 * with the long id from the Sheet's URL: docs.google.com/spreadsheets/d/<SHEET_ID>/edit
 */
function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(String(id).trim());
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No Google Sheet found. Open Apps Script from Extensions > Apps Script inside the Sheet, or add a SHEET_ID script property.');
  return ss;
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet() { return out_({ ok: true, service: 'Swayam Senior Care API', version: API_VERSION }); }

/* The product catalogue is kept in its own Google Sheet (tab "offerings"). Set the script property
 * OFFERINGS_SHEET_ID to override the default below. The Google account running this script needs edit access to it. */
var OFFERINGS_SHEET_DEFAULT = '1om6xpyMk_WucE3E13faoWS8ucZ0Y3366TzFVbIxUtFs';
function offerSs_() {
  var id = PropertiesService.getScriptProperties().getProperty('OFFERINGS_SHEET_ID') || OFFERINGS_SHEET_DEFAULT;
  return SpreadsheetApp.openById(String(id).trim());
}
function sheet_(name) {
  var ss = name === 'offerings' ? offerSs_() : ss_();
  var sh = ss.getSheetByName(name), cols = SCHEMA[name];
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // plain text everywhere so dates / phone numbers are never auto-converted
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
  } else {
    // upgrade an older sheet: append any new columns at the end (never reorders existing data)
    var have = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].filter(String).length : 0;
    if (have < cols.length) {
      sh.getRange(1, have + 1, 1, cols.length - have).setValues([cols.slice(have)]).setFontWeight('bold');
      sh.getRange(1, have + 1, sh.getMaxRows(), cols.length - have).setNumberFormat('@');
    }
  }
  return sh;
}

function readAll_(name) { return readSh_(sheet_(name), SCHEMA[name]); }
function readSh_(sh, cols) {
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var vals = sh.getRange(2, 1, n, cols.length).getValues();
  return vals.map(function (r) { var o = {}; cols.forEach(function (c, i) { o[c] = r[i] === null ? '' : String(r[i]); }); return o; });
}

function upsert_(name, row) { upsertSh_(sheet_(name), SCHEMA[name], row); }
function upsertSh_(sh, cols, row) {
  var ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
  var vals = cols.map(function (c) { return row[c] === undefined || row[c] === null ? '' : String(row[c]); });
  var i = ids.indexOf(String(row.id));
  var rowNo = i >= 0 ? i + 2 : sh.getLastRow() + 1;
  sh.getRange(rowNo, 1, 1, cols.length).setNumberFormat('@').setValues([vals]);
}

function delete_(name, id) { return deleteSh_(sheet_(name), id); }
function deleteSh_(sh, id) {
  if (sh.getLastRow() < 2) return;
  var ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); });
  var i = ids.indexOf(String(id));
  if (i >= 0) { sh.deleteRow(i + 2); return true; }
  return false;
}

/* Every request writes one line to the Apps Script log (Executions, or Google Cloud Logging):
 * action, table, role, time taken and any error. Nothing is written to the Sheet for this. */
function doPost(e) {
  var t0 = Date.now(), meta = { action: '', table: '', role: '' }, res;
  try {
    var req = JSON.parse(e.postData.contents);
    meta.action = String(req.action || ''); meta.table = String(req.table || '');
    res = route_(req, meta);
  } catch (err) { res = { ok: false, error: String(err) }; }
  try {
    var line = JSON.stringify({ app: 'swayam', action: meta.action, table: meta.table, role: meta.role, ms: Date.now() - t0, ok: !!(res && res.ok), error: res && !res.ok ? String(res.error || '').slice(0, 300) : undefined });
    if (res && !res.ok) console.warn(line); else console.log(line);
  } catch (err2) { }
  return out_(res);
}

// errors seen in the apps, sent in small batches: written to the log only
function clientLog_(req) {
  (req.entries || []).slice(0, 20).forEach(function (x) {
    console.warn(JSON.stringify({ app: 'swayam-client', where: String(x.app || '').slice(0, 20), kind: String(x.kind || '').slice(0, 40), msg: String(x.msg || '').slice(0, 500), at: String(x.at || '').slice(0, 30) }));
  });
  return { ok: true };
}

/* Passcodes: TOKEN (office), CARE_TOKEN (care team), MASTER_TOKEN (owner, everything in both apps).
 * After 30 wrong passcodes in 15 minutes, every passcode sign-in pauses for 15 minutes. */
/* Sign out all devices: the Master bumps SESSION_EPOCH. Every app keeps the epoch it signed in with and
 * sends it on each request; a different epoch means that device must sign in again. */
function epoch_() { return PropertiesService.getScriptProperties().getProperty('SESSION_EPOCH') || '1'; }
function roleOf_(tok) {
  var props = PropertiesService.getScriptProperties(), m = props.getProperty('MASTER_TOKEN'), a = props.getProperty('TOKEN'), c = props.getProperty('CARE_TOKEN');
  tok = String(tok || '');
  if (!tok) return '';
  return m && tok === m ? 'master' : a && tok === a ? 'admin' : c && tok === c ? 'care' : '';
}
function route_(req, meta) {
  if (req.action && String(req.action).indexOf('carer') === 0) return carer_(req);
  if (req.action === 'family') return { ok: false, error: 'Family links have been replaced by the family sign-in. Open Swayam Care, tap "Family", and sign in with your mobile number and password. Ask Swayam Senior Care if you do not have them.' };
  if (req.action === 'nokLogin') return nokLogin_(req);
  if (req.action === 'nok' || req.action === 'nokPass') return nok_(req);
  if (req.action === 'profile') return profile_(req);
  if (req.action === 'login') return login_(req);
  if (req.action === 'clientlog') return clientLog_(req);
  var cache = CacheService.getScriptCache(), bad = +(cache.get('bad_token') || 0);
  if (bad >= 30) return { ok: false, error: 'Too many wrong passcodes. Sign-in is paused for 15 minutes.' };
  var role = roleOf_(req.token);
  meta.role = role;
  if (!role) { cache.put('bad_token', String(bad + 1), 900); return { ok: false, error: 'Wrong passcode' }; }
  if (req.epoch && String(req.epoch) !== epoch_()) return { ok: false, signedOut: true, error: 'This device was signed out by the Master. Please sign in again.' };
  // the apps' save queue: up to 25 changes in one request, applied in order (each with the same checks as on its own)
  if (req.action === 'batch') {
    var out = [];
    (req.ops || []).slice(0, 25).forEach(function (o) {
      var sub = {}; Object.keys(o || {}).forEach(function (k) { sub[k] = o[k]; });
      sub.token = req.token; sub.epoch = req.epoch;
      if (sub.action === 'batch' || String(sub.action || '').indexOf('carer') === 0) { out.push({ ok: false, error: 'Not allowed in a batch' }); return; }
      try { out.push(route_(sub, {})); } catch (err) { out.push({ ok: false, error: String(err) }); }
    });
    mirrorSoon_();
    return { ok: true, results: out };
  }
  if (req.action === 'signoutAll') {
    if (role !== 'master') return { ok: false, error: 'Only the Master can sign out all devices' };
    var ep = String(Date.now());
    PropertiesService.getScriptProperties().setProperty('SESSION_EPOCH', ep);
    console.log(JSON.stringify({ app: 'swayam', action: 'signoutAll' }));
    return { ok: true, epoch: ep };
  }
  if (role === 'care') return care_(req);
  var by = role === 'master' ? 'Master' : 'Office';
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (req.action === 'all') {
      var data = {};
      configIn_();
      moveLogs_();
      mirrorSoon_();
      custNos_();
      Object.keys(SCHEMA).forEach(function (t) { data[t] = t === 'care_logs' ? logsAll_() : t === 'staff' ? staffOut_() : t === 'customers' ? custOut_() : t === 'offerings' ? offersAll_() : readAll_(t); });
      return { ok: true, version: API_VERSION, role: role, epoch: epoch_(), data: data };
    }
    if (req.action === 'upload') return upload_(req);
    if (req.action === 'offerImgs') return offerImgs_();
    if (req.action === 'file') return fileGet_(req.id);
    if (req.action === 'trash') return trash_(req.id);
    if (req.action === 'passkeySet') return passkeySet_(req);
    if (req.action === 'passkeyUnlock') return passkeyUnlock_(req);
    if (req.action === 'nokReset') return nokReset_(req);
    if (!SCHEMA[req.table]) return { ok: false, error: 'Unknown table' };
    if (req.table === 'staff' && req.action === 'upsert') keepPasskey_(req.row);
    if (req.table === 'customers' && req.action === 'upsert') keepCust_(req.row);
    if (req.table === 'care_logs') {
      if (req.action === 'upsert') { logSave_(req.row, null, by); return { ok: true }; }
      if (req.action === 'delete') { logDelete_(req.id, req.cid, by); return { ok: true }; }
    }
    if (req.action === 'upsert') { upsert_(req.table, req.row); after_(req.table, req.row); return { ok: true }; }
    if (req.action === 'delete') { delete_(req.table, req.id); after_(req.table, null); return { ok: true }; }
    return { ok: false, error: 'Unknown action' };
  } finally { lock.releaseLock(); }
}

// after a save: keep the Config tab and the Logs Sheet's read-only tabs in step
function after_(t, row) {
  try {
    if (t === 'settings' && row && row.id === 'main') { configOut_(JSON.parse(row.json || '{}')); mirror_(); }
    if (t === 'customers' || t === 'staff' || t === 'assignments') { PropertiesService.getScriptProperties().setProperty('MIRROR_DIRTY', '1'); mirrorSoon_(); }
  } catch (err) { console.warn(JSON.stringify({ app: 'swayam', sync: t, error: String(err) })); }
}

/* ---------- care team (CARE_TOKEN) ----------
 * The Swayam Care app's care-team sign-in uses a second passcode, the CARE_TOKEN script property.
 * With it the script sends only care data (no orders, invoices, payments, rates, bank details or
 * leads that are not customers) and accepts only care changes.
 */
var CARE_CUST_EDIT = ['phone', 'address', 'nok_name', 'nok_relation', 'nok_phone', 'nok_gender', 'nok2_name', 'nok2_relation', 'nok2_phone', 'nok2_gender', 'pinned_note', 'age', 'gender'];
var CARE_SETTINGS = ['company', 'prefix', 'chartStart', 'ranges', 'icuLines', 'waBiz', 'waMsg', 'yearStart', 'careUrl', 'officeUrl'];
function pick_(o, keys) { var r = {}; keys.forEach(function (k) { if (o[k] !== undefined) r[k] = o[k]; }); return r; }
function careData_() {
  var cs = custOut_().map(function (c) { var x = {}; Object.keys(c).forEach(function (k) { if (k !== 'rate_customer' && k !== 'rate_vendor') x[k] = c[k]; }); return x; });
  var lids = {}; cs.forEach(function (c) { if (c.lead_id) lids[c.lead_id] = 1; });
  var cfg = cfg_(), data = {};
  Object.keys(SCHEMA).forEach(function (t) { data[t] = []; });
  data.customers = cs;
  data.leads = readAll_('leads').filter(function (l) { return lids[l.id]; });
  data.staff = staffOut_();
  data.assignments = readAll_('assignments').map(function (a) { a.rate_vendor = ''; return a; });
  data.care_logs = logsAll_();
  data.files = readAll_('files');
  data.offerings = careOffers_();
  data.vendors = readAll_('vendors').map(function (v) { return { id: v.id, name: v.name, company: v.company, active: v.active }; });
  data.settings = [{ id: 'main', json: JSON.stringify(pick_(cfg, CARE_SETTINGS)) }].concat(readAll_('settings').filter(function (r) { return String(r.id).indexOf('asset:logo:') === 0; }));
  return data;
}
// the catalogue must never stop the app from loading: if the Offerings sheet cannot be opened, send an empty list
function offersAll_() {
  try { return readAll_('offerings'); } catch (err) { console.warn(JSON.stringify({ app: 'swayam', offerings: String(err).slice(0, 200) })); return []; }
}
// care team: names, sections and photos only. No prices, margins or vendor details.
function careOffers_() {
  return offersAll_().filter(function (o) { return o.active !== 'No'; }).map(function (o) {
    return { id: o.id, section: o.section, category: o.category, name: o.name, mode: o.mode, unit: o.unit, image_url: o.image_url, active: o.active };
  });
}
// all catalogue photos in one request (id -> data URL), so the app does not fetch them one at a time
function offerImgs_() {
  var out = {};
  offersAll_().forEach(function (o) {
    var m = String(o.image_url || '').match(/\/d\/([\w-]{10,})|[?&]id=([\w-]{10,})/), id = m ? (m[1] || m[2]) : '';
    if (!id || out[id]) return;
    try { var b = DriveApp.getFileById(id).getBlob(); out[id] = 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()); } catch (e) { }
  });
  return { ok: true, imgs: out };
}
function care_(req) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (req.action === 'all') { configIn_(); moveLogs_(); return { ok: true, version: API_VERSION, role: 'care', epoch: epoch_(), data: careData_() }; }
    if (req.action === 'upload') return upload_(req);
    if (req.action === 'offerImgs') return offerImgs_();
    if (req.action === 'file') return fileGet_(req.id);
    if (req.action === 'trash') return trash_(req.id);
    var t = req.table, row = req.row || {};
    if (req.action === 'upsert') {
      if (t === 'care_logs') { logSave_(row, null, 'Care team'); return { ok: true }; }
      if (t === 'staff') keepPasskey_(row);
      if (t === 'staff' || t === 'files') { upsert_(t, row); after_(t, row); return { ok: true }; }
      if (t === 'customers') {
        var c = readAll_('customers').filter(function (x) { return x.id === row.id; })[0];
        if (!c) return { ok: false, error: 'The care team cannot add customers' };
        CARE_CUST_EDIT.forEach(function (k) { if (row[k] !== undefined) c[k] = row[k]; });
        upsert_('customers', c); after_('customers', c); return { ok: true };
      }
      if (t === 'assignments') {
        var cur = readAll_('assignments').filter(function (x) { return x.id === row.id; })[0];
        var merged = {}; Object.keys(cur || {}).forEach(function (k) { merged[k] = cur[k]; });
        Object.keys(row).forEach(function (k) { merged[k] = row[k]; });
        merged.rate_vendor = cur ? cur.rate_vendor : ''; // a blank rate falls back to the customer's vendor rate
        upsert_('assignments', merged); after_('assignments', merged); return { ok: true };
      }
    }
    if (req.action === 'delete') {
      if (t === 'care_logs') { logDelete_(req.id, req.cid, 'Care team'); return { ok: true }; }
      if (t === 'files') { delete_('files', req.id); return { ok: true }; }
    }
    return { ok: false, error: 'Not allowed for the care team' };
  } finally { lock.releaseLock(); }
}

/* ---------- carer sign-in (Swayam Care app) ----------
 * Username: the carer's mobile number. Passkey: the last 4 digits of their Carer ID followed by
 * the last 4 digits of the patient's mobile number. A match opens that duty's carer chart (the
 * same secret as the duty's carer link, so switching the link off also stops the sign-in).
 * Five wrong tries lock that mobile number for 15 minutes.
 */
function digits_(s) { return String(s || '').replace(/\D/g, ''); }
// first half of the passkey: last 4 Aadhaar digits (the Carer ID's digits when no Aadhaar is saved)
function key4_(s) { var a = digits_(s.aadhaar); if (a.length === 12) return a.slice(-4); var c = digits_(s.carer_id); return c.length >= 4 ? c.slice(-4) : ''; }
function hashKey_(id, pass) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(id) + ':' + String(pass))); }
// the passkey hash never leaves the script: the apps only see 'set' or ''
function staffOut_() { return readAll_('staff').map(function (s) { s.passkey = s.passkey ? 'set' : ''; return s; }); }
function keepPasskey_(row) { var cur = row && row.id ? readAll_('staff').filter(function (x) { return x.id === row.id; })[0] : null; row.passkey = cur ? cur.passkey : ''; }

/* Office or Master only: give a carer a new random 8-digit passkey (shown once, to send to the carer),
 * set a passkey the office chooses (mode 'choose', 8 digits), or go back to the Aadhaar + patient mobile rule. Either way the 15-minute lock on their mobile is cleared. */
function passkeySet_(req) {
  var st = readAll_('staff').filter(function (x) { return x.id === req.staff_id; })[0];
  if (!st) return { ok: false, error: 'Carer not found' };
  var pass = '';
  if (req.mode === 'rule') st.passkey = '';
  else if (req.mode === 'choose') {
    pass = digits_(req.pass);
    if (pass.length !== 8 || String(req.pass).trim() !== pass) return { ok: false, error: 'The passkey must be exactly 8 digits' };
    st.passkey = hashKey_(st.id, pass);
  } else { pass = String(10000000 + Math.floor(Math.random() * 90000000)); st.passkey = hashKey_(st.id, pass); }
  upsert_('staff', st);
  CacheService.getScriptCache().remove('login_' + digits_(st.phone).slice(-10));
  return { ok: true, pass: pass };
}
function passkeyUnlock_(req) {
  var st = readAll_('staff').filter(function (x) { return x.id === req.staff_id; })[0];
  if (!st) return { ok: false, error: 'Carer not found' };
  CacheService.getScriptCache().remove('login_' + digits_(st.phone).slice(-10));
  return { ok: true };
}
function login_(req) {
  var ph = digits_(req.phone).slice(-10), pass = digits_(req.pass);
  if (ph.length !== 10 || pass.length !== 8) return { ok: false, error: 'Enter your 10-digit mobile number and the 8-digit passkey' };
  var cache = CacheService.getScriptCache(), key = 'login_' + ph, tries = +(cache.get(key) || 0);
  if (tries >= 5) return { ok: false, error: 'Too many wrong tries. Please wait 15 minutes, or call the Swayam office.' };
  var wrong = function () { cache.put(key, String(tries + 1), 900); return { ok: false, error: 'Mobile number or passkey is wrong' + (tries + 1 >= 5 ? '. Sign-in is now locked for 15 minutes.' : ' (' + (4 - tries) + ' tries left)') }; };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    var sts = readAll_('staff').filter(function (s) { return s.status !== 'Inactive' && digits_(s.phone).slice(-10) === ph && (s.passkey || key4_(s)); });
    var cs = {}; readAll_('customers').forEach(function (c) { cs[c.id] = c; });
    var duties = [], off = false;
    readAll_('assignments').forEach(function (a) {
      if (a.end_date && a.end_date < today) return;
      var st = sts.filter(function (s) { return s.id === a.staff_id; })[0], c = cs[a.customer_id];
      if (!st || !c || (!st.passkey && digits_(c.phone).length < 4)) return;
      if (st.passkey ? st.passkey !== hashKey_(st.id, pass) : key4_(st) + digits_(c.phone).slice(-4) !== pass) return;
      if (a.link && a.link_on !== 'Yes') { off = true; return; }
      if (!a.link) { a.link = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); a.link_on = 'Yes'; a.interval = a.interval || '2'; a.chart = a.chart || 'daily'; upsert_('assignments', a); }
      duties.push({ id: a.id, link: a.link, patient: c.name || '', shift: a.shift || '', start_date: a.start_date || '', carer: st.name || '' });
    });
    if (!duties.length) {
      if (off) return { ok: false, error: 'Your access to this patient has been switched off. Please call the Swayam office.' };
      return wrong();
    }
    cache.remove(key);
    return { ok: true, epoch: epoch_(), duties: duties };
  } finally { lock.releaseLock(); }
}

/* One carer entry. The time is when the carer tapped (sent by the app's save queue), but only if it is
 * between 10 minutes before and 2 minutes after the script's own clock; otherwise the script's time is
 * used, so a wrong phone clock cannot backdate an entry. */
function tapTime_(at) {
  var now = Date.now(), t = Date.parse(at || '');
  return new Date(t && t >= now - 600000 && t <= now + 120000 ? t : now).toISOString();
}
function carerSaveOne_(row, at, a, c, st, logs) {
  var cur = row.id ? logs.filter(function (x) { return x.id === row.id; })[0] : null, t = tapTime_(at);
  if (cur && cur.assignment_id !== a.id) return { ok: false, error: 'You can only edit your own entries' };
  delete row.deleted; delete row.deleted_by;
  row.customer_id = a.customer_id; row.assignment_id = a.id; row.staff_id = a.staff_id; row.carer = st.name || '';
  if (cur) { row.created = cur.created; row.edited = t; } else { row.id = row.id || Utilities.getUuid(); row.created = t; row.edited = ''; }
  logSave_(row, c, st.name || 'Carer');
  if (cur) logs[logs.indexOf(cur)] = row; else logs.push(row);
  return { ok: true, row: row };
}
function carerDelOne_(id, a, c, st, logs, strict) {
  var d = logs.filter(function (x) { return x.id === id; })[0];
  if (!d) return strict ? { ok: false, error: 'Entry not found' } : { ok: true }; // already removed: nothing to do
  if (d.assignment_id !== a.id || (d.kind !== 'task' && d.kind !== 'turn')) return { ok: false, error: 'Only your own checklist ticks and turns can be removed' };
  logDelete_(d.id, c.id, st.name || 'Carer');
  logs.splice(logs.indexOf(d), 1);
  return { ok: true };
}

/* ---------- carer links ----------
 * A carer gets a private link for one duty (assignment). The link's secret opens only that
 * patient's chart: it can read the patient's name, age, gender and next of kin, read the care logs
 * of that patient, and add or edit care logs. It cannot see anything else. Timestamps are set here,
 * on the server, so they show when the record was really created. Turn a link off in the app.
 */
function carer_(req) {
  var link = String(req.link || '');
  if (link.length < 20) return { ok: false, error: 'This link is not valid' };
  if (req.epoch && String(req.epoch) !== epoch_()) return { ok: false, signedOut: true, error: 'You were signed out by the Swayam office. Please sign in again.' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var a = readAll_('assignments').filter(function (x) { return x.link === link; })[0];
    if (!a || a.link_on !== 'Yes') return { ok: false, error: 'This carer link has been switched off. Please contact Swayam Senior Care.' };
    if (a.end_date && a.end_date < Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd')) return { ok: false, error: 'This duty has ended. Please contact Swayam Senior Care.' };
    var c = readAll_('customers').filter(function (x) { return x.id === a.customer_id; })[0] || {};
    var l = readAll_('leads').filter(function (x) { return x.id === c.lead_id; })[0] || {};
    var st = readAll_('staff').filter(function (x) { return x.id === a.staff_id; })[0] || {};
    var now = new Date().toISOString();
    if (req.action === 'carer') {
      var since = new Date(Date.now() - 62 * 864e5).toISOString();
      var logs = logsOf_(c).filter(function (x) { return x.created >= since; });
      var cfg = cfg_(), logo = logo_();
      return { ok: true, version: API_VERSION, epoch: epoch_(), now: now, ranges: cfg.ranges || null, icuLines: cfg.icuLines || null,
        patient: { name: c.name || '', age: c.age || l.age || '', gender: c.gender || l.gender || '', nok_name: c.nok_name || l.nok_name || '', nok_phone: c.nok_phone || l.nok_phone || '', nok2_name: c.nok2_name || l.nok2_name || '', nok2_phone: c.nok2_phone || l.nok2_phone || '', clinical: l.clinical || '', last_pdf: c.last_pdf || '' },
        carer: { name: st.name || '', type: st.type || '' },
        profile: carerProfileOut_(st),
        duty: { id: a.id, shift: a.shift, interval: a.interval || '2', chart: a.chart || 'daily', start_date: a.start_date, end_date: a.end_date },
        company: cfg.company || '', chartStart: cfg.chartStart || 9, waBiz: cfg.waBiz !== false, logo: logo, logs: logs, push: pushWeb_() };
    }
    // reminders: this phone's push address for this duty (at most 3 phones per duty)
    if (req.action === 'carerPush') {
      var tk = String(req.token || '').slice(0, 400);
      if (tk.length < 20) return { ok: false, error: 'No push address' };
      var pk = 'PUSH_' + a.id, P = PropertiesService.getScriptProperties(), list = [];
      try { list = JSON.parse(P.getProperty(pk) || '[]'); } catch (e) { }
      list = [tk].concat(list.filter(function (x) { return x !== tk; })).slice(0, 3);
      P.setProperty(pk, JSON.stringify(list));
      return { ok: true };
    }
    if (req.action === 'carerSave') return carerSaveOne_(req.row || {}, '', a, c, st, logsOf_(c));
    // the app's save queue: several entries in one request, in the order they were made
    if (req.action === 'carerBatch') {
      var logs = logsOf_(c), res = [];
      (req.ops || []).slice(0, 25).forEach(function (o) {
        try {
          if (o.op === 'save') res.push(carerSaveOne_(o.row || {}, o.at, a, c, st, logs));
          else if (o.op === 'del') res.push(carerDelOne_(o.id, a, c, st, logs));
          else res.push({ ok: false, error: 'Unknown change' });
        } catch (err) { res.push({ ok: false, error: String(err) }); }
      });
      return { ok: true, results: res };
    }
    if (req.action === 'carerProfile') {
      var cur2 = readAll_('staff').filter(function (x) { return x.id === a.staff_id; })[0];
      if (!cur2) return { ok: false, error: 'Carer not found' };
      var p = req.profile || {};
      CARER_EDIT.forEach(function (k) { if (p[k] !== undefined) cur2[k] = String(p[k]).slice(0, 300); });
      if (req.photo) {
        var u = upload_({ owner: 'staff', owner_id: cur2.id, owner_name: cur2.name, name: 'photo-' + cur2.name + '.jpg', mime: req.photo_mime || 'image/jpeg', data: req.photo });
        if (cur2.photo) { try { trash_(cur2.photo); } catch (e) { } }
        cur2.photo = u.drive_id;
      }
      upsert_('staff', cur2); after_('staff', cur2);
      return { ok: true, profile: carerProfileOut_(cur2) };
    }
    // the PDF a carer sent to the family: the next PDF starts from here ("everything since the last PDF")
    if (req.action === 'carerPdf') {
      var lp = req.pdf || {}, rec = { at: now, from: String(lp.from || '').slice(0, 10), to: String(lp.to || '').slice(0, 10), days: (lp.days || []).slice(0, 31).map(String),
        secs: (lp.secs || []).slice(0, 5).map(String), by: st.name || '' };
      var c2 = readAll_('customers').filter(function (x) { return x.id === c.id; })[0];
      if (c2) { c2.last_pdf = JSON.stringify(rec); upsert_('customers', c2); }
      return { ok: true, last_pdf: JSON.stringify(rec) };
    }
    if (req.action === 'carerDelete') return carerDelOne_(req.id, a, c, st, logsOf_(c), true);
    return { ok: false, error: 'Unknown action' };
  } finally { lock.releaseLock(); }
}


// a carer can change these on their own profile; mobile and Aadhaar stay with the office (sign-in uses them)
var CARER_EDIT = ['alt_phone', 'address', 'languages', 'food', 'emergency_name', 'emergency_phone'];
function carerProfileOut_(st) {
  var o = { name: st.name || '', type: st.type || '', gender: st.gender || '', phone: st.phone || '', carer_id: st.carer_id || '', photo: st.photo ? dataUrl_(st.photo) : '' };
  CARER_EDIT.forEach(function (k) { o[k] = st[k] || ''; });
  return o;
}

/* ---------- customer numbers ----------
 * Every customer gets a visible number, <prefix>-CU-0001, shown on the customer page and on invoices
 * and receipts. Its last 4 digits are half of the family's first password. The office app gives new
 * customers the next number; this fills in any customer that has none (oldest service start first).
 */
function custNo_(n, cfg) { return String((cfg || cfg_()).prefix || 'SSC') + '-CU-' + ('000' + n).slice(-4); }
function custNoMax_(cs) { var m = 0; cs.forEach(function (c) { var d = +(String(c.cust_no || '').match(/(\d+)\s*$/) || [0, 0])[1]; if (d > m) m = d; }); return m; }
function custNos_() {
  var sh = sheet_('customers'), cols = SCHEMA.customers, cs = readSh_(sh, cols), todo = cs.filter(function (c) { return c.id && !c.cust_no; });
  if (!todo.length) return;
  var cfg = cfg_(), n = custNoMax_(cs), col = cols.indexOf('cust_no') + 1;
  todo.sort(function (x, y) { var a = x.start_date || x.eval_start || '9', b = y.start_date || y.eval_start || '9'; return a < b ? -1 : a > b ? 1 : (x.id < y.id ? -1 : 1); });
  var ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); });
  todo.forEach(function (c) { var i = ids.indexOf(c.id); if (i >= 0) sh.getRange(i + 2, col).setValue(custNo_(++n, cfg)); });
}
// the family passwords never leave the script: the apps only see 'set' (changed by the family) or ''
function custOut_() { return readAll_('customers').map(function (c) { c.nok_pass = c.nok_pass ? 'set' : ''; c.nok2_pass = c.nok2_pass ? 'set' : ''; return c; }); }
// an office save keeps what only the script writes (family passwords, last PDF sent) and the customer number
function keepCust_(row) {
  if (!row) return;
  var all = readAll_('customers'), cur = row.id ? all.filter(function (x) { return x.id === row.id; })[0] : null;
  row.nok_pass = cur ? cur.nok_pass : ''; row.nok2_pass = cur ? cur.nok2_pass : ''; row.last_pdf = cur ? cur.last_pdf : (row.last_pdf || '');
  if (cur && cur.cust_no) row.cust_no = cur.cust_no;
  else if (!row.cust_no || all.some(function (x) { return x.id !== row.id && x.cust_no === row.cust_no; })) row.cust_no = custNo_(custNoMax_(all) + 1);
}

/* ---------- family (NOK) sign-in ----------
 * Replaces the old family link. The office turns on a login for NOK 1 and / or NOK 2 of a customer.
 * Username: the NOK's mobile number. First password (8 digits): the last 4 digits of the NOK's mobile
 * number, then the last 4 digits of the customer number (NOK 98765 01234 and SSC-CU-0007 give 12340007).
 * The family can change it in the app; the office can reset it to the first password.
 * A login stops when it is switched off, when the customer is Closed, or when the Master signs out all
 * devices. Five wrong tries lock that mobile number for 15 minutes. It is read-only.
 */
function nokPhone_(c, l, n) { return n === 2 ? (c.nok2_phone || l.nok2_phone || '') : (c.nok_phone || l.nok_phone || ''); }
function nokName_(c, l, n) { return n === 2 ? (c.nok2_name || l.nok2_name || '') : (c.nok_name || l.nok_name || ''); }
function nokRule_(c, l, n) { var p = digits_(nokPhone_(c, l, n)), k = digits_(c.cust_no); return p.length >= 4 && k.length >= 4 ? p.slice(-4) + k.slice(-4) : ''; }
function nokHash_(c, l, n) { var h = n === 2 ? c.nok2_pass : c.nok_pass; if (h) return h; var r = nokRule_(c, l, n); return r ? hashKey_(c.id + ':' + n, r) : ''; }
function nokSecret_() {
  var P = PropertiesService.getScriptProperties(), s = P.getProperty('NOK_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); P.setProperty('NOK_SECRET', s); }
  return s;
}
// a sign-in token for one customer and NOK; it stops working when the password, the number or the epoch changes
function nokTok_(c, l, n) {
  var sig = Utilities.computeHmacSha256Signature([c.id, n, nokHash_(c, l, n), digits_(nokPhone_(c, l, n)).slice(-10), epoch_()].join('|'), nokSecret_());
  return c.id + '.' + n + '.' + Utilities.base64EncodeWebSafe(sig).replace(/=+$/, '');
}
function nokOn_(c, n) { return (n === 2 ? c.nok2_login : c.nok_login) === 'Yes' && c.status !== 'Closed'; }
function nokLogin_(req) {
  var ph = digits_(req.phone).slice(-10), pass = digits_(req.pass);
  if (ph.length !== 10 || pass.length !== 8) return { ok: false, error: 'Enter your 10-digit mobile number and the 8-digit password' };
  var cache = CacheService.getScriptCache(), key = 'nlogin_' + ph, tries = +(cache.get(key) || 0);
  if (tries >= 5) return { ok: false, error: 'Too many wrong tries. Please wait 15 minutes, or call Swayam Senior Care.' };
  var mine = nokAll_(ph), pats = [], off = false, rule = false, hit = false;
  mine.forEach(function (x) {
    var h = nokHash_(x.c, x.l, x.n);
    if (!h || h !== hashKey_(x.c.id + ':' + x.n, pass)) return;
    if (!nokOn_(x.c, x.n)) { off = true; return; }
    hit = true; if (!(x.n === 2 ? x.c.nok2_pass : x.c.nok_pass)) rule = true;
  });
  // one family member who looks after two patients (both parents) signs in once and sees both
  if (hit) pats = nokPats_(mine);
  if (!pats.length) {
    if (off) return { ok: false, error: 'Your family login has been switched off. Please call Swayam Senior Care.' };
    cache.put(key, String(tries + 1), 900);
    return { ok: false, error: 'Mobile number or password is wrong' + (tries + 1 >= 5 ? '. Sign-in is now locked for 15 minutes.' : ' (' + (4 - tries) + ' tries left)') };
  }
  cache.remove(key);
  return { ok: true, epoch: epoch_(), pats: pats, firstPass: rule };
}
// every customer where this mobile number is NOK 1 or NOK 2
function nokAll_(ph) {
  var ls = {}, out = []; readAll_('leads').forEach(function (l) { ls[l.id] = l; });
  readAll_('customers').forEach(function (c) { var l = ls[c.lead_id] || {}; [1, 2].forEach(function (n) { if (digits_(nokPhone_(c, l, n)).slice(-10) === ph) out.push({ c: c, l: l, n: n }); }); });
  return out;
}
function nokPats_(mine) {
  return mine.filter(function (x) { return nokOn_(x.c, x.n); }).map(function (x) { return { cid: x.c.id, n: x.n, name: x.c.name || '', nok: nokName_(x.c, x.l, x.n), tok: nokTok_(x.c, x.l, x.n) }; });
}
function nokAuth_(tok) {
  var p = String(tok || '').split('.');
  if (p.length !== 3) return { err: 'Please sign in again.' };
  var c = readAll_('customers').filter(function (x) { return x.id === p[0]; })[0], n = +p[1];
  if (!c || (n !== 1 && n !== 2)) return { err: 'Please sign in again.' };
  var l = readAll_('leads').filter(function (x) { return x.id === c.lead_id; })[0] || {};
  if (nokTok_(c, l, n) !== String(tok)) return { err: 'Your password or sign-in has changed. Please sign in again.', out: true };
  if (!nokOn_(c, n)) return { err: 'Your family login has been switched off. Please call Swayam Senior Care.', out: true };
  return { c: c, l: l, n: n };
}
function nok_(req) {
  var A = nokAuth_(req.tok);
  if (A.err) return { ok: false, signedOut: !!A.out, error: A.err };
  var c = A.c, l = A.l, n = A.n;
  if (req.action === 'nokPass') {
    var old = digits_(req.old), np = digits_(req.pass);
    if (hashKey_(c.id + ':' + n, old) !== nokHash_(c, l, n)) return { ok: false, error: 'The current password is wrong' };
    if (np.length !== 8 || String(req.pass).trim() !== np) return { ok: false, error: 'The new password must be exactly 8 digits' };
    // the new password is for this mobile number: every patient it signs in to gets it
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      var mine = nokAll_(digits_(nokPhone_(c, l, n)).slice(-10));
      mine.forEach(function (x) { if (!nokOn_(x.c, x.n)) return; x.c[x.n === 2 ? 'nok2_pass' : 'nok_pass'] = hashKey_(x.c.id + ':' + x.n, np); upsert_('customers', x.c); });
      return { ok: true, pats: nokPats_(mine) };
    } finally { lock.releaseLock(); }
  }
  var cfg = cfg_(), today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var since = new Date(Date.now() - 29 * 864e5).toISOString();
  var as = readAll_('assignments').filter(function (x) { return x.customer_id === c.id; })
    .sort(function (x, y) { return (x.end_date ? 1 : 0) - (y.end_date ? 1 : 0) || (x.start_date < y.start_date ? 1 : -1); });
  var a = as[0] || {}, sts = {}; readAll_('staff').forEach(function (s) { sts[s.id] = s; });
  // carers on duty now (or the last one): no Aadhaar, address or ID images
  var on = as.filter(function (x) { return x.start_date <= today && (!x.end_date || x.end_date >= today); });
  var carers = (on.length ? on : as.slice(0, 1)).map(function (x) {
    var s = sts[x.staff_id] || {};
    return { name: s.name || '', type: s.type || '', gender: s.gender || '', age: s.age || '', phone: s.phone || '', carer_id: s.carer_id || '', languages: s.languages || '',
      food: s.food || '', religion: s.religion || '', exp_years: s.exp_years || '', photo: s.photo ? dataUrl_(s.photo) : '', shift: x.shift || '', start_date: x.start_date || '', end_date: x.end_date || '', current: on.indexOf(x) >= 0 };
  });
  // billing for this customer only: no rates paid to vendors, vendor names or internal notes
  var clean = function (i) {
    var o = pick_(i, ['id', 'number', 'customer_id', 'date', 'due_date', 'type', 'period_from', 'period_to', 'qty', 'rate', 'amount', 'description', 'order_id']), L = [];
    try { L = JSON.parse(i.lines || '[]') || []; } catch (e) { }
    o.lines = L.length ? JSON.stringify(L.map(function (x) { return pick_(x, ['name', 'service', 'uom', 'qty', 'rate']); })) : '';
    return o;
  };
  var invs = readAll_('invoices').filter(function (i) { return i.customer_id === c.id; }).map(clean);
  var pays = readAll_('payments').filter(function (p) { return p.direction === 'IN' && p.customer_id === c.id; })
    .map(function (p) { return pick_(p, ['id', 'direction', 'customer_id', 'invoice_id', 'date', 'amount', 'ref', 'mode', 'receipt_no', 'payer']); });
  var ords = readAll_('orders').filter(function (o) { return o.customer_id === c.id; }).map(function (o) { return pick_(o, ['id', 'number', 'customer_id', 'date', 'start_date', 'end_date', 'closed']); });
  var qr = readAll_('settings').filter(function (r) { return String(r.id).indexOf('asset:qr:') === 0; })
    .sort(function (x, y) { return +x.id.split(':')[2] - +y.id.split(':')[2]; }).map(function (r) { return r.json; }).join('');
  return { ok: true, version: API_VERSION, now: new Date().toISOString(), ranges: cfg.ranges || null, icuLines: cfg.icuLines || null,
    patient: { id: c.id, cust_no: c.cust_no || '', name: c.name || '', age: c.age || l.age || '', gender: c.gender || l.gender || '', phone: c.phone || '', address: c.address || '',
      nok_name: c.nok_name || l.nok_name || '', nok_phone: c.nok_phone || l.nok_phone || '', nok2_name: c.nok2_name || l.nok2_name || '', nok2_phone: c.nok2_phone || l.nok2_phone || '',
      status: c.status || '', start_date: c.start_date || '', eval_start: c.eval_start || '', end_date: c.end_date || '', service: c.service || '', shift: c.shift || '' },
    me: { n: n, name: nokName_(c, l, n), phone: nokPhone_(c, l, n), firstPass: !(n === 2 ? c.nok2_pass : c.nok_pass) },
    carer: { name: (carers[0] || {}).name || '' }, carers: carers, duty: { id: a.id || '', interval: a.interval || '2', chart: a.chart || 'daily' },
    company: cfg.company || '', chartStart: cfg.chartStart || 9, waBiz: cfg.waBiz !== false, logo: logo_(), qr: qr,
    biz: pick_(cfg, ['company', 'address', 'contact', 'signatory', 'bank', 'prefix', 'dueDays']),
    invoices: invs, payments: pays, orders: ords,
    logs: logsOf_(c, cfg).filter(function (x) { return x.created >= since; }) };
}
// Office or Master: the family's password goes back to the first password (NOK mobile last 4 + customer number last 4)
function nokReset_(req) {
  var n = +req.n, c = readAll_('customers').filter(function (x) { return x.id === req.customer_id; })[0];
  if (!c || (n !== 1 && n !== 2)) return { ok: false, error: 'Customer not found' };
  var l = readAll_('leads').filter(function (x) { return x.id === c.lead_id; })[0] || {};
  c[n === 2 ? 'nok2_pass' : 'nok_pass'] = '';
  upsert_('customers', c);
  CacheService.getScriptCache().remove('nlogin_' + digits_(nokPhone_(c, l, n)).slice(-10));
  return { ok: true };
}
function cfg_() {
  var main = readAll_('settings').filter(function (r) { return r.id === 'main'; })[0];
  return main && main.json ? JSON.parse(main.json) : {};
}
function logo_() {
  return readAll_('settings').filter(function (r) { return String(r.id).indexOf('asset:logo:') === 0; })
    .sort(function (x, y) { return +x.id.split(':')[2] - +y.id.split(':')[2]; }).map(function (r) { return r.json; }).join('');
}

/* ---------- care logs in their own Google Sheet ----------
 * Settings > Care logs Sheet (or a customer's own "Care log Sheet") names the spreadsheet.
 * Each customer gets one tab there, named after them; the _index tab maps customer id to tab,
 * so a renamed customer keeps their tab. Without a logs Sheet, logs stay in the care_logs tab here.
 */
function sheetId_(s) { var m = String(s || '').match(/\/d\/([a-zA-Z0-9_-]{20,})/); return m ? m[1] : String(s || '').trim(); }
var BOOKS_ = {};
function book_(id) { if (!BOOKS_[id]) BOOKS_[id] = SpreadsheetApp.openById(id); return BOOKS_[id]; }
function logsBookId_(c, cfg) { return sheetId_(c.logs_sheet || (cfg || cfg_()).logsSheet || ''); }
function tabCols_(sh, cols) {
  var have = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].filter(String).length : 0;
  if (have < cols.length) {
    sh.getRange(1, have + 1, 1, cols.length - have).setValues([cols.slice(have)]).setFontWeight('bold');
    sh.getRange(1, have + 1, sh.getMaxRows(), cols.length - have).setNumberFormat('@');
  }
  return sh;
}
function indexOf_(bk) {
  var sh = bk.getSheetByName('_index');
  if (!sh) { sh = bk.insertSheet('_index'); sh.setFrozenRows(1); }
  return tabCols_(sh, ['id', 'tab', 'name']);
}
// the customer's tab in a logs book (created on first use when make is true)
function logTab_(bk, c, make) {
  var ix = indexOf_(bk), rows = readSh_(ix, ['id', 'tab', 'name']), r = rows.filter(function (x) { return x.id === c.id; })[0];
  if (r && bk.getSheetByName(r.tab)) return bk.getSheetByName(r.tab);
  if (!make) return null;
  var base = String(c.name || 'Customer').replace(/[\[\]\*\/\\?:]/g, ' ').trim().slice(0, 90) || 'Customer', name = base, k = 2;
  while (bk.getSheetByName(name)) name = base + ' (' + (k++) + ')';
  var sh = bk.insertSheet(name); sh.setFrozenRows(1);
  sh.getRange(1, 1, sh.getMaxRows(), SCHEMA.care_logs.length).setNumberFormat('@');
  tabCols_(sh, SCHEMA.care_logs);
  upsertSh_(ix, ['id', 'tab', 'name'], { id: c.id, tab: name, name: c.name || '' });
  return sh;
}
function custOf_(id) { return readAll_('customers').filter(function (x) { return x.id === id; })[0] || { id: id }; }
function logsOf_(c, cfg) {
  var id = logsBookId_(c, cfg), here = readAll_('care_logs').filter(function (x) { return x.customer_id === c.id; });
  var sh = id ? logTab_(book_(id), c, false) : null;
  return here.concat(sh ? readSh_(tabCols_(sh, SCHEMA.care_logs), SCHEMA.care_logs) : []).filter(live_);
}
function logsAll_() {
  var cfg = cfg_(), out = readAll_('care_logs');
  readAll_('customers').forEach(function (c) {
    var id = logsBookId_(c, cfg); if (!id) return;
    var sh = logTab_(book_(id), c, false);
    if (sh) out = out.concat(readSh_(tabCols_(sh, SCHEMA.care_logs), SCHEMA.care_logs));
  });
  return out.filter(live_);
}
function live_(x) { return !x.deleted; }
function rowById_(sh, cols, id) { return readSh_(sh, cols).filter(function (x) { return x.id === String(id); })[0] || null; }

/* Every create, edit and delete of a care entry adds a row to the Audit tab of the Sheet that
 * holds that customer's logs (the logs Sheet, or this Sheet when there is none). Deletes are soft:
 * the row stays in the customer's tab with a deleted time, and the app hides it. */
var AUDIT_COLS = ['time', 'customer_id', 'customer', 'entry_id', 'kind', 'action', 'by', 'changes'];
var AUDIT_SKIP = { id: 1, customer_id: 1, assignment_id: 1, staff_id: 1, created: 1, edited: 1, carer: 1, deleted: 1, deleted_by: 1 };
function diff_(a, b) {
  var out = [];
  SCHEMA.care_logs.forEach(function (k) {
    if (AUDIT_SKIP[k]) return;
    var x = a ? String(a[k] == null ? '' : a[k]) : '', y = String(b[k] == null ? '' : b[k]);
    if (x !== y) out.push(a ? k + ': ' + (x || '–') + ' → ' + (y || '–') : k + ': ' + y);
  });
  return out.join('; ');
}
function audit_(c, row, action, by, changes) {
  var id = logsBookId_(c), bk = id ? book_(id) : ss_(), sh = bk.getSheetByName('Audit');
  if (!sh) { sh = bk.insertSheet('Audit'); sh.setFrozenRows(1); sh.getRange(1, 1, sh.getMaxRows(), AUDIT_COLS.length).setNumberFormat('@'); }
  tabCols_(sh, AUDIT_COLS);
  sh.getRange(sh.getLastRow() + 1, 1, 1, AUDIT_COLS.length).setNumberFormat('@')
    .setValues([[new Date().toISOString(), c.id || '', c.name || '', row.id || '', row.kind || '', action, by || '', changes || '']]);
}
function logSave_(row, c, by) {
  c = c || custOf_(row.customer_id);
  var id = logsBookId_(c), cur;
  if (!id) { cur = rowById_(sheet_('care_logs'), SCHEMA.care_logs, row.id); upsert_('care_logs', row); }
  else {
    var sh = tabCols_(logTab_(book_(id), c, true), SCHEMA.care_logs);
    cur = rowById_(sh, SCHEMA.care_logs, row.id) || rowById_(sheet_('care_logs'), SCHEMA.care_logs, row.id);
    upsertSh_(sh, SCHEMA.care_logs, row);
    delete_('care_logs', row.id); // an entry first saved here moves to the logs Sheet when edited
  }
  var ch = diff_(cur, row);
  if (!cur || ch) audit_(c, row, cur ? 'Edit' : 'Create', by, ch);
}
function logDelete_(rid, cid, by) {
  var now = new Date().toISOString(), mark = function (r) { r.deleted = now; r.deleted_by = by || ''; return r; };
  var here = rowById_(sheet_('care_logs'), SCHEMA.care_logs, rid);
  if (here) { upsert_('care_logs', mark(here)); audit_(custOf_(here.customer_id), here, 'Delete', by, diff_(null, here)); return; }
  var cfg = cfg_(), cs = readAll_('customers').filter(function (x) { return !cid || x.id === cid; });
  for (var i = 0; i < cs.length; i++) {
    var id = logsBookId_(cs[i], cfg); if (!id) continue;
    var sh = logTab_(book_(id), cs[i], false); if (!sh) continue;
    var r = rowById_(tabCols_(sh, SCHEMA.care_logs), SCHEMA.care_logs, rid);
    if (r) { upsertSh_(sh, SCHEMA.care_logs, mark(r)); audit_(cs[i], r, 'Delete', by, diff_(null, r)); return; }
  }
}

/* ---------- files in Google Drive ----------
 * Staff photos, ID images and customer documents go into a private folder,
 * "Swayam Senior Care – Files", in the Drive of the account that runs this script.
 * Nothing is shared publicly; the app fetches a file through this script with the passcode.
 */
function root_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('FILES_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('Swayam Senior Care – Files');
  p.setProperty('FILES_FOLDER', f.getId());
  return f;
}
function sub_(parent, name) { var it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }
function clean_(s) { return String(s || '').replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 80) || 'Unnamed'; }
function upload_(req) {
  if (!req.data) return { ok: false, error: 'No file' };
  var kind = req.owner === 'staff' ? 'Staff' : 'Customers';
  var folder = sub_(sub_(root_(), kind), clean_(req.owner_name) + ' (' + String(req.owner_id || '').slice(-6) + ')');
  var blob = Utilities.newBlob(Utilities.base64Decode(req.data), req.mime || 'application/octet-stream', clean_(req.name));
  var f = folder.createFile(blob);
  return { ok: true, drive_id: f.getId(), size: f.getSize() };
}
// only files this app saved can be read or removed
function known_(id) {
  id = String(id || ''); if (!id) return false;
  return readAll_('files').some(function (x) { return x.drive_id === id; }) ||
    readAll_('staff').some(function (s) { return s.photo === id || s.id_front === id || s.id_back === id; }) ||
    offersAll_().some(function (o) { return o.image_url && String(o.image_url).indexOf(id) >= 0; });
}
function fileGet_(id) {
  if (!known_(id)) return { ok: false, error: 'File not found' };
  var f = DriveApp.getFileById(id), b = f.getBlob();
  return { ok: true, name: f.getName(), mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) };
}
function trash_(id) {
  if (!known_(id)) return { ok: false, error: 'File not found' };
  DriveApp.getFileById(id).setTrashed(true);
  return { ok: true };
}
function dataUrl_(id) {
  if (!id) return '';
  try { var b = DriveApp.getFileById(id).getBlob(); return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()); } catch (e) { return ''; }
}

/* ---------- carer profile link ----------
 * A view-only page about one carer for the customer and family: photo, basic details and the
 * ID images uploaded for them. It never returns the phone, address or the full Aadhaar number.
 */
function profile_(req) {
  var link = String(req.link || '');
  if (link.length < 20) return { ok: false, error: 'This link is not valid' };
  var s = readAll_('staff').filter(function (x) { return x.prof_link === link; })[0];
  if (!s || s.prof_on !== 'Yes') return { ok: false, error: 'This profile link has been switched off. Please contact Swayam Senior Care.' };
  var cfg = cfg_();
  return { ok: true, version: API_VERSION, company: cfg.company || '', logo: logo_(),
    staff: { name: s.name, type: s.type, gender: s.gender, age: s.age, languages: s.languages, religion: s.religion, food: s.food,
      exp_years: s.exp_years, joined: s.joined },
    photo: dataUrl_(s.photo), id_front: dataUrl_(s.id_front), id_back: dataUrl_(s.id_back) };
}

/* ---------- Logs Sheet: read-only Patients, Carers and Duties tabs ----------
 * Written by this script after every change to customers, carers or duties, so the Logs Sheet can
 * be read on its own. Edit in the app (or the main Sheet), never in these tabs: they are rewritten.
 * No rates, Aadhaar or ID images are copied.
 */
var MIRROR_ = {
  Patients: ['id', 'name', 'phone', 'address', 'age', 'gender', 'status', 'start_date', 'end_date', 'nok_name', 'nok_relation', 'nok_phone', 'pinned_note', 'nok2_name', 'nok2_relation', 'nok2_phone'],
  Carers: ['id', 'carer_id', 'name', 'type', 'gender', 'phone', 'languages', 'status'],
  Duties: ['id', 'patient', 'carer', 'carer_id', 'shift', 'start_date', 'end_date', 'chart', 'interval', 'carer_link_on']
};
// the Logs Sheet copies are rewritten at most once a minute; a later request catches up
function mirrorSoon_() {
  var p = PropertiesService.getScriptProperties();
  if (p.getProperty('MIRROR_DIRTY') !== '1' || Date.now() - +(p.getProperty('MIRROR_AT') || 0) < 60000) return;
  p.setProperty('MIRROR_AT', String(Date.now())); p.deleteProperty('MIRROR_DIRTY');
  try { mirror_(); } catch (err) { console.warn(JSON.stringify({ app: 'swayam', mirror: String(err) })); }
}
function mirror_() {
  var id = sheetId_(cfg_().logsSheet || ''); if (!id) return;
  var bk = book_(id), cs = readAll_('customers'), st = readAll_('staff'), byC = {}, byS = {};
  cs.forEach(function (c) { byC[c.id] = c; }); st.forEach(function (s) { byS[s.id] = s; });
  var duties = readAll_('assignments').map(function (a) {
    var c = byC[a.customer_id] || {}, s = byS[a.staff_id] || {};
    return { id: a.id, patient: c.name || '', carer: s.name || '', carer_id: s.carer_id || '', shift: a.shift, start_date: a.start_date, end_date: a.end_date, chart: a.chart, interval: a.interval, carer_link_on: a.link_on };
  });
  var rows = { Patients: cs, Carers: st, Duties: duties };
  Object.keys(MIRROR_).forEach(function (name) {
    var cols = MIRROR_[name], sh = bk.getSheetByName(name) || bk.insertSheet(name);
    var vals = [cols].concat(rows[name].map(function (r) { return cols.map(function (k) { return r[k] === undefined || r[k] === null ? '' : r[k]; }); }));
    sh.clearContents();
    sh.getRange(1, 1, vals.length, cols.length).setValues(vals);
    sh.setFrozenRows(1);
    if (!sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) sh.protect().setDescription('Written by Swayam Senior Care. Edit in the app.').setWarningOnly(true);
  });
}

/* ---------- Config tab in the main Sheet ----------
 * One row per setting (section, key, value, about), written whenever Settings are saved in the app.
 * Edit a value here and the apps pick it up on their next load. Objects such as bank and rates are
 * split into one row per field (bank.account, rates.GDA.short ...); lists stay as JSON text.
 * Passcodes are not here: they are Script properties (TOKEN, CARE_TOKEN, MASTER_TOKEN).
 */
var CONFIG_COLS = ['section', 'key', 'value', 'about'];
var CONFIG_ABOUT = {
  company: ['Business', 'Company name on invoices and messages'], address: ['Business', 'Company address on invoices'], contact: ['Business', 'Company phone / email on invoices'], prefix: ['Business', 'Invoice number and Carer ID prefix'],
  signatory: ['Business', 'Signature line on invoices'], dueDays: ['Invoices', 'Days until an invoice is due'],
  evalDays: ['Invoices', 'Default evaluation days'], firstDays: ['Invoices', 'Days billed upfront on the first invoice'],
  fyStart: ['Business', 'First month of the financial year (1-12)'], yearStart: ['Business', 'First month of the year view (1-12)'],
  waBiz: ['WhatsApp', 'Use WhatsApp Business on phones'], waMsg: ['WhatsApp', 'Opening message for Call / WhatsApp'],
  invMsg: ['WhatsApp', 'Message sent with an invoice'], intakeMsg: ['WhatsApp', 'Lead intake form message'],
  rcptMsg: ['WhatsApp', 'Message sent with a payment receipt'], vendorMsg: ['WhatsApp', 'Vendor requirement message'],
  vendorRemind: ['WhatsApp', 'Vendor reminder message (every day until they reply)'], leadNudge: ['WhatsApp', 'Lead nudge message'], vendorBatch: ['WhatsApp', 'Vendors picked per batch'], vchMsg: ['WhatsApp', 'Message sent with a vendor payment voucher'],
  chartStart: ['Care', 'Hour the care chart day starts (0-23)'], logsSheet: ['Care', 'Care logs Google Sheet link'],
  icuLines: ['Care', 'Values offered for ICU lines'], careUrl: ['Apps', 'Swayam Care address (carers, care team, family sign-in)'],
  officeUrl: ['Apps', 'Swayam Office address'], catalog: ['Services', 'Service list'], uoms: ['Services', 'Units of measure']
};
var CONFIG_SKIP = { ordersMigrated: 1, offersMigrated: 1 };
var CONFIG_ROLES = [
  ['Roles', 'Master', 'MASTER_TOKEN passcode', 'Owner. Everything in both apps: patients, carers, care charts, business and billing'],
  ['Roles', 'Office', 'TOKEN passcode', 'Swayam Office: leads, orders, customers, invoices, payments, vendors, carers, settings'],
  ['Roles', 'Care team', 'CARE_TOKEN passcode', 'Swayam Care: care dashboard, patients, charts, family and carer links, files, carers, duties. No billing'],
  ['Roles', 'Carer', 'Mobile + passkey (Aadhaar last 4 + patient mobile last 4)', 'Swayam Care: own patient chart only'],
  ['Roles', 'Family / NOK', 'NOK mobile + 8-digit password (NOK mobile last 4 + customer number last 4, until the family changes it)', 'Swayam Care, read-only: care records of the last 4 weeks, reports, carer details and billing for their own patient']
];
function flat_(o, pre, out) {
  Object.keys(o).forEach(function (k) {
    var v = o[k], key = pre ? pre + '.' + k : k;
    if (!pre && CONFIG_SKIP[k]) return;
    if (v && typeof v === 'object' && !Array.isArray(v) && key.split('.').length < 3) flat_(v, key, out);
    else out.push([key, v && typeof v === 'object' ? JSON.stringify(v) : v === undefined || v === null ? '' : v]);
  });
  return out;
}
function configOut_(cfg) {
  var sh = ss_().getSheetByName('Config') || ss_().insertSheet('Config');
  var rows = flat_(cfg, '', []).map(function (kv) {
    var top = kv[0].split('.')[0], a = CONFIG_ABOUT[top] || CONFIG_ABOUT[kv[0]] || [top === 'bank' ? 'Bank' : top === 'rates' ? 'Rates' : top === 'ranges' ? 'Care' : 'Other', ''];
    return [a[0], kv[0], kv[1], a[1]];
  });
  var vals = [CONFIG_COLS].concat(rows, [['', '', '', '']], CONFIG_ROLES, [['Roles', 'Passcodes', 'Apps Script > Project Settings > Script properties', 'Not stored in this Sheet']]);
  sh.clearContents();
  sh.getRange(1, 1, vals.length, 4).setNumberFormat('@').setValues(vals.map(function (r) { return r.map(function (x) { return String(x); }); }));
  sh.setFrozenRows(1);
  PropertiesService.getScriptProperties().setProperty('CONFIG_SIG', configSig_(sh));
}
function configSig_(sh) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(sh.getDataRange().getDisplayValues()))); }
function setPath_(o, path, v) { var ks = path.split('.'), x = o; for (var i = 0; i < ks.length - 1; i++) { if (!x[ks[i]] || typeof x[ks[i]] !== 'object') x[ks[i]] = {}; x = x[ks[i]]; } x[ks[ks.length - 1]] = v; }
function getPath_(o, path) { return path.split('.').reduce(function (x, k) { return x == null ? undefined : x[k]; }, o); }
// on load: values edited in the Config tab go back into the settings the apps use
function configIn_() {
  var sh = ss_().getSheetByName('Config'), main = readAll_('settings').filter(function (r) { return r.id === 'main'; })[0];
  if (!main) return;
  if (!sh) { configOut_(JSON.parse(main.json || '{}')); return; }
  var sig = configSig_(sh);
  if (sig === PropertiesService.getScriptProperties().getProperty('CONFIG_SIG')) return; // nothing edited
  var cfg = JSON.parse(main.json || '{}'), changed = false;
  sh.getDataRange().getDisplayValues().slice(1).forEach(function (r) {
    var key = String(r[1] || '').trim(), raw = String(r[2]);
    if (!key || r[0] === 'Roles' || CONFIG_SKIP[key.split('.')[0]]) return;
    var cur = getPath_(cfg, key), v = raw;
    if (typeof cur === 'number') { if (raw === '' || isNaN(+raw)) return; v = +raw; }
    else if (typeof cur === 'boolean') v = /^(true|yes|1)$/i.test(raw);
    else if (cur && typeof cur === 'object') { try { v = JSON.parse(raw); } catch (e) { return; } }
    if (JSON.stringify(cur) !== JSON.stringify(v) && !(cur === undefined && raw === '')) { setPath_(cfg, key, v); changed = true; }
  });
  if (changed) upsert_('settings', { id: 'main', json: JSON.stringify(cfg) });
  configOut_(cfg);
}

// once a logs Sheet is set, entries still in the care_logs tab here move to their customer's tab
function moveLogs_() {
  var rows = readAll_('care_logs'); if (!rows.length) return;
  var cfg = cfg_(), cs = {}; readAll_('customers').forEach(function (c) { cs[c.id] = c; });
  var moved = rows.filter(function (r) { return cs[r.customer_id] && logsBookId_(cs[r.customer_id], cfg); });
  moved.forEach(function (r) { var c = cs[r.customer_id]; upsertSh_(tabCols_(logTab_(book_(logsBookId_(c, cfg)), c, true), SCHEMA.care_logs), SCHEMA.care_logs, r); });
  moved.forEach(function (r) { delete_('care_logs', r.id); });
}

/**
 * Run from the editor (safe to run again): creates / upgrades all tabs and loads vendors,
 * settings, logo and QR from Private.gs only if they are missing.
 */
function seed() {
  var s = seedData_();
  Object.keys(SCHEMA).forEach(function (t) { sheet_(t); });
  if (readAll_('vendors').length === 0) s.vendors.forEach(function (v) { upsert_('vendors', v); });
  var ids = readAll_('settings').map(function (r) { return r.id; });
  if (ids.indexOf('main') < 0) upsert_('settings', { id: 'main', json: JSON.stringify(s.settings) });
  ['logo', 'qr'].forEach(function (n) {
    var data = s.assets[n] || '';
    if (!data || ids.indexOf('asset:' + n + ':0') >= 0) return;
    var CH = 40000, parts = Math.ceil(data.length / CH);
    for (var k = 0; k < parts; k++) upsert_('settings', { id: 'asset:' + n + ':' + k, json: data.substr(k * CH, CH) });
  });
  var ss = ss_(), def = ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  configOut_(cfg_());
  try { mirror_(); } catch (err) { Logger.log('Logs Sheet tabs not written: ' + err.message); }
  Logger.log('Seed done. Vendors in sheet: ' + readAll_('vendors').length);
}

/** Run from the editor before deploying. Logs what is set up and what is missing. Changes nothing. */
function checkSetup() {
  var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  var s = seedData_();
  try {
    var ss = ss_();
    var missing = Object.keys(SCHEMA).filter(function (t) { return !ss.getSheetByName(t); });
    Logger.log('Google Sheet: "' + ss.getName() + '"');
    Logger.log('Tabs: ' + (missing.length ? 'MISSING ' + missing.join(', ') + ' - run seed to create them' : 'all ' + Object.keys(SCHEMA).length + ' present'));
    if (ss.getSheetByName('vendors')) Logger.log('Vendors in sheet: ' + Math.max(0, ss.getSheetByName('vendors').getLastRow() - 1));
  } catch (err) { Logger.log('Google Sheet: NOT FOUND - ' + err.message); }
  ['CARE_TOKEN', 'MASTER_TOKEN'].forEach(function (k) { Logger.log(k + ' passcode set: ' + (PropertiesService.getScriptProperties().getProperty(k) ? 'yes' : 'no')); });
  Logger.log('TOKEN passcode set: ' + (token ? 'yes (' + token.length + ' characters' + (token.length < 12 ? ', use 12 or more' : '') + ')' : 'NO - add it in Project Settings > Script properties'));
  Logger.log('Private.gs found: ' + (typeof PRIVATE_VENDORS !== 'undefined' ? 'yes, ' + s.vendors.length + ' vendors' : 'no (fine, you can add vendors in the app)'));
  Logger.log('Logo / QR in Private.gs: ' + (s.assets.logo ? 'logo ' : '') + (s.assets.qr ? 'qr' : '') + (!s.assets.logo && !s.assets.qr ? 'none (upload them later in Settings)' : ''));
}


/* ============ Reminders (v14) ============
 * 15 minutes before each due vitals reading, the carer's phone gets a push notification through
 * Firebase Cloud Messaging (free). Set up once (see README section 5):
 *   Script properties  FCM_SERVICE_ACCOUNT  the service account JSON from Firebase (kept private here)
 *                      FCM_WEB_CONFIG       the web app config JSON from Firebase
 *                      FCM_VAPID            the Web Push certificate public key
 *   then run installReminders once from the editor. testReminder sends a test to every signed-up phone. */
function pushWeb_() {
  var P = PropertiesService.getScriptProperties(), c = P.getProperty('FCM_WEB_CONFIG'), v = P.getProperty('FCM_VAPID');
  if (!c || !v) return null;
  try { return { cfg: JSON.parse(c), vapid: v }; } catch (e) { return null; }
}
function fcmAuth_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('fcm_at');
  var sa = JSON.parse(PropertiesService.getScriptProperties().getProperty('FCM_SERVICE_ACCOUNT') || 'null');
  if (!sa || !sa.private_key) throw new Error('FCM_SERVICE_ACCOUNT is not set');
  if (hit) return { token: hit, project: sa.project_id };
  var b64 = function (x) { return Utilities.base64EncodeWebSafe(x).replace(/=+$/, ''); };
  var now = Math.floor(Date.now() / 1000);
  var head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' })), body = b64(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  var sig = b64(Utilities.computeRsaSha256Signature(head + '.' + body, sa.private_key));
  var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + body + '.' + sig }, muteHttpExceptions: true });
  var j = JSON.parse(r.getContentText());
  if (!j.access_token) throw new Error('Firebase sign-in failed: ' + r.getContentText().slice(0, 200));
  cache.put('fcm_at', j.access_token, 3000);
  return { token: j.access_token, project: sa.project_id };
}
// sends to every phone of one duty; drops phones that uninstalled or turned reminders off
function pushDuty_(aid, data) {
  var P = PropertiesService.getScriptProperties(), pk = 'PUSH_' + aid, list = [];
  try { list = JSON.parse(P.getProperty(pk) || '[]'); } catch (e) { }
  if (!list.length) return 0;
  var au = fcmAuth_(), keep = [], sent = 0;
  list.forEach(function (tk) {
    var r = UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/' + au.project + '/messages:send', {
      method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + au.token }, muteHttpExceptions: true,
      payload: JSON.stringify({ message: { token: tk, data: data, webpush: { headers: { Urgency: 'high', TTL: '900' } } } })
    });
    var code = r.getResponseCode(), txt = r.getContentText();
    if (code === 200) { sent++; keep.push(tk); }
    else if (code === 404 || /UNREGISTERED/.test(txt)) console.warn('reminder: phone removed for ' + aid);
    else { keep.push(tk); console.warn('reminder: ' + code + ' ' + txt.slice(0, 200)); }
  });
  if (keep.length !== list.length) { if (keep.length) P.setProperty(pk, JSON.stringify(keep)); else P.deleteProperty(pk); }
  return sent;
}
// due readings: every <interval> hours from the care chart day start, in the script's time zone
function dueSlots_(chartStart, ivHours, nowMs) {
  var z = Utilities.formatDate(new Date(nowMs), Session.getScriptTimeZone(), 'Z'), off = (z[0] === '-' ? -1 : 1) * (+z.substr(1, 2) * 60 + +z.substr(3, 2)) * 6e4;
  var local = nowMs + off, start = Math.floor(local / 864e5) * 864e5 + (+chartStart || 0) * 36e5;
  if (local < start) start -= 864e5;
  var out = [], iv = (+ivHours || 2) * 36e5;
  for (var t = start; t < start + 2 * 864e5; t += iv) out.push(t - off);
  return out;
}
/** Runs every 5 minutes (installReminders). */
function remindersTick() {
  if (!PropertiesService.getScriptProperties().getProperty('FCM_SERVICE_ACCOUNT')) return;
  var now = Date.now(), cfg = cfg_(), cache = CacheService.getScriptCache(), keys = PropertiesService.getScriptProperties().getKeys();
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var cs = {}; readAll_('customers').forEach(function (c) { cs[c.id] = c; });
  readAll_('assignments').forEach(function (a) {
    if (keys.indexOf('PUSH_' + a.id) < 0 || a.link_on !== 'Yes' || (a.end_date && a.end_date < today) || (a.start_date && a.start_date > today)) return;
    var c = cs[a.customer_id]; if (!c) return;
    var v = logsOf_(c, cfg).filter(function (x) { return x.kind === 'vitals' && x.assignment_id === a.id; }).sort(function (x, y) { return x.created < y.created ? 1 : -1; });
    var iv = (v[0] && v[0].intv) || a.interval || '2';
    dueSlots_(cfg.chartStart || 9, iv, now).forEach(function (s) {
      var lead = s - now;
      if (lead < 9 * 6e4 || lead > 16 * 6e4) return;
      var ck = 'rem_' + a.id + '_' + s;
      if (cache.get(ck)) return;
      cache.put(ck, '1', 3600);
      var at = Utilities.formatDate(new Date(s), Session.getScriptTimeZone(), 'h:mm a');
      try { pushDuty_(a.id, { title: 'Vitals due at ' + at, body: (c.name || 'Your patient') + ': please take and log the reading.', url: './?go=vitals&duty=' + a.id, tag: 'vit-' + a.id }); }
      catch (e) { console.warn('reminder failed: ' + e.message); }
    });
  });
}
/** Run once from the editor: turns on the 5-minute reminder check. Running it again does no harm. */
function installReminders() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'remindersTick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('remindersTick').timeBased().everyMinutes(5).create();
  Logger.log('Reminders on. Firebase keys set: ' + (pushWeb_() && PropertiesService.getScriptProperties().getProperty('FCM_SERVICE_ACCOUNT') ? 'yes' : 'NO - add FCM_SERVICE_ACCOUNT, FCM_WEB_CONFIG and FCM_VAPID'));
}
/** Run from the editor: sends a test reminder to every phone that turned reminders on. */
function testReminder() {
  var n = 0, cs = {}; readAll_('customers').forEach(function (c) { cs[c.id] = c; });
  PropertiesService.getScriptProperties().getKeys().filter(function (k) { return k.indexOf('PUSH_') === 0; }).forEach(function (k) {
    var aid = k.slice(5), a = readAll_('assignments').filter(function (x) { return x.id === aid; })[0];
    n += pushDuty_(aid, { title: 'Test reminder', body: 'Swayam Care reminders are working' + (a && cs[a.customer_id] ? ' for ' + cs[a.customer_id].name : '') + '.', url: './?go=vitals&duty=' + aid, tag: 'test' });
  });
  Logger.log('Test reminders sent: ' + n);
}
