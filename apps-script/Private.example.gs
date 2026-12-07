/**
 * TEMPLATE for your private seed data. Copy this into a second Apps Script file named Private.gs
 * (in the same Apps Script project as Code.gs) and replace the placeholders with your real details.
 *
 * Do NOT commit the filled-in Private.gs to GitHub or upload it to Vercel.
 * Everything here is optional: without Private.gs, seed() creates empty tabs and you
 * can enter vendors, bank details, logo and QR later inside the app.
 */

// Vendors loaded the first time seed() runs (only if the vendors tab is empty).
var PRIVATE_VENDORS = [
  {
    "id": "v001",
    "desk": "Home Care",
    "name": "Contact person",
    "company": "Vendor company name",
    "category": "Home Care",          // Home Care, Equipment, Physio, Diagnostics, Therapy, Multi-service
    "services": "GDA / Nursing",
    "city": "Bengaluru",
    "area": "Area / locality",
    "phone": "00000 00000",
    "kyc": "Pending",                 // Done or Pending
    "active": "Yes",
    "notes": ""
  }
];

// Business settings shown on invoices. All of these can also be edited later in the app's Settings tab.
var PRIVATE_SETTINGS = {
  company: 'Swayam Senior Care', prefix: 'SSC', dueDays: 3, evalDays: 2, firstDays: 15,
  signatory: 'Your name on behalf of Swayam Senior Care',
  bank: { name: 'ACCOUNT HOLDER NAME', bank: 'BANK NAME', branch: 'BRANCH', account: 'ACCOUNT NUMBER', ifsc: 'IFSC CODE', swift: 'SWIFT CODE' },
  rates: { GDA: { vendor: 900, short: 1400, long: 1350 } }
};

// Logo and payment QR as data URLs ("data:image/png;base64,...."). Leave empty to upload them in Settings instead.
var PRIVATE_ASSETS = {
  logo: "",
  qr: ""
};
