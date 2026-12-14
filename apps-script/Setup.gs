/**
 * Hop Farm Application — Google Sheets backend
 * Nelson Lakes Hops · Mite Monitoring
 *
 * This file: workbook structure, shared helpers, and the spreadsheet
 * "Hop Farm" menu (exports and data-quality report).
 * Api.gs:    the web API used by the tablet app.
 *
 * Setup is described step by step in docs/setup-guide.md.
 * The script is safe to re-run: it never deletes or reorders existing data.
 */

// ---------------------------------------------------------------------------
// Schema. Keep in sync with templates/*.csv (checked by tests/test_schema.py).
// Columns are found by header name, so their order in the sheet can change.
// ---------------------------------------------------------------------------
const SCHEMA = {
  Users: ['UserEmail', 'Username', 'FullName', 'Role', 'Sections', 'Active', 'AccessCode', 'CreatedAt', 'UpdatedAt'],
  // Shared tablets an admin/owner has set up, so workers can sign in by picking their name.
  Devices: ['DeviceID', 'DeviceName', 'TokenHash', 'AddedBy', 'AddedAt', 'Active'],
  // Visitors who signed in on a set-up tablet after the induction video.
  Visitors: ['VisitorID', 'FullName', 'SignedInAt', 'Reason', 'Comment', 'AcceptedRisk', 'Tablet'],
  // Things the owner can change without a release (blank Value = the default in the Description).
  Settings: ['Key', 'Value', 'Description'],
  // The Workplace Risk Register. Rating = likelihood x consequence (1 to 5 each); colour: green up to 4, amber 5 to 9, red 10 and over.
  // Policies shown in the app. Body is plain text with simple Markdown (## headings, - bullets, | tables). Changing Version asks everyone to read it again.
  Policies: ['PolicyID', 'Title', 'Version', 'VersionDate', 'Group', 'Body', 'SortOrder', 'Active', 'VisitorVisible'],
  // Who has read which version of which policy.
  PolicyReads: ['ReadID', 'PolicyID', 'Version', 'UserEmail', 'UserName', 'ReadAt'],
  HsMeetings: ['MeetingID', 'MeetingDate', 'Title', 'Link', 'Notes', 'AddedBy', 'AddedAt', 'Deleted'],
  Hazards: ['HazardID', 'Hazard', 'PotentialOutcome', 'Likelihood', 'Consequence', 'RiskRating', 'RiskColour', 'ControlMeasures',
    'LikelihoodWithControls', 'ConsequenceWithControls', 'RiskRatingWithControls', 'RiskColourWithControls', 'LastUpdate', 'NextReview', 'SourceReportID', 'Status'],
  // Health & Safety reports (near-miss, observation, hazard, accident). Details is the form's answers as JSON.
  // Time Sheets: one row per person per day, with one row per shift and per task line (flat, so Excel can read them).
  Timesheets: ['TimesheetID', 'UserEmail', 'UserName', 'WorkDate', 'LeaveType', 'LeaveDays', 'WorkedHours', 'AllocatedHours', 'Warnings', 'Comment',
    'Edited', 'EditCount', 'LastEditedAt', 'EntryStatus', 'LateReason', 'CreatedAt', 'UpdatedAt'],
  // Leave requests. Status: Pending, Approved, Declined or Cancelled. Dates are YYYY-MM-DD text.
  LeaveRequests: ['LeaveID', 'UserEmail', 'UserName', 'AppliedAt', 'LeaveType', 'FirstDay', 'LastDay', 'FirstDayHalf', 'LastDayHalf', 'WorkingDays', 'ReturnDate',
    'Note', 'PastDated', 'Status', 'DecidedBy', 'DecidedAt', 'ApproverNote', 'UpdatedAt'],
  TimesheetShifts: ['ShiftID', 'TimesheetID', 'UserEmail', 'WorkDate', 'ShiftNumber', 'StartTime', 'FinishTime', 'BreakMinutes', 'Hours'],
  TimesheetTasks: ['TaskLineID', 'TimesheetID', 'UserEmail', 'WorkDate', 'LineNumber', 'Task', 'Block', 'Hours'],
  HsReports: ['ReportID', 'ReportType', 'ReportNumber', 'Status', 'ReportedAt', 'EventDate', 'Location', 'ReportedBy', 'Summary', 'Details'],
  BlockVarieties: ['BlockVarietyID', 'Block', 'Variety', 'AreaHa', 'Active', 'Notes', 'UpdatedAt'],
  Samples: [
    'SampleID', 'SampleNumber', 'CollectionDate', 'Season', 'CollectorEmail',
    'BlockVarietyID', 'Block', 'Variety', 'AreaHaAtCollection', 'TargetLeafCount',
    'SampleComments', 'SamplePhoto1', 'SamplePhoto2', 'Status',
    'AnalysisStartedAt', 'AnalysisStartedBy', 'AnalysisCompletedAt', 'CompletedBy',
    'ActualLeafCount', 'AnalysisComments', 'EarlyCompletionReason',
    'CreatedAt', 'UpdatedAt', 'LastModifiedBy'
  ],
  LeafAnalysis: [
    'LeafAnalysisID', 'SampleID', 'LeafNumber', 'AnalystEmail', 'AnalysisDateTime',
    'TetranychusCount', 'PhytoseiulusCount', 'TwoSpotEggCount', 'PredatorEggCount',
    'OtherBeneficialCount', 'OtherBeneficialDescription', 'LeafComment', 'LeafPhoto',
    'Deleted', 'CreatedAt', 'UpdatedAt', 'LastModifiedBy',
    // Added Nov 2026: dead / eaten counts, and each beneficial type (their sum is OtherBeneficialCount).
    'DeadTetranychusCount', 'EatenTwoSpotEggCount',
    'LadybirdStethorusCount', 'LadybirdOtherCount', 'LacewingCount', 'PredatoryThripsCount', 'PredatoryMidgeCount',
    'SpiderCount', 'BeneficialOtherCount'
  ],
  AuditLog: ['AuditID', 'TableName', 'RowID', 'ChangedBy', 'ChangedAt', 'Summary'],
  HelpReference: ['HelpID', 'Category', 'Title', 'Description', 'Image', 'SortOrder', 'Section'],
  // Plant Health: one row per bay (7 plants between two posts) per visit.
  PlantChecks: [
    'CheckID', 'RecordNumber', 'Season', 'InspectionDate', 'InspectionTime', 'InspectorEmail',
    'BlockVarietyID', 'Block', 'Variety', 'Row', 'Bay',
    'BineHealth', 'CoirStatus', 'WeedPressure', 'GrassLength', 'TrellisIntegrity', 'IrrigationLeaks', 'OverviewPhoto',
    'GrowthStage',
    'BinesTrained', 'AvgBineHeightCm', 'MaxBineHeightCm', 'InternodeUnder1mCm', 'Internode1to2mCm', 'Internode2to3mCm',
    'AvgLateralLengthCm', 'SnappedTipsBine', 'SnappedTipsLateral', 'OverallBineHealth', 'LeafColour', 'LeafSize',
    'LeafDamage', 'LeafPhoto1', 'LeafPhoto2', 'Comments',
    'Deleted', 'CreatedAt', 'UpdatedAt', 'LastModifiedBy'
  ]
};

/** App sections a user can be given (Users.Sections; blank = all). */
const SECTIONS = ['Mites', 'Plant Health'];           // the owner can switch these on or off for a User
const USER_SECTIONS = ['Time Sheets', 'Health & Safety']; // every User and above has these
const TRAINEE_SECTIONS = ['Health & Safety'];            // Trainees: Health & Safety only

/**
 * Plant check pick-lists, exactly as on the farm's paper form (Nov 2026).
 * Keep in sync with PLANT in app/js/logic.js (checked by tests).
 */
const PLANT_OPTIONS = {
  BineHealth: ['Vigorous', 'Normal', 'Stunted', 'Pale/Chlorotic'],
  CoirStatus: ['Intact', 'Broken Strings', 'Sagging Wire'],
  WeedPressure: ['Low', 'Medium', 'Action Needed'],
  GrassLength: ['Short', 'Medium', 'Long'],
  TrellisIntegrity: ['Good', 'Loose', 'Damage'],
  IrrigationLeaks: ['None', 'Minor', 'Major'],
  GrowthStage: [
    'Spring Emergence / Rhizome Sprouting',
    'Training Stage (Bines being wrapped)',
    'Vegetative Growth (Rapid vertical climbing)',
    'Lateral Development (Side arm growth)',
    'Flowering / Cone Initiation (Burr stage)',
    'Cone Development & Maturation',
    'Harvest Ready'
  ],
  OverallBineHealth: ['Vigorous', 'Normal', 'Stunted', 'Pale/Chlorotic'],
  LeafSize: ['Small', 'Medium', 'Large'],
  LeafDamage: ['Chewing', 'Dark Spotting', 'Light Spotting', 'Vein Staining', 'Curling']
};
const MAX_BINES_PER_BAY = 42; // 7 plants × 2 strings × 3 bines
const LEAF_COLOUR_STEPS = 7;

// ---------------------------------------------------------------------------
// Where each tab lives. Once a separate "Users & Setup" sheet is connected
// (Hop Farm → Connect Users & Setup sheet…), these tabs are read from and
// written to that sheet; everything else stays in this (Mite Monitoring)
// sheet. Until then, everything is in this sheet.
// ---------------------------------------------------------------------------
const SETUP_TABLES = ['Users', 'Devices', 'Visitors', 'Settings', 'HsReports', 'Hazards', 'Policies', 'PolicyReads', 'HsMeetings', 'Timesheets', 'TimesheetShifts', 'TimesheetTasks', 'LeaveRequests', 'BlockVarieties', 'HelpReference'];
const SETUP_SHEET_PROP = 'SETUP_SHEET_ID';
const PLANT_TABLES = ['PlantChecks'];
const PLANT_SHEET_PROP = 'PLANT_SHEET_ID';

/** The separate spreadsheets that can be connected, and which tabs move to each. */
const LINKED_SHEETS = {
  setup: { prop: SETUP_SHEET_PROP, tables: SETUP_TABLES, title: 'Users & Setup', extraTabs: ['AuditLog'] },
  plant: { prop: PLANT_SHEET_PROP, tables: PLANT_TABLES, title: 'Plant Health', extraTabs: [] }
};
const linkedSsCache_ = {};

function linkedSheetId_(kind) {
  return PropertiesService.getScriptProperties().getProperty(LINKED_SHEETS[kind].prop) || '';
}
function setupSheetId_() { return linkedSheetId_('setup'); }

/** A connected spreadsheet ('setup' or 'plant'), or null if not connected. */
function linkedSs_(kind) {
  const id = linkedSheetId_(kind);
  if (!id) return null;
  const c = linkedSsCache_[kind];
  if (!c || c.getId() !== id) linkedSsCache_[kind] = SpreadsheetApp.openById(id);
  return linkedSsCache_[kind];
}
function setupSs_() { return linkedSs_('setup'); }

/** The spreadsheet that holds a given tab. */
function ssFor_(table) {
  for (const kind in LINKED_SHEETS) {
    if (LINKED_SHEETS[kind].tables.indexOf(table) !== -1) {
      const s = linkedSs_(kind);
      if (s) return s;
    }
  }
  return SpreadsheetApp.getActive();
}

const KEYS = {
  Users: 'UserEmail', BlockVarieties: 'BlockVarietyID', Samples: 'SampleID',
  LeafAnalysis: 'LeafAnalysisID', AuditLog: 'AuditID', HelpReference: 'HelpID', PlantChecks: 'CheckID', Devices: 'DeviceID', Visitors: 'VisitorID', Settings: 'Key', HsReports: 'ReportID', Hazards: 'HazardID', Policies: 'PolicyID', PolicyReads: 'ReadID', HsMeetings: 'MeetingID', Timesheets: 'TimesheetID', TimesheetShifts: 'ShiftID', TimesheetTasks: 'TaskLineID', LeaveRequests: 'LeaveID'
};

const DATE_COLUMNS = ['CollectionDate', 'InspectionDate'];
const DATETIME_COLUMNS = ['CreatedAt', 'UpdatedAt', 'AnalysisStartedAt', 'AnalysisCompletedAt', 'AddedAt',
  'AnalysisDateTime', 'ChangedAt'];
const BOOL_COLUMNS = ['Active', 'Deleted'];

const REPORT_TABS = {
  leafExport: 'Export_LeafResults',
  sampleSummary: 'Export_SampleSummary',
  dataQuality: 'Report_DataQuality'
};

const STATUS = {
  DRAFT: 'Draft',
  AWAITING: 'Awaiting Analysis',
  IN_PROGRESS: 'Analysis In Progress',
  COMPLETE: 'Analysis Complete',
  CANCELLED: 'Cancelled'
};
const STATUS_LIST = [STATUS.DRAFT, STATUS.AWAITING, STATUS.IN_PROGRESS, STATUS.COMPLETE, STATUS.CANCELLED];
/**
 * User  — collects and analyses samples, does plant checks; reopens their own analyses (31 days).
 * Admin — User + all completed / all samples, reports, exports, corrections.
 * Owner — Admin + people, access codes and tablets.
 */
// Levels, lowest first. Trainee: Mite Monitoring only. User: the sections they're given.
// Admin: everything plus reports. Owner: also people, codes and tablets.
const ROLES = ['Trainee', 'User', 'Admin', 'Owner'];
/** Trainees and Users pick their name on a set-up tablet; Admins and Owners use a code. */
function isWorkerRole_(r) { const n = normalizeRole_(r); return n === 'Trainee' || n === 'User'; }
/** Earlier role names, upgraded automatically. */
const LEGACY_ROLES = { Collector: 'User', Analyst: 'User', Administrator: 'Owner' };

/** Role as stored, tidied: any capitalisation, extra spaces and old names are accepted. */
function normalizeRole_(role) {
  const r = String(role || '').trim().toLowerCase();
  const all = ROLES.concat(Object.keys(LEGACY_ROLES));
  const hit = all.filter(x => x.toLowerCase() === r)[0];
  return hit ? (LEGACY_ROLES[hit] || hit) : String(role || '').trim();
}

const COUNT_FIELDS = ['TetranychusCount', 'PhytoseiulusCount', 'TwoSpotEggCount',
  'PredatorEggCount', 'OtherBeneficialCount'];
/** Counts added later: may be blank on older leaves. */
const EXTRA_COUNT_FIELDS = ['DeadTetranychusCount', 'EatenTwoSpotEggCount'];
const BENEFICIAL_FIELDS = ['LadybirdStethorusCount', 'LadybirdOtherCount', 'LacewingCount', 'PredatoryThripsCount',
  'PredatoryMidgeCount', 'SpiderCount', 'BeneficialOtherCount'];

const HIGH_COUNT_THRESHOLD = 100;   // per-leaf count that is flagged for review
const LATE_TIMESHEET_DAYS = 30;   // a late timesheet entry stays on Needs Attention this long
const HS_OPEN_WEEKS = 4;         // an accident report open longer than this goes on Needs Attention
const LEAVE_WAITING_DAYS = 7;     // leave still Pending after this many days is flagged
const STALE_ANALYSIS_DAYS = 7;      // "In Progress" longer than this is flagged
const AWAITING_ALERT_DAYS = 3;      // waiting for analysis longer than this is flagged

// ---------------------------------------------------------------------------
// Calculations — identical to app/js/logic.js and tools/leaf_target.py
// ---------------------------------------------------------------------------

/** Required Leaves = MAX(50, FLOOR((AreaHa × 10) / 5) × 5) */
function requiredLeaves(areaHa) {
  const area = Number(areaHa);
  if (areaHa === '' || areaHa === null || !isFinite(area) || area <= 0) return null;
  return Math.max(50, Math.floor((area * 10) / 5) * 5);
}

/** Custom sheet function: =REQUIRED_LEAVES(D2) */
function REQUIRED_LEAVES(areaHa) {
  if (Array.isArray(areaHa)) return areaHa.map(r => r.map(requiredLeaves));
  return requiredLeaves(areaHa);
}

/** NZ season, 1 July – 30 June: '2026-11-05' -> '2026/27'. Accepts 'YYYY-MM-DD'. */
function seasonOf(isoDate) {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(isoDate));
  if (!m) return '';
  const y = Number(m[1]);
  const start = Number(m[2]) >= 7 ? y : y - 1;
  return start + '/' + String(start + 1).slice(-2);
}

/** Monday of the week containing the date, 'YYYY-MM-DD' (for weekly trend pivots). */
function weekStarting(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate));
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Hop Farm')
    .addItem('Build leaf results export (one row per leaf)', 'buildLeafExport')
    .addItem('Build sample summary (one row per sample)', 'buildSampleSummary')
    .addItem('Run data quality report', 'buildDataQualityReport')
    .addSeparator()
    .addItem('Set export email addresses…', 'setExportRecipients')
    .addItem('Send me a test email', 'sendTestEmail')
    .addSeparator()
    .addItem('Back up now', 'backUpNow')
    .addItem('Turn on weekly backup', 'enableWeeklyBackup')
    .addItem('Turn off weekly backup', 'disableWeeklyBackup')
    .addSeparator()
    .addItem('Repair / extend workbook structure', 'setupHopFarmWorkbook')
    .addItem('Create Excel link for Time Sheets…', 'createExcelLink')
    .addItem('Build plant checks export', 'buildPlantExport')
    .addSeparator()
    .addItem('Connect Users & Setup sheet…', 'connectSetupSheet')
    .addItem('Connect Plant Health sheet…', 'connectPlantSheet')
    .addSeparator()
    .addItem('Set up as TEST copy…', 'setUpTestCopy')
    .addItem('Link copied sheets (moving Google account)…', 'linkCopiedSheets')
    .addItem('Show which sheets this script uses', 'showConnections')
    .addToUi();
}

// ---------------------------------------------------------------------------
// Workbook setup
// ---------------------------------------------------------------------------
function setupHopFarmWorkbook() {
  const ss = SpreadsheetApp.getActive();
  const setup = setupSs_();
  const plant = linkedSs_('plant');
  Object.keys(SCHEMA).forEach(name => ensureSheet_(ssFor_(name), name, SCHEMA[name]));
  if (setup) ensureSheet_(setup, 'AuditLog', SCHEMA.AuditLog); // log of changes to users
  applyFormatsAndValidation_();

  const usersSh = ssFor_('Users').getSheetByName('Users');
  migrateUsers_(usersSh);
  const seededUsers = defaultUsers_();
  const addedAdmin = seedIfEmpty_(usersSh, seededUsers);
  seedIfEmpty_(ssFor_('BlockVarieties').getSheetByName('BlockVarieties'), exampleBlockVarieties_());
  seedIfEmpty_(ssFor_('HelpReference').getSheetByName('HelpReference'), helpContent_());
  ensureSettings_();
  seedHazards_();
  seedPolicies_();

  [ss, setup, plant].forEach(book => {
    const sheet1 = book && book.getSheetByName('Sheet1');
    if (sheet1 && sheet1.getLastRow() === 0 && book.getSheets().length > 1) book.deleteSheet(sheet1);
  });

  ss.toast(addedAdmin && seededUsers.length
    ? 'Workbook ready. Your app access code is ' + seededUsers[0].AccessCode + ' (see the Users tab).'
    : 'Hop Farm workbook is ready.', 'Hop Farm', 15);
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  const lastCol = sh.getLastColumn();
  const existing = lastCol > 0
    ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String).filter(h => h !== '')
    : [];
  if (existing.length === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    const missing = headers.filter(h => existing.indexOf(h) === -1);
    if (missing.length) sh.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
  }
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold').setBackground('#e8f0e3');
  return sh;
}

function colIndex_(sh, header) {
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const i = headers.indexOf(header);
  if (i === -1) throw new Error('Column ' + header + ' not found on ' + sh.getName());
  return i + 1;
}

function columnRange_(sh, header) {
  return sh.getRange(2, colIndex_(sh, header), sh.getMaxRows() - 1, 1);
}

/** Protects data when someone edits the sheet by hand. The API validates too. */
function applyFormatsAndValidation_() {
  const tab = name => ssFor_(name).getSheetByName(name);
  const nonNegInt = SpreadsheetApp.newDataValidation()
    .requireFormulaSatisfied('=OR(ISBLANK(INDIRECT("RC",FALSE)),AND(ISNUMBER(INDIRECT("RC",FALSE)),INDIRECT("RC",FALSE)>=0,INDIRECT("RC",FALSE)=INT(INDIRECT("RC",FALSE))))')
    .setAllowInvalid(false)
    .setHelpText('Counts must be whole numbers of 0 or more.')
    .build();
  const positive = SpreadsheetApp.newDataValidation()
    .requireNumberGreaterThan(0).setAllowInvalid(false)
    .setHelpText('Area must be greater than zero hectares.').build();
  const statusList = SpreadsheetApp.newDataValidation()
    .requireValueInList(STATUS_LIST, true).setAllowInvalid(false).build();
  const roleList = SpreadsheetApp.newDataValidation()
    .requireValueInList(ROLES, true).setAllowInvalid(false).build();

  const leaf = tab('LeafAnalysis');
  COUNT_FIELDS.concat(['LeafNumber']).forEach(h =>
    columnRange_(leaf, h).setNumberFormat('0').setDataValidation(nonNegInt));
  ['AnalysisDateTime', 'CreatedAt', 'UpdatedAt'].forEach(h =>
    columnRange_(leaf, h).setNumberFormat('yyyy-mm-dd hh:mm:ss'));

  const bv = tab('BlockVarieties');
  columnRange_(bv, 'AreaHa').setNumberFormat('0.00').setDataValidation(positive);
  columnRange_(bv, 'UpdatedAt').setNumberFormat('yyyy-mm-dd hh:mm:ss');

  const samples = tab('Samples');
  columnRange_(samples, 'Status').setDataValidation(statusList);
  columnRange_(samples, 'CollectionDate').setNumberFormat('yyyy-mm-dd');
  columnRange_(samples, 'AreaHaAtCollection').setNumberFormat('0.00');
  ['TargetLeafCount', 'ActualLeafCount'].forEach(h =>
    columnRange_(samples, h).setNumberFormat('0'));
  columnRange_(samples, 'SampleNumber').setNumberFormat('@'); // Sample ID: text allowed
  ['AnalysisStartedAt', 'AnalysisCompletedAt', 'CreatedAt', 'UpdatedAt'].forEach(h =>
    columnRange_(samples, h).setNumberFormat('yyyy-mm-dd hh:mm:ss'));

  const users = tab('Users');
  columnRange_(users, 'Role').setDataValidation(roleList);
  columnRange_(users, 'AccessCode').setNumberFormat('@');
  ['Timesheets', 'TimesheetShifts', 'TimesheetTasks', 'LeaveRequests'].forEach(t => {
    const ts = tab(t);
    ['TimesheetID', 'WorkDate', 'StartTime', 'FinishTime', 'FirstDay', 'LastDay', 'ReturnDate'].forEach(h => { try { columnRange_(ts, h).setNumberFormat('@'); } catch (e) { /* column not on this tab */ } });
  });

  const plant = tab('PlantChecks');
  columnRange_(plant, 'InspectionTime').setNumberFormat('@'); // keep "14:30" as text
  columnRange_(plant, 'InspectionDate').setNumberFormat('yyyy-mm-dd');
  ['CreatedAt', 'UpdatedAt'].forEach(h => columnRange_(plant, h).setNumberFormat('yyyy-mm-dd hh:mm:ss'));
}

/** Returns true if rows were written. */
function seedIfEmpty_(sh, rows) {
  if (sh.getLastRow() > 1 || rows.length === 0) return false;
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const values = rows.map(obj => headers.map(h => (h in obj ? obj[h] : '')));
  sh.getRange(2, 1, values.length, headers.length).setValues(values);
  return true;
}

function usernameFromEmail_(email) {
  return String(email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9._-]+/g, '');
}

/** Name shown in the app and exports. Falls back to the old UserName column, then the email. */
function displayName_(u) {
  return String(u.FullName || u.UserName || u.UserEmail || '').trim();
}

/**
 * Upgrade a Users tab from the earlier layout (single UserName column):
 * fill blank FullName from UserName, and blank Username from the email address
 * (made unique). Existing values are never overwritten; the old UserName
 * column is left in place and can be deleted by hand afterwards.
 */
function migrateUsers_(sh) {
  if (!sh || sh.getLastRow() < 2) return;
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const col = h => headers.indexOf(h);
  const iEmail = col('UserEmail'), iUser = col('Username'), iFull = col('FullName'), iOld = col('UserName'), iRole = col('Role');
  if (iUser === -1 || iFull === -1) return;
  const range = sh.getRange(2, 1, sh.getLastRow() - 1, headers.length);
  const rows = range.getValues();
  const taken = new Set(rows.map(r => String(r[iUser]).trim().toLowerCase()).filter(Boolean));
  let changed = false;
  rows.forEach(r => {
    if (!String(r[iEmail]).trim()) return;
    if (iRole !== -1 && LEGACY_ROLES[String(r[iRole]).trim()]) { r[iRole] = LEGACY_ROLES[String(r[iRole]).trim()]; changed = true; }
    if (!String(r[iFull]).trim()) {
      const old = iOld === -1 ? '' : String(r[iOld]).trim();
      if (old) { r[iFull] = old; changed = true; }
    }
    if (!String(r[iUser]).trim()) {
      const base = usernameFromEmail_(r[iEmail]) || 'user';
      let name = base;
      for (let n = 2; taken.has(name); n++) name = base + n;
      taken.add(name);
      r[iUser] = name;
      changed = true;
    }
  });
  if (changed) range.setValues(rows);
}

function newAccessCode_() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function defaultUsers_() {
  const me = Session.getActiveUser().getEmail();
  const now = new Date();
  return me ? [{
    UserEmail: me, Username: usernameFromEmail_(me), FullName: me.split('@')[0], Role: 'Owner', Active: true,
    AccessCode: newAccessCode_(), CreatedAt: now, UpdatedAt: now
  }] : [];
}

/** Nelson Lakes Hops block list (from Jason, July 2026). Seeded only into an empty tab. */
function exampleBlockVarieties_() {
  const now = new Date();
  return [
    ['A1', 'Cascade', 7.84],
    ['B1', 'Nelson Sauvin', 19.78],
    ['C1', 'Nelson Sauvin', 10.26],
    ['C2', 'Paradisi', 1.27],
    ['C2', 'Riwaka', 8.24],
    ['D1', 'Nelson Sauvin', 9.50],
    ['D2', 'Nelson Sauvin', 15.47],
    ['E1', 'Cascade', 2.83],
    ['E1', 'Motueka', 3.48],
    ['E1', 'Nelson Sauvin', 0.79],
    ['F1', 'Motueka', 8.76],
    ['F2', 'Rakau', 14.39],
    ['F3', 'Southern Cross', 4.84],
    ['G1', 'Riwaka', 14.39],
    ['H1', 'Southern Cross', 3.38],
    ['H2', 'Nelson Sauvin', 3.77],
    ['I1', 'Riwaka', 4.06],
    ['I2', 'Nelson Sauvin', 11.19],
    ['I3', 'Nelson Sauvin', 4.52],
    ['I4', 'Motueka', 4.29],
    ['J1', 'Riwaka', 10.90],
    ['J2', 'Nelson Sauvin', 11.70],
    ['J2', 'SBH-02', 0.23],
    ['J3', 'Rakau', 3.62],
    ['K1', 'Motueka', 13.46],
    ['K2', 'Riwaka', 11.77],
    ['K3', 'Nelson Sauvin', 3.99],
    ['K4', 'Nelson Sauvin', 9.73],
    ['L1', 'Riwaka', 3.04],
    ['L2', 'Cascade', 13.86],
    ['L2', 'Comet NZ', 0.04],
    ['L2', 'SBH-02', 1.90],
    ['L2', 'SBH-04', 0.07],
    ['M4', 'Trial 1', 2.89],
    ['N1', 'Southern Cross', 7.45],
    ['N2', 'Motueka', 8.62],
    ['N2', 'SBH-02', 4.40],
    ['N3', 'Riwaka', 18.59],
    ['N4', 'Motueka', 15.42]
  ].map(r => ({
    BlockVarietyID: r[0] + '-' + String(r[1]).toUpperCase().replace(/[^A-Z0-9]+/g, ''),
    Block: r[0], Variety: r[1], AreaHa: r[2], Active: true, Notes: '', UpdatedAt: now
  }));
}

/** Starter help text. Check against the farm's own posters; add photo links in Image. */
function helpContent_() {
  const rows = [
    ['Identification', 'Two-spotted spider mite (Tetranychus urticae) — "2SM"',
     'Pest mite. Adults about 0.5 mm, oval, pale yellow-green to straw coloured with two dark spots on the body (the spots are food showing through). Usually on the underside of the leaf, often with fine webbing and pale stippling damage on the upper surface. Overwintering females can be orange-red — do not confuse with P. persimilis. Count every live mobile stage (adults and nymphs) as 2SM.'],
    ['Identification', 'Two-spotted mite eggs',
     'Tiny (about 0.13 mm), perfectly round, clear to pearly white when laid, turning creamy as they develop. Often among webbing on the leaf underside. Record as "2SM eggs", not in the live count.'],
    ['Identification', 'Phytoseiulus persimilis (PP) — predatory mite',
     'Beneficial predator. Slightly larger than TwoSM, bright orange-red, pear/teardrop shaped, no dark spots, long front legs and moves quickly. Count adults and nymphs as PP.'],
    ['Identification', 'Predator eggs',
     'Oval rather than round and roughly twice the size of TwoSM eggs; pinkish-orange to pale when fresh. Record as "PP eggs".'],
    ['Identification', 'Ladybirds (including the mite-eating Stethorus)',
     'Stethorus is a very small (about 1.5 mm) shiny black ladybird whose adults and larvae eat spider mites. Larger ladybirds and their larvae may also be present. Count under "Beneficials" and choose the type.'],
    ['Identification', 'Lacewings',
     'Green or brown lacewing larvae are long with large curved jaws; eggs sit on fine stalks. Count under "Beneficials" and choose the type.'],
    ['Identification', 'Other beneficial organisms',
     'Predatory thrips, predatory midge larvae (orange maggots in mite colonies), predatory bugs, spiders. Count under "Beneficials" and choose or type the type. If unsure, add a leaf comment and photo.'],
    ['How to', 'Collecting a sample in the field',
     '1) Before leaving Wi-Fi, open the app and check it says "All changes synced". 2) Tap New Mite Sample. 3) Enter the Sample ID written on the sample. 4) Choose the block and variety — the app shows how many leaves to collect. 5) Add comments or photos if something is unusual. 6) Tap Save sample. It is stored on the tablet even with no signal.'],
    ['How to', 'Analysing a sample in the office',
     '1) Open Analyse Samples and choose the sample. 2) Check the Sample ID matches. 3) Tap Start analysis. 4) Enter the five counts (PP, 2SM, PP eggs, 2SM eggs, Beneficials) and tap Save & next leaf — the next leaf opens automatically. 5) To pause, tap Save & stop (or Stop without saving on an empty leaf). Nothing is lost. 6) When all leaves are done, tap Complete analysis.'],
    ['How to', 'Zero means "looked and found none"',
     'Enter 0 when you have checked the leaf and found none of that organism. Blank counts cannot be saved, so a blank can never be mistaken for zero. The "Blanks → 0" button fills every empty count with 0 in one tap.'],
    ['How to', 'Syncing and offline use',
     'The badge at the top shows how many changes are waiting to upload. They upload automatically when the tablet has internet; tap the badge and then Sync now to force it. Do not sign out or clear the browser data while changes are waiting.'],
    ['How to', 'Getting the data into Excel',
     'Open Reports and tap "Leaf results CSV" (one row per leaf) or "Sample summary CSV" (one row per sample, with totals and averages). Open the file in Excel and use a PivotTable — for example rows = WeekStarting, columns = Block, values = average of AvgTwoSMPerLeaf — to see trends.']
  ];
  return rows.map((r, i) => ({
    HelpID: 'H' + String(i + 1).padStart(2, '0'), Category: r[0], Title: r[1],
    Description: r[2], Image: '', SortOrder: i + 1
  }));
}

// ---------------------------------------------------------------------------
// Reading and serialising tables
// ---------------------------------------------------------------------------
function tz_() {
  return SpreadsheetApp.getActive().getSpreadsheetTimeZone() || Session.getScriptTimeZone();
}

/** Raw rows (Date objects etc.) as objects keyed by header. */
function readTable_(name) {
  return readSheetObjects_(ssFor_(name).getSheetByName(name));
}

function headersOf_(sh) {
  return sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0] : [];
}

function readSheetObjects_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  const values = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  const headers = values.shift();
  return values
    .filter(r => r.some(v => v !== '' && v !== null))
    .map(r => headers.reduce((o, h, i) => { if (h !== '') o[h] = r[i]; return o; }, {}));
}

function toBool_(v) {
  return v === true || String(v).trim().toUpperCase() === 'TRUE' || String(v) === '1';
}

/** Sheet value -> JSON value. Dates become 'YYYY-MM-DD' or ISO strings. */
function serializeValue_(col, v) {
  if (BOOL_COLUMNS.indexOf(col) !== -1) return toBool_(v);
  if (col === 'InspectionTime' && v instanceof Date) return Utilities.formatDate(v, tz_(), 'HH:mm');
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return '';
    return DATE_COLUMNS.indexOf(col) !== -1
      ? Utilities.formatDate(v, tz_(), 'yyyy-MM-dd')
      : v.toISOString();
  }
  return v === null || v === undefined ? '' : v;
}

function serializeRow_(row) {
  const out = {};
  Object.keys(row).forEach(k => { out[k] = serializeValue_(k, row[k]); });
  return out;
}

/** JSON value -> sheet value. */
function deserializeValue_(col, v) {
  if (v === null || v === undefined || v === '') return '';
  if (BOOL_COLUMNS.indexOf(col) !== -1) return toBool_(v);
  if (DATE_COLUMNS.indexOf(col) !== -1) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));
    if (!m) throw new Error(col + ' must be a date');
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0); // midday: no TZ edge
  }
  if (DATETIME_COLUMNS.indexOf(col) !== -1) {
    const d = new Date(v);
    if (isNaN(d.getTime())) throw new Error(col + ' must be a date and time');
    return d;
  }
  return v;
}

/** Farm-local 'yyyy-MM-dd HH:mm:ss' — Excel reads this as a date and time. */
function localDateTime_(v) {
  const d = v instanceof Date ? v : (v ? new Date(v) : null);
  return d && !isNaN(d.getTime()) ? Utilities.formatDate(d, tz_(), 'yyyy-MM-dd HH:mm:ss') : '';
}

function isoDate_(v) {
  return v instanceof Date ? Utilities.formatDate(v, tz_(), 'yyyy-MM-dd') : String(v || '').slice(0, 10);
}

// ---------------------------------------------------------------------------
// Export rows (used by the menu and by the API's export action)
// ---------------------------------------------------------------------------
const LEAF_EXPORT_HEADERS = [
  'SampleID', 'SampleNumber', 'Season', 'CollectionDate', 'WeekStarting', 'Collector', 'Block',
  'Variety', 'AreaHa', 'TargetLeafCount', 'LeafNumber', 'Analyst', 'AnalysisDateTime',
  'PhytoseiulusCount', 'TetranychusCount', 'PredatorEggCount', 'TwoSpotEggCount',
  'DeadTetranychusCount', 'EatenTwoSpotEggCount', 'OtherBeneficialCount',
  'LadybirdStethorusCount', 'LadybirdOtherCount', 'LacewingCount', 'PredatoryThripsCount', 'PredatoryMidgeCount',
  'SpiderCount', 'BeneficialOtherCount', 'OtherBeneficialDescription', 'LeafComment', 'SampleComments',
  'AnalysisComments', 'SampleStatus', 'SamplePhoto1', 'SamplePhoto2', 'LeafPhoto'
];

const SUMMARY_HEADERS = [
  'SampleID', 'SampleNumber', 'Season', 'CollectionDate', 'WeekStarting', 'Block', 'Variety',
  'Status', 'TargetLeafCount', 'LeavesAnalysed', 'BelowTarget',
  'TotalTwoSM', 'AvgTwoSMPerLeaf', 'TotalPP', 'AvgPPPerLeaf',
  'TotalTwoSMEggs', 'TotalPredatorEggs', 'TotalOtherBeneficial',
  'PredatorToPestRatio', 'LeavesWithTwoSM', 'PctLeavesWithTwoSM', 'TotalDead2SM', 'TotalEaten2SMEggs', 'EarlyCompletionReason'
];

function userNames_() {
  return readTable_('Users').reduce((m, u) => { m[String(u.UserEmail).toLowerCase()] = displayName_(u); return m; }, {});
}

function nameOf_(names, email) {
  return names[String(email).toLowerCase()] || email || '';
}

function matchesFilter_(s, filter) {
  filter = filter || {};
  if (filter.season && s.Season !== filter.season) return false;
  if (filter.blockVarietyId && s.BlockVarietyID !== filter.blockVarietyId) return false;
  return true;
}

function liveLeaves_() {
  return readTable_('LeafAnalysis').filter(l => !toBool_(l.Deleted));
}

function leafExportRows_(filter) {
  const names = userNames_();
  const samples = readTable_('Samples')
    .filter(s => s.Status !== STATUS.CANCELLED && matchesFilter_(s, filter))
    .reduce((m, s) => { m[s.SampleID] = s; return m; }, {});
  return liveLeaves_()
    .filter(l => samples[l.SampleID])
    .sort((a, b) => {
      const sa = samples[a.SampleID], sb = samples[b.SampleID];
      return isoDate_(sa.CollectionDate).localeCompare(isoDate_(sb.CollectionDate)) ||
        compareBags_(sa.SampleNumber, sb.SampleNumber) ||
        String(a.SampleID).localeCompare(String(b.SampleID)) ||
        (Number(a.LeafNumber) - Number(b.LeafNumber));
    })
    .map(l => {
      const s = samples[l.SampleID];
      const d = isoDate_(s.CollectionDate);
      return [
        s.SampleID, s.SampleNumber, s.Season, d, weekStarting(d), nameOf_(names, s.CollectorEmail),
        s.Block, s.Variety, s.AreaHaAtCollection, s.TargetLeafCount, l.LeafNumber,
        nameOf_(names, l.AnalystEmail), localDateTime_(l.AnalysisDateTime),
        l.PhytoseiulusCount, l.TetranychusCount, l.PredatorEggCount, l.TwoSpotEggCount,
        l.DeadTetranychusCount === undefined ? '' : l.DeadTetranychusCount,
        l.EatenTwoSpotEggCount === undefined ? '' : l.EatenTwoSpotEggCount,
        l.OtherBeneficialCount].concat(BENEFICIAL_FIELDS.map(f => (l[f] === undefined ? '' : l[f])), [ l.OtherBeneficialDescription, l.LeafComment, s.SampleComments,
        s.AnalysisComments, s.Status, s.SamplePhoto1, s.SamplePhoto2, l.LeafPhoto
      ]);
    });
}

function sampleSummaryRows_(filter) {
  const leavesBySample = groupBy_(liveLeaves_(), 'SampleID');
  return readTable_('Samples')
    .filter(s => s.Status !== STATUS.CANCELLED && matchesFilter_(s, filter))
    .sort((a, b) => isoDate_(a.CollectionDate).localeCompare(isoDate_(b.CollectionDate)) ||
      compareBags_(a.SampleNumber, b.SampleNumber))
    .map(s => {
      const leaves = leavesBySample[s.SampleID] || [];
      const n = leaves.length;
      const sum = k => leaves.reduce((t, l) => t + (Number(l[k]) || 0), 0);
      const tsm = sum('TetranychusCount'), pp = sum('PhytoseiulusCount');
      const infested = leaves.filter(l => Number(l.TetranychusCount) > 0).length;
      const d = isoDate_(s.CollectionDate);
      return [
        s.SampleID, s.SampleNumber, s.Season, d, weekStarting(d), s.Block, s.Variety, s.Status,
        s.TargetLeafCount, n, n < Number(s.TargetLeafCount) ? 'YES' : 'NO',
        tsm, n ? round_(tsm / n) : '', pp, n ? round_(pp / n) : '',
        sum('TwoSpotEggCount'), sum('PredatorEggCount'), sum('OtherBeneficialCount'),
        tsm ? round_(pp / tsm) : '', infested, n ? round_(infested / n) : '',
        sum('DeadTetranychusCount'), sum('EatenTwoSpotEggCount'), s.EarlyCompletionReason
      ];
    });
}

// ---------------------------------------------------------------------------
// Plant checks export: one row per bay visit
// ---------------------------------------------------------------------------
const PLANT_EXPORT_HEADERS = [
  'RecordNumber', 'Season', 'InspectionDate', 'WeekStarting', 'InspectionTime', 'Inspector',
  'Block', 'Variety', 'Row', 'Bay',
  'BineHealth', 'CoirStatus', 'WeedPressure', 'GrassLength', 'TrellisIntegrity', 'IrrigationLeaks',
  'GrowthStage', 'BinesOnString', 'AvgBineHeightCm', 'MaxBineHeightCm',
  'InternodeUnder1mCm', 'Internode1to2mCm', 'Internode2to3mCm', 'AvgLateralLengthCm',
  'SnappedTipsBine', 'SnappedTipsLateral', 'OverallBineHealth', 'LeafColour', 'LeafSize', 'LeafDamage',
  'Comments', 'OverviewPhoto', 'LeafPhoto1', 'LeafPhoto2', 'CheckID'
];

function plantExportRows_(filter) {
  const names = userNames_();
  return readTable_('PlantChecks')
    .filter(c => !toBool_(c.Deleted) && matchesFilter_(c, filter))
    .sort((a, b) => isoDate_(a.InspectionDate).localeCompare(isoDate_(b.InspectionDate)) ||
      String(a.Block).localeCompare(String(b.Block), undefined, { numeric: true }) ||
      (Number(a.Row) - Number(b.Row)) || (Number(a.Bay) - Number(b.Bay)))
    .map(c => {
      const d = isoDate_(c.InspectionDate);
      return PLANT_EXPORT_HEADERS.map(h => {
        if (h === 'InspectionDate') return d;
        if (h === 'WeekStarting') return weekStarting(d);
        if (h === 'Inspector') return nameOf_(names, c.InspectorEmail);
        if (h === 'BinesOnString') return c.BinesTrained === undefined ? '' : c.BinesTrained; // stored as BinesTrained
        return c[h] === undefined ? '' : c[h];
      });
    });
}

function buildPlantExport() {
  const rows = plantExportRows_();
  // Written into the Plant Health sheet when one is connected.
  writeReport_('Export_PlantChecks', PLANT_EXPORT_HEADERS, rows, ssFor_('PlantChecks')).activate();
  SpreadsheetApp.getActive().toast(rows.length + ' plant checks. File > Download to save as Excel or CSV.', 'Hop Farm', 8);
}

/** Sections this user can use. Blank = all sections. */
function userSections_(u) {
  const role = normalizeRole_(u.Role);
  if (role === 'Trainee') return TRAINEE_SECTIONS.slice();
  if (role === 'Admin' || role === 'Owner') return SECTIONS.concat(USER_SECTIONS);
  const raw = String(u.Sections || '').split(',').map(x => x.trim()).filter(Boolean);
  const valid = raw.filter(x => SECTIONS.indexOf(x) !== -1);
  return (valid.length ? valid : SECTIONS.slice()).concat(USER_SECTIONS);
}

function toCsv_(headers, rows) {
  const esc = v => {
    const s = v === null || v === undefined ? '' : (v instanceof Date ? v.toISOString() : String(v));
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [headers].concat(rows).map(r => r.map(esc).join(',')).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------
// Menu reports
// ---------------------------------------------------------------------------
function writeReport_(tabName, headers, rows, book) {
  const ss = book || SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(tabName);
  if (!sh) sh = ss.insertSheet(tabName);
  sh.clearContents();
  sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  if (rows.length) sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
  sh.setFrozenRows(1);
  sh.getRange(1, headers.length + 2).setValue('Generated ' + new Date().toISOString());
  return sh;
}

function buildLeafExport() {
  const rows = leafExportRows_();
  writeReport_(REPORT_TABS.leafExport, LEAF_EXPORT_HEADERS, rows).activate();
  SpreadsheetApp.getActive().toast(rows.length + ' leaf rows. File > Download to save as Excel or CSV.', 'Hop Farm', 8);
}

function buildSampleSummary() {
  writeReport_(REPORT_TABS.sampleSummary, SUMMARY_HEADERS, sampleSummaryRows_()).activate();
}

function buildDataQualityReport() {
  writeReport_(REPORT_TABS.dataQuality, ['Severity', 'Table', 'RowID', 'Record', 'Issue'],
    dataQualityIssues_()).activate();
}

/** For the sheet report: [Severity, Table, RowID, Record, Issue] rows. */
function dataQualityIssues_() {
  return dataQualityList_().map(o => [o.severity, o.table, o.rowId, o.record, o.issue]);
}

/**
 * Everything worth an admin's attention, most serious first:
 * { severity: ERROR|WARN|INFO, table, rowId, record, issue, sampleId }.
 * sampleId links the issue to a sample in the app where there is one.
 */
function dataQualityList_() {
  const samples = readTable_('Samples');
  const leaves = liveLeaves_();
  const blocks = readTable_('BlockVarieties');
  const leavesBySample = groupBy_(leaves, 'SampleID');
  const sampleIds = new Set(samples.map(s => s.SampleID));
  const sampleById = samples.reduce((m, s) => { m[s.SampleID] = s; return m; }, {});
  const issues = [];
  const add = (sev, table, id, label, issue, sampleId) => issues.push({
    severity: sev, table: table, rowId: id, record: label, issue: issue, sampleId: sampleId || ''
  });
  const now = new Date();

  const usernames = {};
  readTable_('Users').forEach(u => {
    const un = String(u.Username || '').trim().toLowerCase();
    const label = displayName_(u) + ' <' + u.UserEmail + '>';
    if (!un) add('WARN', 'Users', u.UserEmail, label, 'Username is blank — this person can only sign in with their email');
    else if (usernames[un]) add('ERROR', 'Users', u.UserEmail, label, 'Username "' + un + '" is also used by ' + usernames[un] + ' — neither can sign in with it');
    else usernames[un] = u.UserEmail;
  });

  blocks.forEach(b => {
    if (!(Number(b.AreaHa) > 0)) add('ERROR', 'BlockVarieties', b.BlockVarietyID, b.Block + ' - ' + b.Variety, 'Area missing or not greater than zero');
  });

  const seen = {};
  samples.forEach(s => {
    const label = 'Sample ' + s.SampleNumber + ' · ' + s.Block + ' - ' + s.Variety;
    const n = (leavesBySample[s.SampleID] || []).length;
    ['SampleNumber', 'CollectionDate', 'CollectorEmail', 'BlockVarietyID', 'TargetLeafCount', 'Status']
      .forEach(f => { if (s[f] === '' || s[f] === null) add('ERROR', 'Samples', s.SampleID, label, f + ' is blank', s.SampleID); });
    if (s.TargetLeafCount !== '' && Number(s.TargetLeafCount) !== requiredLeaves(s.AreaHaAtCollection)) {
      add('WARN', 'Samples', s.SampleID, label, 'TargetLeafCount does not match AreaHaAtCollection', s.SampleID);
    }
    if (s.Status === STATUS.COMPLETE && n === 0) add('ERROR', 'Samples', s.SampleID, label, 'Marked complete with no leaf records', s.SampleID);
    if (s.Status === STATUS.COMPLETE && s.ActualLeafCount !== '' && Number(s.ActualLeafCount) !== n) {
      add('WARN', 'Samples', s.SampleID, label, 'ActualLeafCount (' + s.ActualLeafCount + ') differs from leaf records (' + n + ') — leaves edited after completion?', s.SampleID);
    }
    if (s.Status === STATUS.COMPLETE && n < Number(s.TargetLeafCount)) {
      add('INFO', 'Samples', s.SampleID, label, 'Completed below target (' + n + ' of ' + s.TargetLeafCount + ')' + (s.EarlyCompletionReason ? ' — ' + s.EarlyCompletionReason : ' — no reason given'), s.SampleID);
    }
    if (s.Status === STATUS.IN_PROGRESS && s.AnalysisStartedAt &&
        (now - new Date(s.AnalysisStartedAt)) / 86400000 > STALE_ANALYSIS_DAYS) {
      add('WARN', 'Samples', s.SampleID, label, 'Analysis in progress for more than ' + STALE_ANALYSIS_DAYS + ' days', s.SampleID);
    }
    if (s.Status === STATUS.AWAITING && s.CollectionDate instanceof Date) {
      const days = Math.floor((now - s.CollectionDate) / 86400000);
      if (days > AWAITING_ALERT_DAYS) add('WARN', 'Samples', s.SampleID, label, 'Waiting for analysis for ' + days + ' days', s.SampleID);
    }
    if (s.Status === STATUS.AWAITING && n > 0) add('WARN', 'Samples', s.SampleID, label, 'Has leaf records but status is still Awaiting Analysis', s.SampleID);
    if (s.Status !== STATUS.CANCELLED) {
      const key = s.Season + '|' + String(s.SampleNumber).trim().toLowerCase();
      if (seen[key]) add('WARN', 'Samples', s.SampleID, label, 'Sample ID also used by another sample in season ' + s.Season, s.SampleID);
      else seen[key] = s.SampleID;
    }
  });

  const leafKeys = {};
  leaves.forEach(l => {
    const owner = sampleById[l.SampleID];
    const label = (owner ? 'Sample ' + owner.SampleNumber + ' · ' + owner.Block + ' - ' + owner.Variety : 'Sample ' + l.SampleID) + ' · Leaf ' + l.LeafNumber;
    const sid = owner ? l.SampleID : '';
    if (!sampleIds.has(l.SampleID)) add('ERROR', 'LeafAnalysis', l.LeafAnalysisID, label, 'Leaf belongs to a sample that does not exist');
    const key = l.SampleID + '|' + l.LeafNumber;
    if (leafKeys[key]) add('ERROR', 'LeafAnalysis', l.LeafAnalysisID, label, 'Leaf number ' + l.LeafNumber + ' recorded twice in this sample (two tablets?)', sid);
    else leafKeys[key] = l.LeafAnalysisID;
    COUNT_FIELDS.forEach(c => {
      const v = l[c];
      if (v === '' || v === null) add('ERROR', 'LeafAnalysis', l.LeafAnalysisID, label, c + ' is blank', sid);
      else if (Number(v) < 0 || Number(v) !== Math.floor(Number(v))) add('ERROR', 'LeafAnalysis', l.LeafAnalysisID, label, c + ' is not a non-negative whole number', sid);
      else if (Number(v) > HIGH_COUNT_THRESHOLD) add('INFO', 'LeafAnalysis', l.LeafAnalysisID, label, c + ' is unusually high (' + v + ')', sid);
    });
  });

  // Time Sheets: days added or changed after their pay period closed (kept for 30 days), and leave waiting a long time for a decision.
  const dayText = v => (v instanceof Date ? Utilities.formatDate(v, tz_(), 'yyyy-MM-dd') : String(v || '').slice(0, 10));
  readTable_('Timesheets').forEach(t => {
    if (t.EntryStatus !== 'Late entry' && t.EntryStatus !== 'Change requested') return;
    if (t.UpdatedAt && (now - new Date(t.UpdatedAt)) / 86400000 > LATE_TIMESHEET_DAYS) return;
    add('WARN', 'Timesheets', t.TimesheetID, (t.UserName || t.UserEmail) + ' · timesheet for ' + dayText(t.WorkDate),
      t.EntryStatus + ' after the pay period closed' + (t.LateReason ? ': ' + t.LateReason : '') + '. Check it in Excel.');
  });
  readTable_('LeaveRequests').forEach(r => {
    if (r.Status !== 'Pending') return;
    const days = Math.floor((now - new Date(r.AppliedAt)) / 86400000);
    if (days > LEAVE_WAITING_DAYS) add('WARN', 'LeaveRequests', r.LeaveID, (r.UserName || r.UserEmail) + ' · leave ' + dayText(r.FirstDay) + ' to ' + dayText(r.LastDay),
      'Leave request waiting for approval for ' + days + ' days');
  });
  readTable_('HsReports').forEach(r => {
    if (r.ReportType !== 'accident' || r.Status === 'Closed') return;
    const days = Math.floor((now - new Date(r.ReportedAt)) / 86400000);
    if (days > HS_OPEN_WEEKS * 7) add('WARN', 'HsReports', r.ReportID, r.ReportNumber + ' · accident report',
      'Still open after ' + Math.floor(days / 7) + ' weeks. It goes to the General Manager (complete page 2 and close it).');
  });

  const order = { ERROR: 0, WARN: 1, INFO: 2 };
  issues.sort((a, b) => order[a.severity] - order[b.severity]);
  return issues;
}

function groupBy_(rows, key) {
  return rows.reduce((m, r) => { (m[r[key]] = m[r[key]] || []).push(r); return m; }, {});
}

function round_(x) { return Math.round(x * 1000) / 1000; }

// ---------------------------------------------------------------------------
// Moving tabs into a separate, connected spreadsheet:
//   'setup' — Users, BlockVarieties, HelpReference  ("Users & Setup")
//   'plant' — PlantChecks                           ("Plant Health")
// Copies, checks the copy, and only then switches over. The original tabs are
// renamed "OLD … (moved – delete)" and hidden, never deleted by the script.
// ---------------------------------------------------------------------------
function connectSetupSheet() { connectSheetPrompt_('setup'); }
function connectPlantSheet() { connectSheetPrompt_('plant'); }

function connectSheetPrompt_(kind) {
  const cfg = LINKED_SHEETS[kind];
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('Connect ' + cfg.title + ' sheet',
    'Create a new, empty Google Sheet (e.g. "Hop Farm – ' + cfg.title + '") and paste its address here.\n\n' +
    'These tabs will be moved into it and checked: ' + cfg.tables.join(', ') + '.',
    ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  try {
    ui.alert(cfg.title + ' sheet connected', connectSheet_(kind, res.getResponseText()), ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Not connected', e.message, ui.ButtonSet.OK);
  }
}

function sheetIdFromUrl_(text) {
  const s = String(text || '').trim();
  const m = /\/d\/([a-zA-Z0-9_-]{20,})/.exec(s);
  if (m) return m[1];
  if (/^[a-zA-Z0-9_-]{20,}$/.test(s)) return s;
  throw new Error('That does not look like a Google Sheets address. Copy it from the browser address bar of the new sheet.');
}

function connectSetupSheet_(urlOrId) { return connectSheet_('setup', urlOrId); }
function connectPlantSheet_(urlOrId) { return connectSheet_('plant', urlOrId); }

/** Returns a summary for the user. Throws (changing nothing) if anything looks wrong. */
function connectSheet_(kind, urlOrId) {
  const cfg = LINKED_SHEETS[kind];
  const main = SpreadsheetApp.getActive();
  const id = sheetIdFromUrl_(urlOrId);
  if (id === main.getId()) throw new Error('That is this sheet. Create a new, separate Google Sheet for ' + cfg.title + '.');
  for (const other in LINKED_SHEETS) {
    if (other !== kind && linkedSheetId_(other) === id) {
      throw new Error('That sheet is already connected as the ' + LINKED_SHEETS[other].title + ' sheet. Use a new, separate sheet.');
    }
  }
  const current = linkedSheetId_(kind);
  if (current === id) return 'This sheet is already connected. Nothing changed.';
  if (current) throw new Error('A different ' + cfg.title + ' sheet is already connected. Nothing changed.');
  let dest;
  try {
    dest = SpreadsheetApp.openById(id);
  } catch (e) {
    throw new Error('Could not open that sheet. Check the address, and that this Google account can edit it.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    // 1. Check everything before changing anything.
    const plan = cfg.tables.map(name => {
      const src = main.getSheetByName(name);
      const srcRows = readSheetObjects_(src);
      if (readSheetObjects_(dest.getSheetByName(name)).length) {
        throw new Error('The new sheet already has data in "' + name + '". Use an empty sheet. Nothing changed.');
      }
      return { name: name, src: src, srcRows: srcRows, srcHeaders: src ? headersOf_(src).filter(h => h !== '') : [] };
    });

    // 2. Copy (keeping any extra columns) and check the copy matches exactly.
    const summary = [];
    plan.forEach(p => {
      const sh = ensureSheet_(dest, p.name, SCHEMA[p.name]);
      const extra = p.srcHeaders.filter(h => headersOf_(sh).indexOf(h) === -1);
      if (extra.length) sh.getRange(1, headersOf_(sh).filter(h => h !== '').length + 1, 1, extra.length).setValues([extra]);
      const headers = headersOf_(sh);
      if (p.srcRows.length) {
        sh.getRange(2, 1, p.srcRows.length, headers.length)
          .setValues(p.srcRows.map(o => headers.map(h => (h in o ? o[h] : ''))));
      }
      const copied = readSheetObjects_(sh);
      const same = copied.length === p.srcRows.length && copied.every((o, i) =>
        p.srcHeaders.every(h => String(o[h]) === String(p.srcRows[i][h])));
      if (!same) {
        sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), headers.length).clearContent();
        throw new Error('The copy of "' + p.name + '" did not match. Nothing was switched over; this sheet is unchanged.');
      }
      summary.push('• ' + p.name + ': ' + p.srcRows.length + ' row' + (p.srcRows.length === 1 ? '' : 's') + ' copied and checked');
    });
    cfg.extraTabs.forEach(t => ensureSheet_(dest, t, SCHEMA[t]));

    // 3. Switch over, then retire the old tabs.
    PropertiesService.getScriptProperties().setProperty(cfg.prop, id);
    delete linkedSsCache_[kind];
    const retired = [];
    plan.forEach(p => {
      if (!p.src) return;
      p.src.setName('OLD ' + p.name + ' (moved – delete)');
      p.src.hideSheet();
      retired.push(p.name);
    });
    setupHopFarmWorkbook(); // formats and validation in the new sheet; seeds any empty tab

    const what = kind === 'setup' ? 'users, blocks and help' : 'plant health checks';
    return summary.join('\n') +
      '\n\nThe app now reads and saves ' + what + ' in the new sheet.' +
      (retired.length
        ? '\n\nThe old tabs here were renamed "OLD … (moved – delete)" and hidden. Check the new sheet, then delete them ' +
          '(View → Hidden sheets)' + (kind === 'setup' ? ' so the access codes are no longer in this file.' : '.')
        : '');
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Live and test copies.
// The workers use the LIVE spreadsheets and script. For development and
// testing, the three spreadsheets are copied (File → Make a copy) and the
// copy of Hop Farm Data is set up as a TEST copy: it is marked TEST (the app
// then shows a TEST banner) and linked to the TEST copies of Users & Setup
// and Plant Health, so nothing done in testing can touch the live sheets.
// ---------------------------------------------------------------------------
const ENV_PROP = 'ENVIRONMENT';

/** 'TEST' for a test copy, otherwise 'LIVE'. */
function environment_() {
  return PropertiesService.getScriptProperties().getProperty(ENV_PROP) === 'TEST' ? 'TEST' : 'LIVE';
}

function setUpTestCopy() {
  const ui = SpreadsheetApp.getUi();
  const ok = ui.alert('Set up as TEST copy',
    'Only do this in a COPY of Hop Farm Data, never in the live sheet.\n\n' +
    'You will need the addresses of your TEST copies of "Users & Setup" and "Plant Health".\n\nContinue?',
    ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  const a = ui.prompt('TEST Users & Setup', 'Paste the address of the TEST copy of Users & Setup:', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const b = ui.prompt('TEST Plant Health', 'Paste the address of the TEST copy of Plant Health:', ui.ButtonSet.OK_CANCEL);
  if (b.getSelectedButton() !== ui.Button.OK) return;
  try {
    ui.alert('TEST copy ready', setUpTestCopy_(a.getResponseText(), b.getResponseText()), ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Not changed', e.message, ui.ButtonSet.OK);
  }
}

/**
 * Mark this spreadsheet's script as TEST and link it to the given (already
 * populated) test copies, replacing any links copied over from the live sheet.
 * Checks each sheet has the expected tabs and is not the one currently linked
 * (which, in a fresh copy, is the LIVE sheet).
 */
function setUpTestCopy_(setupUrl, plantUrl) {
  const main = SpreadsheetApp.getActive();
  const props = PropertiesService.getScriptProperties();
  const targets = { setup: sheetIdFromUrl_(setupUrl), plant: sheetIdFromUrl_(plantUrl) };
  if (targets.setup === targets.plant) throw new Error('Users & Setup and Plant Health must be two different sheets.');
  const need = { setup: 'Users', plant: 'PlantChecks' };
  Object.keys(targets).forEach(kind => {
    const id = targets[kind];
    if (id === main.getId()) throw new Error('That is this sheet. Use the TEST copy of ' + LINKED_SHEETS[kind].title + '.');
    if (id === linkedSheetId_(kind)) {
      throw new Error('That ' + LINKED_SHEETS[kind].title + ' sheet is the one already linked, which in a fresh copy is the LIVE sheet. ' +
        'Make a copy of it (File → Make a copy) and use the copy. Nothing changed.');
    }
    let book;
    try { book = SpreadsheetApp.openById(id); } catch (e) {
      throw new Error('Could not open the ' + LINKED_SHEETS[kind].title + ' sheet. Check the address. Nothing changed.');
    }
    if (!book.getSheetByName(need[kind])) {
      throw new Error('The ' + LINKED_SHEETS[kind].title + ' sheet has no "' + need[kind] + '" tab. Use a copy of the live ' +
        LINKED_SHEETS[kind].title + ' sheet. Nothing changed.');
    }
  });
  props.setProperty(ENV_PROP, 'TEST');
  props.setProperty(SETUP_SHEET_PROP, targets.setup);
  props.setProperty(PLANT_SHEET_PROP, targets.plant);
  Object.keys(linkedSsCache_).forEach(k => delete linkedSsCache_[k]);
  setupHopFarmWorkbook();
  return 'This copy is now a TEST copy, linked to:\n• Users & Setup: ' + linkedSs_('setup').getName() +
    '\n• Plant Health: ' + linkedSs_('plant').getName() +
    '\n\nNext: Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone) and use that address ' +
    'in the TEST app only.';
}

/** Which spreadsheets this script reads and writes, and whether it is LIVE or TEST. */
function connectionsSummary_() {
  const main = SpreadsheetApp.getActive();
  const line = (label, book) => '• ' + label + ': ' + (book ? book.getName() + '\n   ' + book.getUrl() : '(not connected — kept in this sheet)');
  return 'This script is the ' + environment_() + ' server.\n\n' +
    line('Mite data (this sheet)', main) + '\n' + line('Users & Setup', setupSs_()) + '\n' + line('Plant Health', linkedSs_('plant'));
}

function showConnections() {
  SpreadsheetApp.getUi().alert('Hop Farm sheets', connectionsSummary_(), SpreadsheetApp.getUi().ButtonSet.OK);
}

// ---------------------------------------------------------------------------
// Weekly backup
// Every week (Sunday ~2am), an Excel copy of each Hop Farm spreadsheet (this one,
// Users & Setup and Plant Health when connected) is saved in the Drive folder
// "Hop Farm Backups". The last BACKUP_KEEP copies of each are kept; older ones go
// to the Drive bin (recoverable for 30 days). Excel copies carry no script, so a
// backup can never act as a server, and they open straight in Excel.
// ---------------------------------------------------------------------------
const BACKUP_FOLDER_NAME = 'Hop Farm Backups';
const BACKUP_KEEP = 12;
const BACKUP_PROP = 'LAST_BACKUP';
const BACKUP_FOLDER_PROP = 'BACKUP_FOLDER_ID';
const BACKUP_HANDLER = 'runWeeklyBackup';
const BACKUP_OVERDUE_DAYS = 8;

function backupBooks_() {
  return [SpreadsheetApp.getActive(), setupSs_(), linkedSs_('plant')].filter(Boolean);
}

function backupFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(BACKUP_FOLDER_PROP);
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* recreated below */ }
  }
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER_NAME);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER_NAME);
  props.setProperty(BACKUP_FOLDER_PROP, folder.getId());
  return folder;
}

/** Saves the backups and returns a short summary. Records the result for the app. */
function runBackup_() {
  const props = PropertiesService.getScriptProperties();
  const now = new Date();
  try {
    const folder = backupFolder_();
    const stamp = Utilities.formatDate(now, tz_(), 'yyyy-MM-dd');
    const token = ScriptApp.getOAuthToken();
    const saved = backupBooks_().map(book => {
      const res = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + book.getId() + '/export?format=xlsx',
        { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
      if (res.getResponseCode() !== 200) throw new Error('Could not export "' + book.getName() + '" (HTTP ' + res.getResponseCode() + ').');
      const name = book.getName() + ' – backup ' + stamp + '.xlsx';
      folder.createFile(res.getBlob().setName(name));
      return name;
    });
    const removed = pruneBackups_(folder);
    props.setProperty(BACKUP_PROP, JSON.stringify({ at: now.toISOString(), ok: true, files: saved.length }));
    return 'Saved in Drive → ' + BACKUP_FOLDER_NAME + ':\n• ' + saved.join('\n• ') +
      (removed ? '\n\n' + removed + ' older backup' + (removed === 1 ? '' : 's') + ' moved to the bin (kept: last ' + BACKUP_KEEP + ').' : '');
  } catch (e) {
    props.setProperty(BACKUP_PROP, JSON.stringify({ at: now.toISOString(), ok: false, error: String(e.message || e) }));
    throw e;
  }
}

/** Keeps the newest BACKUP_KEEP backups of each spreadsheet; returns how many were binned. */
function pruneBackups_(folder) {
  const groups = {};
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    const m = /^(.*) – backup \d{4}-\d{2}-\d{2}/.exec(f.getName());
    if (!m) continue;
    (groups[m[1]] = groups[m[1]] || []).push(f);
  }
  let removed = 0;
  Object.keys(groups).forEach(k => {
    groups[k].sort((a, b) => b.getDateCreated() - a.getDateCreated())
      .slice(BACKUP_KEEP).forEach(f => { f.setTrashed(true); removed++; });
  });
  return removed;
}

/** Called by the weekly trigger. */
function runWeeklyBackup() { runBackup_(); }

function backUpNow() {
  const ui = SpreadsheetApp.getUi();
  try { ui.alert('Backup done', runBackup_(), ui.ButtonSet.OK); } catch (e) { ui.alert('Backup failed', e.message, ui.ButtonSet.OK); }
}

function backupTriggers_() {
  return ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === BACKUP_HANDLER);
}

function enableWeeklyBackup_() {
  backupTriggers_().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger(BACKUP_HANDLER).timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(2).create();
  return 'Weekly backup is on: every Sunday around 2am, into Drive → ' + BACKUP_FOLDER_NAME + '. The last ' + BACKUP_KEEP + ' weeks are kept.';
}

function disableWeeklyBackup_() {
  const n = backupTriggers_().length;
  backupTriggers_().forEach(t => ScriptApp.deleteTrigger(t));
  return n ? 'Weekly backup is off. Existing backups are kept.' : 'Weekly backup was not on.';
}

function enableWeeklyBackup() {
  const ui = SpreadsheetApp.getUi();
  let msg = enableWeeklyBackup_();
  try { msg += '\n\nA first backup has been made now:\n' + runBackup_(); } catch (e) { msg += '\n\nThe first backup failed: ' + e.message; }
  ui.alert('Weekly backup', msg, ui.ButtonSet.OK);
}

function disableWeeklyBackup() {
  SpreadsheetApp.getUi().alert('Weekly backup', disableWeeklyBackup_(), SpreadsheetApp.getUi().ButtonSet.OK);
}

/** For the app's Needs attention screen. */
function backupStatus_() {
  let last = null;
  try { last = JSON.parse(PropertiesService.getScriptProperties().getProperty(BACKUP_PROP) || 'null'); } catch (e) { last = null; }
  let enabled = false;
  try { enabled = backupTriggers_().length > 0; } catch (e) { /* not yet authorised: run "Turn on weekly backup" in the sheet */ }
  const ageDays = last && last.ok ? (Date.now() - new Date(last.at).getTime()) / 86400000 : null;
  return {
    enabled: enabled,
    last: last,
    overdue: !enabled || !last || !last.ok || ageDays > BACKUP_OVERDUE_DAYS,
    folder: BACKUP_FOLDER_NAME,
    keep: BACKUP_KEEP
  };
}

// ---------------------------------------------------------------------------
// Moving to another Google account
// The sheets are copied into the new account (File → Make a copy), which also
// copies this script but not its settings, deployment or weekly trigger.
// Run this in the new copy of Hop Farm Data to link it to the new copies of
// Users & Setup and Plant Health. Photos and backups then go to the new
// account's Drive.
// ---------------------------------------------------------------------------
function linkCopiedSheets() {
  const ui = SpreadsheetApp.getUi();
  const ok = ui.alert('Link copied sheets',
    'Use this in the NEW copy of Hop Farm Data, after copying all the sheets into the new Google account.\n\n' +
    'You will need the addresses of the new copies of "Users & Setup" and "Plant Health".\n\nContinue?',
    ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  const a = ui.prompt('Users & Setup', 'Paste the address of the NEW copy of Users & Setup:', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const b = ui.prompt('Plant Health', 'Paste the address of the NEW copy of Plant Health (leave blank if you have no Plant Health sheet):', ui.ButtonSet.OK_CANCEL);
  if (b.getSelectedButton() !== ui.Button.OK) return;
  try {
    ui.alert('Sheets linked', linkCopiedSheets_(a.getResponseText(), b.getResponseText()), ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Not changed', e.message, ui.ButtonSet.OK);
  }
}

function linkCopiedSheets_(setupUrl, plantUrl) {
  const main = SpreadsheetApp.getActive();
  if (/^TEST\b/i.test(main.getName())) {
    throw new Error('This is a TEST sheet. Use Hop Farm → Set up as TEST copy… instead. Nothing changed.');
  }
  const props = PropertiesService.getScriptProperties();
  const targets = { setup: sheetIdFromUrl_(setupUrl) };
  if (String(plantUrl || '').trim()) targets.plant = sheetIdFromUrl_(plantUrl);
  if (!targets.setup) throw new Error('Paste the address of the Users & Setup sheet. Nothing changed.');
  if (targets.setup === targets.plant) throw new Error('Users & Setup and Plant Health must be two different sheets. Nothing changed.');
  const need = { setup: 'Users', plant: 'PlantChecks' };
  Object.keys(targets).forEach(kind => {
    const id = targets[kind];
    const title = LINKED_SHEETS[kind].title;
    if (id === main.getId()) throw new Error('That is this sheet. Use the new copy of ' + title + '. Nothing changed.');
    if (id === linkedSheetId_(kind)) {
      throw new Error('That ' + title + ' sheet is the one already linked (the old account\'s sheet). Use the new copy. Nothing changed.');
    }
    let book;
    try { book = SpreadsheetApp.openById(id); } catch (e) {
      throw new Error('Could not open the ' + title + ' sheet. Check the address, and that this Google account can edit it. Nothing changed.');
    }
    if (/^TEST\b/i.test(book.getName())) throw new Error('"' + book.getName() + '" is a TEST sheet. Use the live copy. Nothing changed.');
    if (!book.getSheetByName(need[kind])) {
      throw new Error('The ' + title + ' sheet has no "' + need[kind] + '" tab. Use a copy of the live ' + title + ' sheet. Nothing changed.');
    }
  });
  props.setProperty(ENV_PROP, 'LIVE');
  props.setProperty(SETUP_SHEET_PROP, targets.setup);
  if (targets.plant) props.setProperty(PLANT_SHEET_PROP, targets.plant); else props.deleteProperty(PLANT_SHEET_PROP);
  // Folders belong to the old account: start fresh ones in this account's Drive.
  props.getKeys().filter(k => /^PHOTO_FOLDER_/.test(k) || k === BACKUP_FOLDER_PROP || k === BACKUP_PROP)
    .forEach(k => props.deleteProperty(k));
  Object.keys(linkedSsCache_).forEach(k => delete linkedSsCache_[k]);
  setupHopFarmWorkbook();
  return connectionsSummary_() + '\n\nNext:\n1. Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).\n' +
    '2. Send the /exec address so the app can be switched over.\n3. Hop Farm → Turn on weekly backup.';
}

// ---------------------------------------------------------------------------
// Exports are emailed (CSV attached) instead of downloaded.
// Who receives them is stored in the script properties; change it with
// Hop Farm → Set export email addresses…
// ---------------------------------------------------------------------------
const EXPORT_RECIPIENTS_PROP = 'EXPORT_RECIPIENTS';
const DEFAULT_EXPORT_RECIPIENTS = ['growing@nelsonlakeshops.nz', 'jason@nelsonlakeshops.nz'];
const EXPORT_EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/**
 * The addresses set in the menu. If none were set: the real addresses on the LIVE server, but
 * only the script owner on a TEST server, so test data is never emailed to the real recipients.
 */
function exportRecipients_() {
  const raw = PropertiesService.getScriptProperties().getProperty(EXPORT_RECIPIENTS_PROP);
  const list = raw ? parseEmailList_(raw) : [];
  if (list.length) return list;
  const fromSheet = parseEmailList_(setting_('ExportEmails')).filter(x => EXPORT_EMAIL_RE.test(x));
  if (fromSheet.length) return fromSheet;
  if (environment_() === 'TEST') return [Session.getEffectiveUser().getEmail()];
  return DEFAULT_EXPORT_RECIPIENTS.slice();
}

function parseEmailList_(text) {
  const seen = {};
  return String(text || '').split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(x => {
    if (!x || seen[x]) return false;
    seen[x] = true;
    return true;
  });
}

/** Saves the addresses (comma or space separated). Throws if any is not a valid email address. */
function setExportRecipients_(text) {
  const list = parseEmailList_(text);
  if (!list.length) throw new Error('Enter at least one email address.');
  const bad = list.filter(x => !EXPORT_EMAIL_RE.test(x));
  if (bad.length) throw new Error('Not a valid email address: ' + bad.join(', ') + '. Nothing changed.');
  PropertiesService.getScriptProperties().setProperty(EXPORT_RECIPIENTS_PROP, list.join(','));
  return list;
}

function setExportRecipients() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Export email addresses',
    'Exports from the app are emailed to these addresses (separate several with commas).\n\nCurrently: ' + exportRecipients_().join(', '),
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  try {
    ui.alert('Saved', 'Exports will be emailed to:\n• ' + setExportRecipients_(r.getResponseText()).join('\n• '), ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Not changed', e.message, ui.ButtonSet.OK);
  }
}

/** Sends a short message to `to`. Running it from the menu also gives Google's one-time permission to send email. */
function sendTestEmail_(to) {
  MailApp.sendEmail({ to: to, subject: 'Nelson Lakes Hops: test email',
    body: 'This is a test. Exports from the app will be emailed from this account to: ' + exportRecipients_().join(', ') + '.',
    name: 'Nelson Lakes Hops app' });
  return to;
}

function sendTestEmail() {
  const ui = SpreadsheetApp.getUi();
  try {
    const to = sendTestEmail_(Session.getActiveUser().getEmail());
    ui.alert('Test email sent', 'Check the inbox of ' + to + '.\n\nExports will be emailed to:\n• ' + exportRecipients_().join('\n• '), ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Could not send', e.message, ui.ButtonSet.OK);
  }
}

// ---------------------------------------------------------------------------
// Settings tab (Users & Setup book): Key | Value | Description. The owner edits Value in the sheet.
// A blank Value means "use the default" so nothing breaks if a row is cleared.
// ---------------------------------------------------------------------------
const TS_TASKS_DEFAULT = ['Administration', 'Cleaning', 'Cultivating', 'Fertilising', 'Harvest - Drying/Baling', 'Harvest - Field', 'Harvest - Picker',
  'Mowing & Slashing (maintenance)', 'Pest Control', 'R&M (Buildings)', 'R&M (Fences/Gardens)', 'R&M (Picking Shed)', 'R&M (Plant & Machinery)', 'Stringing',
  'Tailing/Cutting', 'Vine Training', 'Weed Spraying', 'Development - Fences', 'Development - Ground prep', 'Development - Irrigation',
  'Development - Nursery/Planting', 'Development - Posts & Wires'].join('|');
const TS_PLACES_DEFAULT = ['All', 'YUZU', 'UME', 'Nursery', 'Other', 'Smoko Room', 'Mole Lodge', 'Kailoura Units', 'Offices', 'Workshop', 'Picker 1', 'Picker 2',
  'Kiln 1', 'Kiln 2', 'Energy Shed 1', 'Energy Shed 2', 'Pump Shed', '13A Mole Road', '13B Mole Road', '13C Mole Road', '17 Mole Road', 'Base Hut', 'REM Woolshed'].join('|');
// NZ public holidays from Dec 2026 to Dec 2027, plus the Nelson Anniversary. Please check against the official list; edit PublicHolidays in Settings.
const LEAVE_HOLIDAYS_DEFAULT = ['2026-12-25 Christmas Day', '2026-12-28 Boxing Day (observed)', '2027-01-01 New Year\'s Day', '2027-01-04 Day after New Year\'s Day (observed)',
  '2027-02-01 Nelson Anniversary Day', '2027-02-08 Waitangi Day (observed)', '2027-03-26 Good Friday', '2027-03-29 Easter Monday', '2027-04-26 Anzac Day (observed)',
  '2027-06-07 King\'s Birthday', '2027-06-25 Matariki', '2027-10-25 Labour Day', '2027-12-27 Christmas Day (observed)', '2027-12-28 Boxing Day (observed)'].join('|');
const TS_LEAVE_DEFAULT = ['Annual Leave', 'Alternative Leave', 'Sick Leave', 'Stat Holiday', 'Leave Without Pay', 'Other'].join('|');

const SETTING_DEFAULTS = [
  { Key: 'ExportEmails', Value: '', Description: 'Who receives emailed exports (comma separated). Blank = growing@ and jason@nelsonlakeshops.nz (a TEST server emails only the script owner).' },
  { Key: 'HsReportEmails', Value: 'admin@nelsonlakeshops.nz', Description: 'Health & Safety reports (near-miss, accident, hazard, observation) are emailed here straight away.' },
  { Key: 'HsGeneralManager', Value: '', Description: 'Who is the General Manager for Health & Safety sign-off: their login email or full name. Only they can reopen a closed accident report. While blank, any Owner can.' },
  { Key: 'HsSafetyManager', Value: '', Description: 'Who is the Health & Safety Manager (Ewan Morrell): their login email or full name. With the General Manager they sign off accident reports and mark actions complete. While both are blank, any Admin can.' },
  { Key: 'HsNoticeEmails', Value: 'jason@nelsonlakeshops.nz', Description: 'Also told that a Health & Safety report was made (add Richard here).' },
  { Key: 'EmailReporter', Value: 'FALSE', Description: 'TRUE = email the person who made a report a copy.' },
  { Key: 'AllowAnonymousReports', Value: 'FALSE', Description: 'TRUE = near-miss and observation forms may be sent without a name.' },
  { Key: 'FortnightStartDate', Value: '', Description: 'Time Sheets: first Monday of a pay fortnight, as YYYY-MM-DD. Set after testing.' },
  { Key: 'TimesheetEditCutoff', Value: 'Monday 08:00', Description: 'Time Sheets: a fortnight stays editable until this time (24-hour clock) on the Monday after it ends. Later changes need a reason.' },
  { Key: 'TimesheetTasks', Value: TS_TASKS_DEFAULT, Description: 'Time Sheets: the list of tasks, separated by | (a vertical bar).' },
  { Key: 'TimesheetPlaces', Value: TS_PLACES_DEFAULT, Description: 'Time Sheets: places and extra "blocks" (the hop blocks are added automatically), separated by |.' },
  { Key: 'LeaveEmails', Value: 'admin@nelsonlakeshops.nz', Description: 'Leave: new requests, and withdrawn approved requests, are emailed here (comma separated).' },
  { Key: 'PublicHolidays', Value: LEAVE_HOLIDAYS_DEFAULT, Description: 'Leave and Time Sheets: public holidays, as "YYYY-MM-DD Name" separated by | (a vertical bar). Not counted as working days.' },
  { Key: 'TimesheetLeaveTypes', Value: TS_LEAVE_DEFAULT, Description: 'Time Sheets: leave types, separated by |.' }
];

/** Adds any setting rows that are missing; never changes a Value that is already there. */
function ensureSettings_() {
  const sh = ssFor_('Settings').getSheetByName('Settings');
  if (!sh) return;
  const have = readSheetObjects_(sh).map(r => String(r.Key));
  const add = SETTING_DEFAULTS.filter(d => have.indexOf(d.Key) === -1);
  if (!add.length) return;
  const headers = headersOf_(sh);
  sh.getRange(sh.getLastRow() + 1, 1, add.length, headers.length)
    .setValues(add.map(o => headers.map(h => (h in o ? o[h] : ''))));
}

/** The text in a setting's Value cell, or its default if the row or Value is missing. */
function setting_(key) {
  const sh = ssFor_('Settings').getSheetByName('Settings');
  const row = sh ? readSheetObjects_(sh).filter(r => String(r.Key) === key)[0] : null;
  const v = row ? String(row.Value === null || row.Value === undefined ? '' : row.Value).trim() : '';
  if (v) return v;
  const d = SETTING_DEFAULTS.filter(x => x.Key === key)[0];
  return d && key !== 'ExportEmails' ? d.Value : '';
}

function settingBool_(key) {
  return /^(true|yes|1)$/i.test(setting_(key));
}

/** Orders Sample IDs the way people expect: 2 before 10, A2 before A10. */
function compareBags_(a, b) {
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

// The hazards on the Workplace Risk Register when the app was built (Jason's pages). Seeded once into an empty Hazards tab.
const HAZARD_SEED = [
  {"HazardID": 1,"Hazard": "Manual handling","PotentialOutcome": "Sprains or strains, serious injury","Likelihood": 4,"Consequence": 3,"ControlMeasures": "Use correct Manual Handling techniques | Training in Manual Handling | Use mechanical means for lifting heavy objects | Ask for help when moving heavy objects (two-person lifts) | Correct identification of weight of objects","LikelihoodWithControls": 3,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 2,"Hazard": "Slips, trips and falls","PotentialOutcome": "Falls resulting in serious injury","Likelihood": 3,"Consequence": 3,"ControlMeasures": "Keep work areas tidy | Use cones/barriers and/or danger tape to exclude workers from areas of higher risk | Coil all hoses/cables when not in use | Keep walkways clear at all times | Use signage to indicate wet floors","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 3,"Hazard": "Traffic and vehicles","PotentialOutcome": "Injury or death to people, damage to equipment","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Signage to indicate traffic areas | Exclusion zones for people or vehicles only | Obey speed limits | Flashing lights and reversing beepers | Designated parking areas | Hi-visibility clothing","LikelihoodWithControls": 3,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 4,"Hazard": "Diesel and petrol (tank and boiler)","PotentialOutcome": "Fire, explosion, serious environmental damage","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Bunded area for diesel tank | Exclusion zone for hot work/smoking | Signage warning of dangers | Procedure for tank filling and boiler operation | SDS for diesel available close by | Spillkit available close by and fully stocked","LikelihoodWithControls": 2,"ConsequenceWithControls": 4,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 5,"Hazard": "Sharp edges","PotentialOutcome": "Cuts","Likelihood": 3,"Consequence": 3,"ControlMeasures": "Wear the right type of gloves for the job you're doing | Be aware of where sharp edges are - training | Machine guards","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 6,"Hazard": "Working at height","PotentialOutcome": "Falling from height, serious injury or death","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Ladders and platforms have handrails and kickplates | Training in Working at Heights | Exclusion zones for workers underneath | Use elevated work platforms (must be trained)","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 7,"Hazard": "Noise","PotentialOutcome": "Hearing loss, distraction","Likelihood": 5,"Consequence": 3,"ControlMeasures": "Use ear muffs (not earplugs) | Signage for noisy areas | Take regular breaks when working in noisy areas","LikelihoodWithControls": 2,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 8,"Hazard": "Forklifts","PotentialOutcome": "Serious injury or death","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Trained operators only | Follow written procedures | Exclusion zone around machines | Stop when pedestrian approaches | Daily and weekly checks","LikelihoodWithControls": 2,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 9,"Hazard": "Bale press","PotentialOutcome": "Serious injury","Likelihood": 4,"Consequence": 3,"ControlMeasures": "Only trained operators to use equipment | Follow written procedures | Machine shut-off sensors and safety devices | Maintain 2m exclusion zone when operating | Keep hands clear","LikelihoodWithControls": 2,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 10,"Hazard": "Machinery maintenance or cleaning","PotentialOutcome": "Serious injury or death","Likelihood": 4,"Consequence": 4,"ControlMeasures": "Gates, guards and fences with interlocks | Lockout procedure with padlocks and lockboxes | No loose clothing in machinery area | No jewellery in machinery area","LikelihoodWithControls": 2,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 11,"Hazard": "Hop pollen","PotentialOutcome": "Eye irritation, breathing difficulties","Likelihood": 5,"Consequence": 2,"ControlMeasures": "Wear safety glasses or goggles during harvest processing | Easily accessible eyewash stations | Wear dust masks if required","LikelihoodWithControls": 3,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 12,"Hazard": "LPG (gas bottles on forklift)","PotentialOutcome": "Fire or explosion","Likelihood": 4,"Consequence": 4,"ControlMeasures": "Only use LPG forklifts in well ventilated areas | Make sure bottles are fitted in correct orientation | Make sure bottles are fitted by trained personnel | Check connections for leaks | Store empty and full bottles in designated areas only protected from traffic","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 13,"Hazard": "Conveyors and moving parts","PotentialOutcome": "Caught in machinery, serious injury or death","Likelihood": 4,"Consequence": 4,"ControlMeasures": "Gates, guards and fences with interlocks | Lockout procedure with padlocks and lockboxes | No loose clothing in machinery area | No jewellery in machinery area | Training on catch points on each machine (part of SOP)","LikelihoodWithControls": 2,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 14,"Hazard": "Falling bales","PotentialOutcome": "Serious injury or death","Likelihood": 5,"Consequence": 4,"ControlMeasures": "Don't stack bales more than 2 high | Only trained operators to stack bales | Follow written procedure for stacking and forklift use","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 15,"Hazard": "Sun","PotentialOutcome": "Sunburn, heat stroke and exhaustion","Likelihood": 5,"Consequence": 3,"ControlMeasures": "Wear appropriate clothing - long sleeves/trousers | Make sure sunscreen is readily available | Re-apply sunscreen after washing hands or as required | Wear sun hat or baseball cap | Stay hydrated | Take regular breaks","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 16,"Hazard": "Working in hot areas (e.g. kiln)","PotentialOutcome": "Heat stroke and exhaustion","Likelihood": 5,"Consequence": 3,"ControlMeasures": "Wear appropriate clothing | Stay hydrated | Take regular breaks | Follow written procedures for kiln work","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 17,"Hazard": "Anchor wires in hop gardens","PotentialOutcome": "Serious injury or death","Likelihood": 5,"Consequence": 4,"ControlMeasures": "Pay attention to location of wires | Don't drive across ends of rows","LikelihoodWithControls": 2,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 18,"Hazard": "Tractor hydraulics","PotentialOutcome": "Serious injury or death","Likelihood": 4,"Consequence": 4,"ControlMeasures": "Only trained operators to work with tractor hydraulics | Make sure PTO shafts are covered at all times | Fit all safety chains | Check all connections before use | Follow written procedures for tractor work | Take keys out of ignition when installing/removing PTO shafts","LikelihoodWithControls": 2,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 19,"Hazard": "Use of agrichemicals","PotentialOutcome": "Poisoning, contamination or environmental damage","Likelihood": 5,"Consequence": 4,"ControlMeasures": "Training - Growsafe certified operators only | Store chemicals as per manufacturers recommendations | SDS available close by | Never store or decant into unmarked containers | Store volatile chemicals separately | Signage for toxic/hazardous chemicals","LikelihoodWithControls": 2,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 20,"Hazard": "Dry hops and hop dust","PotentialOutcome": "Fire resulting in serious injury or death. Potential for major disruption to production","Likelihood": 5,"Consequence": 5,"ControlMeasures": "No smoking in machine shed/workshop/kiln area | Keep areas as clean as practical | Dry hops and hop dust are highly flammable | Make sure fire extinguishers are available and in date | Make sure there is high pressure water supply available close by","LikelihoodWithControls": 2,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 21,"Hazard": "Running water, ditches and trenches","PotentialOutcome": "Drowning, hypothermia","Likelihood": 4,"Consequence": 4,"ControlMeasures": "Stay well clear of running water | Only use designated fords to cross in vehicles and only when safe to do so | Be aware of your surroundings when working near water | Don't work alone near water | Don't try and cross ditches, trenches or creeks on foot when flowing or full of water","LikelihoodWithControls": 2,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 22,"Hazard": "Other contractors","PotentialOutcome": "Serious injury","Likelihood": 3,"Consequence": 3,"ControlMeasures": "Make sure you are aware of who else is working in your area | Use exclusion zones to keep other people out | Communicate high-risk activities to other contractors | Display known hazards on Hazard board at entrance to work area | Read other contractors Hazards boards","LikelihoodWithControls": 3,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 23,"Hazard": "Wire work","PotentialOutcome": "Serious injury, eye damage, lacerations","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Always wear eye protection when doing wire work | Wear gloves when required | Keep out of the line-of-fire when straining wires | Make sure wires are held securely (both ends) before cutting | Watch for twisted chains | Watch for others working in your area","LikelihoodWithControls": 3,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 24,"Hazard": "Driving","PotentialOutcome": "Serious injury or death","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Slow down on gravel roads | Avoid driving when fatigued | Leave long enough following distances from other vehicles | Drive to the conditions | Slow down when passing local properties (could be children, keep dust down) | Stay in your own lane","LikelihoodWithControls": 3,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 25,"Hazard": "Fatigue","PotentialOutcome": "Serious injury or death","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Take regular breaks | Keep hydrated | Make sure you get enough sleep","LikelihoodWithControls": 3,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 26,"Hazard": "Livestock","PotentialOutcome": "Serious injury or death","Likelihood": 4,"Consequence": 4,"ControlMeasures": "Leave all gates as you find them | Don't approach livestock - ALWAYS call for help | Slow down on access roads, particularly in the dark/mist | If you are near any - no loud noises or sudden movements","LikelihoodWithControls": 3,"ConsequenceWithControls": 3,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 27,"Hazard": "Weather (rain, snow, ice)","PotentialOutcome": "Serious injury or death","Likelihood": 4,"Consequence": 3,"ControlMeasures": "Always drive to the conditions | Slow down in wet, icy, misty weather | Watch out for slippery ground, rocks, mud, ice | Wear appropriate clothing to stay dry and warm","LikelihoodWithControls": 3,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 28,"Hazard": "Lightning","PotentialOutcome": "Serious injury or death","Likelihood": 4,"Consequence": 4,"ControlMeasures": "Stop work immediately | Stay away from hop poles and wires | Return to safe area (e.g. Lunchroom)","LikelihoodWithControls": 4,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 29,"Hazard": "Spraying","PotentialOutcome": "Contamination, poisoning, injury","Likelihood": 3,"Consequence": 3,"ControlMeasures": "Check rating of all equipment before use | Don't over-pressurise spray equipment | Wear all correct PPE","LikelihoodWithControls": 3,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 30,"Hazard": "Re-fuelling vehicles (diesel or petrol)","PotentialOutcome": "Fire, explosion, serious environmental damage","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Stop engines before re-fuelling | No smoking within 10m of fuel bowsers | Avoid fuel spills | Wear all correct PPE | Clean up any spills immediately (spill kit nearby) | Only fill approved containers | Only fill containers when they are on the ground, not in the back of utes or trucks","LikelihoodWithControls": 3,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 31,"Hazard": "Irrigation work (open trenches, glue)","PotentialOutcome": "Falls, dizziness","Likelihood": 3,"Consequence": 3,"ControlMeasures": "No work in trenches deeper than 1m | Use glue in well-ventilated areas | Make sure you have easy access/egress from trench | Don't jump over open trenches","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 32,"Hazard": "Welding and hot work","PotentialOutcome": "Fire or explosion","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Keep work areas clean and tidy | Remove or cover all flammable materials | Make sure you have a fire extinguisher | Use Hot Work Permit","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2024-08-07","NextReview": "2025-08-07"},{"HazardID": 33,"Hazard": "Fire in long dry grass","PotentialOutcome": "Fire","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Make sure every vehicle has a fire extinguisher in it | Don't stop vehicles in areas of long dry grass after working | Keep grass short in areas where vehicles will be parked","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2025-01-08","NextReview": "2026-01-08"},{"HazardID": 34,"Hazard": "Tractor moves if shuttle lever is bumped when getting out","PotentialOutcome": "Serious injury or death","Likelihood": 3,"Consequence": 4,"ControlMeasures": "Make sure you take the tractor out of gear BEFORE getting out.","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2025-01-08","NextReview": "2026-01-08"},{"HazardID": 35,"Hazard": "Headlands and other areas becoming very wet after heavy rain","PotentialOutcome": "Vehicles stuck in mud; Losing control of vehicle; Hitting fences or poles","Likelihood": 5,"Consequence": 2,"ControlMeasures": "Restrict vehicle access to wet areas | Wait until areas dry out before accessing | Add hardfill to areas that are often wet","LikelihoodWithControls": 3,"ConsequenceWithControls": 2,"LastUpdate": "2025-10-22","NextReview": "2026-10-22"},{"HazardID": 36,"Hazard": "Turning at headlands against the taper of the rows","PotentialOutcome": "Hitting poles; Serious injury or death","Likelihood": 4,"Consequence": 4,"ControlMeasures": "Train operators to not turn against taper (if possible) | Slow down when turning | Don't use brake assist when turning | Plan your work to avoid turning against taper | Turn into next row instead | Stop and line up properly before entering row","LikelihoodWithControls": 2,"ConsequenceWithControls": 2,"LastUpdate": "2025-10-22","NextReview": "2026-10-22"}
];

function riskColour_(rating) {
  return rating >= 10 ? 'Red' : rating >= 5 ? 'Amber' : 'Green';
}

/** Puts the starting hazards into an empty Hazards tab (never touches a tab that already has rows). */
function seedHazards_() {
  const sh = ssFor_('Hazards').getSheetByName('Hazards');
  if (!sh || sh.getLastRow() > 1) return false;
  const rows = HAZARD_SEED.map(h => Object.assign({}, h, hazardRatings_(h), { Status: 'On register' }));
  return seedIfEmpty_(sh, rows);
}

function hazardRatings_(h) {
  const r = Number(h.Likelihood) * Number(h.Consequence);
  const c = Number(h.LikelihoodWithControls) * Number(h.ConsequenceWithControls);
  return { RiskRating: r, RiskColour: riskColour_(r), RiskRatingWithControls: c, RiskColourWithControls: riskColour_(c) };
}

// The policies as first supplied (Jason's Word files, as text). Seeded once into an empty Policies tab; after that edit the sheet.
const POLICY_SEED = [
  {"PolicyID": "blood-bodily-fluids", "Title": "Blood and Bodily Fluids Policy", "Version": "1.0", "VersionDate": "2023-02-10", "Group": "Policy", "Body": "## Goals\n\nThe purpose of this policy is to protect Nelson Lakes Hops workers and hops from contamination by blood borne diseases.\n\n## Requirements\n\nIn the event of blood or other bodily fluids coming into contact with hops, processing equipment or surfaces within the processing areas all work must stop immediately.\n\nAll contaminated surfaces and equipment must be thoroughly cleaned and sanitised by a responsible person (as designated by the General Manager).\n\nAny hops contaminated by blood or bodily fluids must be disposed of in waste containers.\n\nAll efforts must be made to ensure that no contaminated product leaves the facility, other than as waste product.\n\nAll contaminated areas must be inspected and signed off by the Quality Assurance Manager or General Manager before production restarts.\n\nThe General Manager will be responsible for arranging a full investigation of all instances of contamination. A report will be produced detailing the circumstances of the contamination, including recommendations to prevent reoccurrence.", "SortOrder": 1, "Active": true, "VisitorVisible": false},
  {"PolicyID": "bullying-harassment", "Title": "Bullying and Harassment Policy", "Version": "1.0", "VersionDate": "2023-03-07", "Group": "Policy", "Body": "## Goals\n\n## The purpose of this policy is to provide an environment within the workplace where everyone feels safe and included. This policy will detail the expectations of workers for behaviour within the workplace and the structure for reporting and dealing with breaches of this policy.\n\n## Issues\n\nBullying and other forms of harassment can have very serious (even life-threatening) impacts on team members. They can lead to increased occupational stress, reduced productivity and affect worker’s personal lives.\n\nNelson Lakes Hops is committed to providing a safe, supportive, and inclusive work environment where bullying and harassment is not tolerated in any form.\n\nBullying and harassment based upon sexual, religious, ethnic, or cultural differences is unacceptable and will not be tolerated.\n\n## Expectations\n\nEveryone at Nelson Lakes Hops is expected to:\n\n- Treat other team members with respect.\n\n- Behave in ways that contribute to a safe and positive workplace.\n\n- Be understanding of people’s differences.\n\n- Not take advantage of others.\n\n- Report any behaviour that they believe to be a breach of this policy.\n\nAll supervisors, managers and leaders are expected to:\n\n- Lead by example.\n\n- Help build a respectful work environment.\n\n- Encourage team members to talk through any issues that may be considered as bullying or harassment.\n\n- Treat all complaints seriously and take prompt action to achieve resolution.\n\n## Bullying\n\nBullying is repeated and unreasonable behaviour directed at a team member or group of employees that creates a risk to their health and safety and/or has a detrimental effect on that employee or group of employees.\n\n- Repeated behaviour is persistent and can involve different actions over time.\n\n- Unreasonable behaviour is behaviour that a reasonable person in the same circumstances would consider to be victimizing, humiliating, intimidating, or threatening.\n\nBullying is often intentional, with the aim of gaining power and dominance over others and causing fear or distress. It can, however, also be unintentional where the perpetrator’s actions, although not intended to cause fear or distress do have this effect on others.\n\nExamples of bullying include:\n\n- Put downs, belittling comments, persistent criticism.\n\n- Public humiliation, teasing or taunting.\n\n- Intimidation through the misuse of power, threats of violence or loss of job.\n\n- Exclusion, isolation or ignoring.\n\n- Verbal abuse, shouting or yelling.\n\n- Any of the above behaviours that takes place in person, by email, text message, online or by other social media channels.\n\nBullying is not:\n\n- One-off or occasional instances of forgetfulness, rudeness, or tactlessness (however it may be considered harassment).\n\n- Setting high performance standards.\n\n- Constructive feedback and genuine peer review.\n\n- A reasonable request from your supervisor.\n\n- A single incident of unreasonable behaviour, although any such incidents need to be addressed to avoid escalation.\n\n# Harassment\n\n## Definition\n\nHarassment is when the behaviour of one person directed towards another makes that person feel uncomfortable. It can include but is not limited to watching, loitering, following, or accosting the other person, interfering with their property, or acting in ways that cause them to fear for their safety.\n\nHarassment is most often intentional, with the aim of humiliating, causing offense or intimidating others. It can also include unwanted attention, whether sexual in nature or not.\n\nExamples can include:\n\n- Preventing or hindering access to the workplace or areas within the workplace.\n\n- Persistent following, loitering near or accosting other team members.\n\n- Giving other team members offensive material or leaving it where it will be seen by others.\n\n- Perpetrating and circulating gossip about other team members.\n\n- Interfering with other team member’s property.\n\nHarassment is not:\n\n- Behaviour based on mutual attraction, including development of consenting relationships.\n\n- Occasional and appropriate comments on a person’s appearance.\n\n- Appropriate performance management and feedback.\n\n# Sexual Harassment\n\nSexual harassment is language, physical behaviour or visual material of a sexual nature which is unwelcome and/or offensive to any team member. If it is repeated or significant in nature it can have a detrimental effect on team member’s mental health, job performance and experience at work.\n\nExamples of sexual harassment include:\n\n- Unwelcome sexual advances or physical contact.\n\n- Sexually oriented remarks or abuse.\n\n- Offensive gestures or comments.\n\n- Promises of preferential treatment in return for sex.\n\n- Threats of detrimental treatment if sex is not provided.\n\n- Use of pictures/posters/videos of a sexual nature.\n\n- Persistent and unwelcome social invitations, phone calls, texts, emails or social media messages at work or home.\n\nSexual harassment includes any direct or indirect requests for any sexual contact or activity with an implied or overt promise of preferential treatment or detrimental treatment that could affect employment status.\n\n# Racial Harassment\n\nRacial harassment is unwelcome language, visual material or physical behaviour that directly or indirectly expresses hostility against, brings into contempt, or ridicules a team member on the grounds of their race, colour, ethnicity, or national origin.\n\nExamples of racial harassment can include:\n\n- Jokes, remarks, insults, songs, innuendos or direct comments about cultural differences, ethnic origin, or race.\n\n- Name-calling or deliberately mispronouncing names.\n\n- Making fun of the way people dress, speak or look relating to their ethnic origin.\n\n- Offensive material.\n\n- Threatening behaviour based on cultural differences, ethnic origin, or race.\n\n# Procedure for dealing with discrimination, bullying or harassment\n\nNelson Lakes Hops takes the issue of harassment seriously and will investigate all genuine complaints promptly and fairly.\n\nAll investigations will be carried out in confidence and all complaints will be taken seriously.\n\nShould any team member feel like they are being harassed in any way they should speak to their supervisor or another trusted team member or the General Manager.\n\n## Informal Level\n\n- If they feel safe to do so, the employee can go to the person they believe is discriminating, bullying, or harassing them and ask them to stop.\n\n- The supervisor or manager can hold an informal meeting with the person allegedly doing the discriminating, bullying, or harassment.\n\n- The supervisor or manager can call an informal meeting including both parties to discuss the alleged discrimination, bullying, or harassment.\n\n## Formal Level\n\n- Make a formal complaint to your supervisor or manager. This will be fully investigated.\n\n- The employee making the complaint will have the choice of how they wish to pursue the matter, either informally or formally.\n\n- Where a formal complaint is made an investigation will be conducted by the manager. The person conducting the investigation may carry out interviews with all those involved, including witnesses. All interviewees are entitled to have a representative of their choice present for support.\n\n- A written report of the investigation will be produced.\n\n- The outcome of the investigation will be shared with all involved parties. Any actions required will be directed by the manager.\n\n- All complaints will be taken seriously and all employees making complaints shall not be adversely affected because of their complaint. If however the complaint is found to be spurious or vindictive, disciplinary action may be taken.\n\n## Confidentiality\n\nAll information concerning formal or informal investigations will be treated in the strictest confidentiality by Nelson Lakes Hops. No part of any investigation will be divulged to anyone without a specific need. It may be necessary to share specific details of any complaint with potential witnesses and the person named in the complaint to establish all the relevant facts.", "SortOrder": 2, "Active": true, "VisitorVisible": false},
  {"PolicyID": "clothing", "Title": "Clothing Policy", "Version": "1.0", "VersionDate": "2023-02-10", "Group": "Policy", "Body": "## Goals\n\nThe purpose of this policy is to set minimum expectations for clothing and personal effects to minimise the risk of contamination of hops at Nelson Lakes Hops.\n\n## Requirements\n\n- All clothing must be clean and maintained in a way that limits the risk of contamination.\n\n- Personal belongings must only be stored in designated areas.\n\n- The lunchroom and ablutions are situated away from processing areas and production equipment.\n\n- A separate refrigerator is supplied for storage of employee foodstuffs.\n\n- Jewellery, body piercings and false nails are NOT PERMITTED in processing areas during harvest activities.\n\n- Hair coverings (hairnets or hats) must be ALWAYS worn in processing areas during harvest activities.\n\n- No loose clothing is allowed in any of the processing areas during harvest activities. There is a high risk of entanglement in conveyors and other equipment.", "SortOrder": 3, "Active": true, "VisitorVisible": false},
  {"PolicyID": "drugs-alcohol", "Title": "Drugs and Alcohol Policy", "Version": "1.0", "VersionDate": "2023-03-07", "Group": "Policy", "Body": "## Goals\n\nThe purpose of the Drug and Alcohol Policy is to ensure that no one comes to work or is at work under the influence of alcohol or other drugs.\n\n## Responsibilities\n\nYou are required to consent to provide breath, urine, saliva, or blood samples if requested by Nelson Lakes Hops Ltd for the purpose of testing for alcohol or other drugs. Any samples requested will only be taken and tested by an accredited drug testing organisation. All results will be treated as confidential by Nelson Lakes Hops.\n\nYou may be asked to provide a sample for testing if:\n\n- You have an accident on site.\n\n- You appear to be under the influence of alcohol or other drugs.\n\n- Your actions suggest that you may be under the influence of alcohol or other drugs.\n\nRefusal to provide a sample when requested will be treated as a positive test result and may result in disciplinary action.\n\n## The following instances can result in dismissal:\n\n- Failure to provide a sample as requested without an acceptable reason.\n\n- Providing a second or subsequent positive test to alcohol or other drugs.\n\n- Failure to complete a recommended rehabilitation programme.\n\n## Prescription medication\n\nYou must advise Nelson Lakes Hops if you are taking any prescribed medication that could affect your ability to carry out your job. For example, if your job involves driving or operating machinery and you are taking a prescription drug that recommends you do not drive or operate machinery.\n\n## Health and Safety\n\n## Being under the influence of alcohol or other drugs in the workplace is a serious hazard to you and others and can have catastrophic consequences. If you think you may still be under the influence before you come to work – DON’T COME TO WORK.", "SortOrder": 4, "Active": true, "VisitorVisible": false},
  {"PolicyID": "first-aid", "Title": "First Aid Policy", "Version": "1.0", "VersionDate": "2023-03-07", "Group": "Policy", "Body": "The purpose of the First Aid Policy is to ensure the best possible initial care for any hurt or injured employees should an accident occur.\n\nThis is achieved by having trained first aiders available on site and fully stocked first aid kits easily accessible all the time.\n\nNelson Lakes Hops will always have a minimum of one fully trained first aider on site at any time. During harvest activities this increases to a minimum of 3 trained first aiders available on the farm. Nelson Lakes Hops will maintain a training register and ensure first aiders training is current. A list of trained first aiders will be posted here:\n\n- In the lunchroom.\n\n- In the offices.\n\nA fully stocked first aid kit is available in the lunchroom. Smaller kits will be available in each vehicle. First aid kits will be checked regularly to ensure:\n\n- All items are available in quantities listed.\n\n- All items are within their expiry dates.\n\n- All items are in good condition.\n\n- All relevant items are available, e.g. if conditions have changed and different gloves or plasters may be required.\n\n- There are no items in the first aid that should not be there.\n\n- The kits are easily accessible and signposted.\n\n- The trained first aider’s list is up to date and current.", "SortOrder": 5, "Active": true, "VisitorVisible": false},
  {"PolicyID": "food-safety", "Title": "Food Safety Policy", "Version": "1.0", "VersionDate": "2023-03-07", "Group": "Policy", "Body": "Nelson Lakes Hops has a legal requirement to ensure that all hops and hop products produced for sale are safe for use as foodstuffs.\n\n## Goals\n\nThis policy:\n\n- Shows the continuous commitment of Nelson Lakes Hops Ltd management and employees to Food Safety.\n\n- Aims to remove or reduce the risks to food safety by eliminating hazards that could result in biological, chemical, or physical contamination of product.\n\n- Maintaining best practices to meet customer’s expectations of product quality.\n\n- Aims to ensure all work activities with food safety in mind.\n\n## Responsibilities \n\nNelson Lakes Hops management is responsible for providing and maintaining:\n\n- Food Safety responsibility.\n\n- All the necessary equipment and training to ensure good Food Safety practices.\n\n- Awareness of Food Safety requirements.\n\n- Responding to and resolving Food Safety issues quickly.\n\n- Reporting and recording non-compliances.\n\n- Annual review of any customer complaints or quality issues.\n\nWorkers are responsible for:\n\n- Ensuring they follow correct Food Safety procedures (refer to Nelson Lakes Hops – Food Safety Manual).\n\n- Take part in all the required training to ensure good Food Safety practices.\n\n- Reporting any non-compliances as soon as they are found.\n\n- Following specific company policies:\n\n  - Sickness Policy\n\n  - Hygiene Policy\n\n  - Clothing Policy\n\n  - Blood and Bodily Fluids Policy\n\n  - Glass Policy\n\nVisitors and contractors are expected to:\n\n- Ensure that none of their actions compromise Food Safety.\n\n- Follow any instructions given by any Nelson Lakes Hops team member regarding Food Safety.", "SortOrder": 6, "Active": true, "VisitorVisible": false},
  {"PolicyID": "glass", "Title": "Glass Policy", "Version": "1.0", "VersionDate": "2023-02-10", "Group": "Policy", "Body": "## Goals\n\nThe purpose of this policy is to eliminate the risk of glass contaminating hops at Nelson Lakes Hops.\n\n## Requirements\n\n- All lighting shall be shatterproof or protected by covers. Only PET sleeved shatterproof tubes are to be fitted in tube lights.\n\n- No glass bulb/tubes are to be placed near any machinery.\n\n- No glass (in any form, e.g. bottles, beakers, etc.) is to be near any machinery.\n\n- All glass items shall be removed from processing areas.\n\n- Any glass items required for hop processing shall be logged and checked regularly (according to a frequency determined by risk assessment).\n\n- In case of glass breakage in or near processing areas the clean-up will be supervised by a responsible person (as designated by the General Manager). Clean-up will be done using gloves and dustpan and brush and all contaminated hops will be disposed of in suitable waste containers.", "SortOrder": 7, "Active": true, "VisitorVisible": false},
  {"PolicyID": "hygiene", "Title": "Hygiene Policy", "Version": "1.0", "VersionDate": "2023-03-07", "Group": "Policy", "Body": "## Goals\n\nThe purpose of the Hygiene policy is to protect our workers from risks in the workplace and to minimise the risk of hygiene related contamination of the hops. Hops are a food product and must be treated accordingly.\n\n## Procedures\n\nThe following procedures must be followed by all team members to ensure proper hygiene practices to minimise the risk of compromising the hops.\n\n## Hand washing\n\nRegular hand washing reduces the potential for contamination of food products.\n\nProper hand washing steps are:\n\n1.  Rinse hands.\n\n2.  Apply soap.\n\n3.  Scrub for 15-30 seconds.\n\n4.  Rinse thoroughly.\n\n5.  Dry with a paper towel.\n\nHands **MUST** be washed:\n\n- At the start of each shift (at start-up, after lunch and breaks).\n\n- After using the washroom or smoking.\n\n- After blowing your nose, coughing, sneezing, etc.\n\n- After picking up product from the floor.\n\n- Any time your hands become contaminated (e.g. after touching dirty surfaces, garbage bins, etc.).\n\nUsing hand sanitiser **DOES NOT** replace hand washing.\n\nHand sanitiser must be applied after hand washing.\n\n##  Food\n\nNo food is permitted in production areas.\n\nThis includes (but is not limited to) food, chewing gum/tobacco, candy, lozenges, and cigarettes. Leave ALL medication in personal lockers. Water bottles are permitted provided they have no removable parts, i.e. caps etc.\n\n## Cuts/wounds\n\nIf you have any open or weeping wounds you will not be allowed into production areas. Any wounds must be covered with dressings. Any wounds on hands must be covered with dressings and you must wear waterproof gloves.\n\n## Contamination\n\nIf product or equipment become contaminated with blood:\n\nWear gloves to clean up blood and follow the process set out in the Nelson Lakes Hops Blood and Bodily Fluids Policy.", "SortOrder": 8, "Active": true, "VisitorVisible": false},
  {"PolicyID": "near-miss-accident-incident", "Title": "Near-miss/Accident/Incident Reporting Policy", "Version": "1.0", "VersionDate": "2023-02-08", "Group": "Policy", "Body": "## Goals\n\nThe purpose of this policy is to detail the process to be followed when reporting near misses, accidents, and incidents at Nelson Lakes Hops.\n\nThe aim of reporting is to identify and therefore eliminate or minimise risks and make the workplace safer for all.\n\n## Definitions:\n\n## Near Miss\n\n- Any situation where anyone (employee, contractor, or visitor) has the potential of coming to harm within the workplace.\n\n- Any situation where there is potential for damage to plant or equipment.\n\n- Near misses are events that have the potential to cause harm, e.g. tripping over a cable without hurting yourself. The next person may not be so lucky.\n\n- Near misses are important to record because they can indicate improvement is needed in procedures or processes.\n\n## Accident\n\n- A serious Health and Safety event with unwanted consequences resulting in injury to a person or major damage to equipment.\n\n## Incident\n\n- A Health and Safety event with unwanted consequences, e.g. minor injury requiring first aid or damage to equipment resulting in disruption to production.\n\n## First Aid case\n\n- When a team member has received First Aid from the on-site first aider but does not need further medical attention or time off work. (Depending on potential future risk this may require formal investigation).\n\n## Minor Injury\n\n- When a team member has received First Aid from the on-site first aider but does not need further medical attention but DOES need time off work. (Depending on potential future risk this may require formal investigation).\n\n## Major Injury\n\n- When a team member requires significant medical attention beyond first aid, either by emergency services or at hospital. (A formal investigation is required).\n\n## Reporting and Recording\n\nAll near misses, accidents or incidents must be recorded within 24 hours of occurring or being noticed. Failure to do so could result in additional injuries to team members.\n\nThe report will include details of the near miss/accident/incident.\n\nCorrective actions will be identified to reduce or eliminate the likelihood of it happening again. Until all corrective actions are completed reports will remain “Open”.\n\nAll recorded near misses which could have caused major injury or any accidents/incidents causing Minor or Major Injury will only be signed off by the General Manager after all corrective actions have been completed. Only then will the near miss be considered “Closed”.\n\nDuring the reporting process, the Health and Safety manager or the General Manager will assess whether a formal investigation is required or if Worksafe need to be notified.\n\nAny near misses with potential minor outcomes will be signed off by the Health & Safety Manager after corrective actions have been completed. All “Open” and new-for-the-month near misses, accidents or incidents will be discussed at the monthly Health & Safety Meeting on the 1st Wednesday of every month.\n\nCorrective actions must be recorded as being allocated to a team member to complete so responsibility for eliminating or controlling risk is taken. Reports that are still open after 4 weeks must be brought to the attention of the General Manager for further investigating to how controls can be implemented.\n\n## Process\n\n![Near miss, accident and incident process](policy-images/near-miss-process.png)\n\n##  Forms\n\nNear Miss Report\n\nAccident/Incident Report Form", "SortOrder": 9, "Active": true, "VisitorVisible": true},
  {"PolicyID": "private-equipment-vehicle", "Title": "Private Equipment and Vehicle Use Policy", "Version": "1.0", "VersionDate": "2023-10-10", "Group": "Policy", "Body": "## Intent\n\nNelson Lakes Hops recognizes that employees may choose to use their private equipment and vehicles in a work situation for various reasons. This policy outlines the guidelines and conditions under which employees may use their private equipment and vehicles while performing company-related tasks. It is essential to understand that the company assumes no liability for injuries or damages incurred while using private equipment or vehicles, and use is entirely at the owner's risk.\n\n## Scope\n\nThis policy applies to all employees, contractors, and any other individuals authorized by the General Manager to use their private equipment and vehicles for work-related purposes.\n\n## Guidelines and Conditions\n\n### Authorization\n\nEmployees must obtain prior authorization from the General Manager before using their private equipment or vehicles for work-related tasks. This authorization will be documented in writing and kept on file.\n\n### Safety Requirements\n\nThe use of private equipment and vehicles must adhere to all relevant safety regulations and laws, including but not limited to:\n\n- Proper maintenance and inspection of the equipment or vehicle.\n\n- Wearing appropriate personal protective equipment (PPE) when required.\n\n- Complying with all traffic laws and regulations when operating vehicles on public roads.\n\n- Ensuring that equipment or vehicles are in good working condition and meet safety standards.\n\n### Insurance\n\nEmployees using their private vehicles for work-related tasks must maintain valid and adequate insurance coverage for their vehicles. Nelson Lakes Hops does not provide insurance coverage for private equipment or vehicles used for work purposes.\n\n### Liability Waiver\n\nAll individuals using their private equipment or vehicles for work-related tasks acknowledge that Nelson Lakes Hops assumes no responsibility for any injuries, damages, or losses incurred during their use.\n\n### Training\n\nEmployees using private equipment or vehicles must be appropriately trained to ensure they are capable of safely operating the equipment or vehicle. Nelson Lakes Hops may request proof of training or experience.\n\n### Incident Reporting\n\nIn the event of an accident, injury, or damage while using private equipment or vehicles for work-related purposes, employees must promptly report the incident to their supervisor or manager and follow the company's incident reporting procedures.\n\n## Review and Compliance\n\nThis policy will be reviewed periodically by Nelson Lakes Hops to ensure its effectiveness and relevance. Non-compliance with this policy may lead to corrective actions and disciplinary measures as deemed appropriate by the company.\n\nNelson Lakes Hops is committed to maintaining a safe and productive work environment. It is the responsibility of all individuals using their private equipment or vehicles for work-related purposes to adhere to this policy and prioritize safety at all times.", "SortOrder": 10, "Active": true, "VisitorVisible": false},
  {"PolicyID": "hunting-trapping", "Title": "Farm Hunting and Trapping Policy", "Version": "1.0", "VersionDate": "2026-06-24", "Group": "Policy", "Body": "## Intent\n\nNelson Lakes Hops recognizes that employees and members of the public may at times request access for hunting and trapping on farm property.\n\n## Scope\n\nThis policy applies to all employees, contractors, and any members of the public who make requests to hunt or trap on farm property.\n\n## Guidelines and Conditions\n\n### Authorization\n\nAll hunting activities must be approved in advance by the General Manager.\n\nEmployment by Nelson Lakes Hops does not automatically imply hunting rights on the property.\n\nNo hunting is allowed on land leased out to other parties.\n\n### Use of traps\n\nAll traps must be located outside hop garden fencing.\n\nAll traps must be removed or disabled when not in use.\n\n### Safety Requirements\n\nAll hunting activities involving firearms must comply with New Zealand firearms safety laws.\n\nAll shooters must have a valid firearms licence.\n\nAll firearms must be secured when not in use in accordance with Firearms Safety Authority guidelines (https://www.firearmssafetyauthority.govt.nz/).\n\nNo shooting during work hours unless express permission is given by the General Manager.\n\nAlways follow FSA guidelines for safe storage and transport of firearms and ammunition.\n\nNo shooting across or beyond Nelson Lakes Hops farm boundaries.\n\nOnly 1 group of hunters allowed on each side of the Matakitaki River at any one time.\n\n### Hygiene\n\nAnimal remains must not be left near farm activity areas.", "SortOrder": 11, "Active": true, "VisitorVisible": true},
  {"PolicyID": "ppe", "Title": "PPE Policy", "Version": "1.0", "VersionDate": "2023-02-10", "Group": "Policy", "Body": "## Goals\n\nThe purpose of this policy is to outline the requirements for supply, maintenance, and use of Personal Protective Equipment (PPE) at Nelson Lakes Hops.\n\nPPE is the last line of defence and is not a substitute for effective control or elimination of risks. It is only considered when risks cannot be eliminated or otherwise controlled.\n\nDifferent areas and positions have different PPE requirements. The table below outlines the minimum PPE requirements for each area or position.\n\n## Responsibilities\n\n## You (the employee) are responsible for:\n\n- Wearing all the provided PPE.\n\n- Wearing PPE as per the manufacturer’s instructions.\n\n- Attending any training required for use of specific PPE (e.g. safety harness).\n\n- Properly caring for, cleaning, and maintaining the PPE you have been issued.\n\n- Following this policy.\n\n- Reporting any lost or damaged PPE to your supervisor as soon as possible so that it can be repaired or replaced.\n\n- NEVER working with broken or damaged PPE.\n\n## The company (the employer) is responsible for:\n\n- Supplying the necessary PPE to enable workers to safely complete tasks as per their job descriptions.\n\n- Ensuring that all PPE complies with relevant AS/NZS standards.\n\n- Ensuring that all supplied PPE is suitable for the tasks being carried out.\n\n- Replacing damaged or lost PPE where PPE has been properly used and looked after by the employee.\n\n## Minimum PPE requirements (by area/position)\n\n| Position | Safety footwear | Safety glasses or goggles | Hearing protection (earmuffs) | Sunscreen (minimum SPF30) | Hat (sunhat or cap) | Protective clothing or overalls |\n|---|---|---|---|---|---|---|\n| Field Assistant | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |\n| Baler | ✓ | ✓ | ✓ |  | ✓ | ✓ |\n| Hydrolada Operator | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |\n| Kiln Loader | ✓ | ✓ | ✓ |  | ✓ | ✓ |\n| Sweeper | ✓ | ✓ | ✓ |  | ✓ | ✓ |\n| Tractor Driver | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |\n| Hookers | ✓ | ✓ | ✓ |  | ✓ | ✓ |\n| Machine Operator | ✓ | ✓ | ✓ |  | ✓ | ✓ |\n\n## Other PPE Requirements\n\n- Hi-visibility clothing (or vest) must be worn in the hop gardens during harvest.\n\n- Earplugs are NOT ALLOWED in hop processing areas.", "SortOrder": 12, "Active": true, "VisitorVisible": false},
  {"PolicyID": "sickness", "Title": "Sickness Policy", "Version": "1.0", "VersionDate": "2023-03-07", "Group": "Policy", "Body": "No one (including employees, contractors, and visitors etc.) is permitted to be in a processing area if suffering from vomiting or diarrhoea.\n\nAnyone who has had an episode of vomiting or diarrhoea in the 48 hours prior to entering the processing areas **MUST** report to their supervisor before starting work.\n\nEmployees must not return to work after vomiting or diarrhoea for at least 48 hours from the last sign of illness.\n\nAny employee who feels unwell or becomes sick whilst on site **MUST** be excluded immediately from all processing areas and report to their supervisor. The supervisor will conduct a risk assessment to determine whether Food Safety has been compromised at any stage.\n\nThe workspace of the employee and any other possibly contaminated areas and equipment must be cleaned and sanitised (this may also include toilet seats, handles, taps etc. in lunchrooms).\n\nAny hops that may have been contaminated must be disposed of in waste bins.\n\nNo one is permitted to process hops if they have scaly, weeping, or infected skin that cannot be totally covered during food handling.\n\nA record of all employee illnesses will be kept in the Nelson Lakes Hops Sickness Record.\n\nSigned: … … … … … … … … … … … … …\n\nDate: … … … … … … … … … … … … … …", "SortOrder": 13, "Active": true, "VisitorVisible": false},
  {"PolicyID": "stress-fatigue", "Title": "Stress and Fatigue Policy", "Version": "1.0", "VersionDate": "2023-03-07", "Group": "Policy", "Body": "## Goals\n\nThe purpose of this policy is to highlight the effects on team members and risks of team member stress and fatigue, the shared responsibility to manage it appropriately, and the preventative actions required to minimise associated risks.\n\nNelson Lakes Hops recognises that stress and fatigue affect a person’s health and wellbeing, increase the chance of illness and workplace injuries occurring, and reduces performance and productivity within the workplace.\n\n## Communication and Commitment\n\nThe most effective way of dealing with occupational stress and fatigue is through open, honest communication with fellow employees and management.\n\n# Stress\n\nOccupational stress is the psychological stress related to doing one’s job. It can be managed by understanding what the stressful conditions at work are and taking steps to remediate those conditions. Occupational stress can occur when workers do not feel supported by supervisors or co-workers, feel as if they have little control over the work they perform, or find that their efforts on the job are not adequately recognised or rewarded. Occupational stress is a concern for both employees and employers because stressful job conditions will affect the employees' emotional well-being, physical health, and job performance.\n\nNelson Lakes Hops commits to being open and approachable with employees and to adopting a risk management approach to occupational stress. We endeavour to identify potential stressors and their effects and to develop measures to minimise stress.\n\n## Stress factors\n\nThe following factors can increase the possibility of occupational stress:\n\n- Conflict within the workplace, e.g. not getting along with co-workers.\n\n- Bullying and Harassment (see separate policy).\n\n- Unrealistic expectations or deadlines.\n\n- Isolation.\n\n- Role ambiguity – when you’re not sure what you’re supposed to be doing.\n\n- Substance abuse (see Drug and Alcohol Policy).\n\n- Health issues unrelated to work.\n\n- External stress factors, e.g. relationships, money, family, etc.\n\n## Solutions\n\nThe following are some solutions to addressing the issue of occupational stress:\n\n- Making sure workloads are within the capabilities of the workers.\n\n- Clearly defined roles and responsibilities.\n\n- Make sure all required training and safety equipment is available.\n\n- Enforce Bullying and Harassment Policy.\n\n- Listening to and acting upon workers' concerns in a timely way.\n\n- Work schedules that are compatible with external demands.\n\n# Fatigue\n\nFatigue is defined as an acute and ongoing state of tiredness that leads to mental and/or physical exhaustion and prevents people from functioning within normal parameters.\n\nFatigue can accumulate over time, and may be caused by:\n\n- Work-related factors such as:\n\n  - Long work hours.\n\n  - Inadequate rest breaks.\n\n  - High-stress environment.\n\n  - Harsh environmental conditions (e.g. hot, cold, etc.).\n\n- Lifestyle factors such as:\n\n  - Poor sleep quality.\n\n  - Family responsibilities.\n\n  - Crowded living conditions.\n\n  - Social life.\n\n  - Extended commuting time to and from work.\n\n- Combinations of all the above.\n\nSigns of fatigue may include:\n\n- Headaches and/or dizziness.\n\n- Difficulty keeping eyes open.\n\n- Constant yawning.\n\n- Muscle weakness.\n\n- Lacking energy.\n\nThe immediate effects of fatigue may include:\n\n- Finding it hard to concentrate.\n\n- Reduced short-term memory.\n\n- Making more mistakes.\n\n- Slower reaction times.\n\n- Impaired decision-making and judgement (including being unaware of the state of fatigue).\n\n- Reduced immune system function (being sick more often).\n\nLong-term effects of fatigue can include:\n\n- High blood pressure or heart disease.\n\n- Depression and/or anxiety.\n\n- Diabetes and/or gastrointestinal disorders.\n\n## Solutions\n\nRegular sleep is the only effective long-term strategy to prevent and manage fatigue. While tired muscles can recover with rest, the brain can only recover with sleep. Sleep deprivation is cumulative. Each additional day without enough sleep increases the deficit which when large enough, causes fatigue. The only way to reduce or cancel a sleep debt is by getting back into a regular sleep pattern with a minimum amount of unbroken sleep to suit your body. This does not mean you can have 2 hours less sleep each night for 4 nights and then sleep an extra 8 hours to make up for it.", "SortOrder": 14, "Active": true, "VisitorVisible": false}
];

/** Puts the starting policies into an empty Policies tab (never touches a tab that already has rows). */
function seedPolicies_() {
  const sh = ssFor_('Policies').getSheetByName('Policies');
  if (!sh || sh.getLastRow() > 1) return false;
  return seedIfEmpty_(sh, POLICY_SEED);
}

// ---------------------------------------------------------------------------
// Excel link for Time Sheets: makes the secret key and shows the three web addresses.
// ---------------------------------------------------------------------------
function excelLinks_(baseUrl, key) {
  return EXCEL_TABLES.map(t => ({ table: t, url: baseUrl + '?excel=' + t + '&key=' + key }));
}

function newExcelKey_() {
  const key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty(EXCEL_KEY_PROP, key);
  return key;
}

function createExcelLink() {
  const ui = SpreadsheetApp.getUi();
  let key = excelKey_();
  if (key) {
    const r = ui.alert('Excel link', 'There is already an Excel key. Make a NEW one? (Links already set up in Excel will stop working.)', ui.ButtonSet.YES_NO);
    if (r === ui.Button.YES) key = newExcelKey_();
  } else {
    key = newExcelKey_();
  }
  // The address the app itself uses. Google can report a different (older) deployment here, so ask and remember it.
  const props = PropertiesService.getScriptProperties();
  const asked = ui.prompt('Web app address',
    'Paste the web app address the app uses (the one ending in /exec: the same address that is in the app\'s server setting).',
    ui.ButtonSet.OK_CANCEL);
  if (asked.getSelectedButton() !== ui.Button.OK) return;
  const base = asked.getResponseText().trim().split('?')[0];
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(base)) { ui.alert('Not changed', 'That does not look like a web app address ending in /exec.', ui.ButtonSet.OK); return; }
  props.setProperty('EXCEL_BASE_URL', base);
  ui.alert('Excel links for Time Sheets',
    'In Excel: Data > From Web, paste one address, and repeat for each table. Keep these addresses private: anyone with one can read the timesheets.\n\n' +
    excelLinks_(base, key).map(l => l.table + ':\n' + l.url).join('\n\n') +
    '\n\n(If Excel says 404 Not Found, the address above is not the one the app uses.)', ui.ButtonSet.OK);
}
