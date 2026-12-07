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
var API_VERSION = 3;

var SCHEMA = {
  vendors: ['id','desk','name','company','category','services','city','area','phone','kyc','active','notes','r_GDA','r_GNM','r_SEMI','r_BASIC','r_ICU','r_PHYSIO','r_EQUIP','r_DIAG','r_THERAPY'],
  leads: ['id','created','name','phone','address','area','nok_name','nok_relation','nok_phone','service','shift','gender_pref','language','religion','food','expected_stay','expected_start','notes','status','age','height','weight','clinical','email','service_req','assess_at','intake_sent','intake_raw','services','source_id','priority'],
  customers: ['id','lead_id','name','phone','address','service','shift','vendor_id','eval_start','eval_days','start_date','first_days','rate_customer','rate_vendor','status','end_date','notes','nok_name','nok_relation','nok_phone','email','source_id','pinned_note'],
  deliveries: ['id','customer_id','date','shifts','assignment_id'],
  invoices: ['id','number','customer_id','date','due_date','type','period_from','period_to','qty','rate','amount','description','notes','order_id','lines'],
  payments: ['id','direction','customer_id','invoice_id','date','amount','ref','mode','notes','vendor_id'],
  staff: ['id','vendor_id','name','type','gender','age','phone','alt_phone','aadhaar','address','languages','religion','food','exp_years','emergency_name','emergency_phone','status','joined','notes'],
  assignments: ['id','customer_id','staff_id','vendor_id','shift','start_date','end_date','rate_vendor','notes'],
  feedback: ['id','customer_id','date','source','stage','staff_id','vendor_id','r1','r2','r3','r4','r5','overall','decision','comment','action'],
  sources: ['id','created','name','channel','org','contact','phone','email','area','notes','active'],
  activities: ['id','date','ref','ref_id','kind','text','next_date'],
  orders: ['id','number','customer_id','date','start_date','end_date','closed','notes'],
  order_lines: ['id','order_id','name','service','uom','qty','rate','vendor_id','vrate','notes'],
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

function sheet_(name) {
  var ss = ss_();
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

function readAll_(name) {
  var sh = sheet_(name), cols = SCHEMA[name], n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var vals = sh.getRange(2, 1, n, cols.length).getValues();
  return vals.map(function (r) { var o = {}; cols.forEach(function (c, i) { o[c] = r[i] === null ? '' : String(r[i]); }); return o; });
}

function upsert_(name, row) {
  var sh = sheet_(name), cols = SCHEMA[name];
  var ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
  var vals = cols.map(function (c) { return row[c] === undefined || row[c] === null ? '' : String(row[c]); });
  var i = ids.indexOf(String(row.id));
  var rowNo = i >= 0 ? i + 2 : sh.getLastRow() + 1;
  sh.getRange(rowNo, 1, 1, cols.length).setNumberFormat('@').setValues([vals]);
}

function delete_(name, id) {
  var sh = sheet_(name);
  if (sh.getLastRow() < 2) return;
  var ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); });
  var i = ids.indexOf(String(id));
  if (i >= 0) sh.deleteRow(i + 2);
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!token || req.token !== token) return out_({ ok: false, error: 'Wrong passcode' });
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (req.action === 'all') {
        var data = {};
        Object.keys(SCHEMA).forEach(function (t) { data[t] = readAll_(t); });
        return out_({ ok: true, version: API_VERSION, data: data });
      }
      if (!SCHEMA[req.table]) return out_({ ok: false, error: 'Unknown table' });
      if (req.action === 'upsert') { upsert_(req.table, req.row); return out_({ ok: true }); }
      if (req.action === 'delete') { delete_(req.table, req.id); return out_({ ok: true }); }
      return out_({ ok: false, error: 'Unknown action' });
    } finally { lock.releaseLock(); }
  } catch (err) { return out_({ ok: false, error: String(err) }); }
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
  Logger.log('TOKEN passcode set: ' + (token ? 'yes (' + token.length + ' characters' + (token.length < 12 ? ', use 12 or more' : '') + ')' : 'NO - add it in Project Settings > Script properties'));
  Logger.log('Private.gs found: ' + (typeof PRIVATE_VENDORS !== 'undefined' ? 'yes, ' + s.vendors.length + ' vendors' : 'no (fine, you can add vendors in the app)'));
  Logger.log('Logo / QR in Private.gs: ' + (s.assets.logo ? 'logo ' : '') + (s.assets.qr ? 'qr' : '') + (!s.assets.logo && !s.assets.qr ? 'none (upload them later in Settings)' : ''));
}
