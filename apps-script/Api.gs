/**
 * Hop Farm Application — web API for the tablet app.
 *
 * Deploy: Deploy > New deployment > Web app
 *   Execute as: Me            Who has access: Anyone
 * Copy the /exec URL into the app's sign-in screen ("Server address").
 *
 * Every request is a POST with a text/plain JSON body (avoids a CORS preflight).
 * Two ways to say who is asking:
 *   { action, login, code }            — Username/email + access code (admins, owners,
 *                                        anyone given a code)
 *   { action, device: {id, token}, worker } — a tablet set up by an admin/owner, plus the
 *                                        worker who picked their name on it (Users only)
 * A request may carry both; queued changes are then checked against the person who
 * made each one (op.actor).
 *
 * Actions: login · pull · push · uploadPhoto · leaves · export · dataQuality
 *          listUsers · saveUser (administrators only)
 */

const API_VERSION = 1;
const PULL_OVERLAP_MS = 5 * 60 * 1000;     // re-send records changed near the last pull
const INITIAL_LEAF_HISTORY_DAYS = 400;     // leaves cached on a device on first sync
const PHOTO_FOLDER_NAME = 'Hop Farm Photos';

function doGet(e) {
  if (e && e.parameter && e.parameter.excel) return excelFeed_(e.parameter);
  return json_({ ok: true, app: 'Hop Farm API', version: API_VERSION, environment: environment_() });
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Bad request' });
  }
  try {
    const who = identify_(body);
    // Actions a set-up tablet can do before anyone has picked their name.
    if (body.action === 'workers') return json_({ ok: true, workers: workersFor_(who), environment: environment_() });
    if (body.action === 'policies') return json_(Object.assign({ ok: true }, policiesFor_(who)));
    if (body.action === 'hazards') return json_({ ok: true, hazards: hazardsFor_(who) });
    if (body.action === 'visitorSignIn') return json_(Object.assign({ ok: true }, visitorSignIn_(who, body)));
    if (body.action === 'registerWorker') return json_(Object.assign({ ok: true, environment: environment_() }, registerWorker_(who, body)));
    const user = who.user;
    if (!user) throw authError_('Choose your name, or sign in with your access code.');
    switch (body.action) {
      case 'login': return json_({ ok: true, user: publicUser_(user), version: API_VERSION, environment: environment_() });
      case 'registerDevice': return json_(Object.assign({ ok: true }, registerDevice_(user, body.deviceName)));
      case 'listDevices': return json_({ ok: true, devices: requireOwner_(user) && listDevices_() });
      case 'setDeviceActive': return json_(Object.assign({ ok: true }, setDeviceActive_(user, body.deviceId, body.active)));
      case 'pull': return json_(Object.assign({ ok: true }, pull_(user, body.since)));
      case 'push': return json_(Object.assign({ ok: true }, push_(who, body.ops || [])));
      case 'uploadPhoto': return json_(Object.assign({ ok: true }, uploadPhoto_(user, body)));
      case 'getPhoto': return json_(Object.assign({ ok: true }, getPhoto_(body.url)));
      case 'leaves': return json_({ ok: true, leaves: leavesForSample_(body.sampleId) });
      case 'export': return json_(Object.assign({ ok: true }, export_(user, body)));
      case 'emailExport': return json_(Object.assign({ ok: true }, emailExport_(user, body)));
      case 'dataQuality': return json_({ ok: true, issues: requireAdmin_(user) && dataQualityIssues_() });
      case 'attention': return json_({ ok: true, issues: requireAdmin_(user) && dataQualityList_(), backup: backupStatus_() });
      case 'hsConfig': return json_({ ok: true, allowAnonymous: settingBool_('AllowAnonymousReports') });
      case 'hsReport': return json_(Object.assign({ ok: true }, hsReport_(user, body.report || {})));
      case 'hsMarkReviewed': return json_(Object.assign({ ok: true }, hsMarkReviewed_(user, body)));
      case 'hsMeetings': return json_({ ok: true, meetings: hsMeetings_(user) });
      case 'hsMeetingSave': return json_(Object.assign({ ok: true }, hsMeetingSave_(user, body)));
      case 'hsAccidentReview': return json_(Object.assign({ ok: true }, hsAccidentReview_(user, body)));
      case 'hsReviewHazard': return json_(Object.assign({ ok: true }, hsReviewHazard_(user, body)));
      case 'policyRead': return json_(Object.assign({ ok: true }, policyRead_(user, body)));
      case 'policyReads': return json_({ ok: true, policies: policyReadsSummary_(user) });
      case 'leaveRequest': return json_(Object.assign({ ok: true }, leaveRequest_(user, body.request || {})));
      case 'leaveList': return json_(Object.assign({ ok: true }, leaveList_(user, body)));
      case 'leaveCancel': return json_(Object.assign({ ok: true }, leaveCancel_(user, body)));
      case 'leaveDecide': return json_(Object.assign({ ok: true }, leaveDecide_(user, body)));
      case 'timesheetConfig': return json_(Object.assign({ ok: true }, tsConfig_(user)));
      case 'timesheetSave': return json_(Object.assign({ ok: true }, tsSave_(user, body.day || {})));
      case 'timesheetClear': return json_(Object.assign({ ok: true }, tsClear_(user, body)));
      case 'timesheetList': return json_(Object.assign({ ok: true }, tsList_(user, body)));
      case 'hsList': return json_({ ok: true, reports: hsList_(user, body), can: hsRoles_(user) });
      case 'listUsers': return json_({ ok: true, users: requireOwner_(user) && readTable_('Users').map(adminUser_) });
      case 'saveUser': return json_(Object.assign({ ok: true }, saveUser_(user, body.user || {}, !!body.isNew)));
      default: throw new Error('Unknown action');
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err), auth: !!(err && err.auth) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------
function authError_(msg) {
  const e = new Error(msg);
  e.auth = true;
  return e;
}

/** Sign in with Username or email address (case-insensitive) plus access code. */
function authenticate_(login, code) {
  login = String(login || '').trim().toLowerCase();
  code = String(code || '').trim();
  if (!login || !code) throw authError_('Enter your username and access code.');
  const users = readTable_('Users').filter(u => String(u.UserEmail || '').trim() !== '');
  let matches = users.filter(u => String(u.UserEmail).trim().toLowerCase() === login);
  if (!matches.length) matches = users.filter(u => String(u.Username || '').trim().toLowerCase() === login);
  if (matches.length > 1) throw authError_('Two people share the username "' + login + '". Ask an administrator to fix the Users tab.');
  const user = matches[0];
  if (!user || String(user.AccessCode).trim() !== code) throw authError_('Username or access code not recognised.');
  if (!toBool_(user.Active)) throw authError_('This account is not active. Ask an administrator.');
  user.Role = normalizeRole_(user.Role);
  if (ROLES.indexOf(user.Role) === -1) throw authError_('This account has no valid role. Ask an administrator.');
  user.UserEmail = String(user.UserEmail).trim();
  return user;
}

// --- Shared tablets ---------------------------------------------------------
function hashToken_(token) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token)));
}

/** The set-up tablet making this request, or null. Throws if its key is wrong or it was removed. */
function deviceOf_(device) {
  if (!device || !device.id) return null;
  const row = readTable_('Devices').filter(d => String(d.DeviceID) === String(device.id))[0];
  if (!row || String(row.TokenHash) !== hashToken_(device.token)) {
    throw authError_('This tablet is no longer set up. Ask an admin or owner to set it up again.');
  }
  if (!toBool_(row.Active)) throw authError_('This tablet has been removed. Ask an admin or owner to set it up again.');
  return row;
}

function findUser_(email) {
  const e = String(email || '').trim().toLowerCase();
  const u = readTable_('Users').filter(x => String(x.UserEmail || '').trim().toLowerCase() === e)[0];
  if (!u) return null;
  u.UserEmail = String(u.UserEmail).trim();
  u.Role = normalizeRole_(u.Role);
  return u;
}

/** A worker who picked their name on a set-up tablet: must be an active Trainee or User (admins/owners use their code). */
function workerOnDevice_(email) {
  const u = findUser_(email);
  if (!u || !toBool_(u.Active)) throw authError_('That name is not active any more. Ask an admin.');
  if (!isWorkerRole_(u.Role)) throw authError_('Admins and owners sign in with their access code.');
  return u;
}

/**
 * Who is asking: { codeUser, device, user }. `user` is the person the request acts as:
 * the code holder if a code was given, otherwise the worker picked on the tablet.
 */
function identify_(body) {
  const who = { codeUser: null, device: null, user: null };
  if (body.code) who.codeUser = authenticate_(body.login || body.email, body.code);
  who.device = deviceOf_(body.device);
  if (!who.codeUser && !who.device) throw authError_('Enter your username and access code.');
  who.user = who.codeUser || (body.worker && who.device ? workerOnDevice_(body.worker) : null);
  return who;
}

/** Names for the "Who's using the app?" list on a set-up tablet (Trainees and Users). */
function workersFor_(who) {
  if (!who.device && !who.codeUser) throw authError_('This tablet is not set up.');
  return readTable_('Users')
    .filter(u => String(u.UserEmail || '').trim() && toBool_(u.Active) && isWorkerRole_(u.Role))
    .map(publicUser_)
    .sort((a, b) => a.FullName.localeCompare(b.FullName));
}

/**
 * A visitor signs in on a set-up tablet after the induction video: name, reason,
 * optional comment, and that they accept the risk. No account is needed, only the
 * tablet's key. The app sends the same VisitorID again if a reply is lost, so a
 * visit is never recorded twice.
 */
function visitorSignIn_(who, body) {
  if (!who.device) throw authError_('Only a tablet set up by an admin or owner can sign visitors in.');
  const id = String(body.visitorId || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) throw new Error('Invalid visitor id');
  const fullName = String(body.fullName || '').trim().replace(/\s+/g, ' ').slice(0, 100);
  if (fullName.length < 2) throw new Error('Enter your first and last name.');
  const reason = String(body.reason || '').trim().slice(0, 100);
  if (!reason) throw new Error('Choose the reason for your visit.');
  if (body.acceptedRisk !== true) throw new Error('You need to accept the risks to sign in.');
  const comment = String(body.comment || '').trim().slice(0, 500);
  let when = new Date(body.signedInAt);
  const now = new Date();
  if (isNaN(when.getTime()) || when.getTime() > now.getTime() + 86400000) when = now;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    ensureSheet_(ssFor_('Visitors'), 'Visitors', SCHEMA.Visitors);
    if (readTable_('Visitors').some(v => v.VisitorID === id)) return { recorded: true, duplicate: true };
    appendRows_('Visitors', [{ VisitorID: id, FullName: fullName, SignedInAt: when, Reason: reason, Comment: comment,
      AcceptedRisk: true, Tablet: who.device.DeviceName }], ssFor_('Visitors'));
  } finally {
    lock.releaseLock();
  }
  return { recorded: true };
}

// ---------------------------------------------------------------------------
// Health & Safety reports. Anyone signed in (any level) can report; the report is saved,
// numbered per form type (numbers run on), and emailed straight away.
// ---------------------------------------------------------------------------
const HS_TYPES = {
  'near-miss': { label: 'Near-miss report', prefix: 'NM', status: 'Reported', anonymousOk: true },
  'observation': { label: 'Safety observation', prefix: 'SO', status: 'Reported', anonymousOk: true },
  'hazard': { label: 'New hazard report', prefix: 'HZ', status: 'Waiting for approval', anonymousOk: false },
  'accident': { label: 'Accident / incident report', prefix: 'AC', status: 'Open', anonymousOk: false }
};
const HS_WHO = ['Employee', 'Casual worker', 'Contractor', 'Visitor', 'Other'];
const HS_SEVERITY = ['No harm', 'First aid', 'Minor injury', 'Major injury'];
const HS_TREATMENT = ['Nil', 'First aid', 'Medical attention', 'Emergency services'];
const HS_BODY_VIEWS = ['front', 'back'];
const HS_FACTORS = {
  immediate: ['Inadequate guarding', 'Fatigue', 'Defective tools or equipment', 'Hazardous arrangements', 'Unsafe conditions',
    'Unsafe design', 'Poor housekeeping', 'Environmental conditions', 'Error in judgement or carelessness'],
  acts: ['Operating without authority', 'Overloading equipment', 'Disabling safety devices', 'Using unsafe equipment',
    'Not using supplied PPE', 'Not using lockout or isolation', 'Unsafe positioning', 'Unsafe act, distraction or horseplay']
};
const HS_LIKELIHOOD = ['Rarely', 'Unlikely', 'Possible', 'Probable', 'Almost certain'];
const HS_CONSEQUENCE = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Catastrophic'];

function hsText_(v, max, label, required) {
  const t = String(v === undefined || v === null ? '' : v).trim().slice(0, max);
  if (required && !t) throw new Error(label);
  return t;
}

function hsPick_(v, list, label) {
  const i = list.indexOf(String(v));
  if (i === -1) throw new Error(label);
  return i + 1;
}

function hsReport_(user, r) {
  const type = HS_TYPES[r.type];
  if (!type) throw new Error('Unknown report type.');
  const id = String(r.reportId || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) throw new Error('Invalid report id');
  const anonymous = !!r.anonymous;
  if (anonymous && !(type.anonymousOk && settingBool_('AllowAnonymousReports'))) {
    throw new Error('Reports with no name are not allowed. Please put your name on this report.');
  }
  let when = new Date(r.eventDate);
  const now = new Date();
  if (isNaN(when.getTime()) || when.getTime() > now.getTime() + 86400000) when = now;
  const location = hsText_(r.location, 200, 'Say where it happened.', true);
  const d = {};
  let summary;
  if (r.type === 'near-miss') {
    d.action = hsText_(r.immediateAction, 100, 'Choose what to do now.', true);
    d.kinds = (Array.isArray(r.kinds) ? r.kinds : []).map(k => String(k).slice(0, 60)).slice(0, 10);
    if (!d.kinds.length) throw new Error('Tick what kind of near-miss it was.');
    d.what = hsText_(r.what, 2000, 'Say what happened, or could have happened.', true);
    d.prevented = hsText_(r.prevented, 2000, '', false);
    summary = d.what;
  } else if (r.type === 'observation') {
    d.who = hsText_(r.who, 2000, 'Say who you saw and what they were doing.', true);
    d.reasons = (Array.isArray(r.reasons) ? r.reasons : []).map(k => String(k).slice(0, 80)).slice(0, 10);
    if (!d.reasons.length) throw new Error('Tick how this is positive for safety.');
    d.toldPerson = r.toldPerson === true ? 'Yes' : 'No';
    summary = d.who;
  } else if (r.type === 'accident') {
    d.people = hsText_(r.people, 300, 'Say who was involved.', true);
    d.who = HS_WHO[hsPick_(r.who, HS_WHO, 'Choose who was involved.') - 1];
    d.site = hsText_(r.site, 100, '', false);
    d.what = hsText_(r.what, 3000, 'Describe what happened.', true);
    d.severity = HS_SEVERITY[hsPick_(r.severity, HS_SEVERITY, 'Choose how serious it was.') - 1];
    d.treatment = HS_TREATMENT[hsPick_(r.treatment, HS_TREATMENT, 'Choose the treatment given.') - 1];
    d.treatmentDetails = hsText_(r.treatmentDetails, 2000, '', false);
    d.treatedBy = hsText_(r.treatedBy, 200, '', false);
    d.bodyMarks = (Array.isArray(r.bodyMarks) ? r.bodyMarks : []).slice(0, 20).map(m => ({
      view: HS_BODY_VIEWS.indexOf(m && m.view) === -1 ? 'front' : m.view,
      x: Math.max(0, Math.min(100, Math.round(Number(m && m.x) || 0))), y: Math.max(0, Math.min(100, Math.round(Number(m && m.y) || 0))) }));
    d.immediateCauses = (Array.isArray(r.immediateCauses) ? r.immediateCauses : []).filter(x => HS_FACTORS.immediate.indexOf(x) !== -1);
    d.substandardActs = (Array.isArray(r.substandardActs) ? r.substandardActs : []).filter(x => HS_FACTORS.acts.indexOf(x) !== -1);
    d.immediateActions = hsText_(r.immediateActions, 2000, '', false);
    d.late = now.getTime() - when.getTime() > 24 * 3600000; // the policy says report within 24 hours
    d.majorInjury = d.severity === 'Major injury'; // a formal investigation is required
    summary = d.what;
  } else {
    d.description = hsText_(r.description, 2000, 'Describe the hazard.', true);
    d.whatCouldGoWrong = hsText_(r.whatCouldGoWrong, 2000, 'Say what could go wrong.', true);
    d.likelihood = hsPick_(r.likelihood, HS_LIKELIHOOD, 'Choose how likely it is.');
    d.consequence = hsPick_(r.consequence, HS_CONSEQUENCE, 'Choose how bad it could be.');
    d.rating = d.likelihood * d.consequence;
    d.colour = riskColour_(d.rating);
    d.controls = hsText_(r.controls, 2000, '', false);
    summary = d.description;
  }
  const reporter = anonymous ? 'Anonymous' : displayName_(user);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let number, saved;
  try {
    ensureSheet_(ssFor_('HsReports'), 'HsReports', SCHEMA.HsReports);
    const all = readTable_('HsReports');
    const same = all.filter(x => x.ReportID === id)[0];
    if (same) return { recorded: true, duplicate: true, number: same.ReportNumber };
    number = all.filter(x => x.ReportType === r.type).reduce((m, x) => Math.max(m, Number(String(x.ReportNumber).replace(/\D/g, '')) || 0), 0) + 1;
    saved = { ReportID: id, ReportType: r.type, ReportNumber: type.prefix + '-' + ('000' + number).slice(-4), Status: type.status,
      ReportedAt: now, EventDate: when, Location: location, ReportedBy: reporter, Summary: summary.slice(0, 300), Details: JSON.stringify(d) };
    appendRows_('HsReports', [saved], ssFor_('HsReports'));
  } finally {
    lock.releaseLock();
  }
  const emailed = hsEmail_(type, saved, d, user);
  return { recorded: true, number: saved.ReportNumber, emailed: emailed };
}

/** Says in words where a mark on the body diagram is, e.g. "Right upper arm (front view)". Left and right are the person's own. */
function bodyPlace_(m) {
  const x = Number(m.x), y = Number(m.y), back = m.view === 'back';
  // The picture is seen from the front, so the image's left side is the person's right; from behind it is their left.
  const side = (x < 50) !== back ? 'right' : 'left';
  let part;
  if (y < 13) part = back ? 'back of head' : 'head / face';
  else if (y < 46 && (x < 32 || x > 68)) part = y < 30 ? side + ' upper arm' : side + ' forearm / hand';
  else if (y < 46) part = back ? (y < 24 ? 'upper back' : y < 35 ? 'middle back' : 'lower back') : (y < 24 ? 'chest' : y < 35 ? 'stomach' : 'hip / groin');
  else part = side + (y < 62 ? ' thigh' : y < 74 ? ' knee' : y < 90 ? (back ? ' calf' : ' shin') : ' ankle / foot');
  return part.charAt(0).toUpperCase() + part.slice(1) + ' (' + (back ? 'back' : 'front') + ' view)';
}

/**
 * Draws the front and back of a person (left and right) with a red dot for each mark and returns the
 * PNG as signed bytes. Written by hand because Apps Script cannot turn an SVG into a picture.
 */
function bodyPng_(marks) {
  const S = 2, VW = 100 * S, VH = 200 * S, GAP = 20, W = VW * 2 + GAP, H = VH;
  const rrect = (cx, cy, hw, hh, r) => ({ rect: true, cx, cy, hw, hh, r });
  const shapes = [{ circle: true, cx: 50, cy: 14, r: 11 }, rrect(50, 60, 16, 33, 8), rrect(24, 60, 7, 31, 7), rrect(76, 60, 7, 31, 7),
    rrect(41.5, 141, 6.5, 49, 6), rrect(58.5, 141, 6.5, 49, 6)];
  const sd = (sh, x, y) => {
    if (sh.circle) return Math.hypot(x - sh.cx, y - sh.cy) - sh.r;
    const qx = Math.abs(x - sh.cx) - (sh.hw - sh.r), qy = Math.abs(y - sh.cy) - (sh.hh - sh.r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - sh.r;
  };
  const dots = [[], []];
  (marks || []).forEach(m => { dots[m.view === 'back' ? 1 : 0].push([Number(m.x), Number(m.y) * 2]); });
  const raw = [];
  for (let py = 0; py < H; py++) {
    raw.push(0);
    for (let px = 0; px < W; px++) {
      let c = 0;
      const side = px < VW ? 0 : (px >= VW + GAP ? 1 : -1);
      if (side >= 0) {
        const x = (px - side * (VW + GAP)) / S, y = py / S;
        let best = 1e9;
        for (const sh of shapes) best = Math.min(best, sd(sh, x, y));
        c = best < -0.75 ? 1 : (best <= 0.75 ? 2 : 0);
        for (const dt of dots[side]) {
          const dd = Math.hypot(x - dt[0], y - dt[1] / 1);
          if (dd <= 4) { c = 3; } else if (dd <= 5 && c !== 3) { c = 4; }
        }
      }
      raw.push(c);
    }
  }
  const crcTable = [];
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); crcTable[n] = c >>> 0; }
  const crc = bytes => { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const u32 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const chunk = (type, data) => { const t = type.split('').map(ch => ch.charCodeAt(0)); return [].concat(u32(data.length), t, data, u32(crc(t.concat(data)))); };
  // zlib with "stored" (uncompressed) blocks
  let a = 1, b = 0;
  for (let i = 0; i < raw.length; i++) { a = (a + raw[i]) % 65521; b = (b + a) % 65521; }
  const z = [0x78, 0x01];
  for (let i = 0; i < raw.length; i += 65535) {
    const part = raw.slice(i, i + 65535), last = i + 65535 >= raw.length ? 1 : 0, len = part.length;
    z.push(last, len & 255, len >> 8, (~len) & 255, ((~len) >> 8) & 255);
    for (let j = 0; j < part.length; j++) z.push(part[j]);
  }
  Array.prototype.push.apply(z, u32(((b << 16) | a) >>> 0));
  const palette = [255, 255, 255, 232, 223, 210, 85, 85, 85, 211, 47, 47, 255, 255, 255];
  const bytes = [137, 80, 78, 71, 13, 10, 26, 10].concat(chunk('IHDR', [].concat(u32(W), u32(H), [8, 3, 0, 0, 0])),
    chunk('PLTE', palette), chunk('IDAT', z), chunk('IEND', []));
  return bytes.map(v => (v > 127 ? v - 256 : v));
}

/** Emails the report to the H&S addresses in Settings. A mail problem never loses the report. */
function hsEmail_(type, rec, d, user) {
  try {
    const to = parseEmailList_(setting_('HsReportEmails') + ',' + setting_('HsNoticeEmails')).filter(x => EXPORT_EMAIL_RE.test(x));
    if (settingBool_('EmailReporter') && rec.ReportedBy !== 'Anonymous' && EXPORT_EMAIL_RE.test(String(user.UserEmail))) to.push(String(user.UserEmail).toLowerCase());
    if (!to.length) return false;
    const lines = [type.label + ' ' + rec.ReportNumber, '',
      'Status: ' + rec.Status, 'Reported by: ' + rec.ReportedBy,
      'Date of event: ' + Utilities.formatDate(new Date(rec.EventDate), tz_(), 'yyyy-MM-dd HH:mm:ss'),
      'Location: ' + rec.Location, ''];
    Object.keys(d).forEach(k => {
      const v = d[k];
      lines.push(k + ': ' + (k === 'bodyMarks' ? v.length + ' mark(s) on the body (see the picture): ' + v.map((m, i) => (i + 1) + ') ' + bodyPlace_(m)).join('; ')
        : Array.isArray(v) ? v.join(', ') : v));
    });
    const message = { to: [...new Set(to)].join(','), subject: (environment_() === 'TEST' ? '[TEST] ' : '') + type.label + ' ' + rec.ReportNumber,
      body: lines.join('\n'), name: 'Nelson Lakes Hops app' };
    if (d.bodyMarks && d.bodyMarks.length) {
      // A picture of the person with the marked places, so the email shows where it happened.
      const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      message.htmlBody = '<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">' + lines.map(esc).join('<br>')
        + '<p style="margin:16px 0 4px"><b>Where on the body</b> (left: front, right: back, red dots: where it happened)</p>'
        + '<img src="cid:bodyDiagram" alt="Body diagram" width="420" height="400"></div>';
      message.inlineImages = { bodyDiagram: Utilities.newBlob(bodyPng_(d.bodyMarks), 'image/png', 'body.png') };
    }
    MailApp.sendEmail(message);
    return true;
  } catch (e) {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Policies and read records
// ---------------------------------------------------------------------------
function policyRows_() {
  return readTable_('Policies').filter(p => toBool_(p.Active) && String(p.PolicyID || '').trim())
    .sort((a, b) => (Number(a.SortOrder) || 0) - (Number(b.SortOrder) || 0));
}

/**
 * The policies. A signed-in person gets all active policies and whether they have read the current
 * version of each. A visitor's tablet (nobody signed in) gets only the policies marked for visitors.
 */
function policiesFor_(who) {
  if (!who.user && !who.device) throw authError_('This tablet is not set up.');
  const me = who.user ? String(who.user.UserEmail).toLowerCase() : '';
  const reads = me ? readTable_('PolicyReads').filter(r => String(r.UserEmail).toLowerCase() === me) : [];
  const list = policyRows_().filter(p => who.user || toBool_(p.VisitorVisible)).map(p => {
    const version = String(p.Version);
    const read = reads.filter(r => r.PolicyID === p.PolicyID && String(r.Version) === version)[0];
    return { id: p.PolicyID, title: p.Title, version: version, versionDate: isoDate_(p.VersionDate), group: p.Group || 'Policy',
      body: String(p.Body || ''), read: !!read, readAt: read ? isoDate_(read.ReadAt) : '' };
  });
  return { policies: list, unread: who.user ? list.filter(p => !p.read).length : 0 };
}

/** "I have read this": recorded once for each person and version. */
function policyRead_(user, body) {
  const p = policyRows_().filter(x => x.PolicyID === String(body.policyId || ''))[0];
  if (!p) throw new Error('That policy was not found.');
  if (String(body.version) !== String(p.Version)) throw new Error('This policy has just been updated. Go back and read the new version.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const me = String(user.UserEmail).toLowerCase();
    if (readTable_('PolicyReads').some(r => r.PolicyID === p.PolicyID && String(r.Version) === String(p.Version) && String(r.UserEmail).toLowerCase() === me)) {
      return { recorded: true, duplicate: true };
    }
    appendRows_('PolicyReads', [{ ReadID: Utilities.getUuid(), PolicyID: p.PolicyID, Version: String(p.Version), UserEmail: user.UserEmail,
      UserName: displayName_(user), ReadAt: new Date() }], ssFor_('PolicyReads'));
  } finally {
    lock.releaseLock();
  }
  return { recorded: true };
}

/** Admins: for each policy, who has read the current version and who has not (active people only). */
function policyReadsSummary_(user) {
  requireAdmin_(user);
  const people = readTable_('Users').filter(u => String(u.UserEmail || '').trim() && toBool_(u.Active));
  const reads = readTable_('PolicyReads');
  return policyRows_().map(p => {
    const have = {};
    reads.filter(r => r.PolicyID === p.PolicyID && String(r.Version) === String(p.Version)).forEach(r => { have[String(r.UserEmail).toLowerCase()] = r; });
    return { id: p.PolicyID, title: p.Title, version: String(p.Version),
      readBy: people.filter(u => have[String(u.UserEmail).toLowerCase()]).map(u => ({ name: displayName_(u), at: isoDate_(have[String(u.UserEmail).toLowerCase()].ReadAt) })),
      notRead: people.filter(u => !have[String(u.UserEmail).toLowerCase()]).map(u => displayName_(u)).sort() };
  });
}

// ---------------------------------------------------------------------------
// Hazard Register
// ---------------------------------------------------------------------------
/** Everyone who is signed in, and visitors on a set-up tablet, can read the register. */
function hazardsFor_(who) {
  if (!who.user && !who.device) throw authError_('This tablet is not set up.');
  return readTable_('Hazards').filter(h => String(h.Status || 'On register') === 'On register').map(h => {
    const r = hazardRatings_(h);
    return { id: Number(h.HazardID), hazard: h.Hazard, outcome: h.PotentialOutcome, likelihood: Number(h.Likelihood), consequence: Number(h.Consequence),
      rating: r.RiskRating, colour: r.RiskColour, controls: String(h.ControlMeasures || '').split('|').map(x => x.trim()).filter(Boolean),
      likelihoodControlled: Number(h.LikelihoodWithControls), consequenceControlled: Number(h.ConsequenceWithControls),
      ratingControlled: r.RiskRatingWithControls, colourControlled: r.RiskColourWithControls,
      lastUpdate: isoDate_(h.LastUpdate), nextReview: isoDate_(h.NextReview) };
  }).sort((a, b) => a.id - b.id);
}

/**
 * An admin or owner approves a reported hazard onto the register (with the controlled rating and control
 * measures they set) or declines it. Approving gives it the next free hazard number.
 */
function hsReviewHazard_(user, body) {
  requireAdmin_(user);
  const decision = body.decision === 'approve' ? 'approve' : body.decision === 'decline' ? 'decline' : '';
  if (!decision) throw new Error('Choose approve or decline.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const reports = openTable_('HsReports');
    const rep = reports.get(String(body.reportId || ''));
    if (!rep || rep.ReportType !== 'hazard') throw new Error('That hazard report was not found.');
    if (rep.Status !== 'Waiting for approval') throw new Error('This hazard has already been ' + (rep.Status === 'On register' ? 'approved.' : 'decided.'));
    const d = JSON.parse(rep.Details || '{}');
    const by = displayName_(user);
    if (decision === 'decline') {
      rep.Status = 'Declined';
      d.reviewedBy = by; d.declineReason = hsText_(body.reason, 500, '', false);
      rep.Details = JSON.stringify(d); reports.touch(rep); reports.flush();
      return { status: 'Declined' };
    }
    const lc = hsPick_(body.likelihoodControlled, HS_LIKELIHOOD, 'Choose the likelihood with controls in place.');
    const cc = hsPick_(body.consequenceControlled, HS_CONSEQUENCE, 'Choose the consequence with controls in place.');
    const controls = hsText_(body.controls, 3000, 'Enter the control measures.', true).split(/\n|\|/).map(x => x.trim()).filter(Boolean);
    const today = isoDate_(new Date());
    let review = String(body.nextReview || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(review)) {
      const t = new Date(); t.setFullYear(t.getFullYear() + 1);
      review = isoDate_(t);
    }
    const hazards = openTable_('Hazards');
    const id = hazards.rows.reduce((m, h) => Math.max(m, Number(h.HazardID) || 0), 0) + 1;
    const rec = { HazardID: id, Hazard: String(d.description).slice(0, 200), PotentialOutcome: d.whatCouldGoWrong,
      Likelihood: d.likelihood, Consequence: d.consequence, ControlMeasures: controls.join(' | '),
      LikelihoodWithControls: lc, ConsequenceWithControls: cc, LastUpdate: today, NextReview: review, SourceReportID: rep.ReportID, Status: 'On register' };
    Object.assign(rec, hazardRatings_(rec));
    hazards.insert(rec); hazards.flush();
    rep.Status = 'On register';
    d.hazardId = id; d.reviewedBy = by;
    rep.Details = JSON.stringify(d); reports.touch(rep); reports.flush();
    return { status: 'On register', hazardId: id };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Who may do what on accident page 2. The General Manager and the Health & Safety Manager are named in
 * Settings (HsGeneralManager, HsSafetyManager: a login email or full name). They sign off and mark actions
 * complete; only the General Manager reopens. While none is named, any Admin (and, to reopen, any Owner) can.
 */
function hsRoles_(user) {
  const me = String(user.UserEmail || '').toLowerCase(), name = displayName_(user).toLowerCase();
  const named = key => parseNameList_(setting_(key));
  const is = list => list.indexOf(me) !== -1 || list.indexOf(name) !== -1;
  const gm = named('HsGeneralManager'), hsm = named('HsSafetyManager');
  return {
    manager: (gm.length || hsm.length) ? (is(gm) || is(hsm)) : isAdmin_(user),
    gm: gm.length ? is(gm) : normalizeRole_(user.Role) === 'Owner'
  };
}
function parseNameList_(v) { return String(v || '').split(/[,;|\n]/).map(x => x.trim().toLowerCase()).filter(Boolean); }

/**
 * Accident report page 2 (supervisor / H&S / general manager): an Admin or Owner records the review, the
 * corrective actions and the sign-off. Saving moves the report to "In review"; closing needs every action
 * done and the questions answered; closed reports can be reopened.
 */
function hsAccidentReview_(user, body) {
  requireAdmin_(user);
  const yn = (v, label) => { const t = String(v || ''); if (t !== 'Yes' && t !== 'No') throw new Error(label); return t; };
  const date = v => { const t = String(v || ''); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; };
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const reports = openTable_('HsReports');
    const rep = reports.get(String(body.reportId || ''));
    if (!rep || rep.ReportType !== 'accident') throw new Error('That accident report was not found.');
    const d = JSON.parse(rep.Details || '{}');
    const by = displayName_(user), today = isoDate_(new Date());
    if (body.reopen) {
      if (rep.Status !== 'Closed') throw new Error('This report is not closed.');
      if (!hsRoles_(user).gm) throw new Error('Only the General Manager can reopen a closed report.');
      rep.Status = 'In review';
      d.review = Object.assign(d.review || {}, { reopenedBy: by, reopenedOn: today });
      rep.Details = JSON.stringify(d); reports.touch(rep); reports.flush();
      return { status: rep.Status, review: d.review };
    }
    if (rep.Status === 'Closed') throw new Error('This report is closed. Reopen it to change it.');
    const actions = (Array.isArray(body.actions) ? body.actions : []).slice(0, 15).map(a => ({
      action: hsText_(a && a.action, 500, '', false), person: hsText_(a && a.person, 100, '', false),
      due: date(a && a.due), done: date(a && a.done) })).filter(a => a.action || a.person || a.due || a.done);
    const roles = hsRoles_(user);
    const before = ((d.review && d.review.actions) || []);
    actions.forEach((a, i) => {
      if ((a.done || '') !== ((before[i] && before[i].done) || '') && !roles.manager) {
        throw new Error('Only the General Manager or the Health & Safety Manager can mark an action complete.');
      }
    });
    const review = {
      notifiedOn: date(body.notifiedOn), notifyRef: hsText_(body.notifyRef, 100, '', false),
      newRisk: ['Yes', 'No'].indexOf(String(body.newRisk)) !== -1 ? String(body.newRisk) : '',
      investigation: ['Yes', 'No'].indexOf(String(body.investigation)) !== -1 ? String(body.investigation) : '',
      notifiable: ['Yes', 'No'].indexOf(String(body.notifiable)) !== -1 ? String(body.notifiable) : '',
      preventActions: hsText_(body.preventActions, 2000, '', false), actions: actions,
      gmComments: hsText_(body.gmComments, 2000, '', false), hsComments: hsText_(body.hsComments, 2000, '', false),
      signedPosition: hsText_(body.signedPosition, 100, '', false), updatedBy: by, updatedOn: today };
    if (body.close) {
      if (!roles.manager) throw new Error('Only the General Manager or the Health & Safety Manager can sign off and close a report.');
      yn(review.newRisk, 'Answer: has a new significant risk been identified?');
      yn(review.investigation, 'Answer: is a formal investigation needed?');
      yn(review.notifiable, 'Answer: is it notifiable to WorkSafe?');
      if (review.notifiable === 'Yes' && (!review.notifiedOn || !review.notifyRef)) throw new Error('WorkSafe was notified: enter the date and the reference number.');
      if (actions.some(a => a.action && !a.person)) throw new Error('Every corrective action needs a responsible person.');
      if (actions.some(a => a.action && !a.done)) throw new Error('Every corrective action must be marked complete (with its completion date) before the report can be closed.');
      if (!review.signedPosition) throw new Error('Enter your position to sign off.');
      review.signedBy = by; review.signedOn = today;
      rep.Status = 'Closed';
    } else if (rep.Status === 'Open') {
      rep.Status = 'In review';
    }
    d.review = review;
    rep.Details = JSON.stringify(d); reports.touch(rep); reports.flush();
    return { status: rep.Status, review: review };
  } finally {
    lock.releaseLock();
  }
}

/** An Admin or Owner marks a near-miss or safety observation as reviewed, which moves it out of "Reported". */
function hsMarkReviewed_(user, body) {
  requireAdmin_(user);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const reports = openTable_('HsReports');
    const rep = reports.get(String(body.reportId || ''));
    if (!rep || (rep.ReportType !== 'near-miss' && rep.ReportType !== 'observation')) throw new Error('That report was not found.');
    if (rep.Status !== 'Reported') return { status: rep.Status };
    const d = JSON.parse(rep.Details || '{}');
    d.reviewedBy = displayName_(user); d.reviewedOn = isoDate_(new Date());
    rep.Status = 'Reviewed';
    rep.Details = JSON.stringify(d); reports.touch(rep); reports.flush();
    return { status: 'Reviewed' };
  } finally {
    lock.releaseLock();
  }
}

/** Admins: previous Health & Safety meeting minutes, newest first. */
function hsMeetings_(user) {
  requireAdmin_(user);
  if (!ssFor_('HsMeetings').getSheetByName('HsMeetings')) return [];
  return readTable_('HsMeetings').filter(m => !toBool_(m.Deleted) && String(m.MeetingID || '').trim())
    .map(m => ({ id: m.MeetingID, date: isoDate_(m.MeetingDate), title: m.Title, link: m.Link, notes: m.Notes, addedBy: m.AddedBy }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Admins add, change or remove a meeting record (the minutes are a link to the PDF, e.g. in Drive or OneDrive). */
function hsMeetingSave_(user, body) {
  requireAdmin_(user);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    ensureSheet_(ssFor_('HsMeetings'), 'HsMeetings', SCHEMA.HsMeetings);
    const meetings = openTable_('HsMeetings');
    if (body.id) {
      const m = meetings.get(String(body.id));
      if (!m || toBool_(m.Deleted)) throw new Error('That meeting was not found.');
      if (body.remove) { m.Deleted = true; meetings.touch(m); meetings.flush(); return { removed: true }; }
    }
    const date = String(body.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Choose the meeting date.');
    const title = hsText_(body.title, 200, 'Enter a title for the meeting.', true);
    const link = hsText_(body.link, 1000, '', false);
    if (link && !/^https?:\/\//i.test(link)) throw new Error('The link must start with https://');
    const notes = hsText_(body.notes, 2000, '', false);
    if (body.id) {
      const m = meetings.get(String(body.id));
      m.MeetingDate = date; m.Title = title; m.Link = link; m.Notes = notes;
      meetings.touch(m); meetings.flush();
      return { id: m.MeetingID };
    }
    const id = Utilities.getUuid();
    meetings.insert({ MeetingID: id, MeetingDate: date, Title: title, Link: link, Notes: notes, AddedBy: displayName_(user), AddedAt: new Date(), Deleted: '' });
    meetings.flush();
    return { id: id };
  } finally {
    lock.releaseLock();
  }
}

/** Admins: the list of reports, newest first, optionally one type. Details come back as objects. */
function hsList_(user, body) {
  requireAdmin_(user);
  const type = String(body.type || '');
  const rows = readTable_('HsReports').filter(x => !type || x.ReportType === type).map(x => {
    let d = {};
    try { d = JSON.parse(x.Details || '{}'); } catch (e) { /* leave empty */ }
    return { id: x.ReportID, type: x.ReportType, number: x.ReportNumber, status: x.Status, reportedAt: x.ReportedAt, eventDate: x.EventDate,
      location: x.Location, reportedBy: x.ReportedBy, summary: x.Summary, details: d };
  });
  rows.sort((a, b) => String(b.reportedAt) < String(a.reportedAt) ? -1 : 1);
  return rows.slice(0, 300);
}

function slug_(text) {
  return String(text || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 30) || 'worker';
}

/** "I'm new here": a worker adds themselves on a set-up tablet. Becomes a User with both sections. */
function registerWorker_(who, body) {
  if (!who.device) throw authError_('Only a tablet set up by an admin or owner can add new people.');
  const fullName = String(body.fullName || '').trim().replace(/\s+/g, ' ');
  if (fullName.length < 2) throw new Error('Enter your first and last name.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const table = openTable_('Users');
    const live = table.rows.filter(r => String(r.UserEmail || '').trim());
    if (live.some(r => displayName_(r).toLowerCase() === fullName.toLowerCase())) {
      throw new Error(fullName + ' is already on the list. Go back and tap your name.');
    }
    let email = String(body.email || '').trim().toLowerCase();
    if (email && !EMAIL_RE.test(email)) throw new Error('That email address does not look right. You can leave it blank.');
    if (email && live.some(r => String(r.UserEmail).trim().toLowerCase() === email)) {
      throw new Error('That email is already used by someone on the list.');
    }
    const base = slug_(fullName);
    const taken = new Set(live.map(r => String(r.Username || '').trim().toLowerCase()));
    let username = base;
    for (let n = 2; taken.has(username); n++) username = base + n;
    if (!email) email = username + '@workers.hopfarm'; // an ID only; the owner can add details later
    const now = new Date();
    const rec = { UserEmail: email, Username: username, FullName: fullName, Role: 'Trainee', Sections: '',
      Active: true, AccessCode: '', CreatedAt: now, UpdatedAt: now };
    table.insert(rec);
    table.flush();
    appendRows_('AuditLog', [{ AuditID: Utilities.getUuid(), TableName: 'Users', RowID: email,
      ChangedBy: 'tablet: ' + who.device.DeviceName, ChangedAt: now, Summary: 'Added themselves as a Trainee on a set-up tablet' }], ssFor_('Users'));
    return { user: publicUser_(rec) };
  } finally {
    lock.releaseLock();
  }
}

/** An admin/owner sets up this tablet so workers can pick their name. Returns the tablet's key once. */
function registerDevice_(user, deviceName) {
  requireAdmin_(user);
  const name = String(deviceName || '').trim() || 'Tablet';
  const token = Utilities.getUuid() + Utilities.getUuid();
  const id = Utilities.getUuid();
  ensureSheet_(ssFor_('Devices'), 'Devices', SCHEMA.Devices); // first tablet on an existing setup
  appendRows_('Devices', [{ DeviceID: id, DeviceName: name, TokenHash: hashToken_(token), AddedBy: user.UserEmail,
    AddedAt: new Date(), Active: true }], ssFor_('Devices'));
  return { device: { id: id, token: token, name: name } };
}

function listDevices_() {
  return readTable_('Devices').map(d => ({ DeviceID: d.DeviceID, DeviceName: d.DeviceName, AddedBy: d.AddedBy,
    AddedAt: serializeValue_('AddedAt', d.AddedAt), Active: toBool_(d.Active) }));
}

function setDeviceActive_(user, deviceId, active) {
  requireOwner_(user);
  const table = openTable_('Devices');
  const row = table.get(String(deviceId));
  if (!row) throw new Error('Tablet not found.');
  row.Active = !!active;
  table.touch(row);
  table.flush();
  return { device: { DeviceID: row.DeviceID, DeviceName: row.DeviceName, Active: row.Active } };
}

function publicUser_(u) {
  return {
    UserEmail: u.UserEmail, Username: String(u.Username || '').trim(), FullName: displayName_(u),
    Role: normalizeRole_(u.Role), Sections: userSections_(u), Active: toBool_(u.Active)
  };
}

/** Can this user use a section ('Mites', 'Plant Health', 'Time Sheets' or 'Health & Safety')? Admins and owners can use all. */
function hasSection_(u, section) {
  return isAdmin_(u) || userSections_(u).indexOf(section) !== -1;
}

const isAdmin_ = u => { const r = normalizeRole_(u.Role); return r === 'Admin' || r === 'Owner'; };
const isOwner_ = u => normalizeRole_(u.Role) === 'Owner';

function requireAdmin_(user) {
  if (!isAdmin_(user)) throw new Error('Admins and owners only.');
  return true;
}

function requireOwner_(user) {
  if (!isOwner_(user)) throw new Error('Owners only.');
  return true;
}

// ---------------------------------------------------------------------------
// Pull
// ---------------------------------------------------------------------------
function pull_(user, since) {
  const now = new Date();
  const sinceTime = since ? new Date(since).getTime() - PULL_OVERLAP_MS : null;
  const changed = r => sinceTime === null || !(r.UpdatedAt instanceof Date) || r.UpdatedAt.getTime() > sinceTime;

  const mites = hasSection_(user, 'Mites');
  const plants = hasSection_(user, 'Plant Health');
  const cutoff = now.getTime() - INITIAL_LEAF_HISTORY_DAYS * 86400000;

  const samplesRaw = mites ? readTable_('Samples') : [];
  const samples = samplesRaw.filter(changed).map(serializeRow_);

  let plantRaw = plants ? readTable_('PlantChecks').filter(changed) : [];
  if (sinceTime === null) {
    plantRaw = plantRaw.filter(c => !toBool_(c.Deleted) &&
      (!(c.InspectionDate instanceof Date) || c.InspectionDate.getTime() >= cutoff));
  }

  let leavesRaw = mites ? readTable_('LeafAnalysis').filter(changed) : [];
  if (sinceTime === null) {
    const recent = new Set(samplesRaw
      .filter(s => !(s.CollectionDate instanceof Date) || s.CollectionDate.getTime() >= cutoff)
      .map(s => s.SampleID));
    leavesRaw = leavesRaw.filter(l => recent.has(l.SampleID));
  }

  return {
    serverTime: now.toISOString(),
    environment: environment_(),
    user: publicUser_(user),
    users: readTable_('Users').map(publicUser_),
    blocks: readTable_('BlockVarieties').map(serializeRow_),
    help: readTable_('HelpReference').map(serializeRow_),
    samples: samples,
    leaves: leavesRaw.map(serializeRow_),
    plantChecks: plantRaw.map(serializeRow_)
  };
}

function leavesForSample_(sampleId) {
  return readTable_('LeafAnalysis').filter(l => l.SampleID === sampleId).map(serializeRow_);
}

// ---------------------------------------------------------------------------
// Push: ops are applied in order. Each op is
//   { seq, table: 'Samples'|'LeafAnalysis', id, isNew, patch: {field: value} }
// Only the fields in the patch are changed, so two people editing different
// fields of the same record never overwrite each other.
// ---------------------------------------------------------------------------
const WRITABLE = {
  Samples: ['SampleNumber', 'CollectionDate', 'CollectorEmail', 'BlockVarietyID', 'Block', 'Variety',
    'AreaHaAtCollection', 'TargetLeafCount', 'SampleComments', 'SamplePhoto1', 'SamplePhoto2', 'Status',
    'AnalysisStartedAt', 'AnalysisStartedBy', 'AnalysisCompletedAt', 'CompletedBy', 'ActualLeafCount',
    'AnalysisComments', 'EarlyCompletionReason', 'CreatedAt'],
  // Listed in full (not built from Setup.gs's COUNT_FIELDS): Apps Script may load
  // Api.gs before Setup.gs, so nothing here may use Setup.gs values at load time.
  LeafAnalysis: ['SampleID', 'LeafNumber', 'AnalystEmail', 'AnalysisDateTime',
    'PhytoseiulusCount', 'TetranychusCount', 'PredatorEggCount', 'TwoSpotEggCount', 'OtherBeneficialCount',
    'DeadTetranychusCount', 'EatenTwoSpotEggCount', 'LadybirdStethorusCount', 'LadybirdOtherCount', 'LacewingCount',
    'PredatoryThripsCount', 'PredatoryMidgeCount', 'SpiderCount', 'BeneficialOtherCount',
    'OtherBeneficialDescription', 'LeafComment', 'LeafPhoto', 'Deleted', 'CreatedAt'],
  PlantChecks: ['InspectionDate', 'InspectionTime', 'InspectorEmail', 'BlockVarietyID', 'Row', 'Bay',
    'BineHealth', 'CoirStatus', 'WeedPressure', 'GrassLength', 'TrellisIntegrity', 'IrrigationLeaks', 'OverviewPhoto',
    'GrowthStage', 'BinesTrained', 'AvgBineHeightCm', 'MaxBineHeightCm', 'InternodeUnder1mCm', 'Internode1to2mCm',
    'Internode2to3mCm', 'AvgLateralLengthCm', 'SnappedTipsBine', 'SnappedTipsLateral', 'OverallBineHealth',
    'LeafColour', 'LeafSize', 'LeafDamage', 'LeafPhoto1', 'LeafPhoto2', 'Comments', 'Deleted', 'CreatedAt']
};

const SNAPSHOT_FIELDS = ['BlockVarietyID', 'Block', 'Variety', 'AreaHaAtCollection', 'TargetLeafCount'];

/** Analysts may correct a completed sample for this many days after completion (client, Nov 2026). */
const ANALYST_EDIT_DAYS = 31;

function recentlyCompleted_(s) {
  const t = s && s.AnalysisCompletedAt instanceof Date ? s.AnalysisCompletedAt.getTime() : NaN;
  return s && s.Status === STATUS.COMPLETE && !isNaN(t) && (Date.now() - t) <= ANALYST_EDIT_DAYS * 86400000;
}

/**
 * The person a queued change is checked against: the one who made it (op.actor).
 * Workers' changes upload through the tablet they were made on; an admin's or owner's
 * own changes need their code.
 */
function actorOf_(who, op) {
  const actor = String(op.actor || '').trim().toLowerCase();
  const me = who.user ? String(who.user.UserEmail).toLowerCase() : '';
  if (!actor || actor === me) {
    if (!who.user) throw new Error('Choose your name to upload this change.');
    return who.user;
  }
  if (who.codeUser && String(who.codeUser.UserEmail).toLowerCase() === actor) return who.codeUser;
  const u = findUser_(actor);
  if (!u) throw new Error('This change was made by someone who is no longer on the list.');
  if (!isWorkerRole_(u.Role)) throw new Error('Sign in as ' + displayName_(u) + ' (with their code) to upload this change.');
  if (!who.device) throw new Error('This change was made by ' + displayName_(u) + ' on a set-up tablet. Sync on that tablet.');
  if (!toBool_(u.Active)) throw new Error(displayName_(u) + ' is no longer active. Ask an admin.');
  return u;
}

function push_(who, ops) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const now = new Date();
    const tables = { Samples: openTable_('Samples'), LeafAnalysis: openTable_('LeafAnalysis') };
    if (ops.some(op => op.table === 'PlantChecks')) tables.PlantChecks = openTable_('PlantChecks');
    const blocks = readTable_('BlockVarieties').reduce((m, b) => { m[b.BlockVarietyID] = b; return m; }, {});
    const results = [];
    const audits = [];
    ops.forEach(op => {
      try {
        applyOp_(actorOf_(who, op), op, tables, blocks, now, audits);
        results.push({ seq: op.seq, ok: true });
      } catch (err) {
        results.push({ seq: op.seq, ok: false, error: String(err && err.message || err) });
      }
    });
    tables.Samples.flush();
    tables.LeafAnalysis.flush();
    if (tables.PlantChecks) tables.PlantChecks.flush();
    if (audits.length) appendRows_('AuditLog', audits);
    return { results: results, serverTime: now.toISOString() };
  } finally {
    lock.releaseLock();
  }
}

/** In-memory view of a sheet that writes back only changed or new rows. */
function openTable_(name) {
  const sh = ssFor_(name).getSheetByName(name);
  const lastCol = sh.getLastColumn();
  const lastRow = sh.getLastRow();
  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  const data = lastRow > 1 ? sh.getRange(2, 1, lastRow - 1, lastCol).getValues() : [];
  const key = KEYS[name];
  const rows = [];
  const byId = {};
  data.forEach((r, i) => {
    const o = {};
    headers.forEach((h, j) => { if (h !== '') o[h] = r[j]; });
    o.__row = i + 2;
    rows.push(o);
    if (o[key] !== '') byId[o[key]] = o;
  });
  const dirty = new Set();
  const added = [];
  return {
    rows: rows,
    get: id => byId[id],
    insert: rec => { added.push(rec); rows.push(rec); byId[rec[key]] = rec; },
    touch: rec => { if (rec.__row) dirty.add(rec); },
    flush: () => {
      const toRow = rec => headers.map(h => (h === '' || rec[h] === undefined ? '' : rec[h]));
      dirty.forEach(rec => sh.getRange(rec.__row, 1, 1, headers.length).setValues([toRow(rec)]));
      if (added.length) {
        const start = sh.getLastRow() + 1;
        sh.getRange(start, 1, added.length, headers.length).setValues(added.map(toRow));
        added.forEach((rec, i) => { rec.__row = start + i; });
      }
      dirty.clear();
      added.length = 0;
    }
  };
}

/** Append rows to a tab. `book` defaults to this (Mite Monitoring) spreadsheet. */
function appendRows_(name, objs, book) {
  const sh = (book || SpreadsheetApp.getActive()).getSheetByName(name);
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  sh.getRange(sh.getLastRow() + 1, 1, objs.length, headers.length)
    .setValues(objs.map(o => headers.map(h => (h in o ? o[h] : ''))));
}

function applyOp_(user, op, tables, blocks, now, audits) {
  const table = tables[op.table];
  if (!table) throw new Error('Unknown table ' + op.table);
  const key = KEYS[op.table];
  const id = String(op.id || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) throw new Error('Invalid record id');

  const patch = {};
  Object.keys(op.patch || {}).forEach(f => {
    if (WRITABLE[op.table].indexOf(f) === -1) return; // ignore read-only / unknown fields
    patch[f] = deserializeValue_(f, op.patch[f]);
  });

  const section = op.table === 'PlantChecks' ? 'Plant Health' : 'Mites';
  if (!hasSection_(user, section)) throw new Error('Your account does not have access to ' + (section === 'Mites' ? 'Mite Monitoring' : section) + '.');

  const existing = table.get(id);
  const before = existing ? Object.assign({}, existing) : null;

  if (op.table === 'Samples') authorizeSample_(user, before, patch);
  else if (op.table === 'PlantChecks') authorizePlant_(user, before, patch);
  else authorizeLeaf_(user, before, patch, tables.Samples);

  const rec = existing || {};
  if (!existing) {
    rec[key] = id;
    rec.CreatedAt = patch.CreatedAt || now;
  }
  Object.keys(patch).forEach(f => { if (f !== 'CreatedAt' || !existing) rec[f] = patch[f]; });

  if (op.table === 'Samples') finaliseSample_(rec, before, patch, blocks, user);
  else if (op.table === 'PlantChecks') finalisePlant_(rec, before, patch, blocks, user, table);
  else validateLeaf_(rec, tables.Samples);

  rec.UpdatedAt = now;
  rec.LastModifiedBy = user.UserEmail;
  if (existing) table.touch(rec); else table.insert(rec);

  const auditTarget = op.table === 'Samples' ? before : (before && tables.Samples.get(rec.SampleID));
  if (before && auditTarget && auditTarget.Status === STATUS.COMPLETE) {
    audits.push({
      AuditID: Utilities.getUuid(), TableName: op.table, RowID: id, ChangedBy: user.UserEmail,
      ChangedAt: now, Summary: diffSummary_(before, rec, Object.keys(patch))
    });
  }
}

function diffSummary_(before, after, fields) {
  const fmt = v => (v instanceof Date ? v.toISOString() : String(v === undefined ? '' : v));
  return fields
    .filter(f => fmt(before[f]) !== fmt(after[f]))
    .map(f => f + ': ' + fmt(before[f]) + ' → ' + fmt(after[f]))
    .join('; ') || '(no change)';
}

/** Did this person analyse the sample (started or completed it)? */
function analysedBy_(sample, user) {
  const me = String(user.UserEmail).toLowerCase();
  return String(sample.AnalysisStartedBy || '').toLowerCase() === me || String(sample.CompletedBy || '').toLowerCase() === me;
}

/** A User may reopen / correct a completed sample they analysed, for 31 days after completion. */
function canCorrect_(user, sample) {
  return sample.Status === STATUS.COMPLETE && analysedBy_(sample, user) && recentlyCompleted_(sample);
}

function authorizeSample_(user, before, patch) {
  if (isAdmin_(user)) return;
  const own = before ? String(before.CollectorEmail).toLowerCase() === user.UserEmail.toLowerCase() : true;
  if (!before) {
    if (patch.CollectorEmail && String(patch.CollectorEmail).toLowerCase() !== user.UserEmail.toLowerCase()) {
      throw new Error('You can only record samples under your own name.');
    }
    if (patch.Status && [STATUS.DRAFT, STATUS.AWAITING].indexOf(patch.Status) === -1) {
      throw new Error('New samples must be Awaiting Analysis.');
    }
    return;
  }
  const correctable = canCorrect_(user, before);
  if (before.Status === STATUS.CANCELLED) throw new Error('Only an admin can change a cancelled sample.');
  if (before.Status === STATUS.COMPLETE && !correctable) {
    throw new Error(analysedBy_(before, user)
      ? 'This sample was completed more than ' + ANALYST_EDIT_DAYS + ' days ago. Ask an admin to change it.'
      : 'Only the person who analysed this sample (within ' + ANALYST_EDIT_DAYS + ' days) or an admin can change it.');
  }
  const analysisStarted = before.Status === STATUS.IN_PROGRESS || before.Status === STATUS.COMPLETE;
  if (SNAPSHOT_FIELDS.some(f => f in patch) && analysisStarted) {
    throw new Error('The block cannot be changed after analysis has started.');
  }
  if ('Status' in patch && patch.Status !== before.Status) {
    const t = before.Status + ' -> ' + patch.Status;
    const allowed = {};
    allowed[STATUS.AWAITING + ' -> ' + STATUS.IN_PROGRESS] = true;
    allowed[STATUS.IN_PROGRESS + ' -> ' + STATUS.COMPLETE] = true;
    allowed[STATUS.COMPLETE + ' -> ' + STATUS.IN_PROGRESS] = correctable; // reopen
    allowed[STATUS.DRAFT + ' -> ' + STATUS.AWAITING] = true;
    allowed[STATUS.AWAITING + ' -> ' + STATUS.CANCELLED] = own;
    allowed[STATUS.DRAFT + ' -> ' + STATUS.CANCELLED] = own;
    if (!allowed[t]) throw new Error('You are not allowed to change status ' + t + '.');
  }
}

function authorizeLeaf_(user, before, patch, samples) {
  const sampleId = before ? before.SampleID : patch.SampleID;
  const sample = samples.get(sampleId);
  if (!sample) throw new Error('This leaf belongs to a sample that does not exist on the server.');
  if (isAdmin_(user)) return;
  if (before && 'SampleID' in patch && patch.SampleID !== before.SampleID) throw new Error('A leaf cannot be moved to another sample.');
  if ([STATUS.AWAITING, STATUS.IN_PROGRESS].indexOf(sample.Status) !== -1) return;
  if (canCorrect_(user, sample)) {
    if (!before) throw new Error('This sample is complete. Reopen the analysis to add leaves.');
    return; // correcting or deleting a leaf of a sample they recently completed
  }
  if (sample.Status === STATUS.COMPLETE) {
    throw new Error('Only the person who analysed this sample (within ' + ANALYST_EDIT_DAYS + ' days) or an admin can change its leaves.');
  }
  throw new Error('Leaves can only be added or changed while the sample is being analysed (' + sample.Status + ').');
}

function finaliseSample_(rec, before, patch, blocks, user) {
  const bagId = String(rec.SampleNumber === null || rec.SampleNumber === undefined ? '' : rec.SampleNumber).trim().replace(/\s+/g, ' ');
  if (!bagId) throw new Error('Sample ID is required.');
  if (bagId.length > 16) throw new Error('Sample ID can be at most 16 characters.');
  rec.SampleNumber = /^[1-9]\d{0,14}$/.test(bagId) ? Number(bagId) : bagId; // whole numbers stay numbers
  if (!(rec.CollectionDate instanceof Date)) throw new Error('Collection date is required.');
  if (!rec.CollectorEmail) rec.CollectorEmail = user.UserEmail;
  rec.Season = seasonOf(isoDate_(rec.CollectionDate));
  if (!rec.Status) rec.Status = STATUS.AWAITING;
  if (STATUS_LIST.indexOf(rec.Status) === -1) throw new Error('Unknown status ' + rec.Status);

  // Block snapshot: only (re)taken when the block is chosen or changed, so later edits
  // to the block's area never alter historical samples.
  if (!before || ('BlockVarietyID' in patch && patch.BlockVarietyID !== before.BlockVarietyID)) {
    const b = blocks[rec.BlockVarietyID];
    if (!b) throw new Error('Unknown block and variety.');
    if (!before && !toBool_(b.Active)) throw new Error('That block and variety is no longer active.');
    rec.Block = b.Block;
    rec.Variety = b.Variety;
    rec.AreaHaAtCollection = Number(b.AreaHa);
    rec.TargetLeafCount = requiredLeaves(b.AreaHa);
    if (!rec.TargetLeafCount) throw new Error('The block area must be greater than zero.');
  }
  if (rec.Status === STATUS.IN_PROGRESS && !rec.AnalysisStartedAt) {
    rec.AnalysisStartedAt = new Date();
    rec.AnalysisStartedBy = user.UserEmail;
  }
  if (rec.Status === STATUS.COMPLETE && !rec.AnalysisCompletedAt) {
    rec.AnalysisCompletedAt = new Date();
    rec.CompletedBy = user.UserEmail;
  }
}

function validateLeaf_(rec, samples) {
  if (!samples.get(rec.SampleID)) throw new Error('Unknown sample.');
  const n = Number(rec.LeafNumber);
  if (!(n >= 1) || n !== Math.floor(n)) throw new Error('Leaf number must be a whole number from 1.');
  rec.LeafNumber = n;
  if (toBool_(rec.Deleted)) { rec.Deleted = true; return; }
  rec.Deleted = false;
  // Newer counts may be blank on leaves recorded before they existed; if given, whole numbers >= 0.
  EXTRA_COUNT_FIELDS.concat(BENEFICIAL_FIELDS).forEach(f => {
    const v = rec[f];
    if (v === '' || v === null || v === undefined) { rec[f] = ''; return; }
    const x = Number(v);
    if (!(x >= 0) || x !== Math.floor(x)) throw new Error('Leaf ' + n + ': ' + f + ' must be a whole number of 0 or more.');
    rec[f] = x;
  });
  // When the beneficial types are recorded separately, the total is their sum.
  if (BENEFICIAL_FIELDS.some(f => rec[f] !== '')) {
    rec.OtherBeneficialCount = BENEFICIAL_FIELDS.reduce((t, f) => t + (Number(rec[f]) || 0), 0);
  }
  COUNT_FIELDS.forEach(f => {
    const v = rec[f];
    if (v === '' || v === null || v === undefined) throw new Error('Leaf ' + n + ': ' + f + ' is blank.');
    const x = Number(v);
    if (!(x >= 0) || x !== Math.floor(x)) throw new Error('Leaf ' + n + ': ' + f + ' must be a whole number of 0 or more.');
    rec[f] = x;
  });
  // A duplicate leaf number (two devices entering the same leaf offline) is kept, not
  // rejected, so no observation is lost; the data quality report lists it.
}

// ---------------------------------------------------------------------------
// Photos: stored in Drive, folder "Hop Farm Photos/<Samples|Leaves>".
// Idempotent: re-uploading the same photo id returns the existing file.
// ---------------------------------------------------------------------------
function uploadPhoto_(user, body) {
  const id = String(body.photoId || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) throw new Error('Invalid photo id');
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(body.dataUrl || ''));
  if (!m) throw new Error('Photo must be a JPEG, PNG or WebP image.');
  const sub = body.kind === 'leaf' ? 'Leaves' : body.kind === 'plant' ? 'Plant Health' : 'Samples';
  const folder = photoFolder_(sub);
  const name = id + (m[1] === 'image/png' ? '.png' : m[1] === 'image/webp' ? '.webp' : '.jpg');
  const existing = folder.getFilesByName(name);
  if (existing.hasNext()) return { url: existing.next().getUrl() };
  const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name));
  file.setDescription('Uploaded by ' + user.UserEmail + (body.label ? ' — ' + body.label : ''));
  return { url: file.getUrl() };
}

/** The picture behind a stored photo link, as a data URL, so the app can show it without a Google sign-in. Only our own photo folders. */
function getPhoto_(url) {
  const m = /^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)\//.exec(String(url || ''));
  if (!m) throw new Error('That is not a photo from this app.');
  let file;
  try { file = DriveApp.getFileById(m[1]); } catch (e) { throw new Error('That photo could not be found.'); }
  const parents = file.getParents();
  const parent = parents.hasNext() ? parents.next().getId() : '';
  const ours = ['Samples', 'Leaves', 'Plant Health'].some(sub => photoFolder_(sub).getId() === parent);
  if (!ours) throw new Error('That is not a photo from this app.');
  const blob = file.getBlob();
  const type = String(blob.getContentType());
  if (!/^image\/(jpeg|png|webp)$/.test(type)) throw new Error('That is not a photo.');
  return { dataUrl: 'data:' + type + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
}

function photoFolder_(sub) {
  const props = PropertiesService.getScriptProperties();
  const propKey = 'PHOTO_FOLDER_' + sub;
  const cached = props.getProperty(propKey);
  if (cached) {
    try { return DriveApp.getFolderById(cached); } catch (e) { /* recreated below */ }
  }
  const rootIt = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
  const root = rootIt.hasNext() ? rootIt.next() : DriveApp.createFolder(PHOTO_FOLDER_NAME);
  const subIt = root.getFoldersByName(sub);
  const folder = subIt.hasNext() ? subIt.next() : root.createFolder(sub);
  props.setProperty(propKey, folder.getId());
  return folder;
}

// ---------------------------------------------------------------------------
// Export: CSV text for Excel
// ---------------------------------------------------------------------------
/**
 * Builds the same CSV as `export` and emails it as an attachment to the configured
 * addresses (Hop Farm → Set export email addresses…). Sent from the script owner's
 * account. Admins and owners only; recorded in the AuditLog.
 */
function emailExport_(user, body) {
  const res = export_(user, body); // checks admin and section access
  const to = exportRecipients_();
  const label = body.type === 'plant' ? 'Plant Health checks' : body.type === 'summary' ? 'Mite sample summary' : 'Mite leaf results';
  const filterText = [body.season ? 'season ' + body.season : 'all seasons', body.blockVarietyId ? 'block ' + body.blockVarietyId : 'all blocks'].join(', ');
  const who = displayName_(user);
  try {
    MailApp.sendEmail({
      to: to.join(','),
      subject: (environment_() === 'TEST' ? '[TEST] ' : '') + 'Nelson Lakes Hops: ' + label + ' (' + Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd') + ')',
      body: 'Hi,\n\nAttached: ' + label + ' (' + res.rows + ' rows; ' + filterText + '), requested by ' + who + ' in the Nelson Lakes Hops app.\n\n' +
        'The file is a CSV and opens in Excel.\n\nSent automatically by the Nelson Lakes Hops app.',
      attachments: [Utilities.newBlob('\uFEFF' + res.csv, 'text/csv', res.filename)],
      name: 'Nelson Lakes Hops app',
    });
  } catch (e) {
    throw new Error('The email could not be sent (' + (e.message || e) + '). Try again later.');
  }
  appendRows_('AuditLog', [{ AuditID: Utilities.getUuid(), TableName: 'Export', RowID: res.filename, ChangedBy: user.UserEmail,
    ChangedAt: new Date(), Summary: 'Emailed ' + label + ' (' + res.rows + ' rows) to ' + to.join(', ') }]);
  return { sentTo: to, filename: res.filename, rows: res.rows };
}

function export_(user, body) {
  const filter = { season: body.season || '', blockVarietyId: body.blockVarietyId || '' };
  const suffix = (filter.season ? '_' + filter.season.replace('/', '-') : '_all-seasons') +
    '_' + Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd');
  requireAdmin_(user); // reports and exports are for admins and owners
  if (body.type === 'plant') {
    if (!hasSection_(user, 'Plant Health')) throw new Error('Your account does not have access to Plant Health.');
    const rows = plantExportRows_(filter);
    return { csv: toCsv_(PLANT_EXPORT_HEADERS, rows), rows: rows.length, filename: 'hopfarm_plant_checks' + suffix + '.csv' };
  }
  if (!hasSection_(user, 'Mites')) throw new Error('Your account does not have access to Mite Monitoring.');
  if (body.type === 'summary') {
    const rows = sampleSummaryRows_(filter);
    return { csv: toCsv_(SUMMARY_HEADERS, rows), rows: rows.length, filename: 'hopfarm_sample_summary' + suffix + '.csv' };
  }
  const rows = leafExportRows_(filter);
  return { csv: toCsv_(LEAF_EXPORT_HEADERS, rows), rows: rows.length, filename: 'hopfarm_leaf_results' + suffix + '.csv' };
}

// ---------------------------------------------------------------------------
// User management (administrators only)
// ---------------------------------------------------------------------------
const USERNAME_RE = /^[a-z0-9._-]{2,40}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ACCESS_CODE_RE = /^[1-9]\d{3,11}$/; // no leading zero: Sheets would drop it

/** Admin view of a user: includes the access code so it can be passed on. */
function adminUser_(u) {
  return Object.assign(publicUser_(u), {
    AccessCode: String(u.AccessCode || '').trim(),
    CreatedAt: serializeValue_('CreatedAt', u.CreatedAt),
    UpdatedAt: serializeValue_('UpdatedAt', u.UpdatedAt)
  });
}

/**
 * Add (isNew) or update a user. Email identifies the person and cannot be
 * changed afterwards, because samples and leaves are linked by it.
 * A blank access code on a new user generates one.
 * Other administrators are view-only (an admin may edit their own name,
 * username and code, but not their own role or access).
 */
function saveUser_(admin, input, isNew) {
  requireOwner_(admin);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const table = openTable_('Users');
    let email = String(input.UserEmail || '').trim().toLowerCase();
    // Email is optional for new people: it's only their ID. Without one they get
    // an ID made from their username (like people who add themselves on a tablet).
    if (!email && isNew) {
      const uname = String(input.Username || '').trim().toLowerCase();
      if (!USERNAME_RE.test(uname)) throw new Error('Username: 2–40 characters, letters, numbers, dots, dashes or underscores only, no spaces.');
      const used = new Set(table.rows.map(r => String(r.UserEmail || '').trim().toLowerCase()));
      email = uname + '@workers.hopfarm';
      for (let n = 2; used.has(email); n++) email = uname + n + '@workers.hopfarm';
    }
    if (!EMAIL_RE.test(email)) throw new Error('Enter a valid email address, or leave it blank.');
    const same = r => String(r.UserEmail || '').trim().toLowerCase() === email;
    const existing = table.rows.filter(same)[0];
    if (isNew && existing) throw new Error('A user with this email already exists.');
    if (!isNew && !existing) throw new Error('User not found.');
    const isSelf = email === String(admin.UserEmail).trim().toLowerCase();
    if (existing && normalizeRole_(existing.Role) === 'Owner' && !isSelf) {
      throw new Error('Other owners can be viewed but not changed. Change them in the Users tab of the Users & Setup sheet.');
    }

    const username = String(input.Username || '').trim().toLowerCase();
    if (!USERNAME_RE.test(username)) throw new Error('Username: 2–40 characters, letters, numbers, dots, dashes or underscores only, no spaces.');
    const clash = table.rows.filter(r => !same(r) && String(r.UserEmail || '').trim() !== '' &&
      (String(r.Username || '').trim().toLowerCase() === username || String(r.UserEmail).trim().toLowerCase() === username))[0];
    if (clash) throw new Error('The username "' + username + '" is already taken.');

    const fullName = String(input.FullName || '').trim();
    if (!fullName) throw new Error('Enter the person\'s full name.');
    const role = normalizeRole_(input.Role);
    if (ROLES.indexOf(role) === -1) throw new Error('Choose a level: Trainee, User, Admin or Owner.');
    const active = input.Active === undefined ? true : toBool_(input.Active);
    const sectionsIn = Array.isArray(input.Sections) ? input.Sections
      : String(input.Sections || '').split(',').map(x => x.trim()).filter(Boolean);
    const sections = SECTIONS.filter(x => sectionsIn.indexOf(x) !== -1);
    if (input.Sections !== undefined && !sections.length && role !== 'Trainee') throw new Error('Choose at least one section (Mite Monitoring or Plant Health).');

    // Trainees and Users pick their name on a set-up tablet, so a code is optional for them.
    // Admins and owners always need one.
    let code = String(input.AccessCode || '').trim();
    const hadCode = existing && String(existing.AccessCode || '').trim();
    if (!code && !hadCode && !isWorkerRole_(role)) code = newAccessCode_();
    if (code && !ACCESS_CODE_RE.test(code)) throw new Error('Access code: 4–12 digits, not starting with 0.');

    if (isSelf && (!active || role !== 'Owner')) {
      throw new Error('You cannot remove your own owner access. Ask another owner.');
    }

    const now = new Date();
    const rec = existing || { UserEmail: email, CreatedAt: now };
    const before = existing ? Object.assign({}, existing) : null;
    rec.Username = username;
    rec.FullName = fullName;
    rec.Role = role;
    rec.Active = active;
    if (role === 'Trainee') rec.Sections = ''; // Trainees: Health & Safety only (set by level, not stored)
    else if (input.Sections !== undefined || !existing) rec.Sections = (sections.length ? sections : SECTIONS).join(', ');
    if (code) rec.AccessCode = code;
    rec.UpdatedAt = now;
    if (existing) table.touch(rec); else table.insert(rec);
    table.flush();

    const changes = before
      ? ['Username', 'FullName', 'Role', 'Sections', 'Active']
          .filter(f => String(before[f]) !== String(rec[f]))
          .map(f => f + ': ' + before[f] + ' → ' + rec[f])
          .concat(String(before.AccessCode) !== String(rec.AccessCode) ? ['AccessCode changed'] : [])
      : ['Added as ' + rec.Role];
    // User changes are logged alongside the users (in the Users & Setup sheet when connected).
    appendRows_('AuditLog', [{
      AuditID: Utilities.getUuid(), TableName: 'Users', RowID: email, ChangedBy: admin.UserEmail,
      ChangedAt: now, Summary: changes.join('; ') || '(no change)'
    }], ssFor_('Users'));
    return { user: adminUser_(rec) };
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Plant Health checks: one record per bay (7 plants) per visit
// ---------------------------------------------------------------------------
const PLANT_EDIT_DAYS = 31;

/** People record checks under their own name and can correct their own for 31 days; admins any time. */
function authorizePlant_(user, before, patch) {
  if (isAdmin_(user)) return;
  const self = user.UserEmail.toLowerCase();
  if (!before) {
    if (patch.InspectorEmail && String(patch.InspectorEmail).toLowerCase() !== self) {
      throw new Error('You can only record plant checks under your own name.');
    }
    return;
  }
  if (String(before.InspectorEmail).toLowerCase() !== self) {
    throw new Error('You can only change your own plant checks. Ask an administrator.');
  }
  const t = before.CreatedAt instanceof Date ? before.CreatedAt.getTime() : NaN;
  if (!(Date.now() - t <= PLANT_EDIT_DAYS * 86400000)) {
    throw new Error('This plant check is more than ' + PLANT_EDIT_DAYS + ' days old. Only an administrator can change it now.');
  }
}

function plantNumber_(rec, field, label, min, max, whole) {
  const v = rec[field];
  if (v === '' || v === null || v === undefined) { rec[field] = ''; return; }
  const n = Number(v);
  if (!isFinite(n) || n < min || n > max || (whole && n !== Math.floor(n))) {
    throw new Error(label + ' must be ' + (whole ? 'a whole number ' : 'a number ') + 'from ' + min + ' to ' + max + '.');
  }
  rec[field] = whole ? n : Math.round(n * 10) / 10;
}

function finalisePlant_(rec, before, patch, blocks, user, table) {
  if (!rec.InspectorEmail) rec.InspectorEmail = user.UserEmail;
  if (!(rec.InspectionDate instanceof Date)) throw new Error('Inspection date is required.');
  rec.Season = seasonOf(isoDate_(rec.InspectionDate));
  if (!before || ('BlockVarietyID' in patch && patch.BlockVarietyID !== before.BlockVarietyID)) {
    const b = blocks[rec.BlockVarietyID];
    if (!b) throw new Error('Choose the block and variety.');
    if (!before && !toBool_(b.Active)) throw new Error('That block and variety is no longer active.');
    rec.Block = b.Block;
    rec.Variety = b.Variety;
  }
  rec.Deleted = toBool_(rec.Deleted);
  if (!rec.Deleted) {
    ['Row', 'Bay'].forEach(f => {
      const n = Number(rec[f]);
      if (rec[f] === '' || !(n >= 1) || n !== Math.floor(n)) throw new Error(f + ' # must be a whole number from 1.');
      rec[f] = n;
    });
    if (rec.InspectionTime !== '' && rec.InspectionTime !== undefined && !/^\d{1,2}:\d{2}$/.test(String(rec.InspectionTime))) {
      throw new Error('Inspection time must look like 14:30.');
    }
    Object.keys(PLANT_OPTIONS).forEach(f => {
      if (f === 'LeafDamage') return;
      const v = rec[f] === undefined ? '' : String(rec[f]);
      if (f === 'GrowthStage' && !v) throw new Error('Choose the current growth stage.');
      if (v && PLANT_OPTIONS[f].indexOf(v) === -1) throw new Error('"' + v + '" is not a choice for ' + f + '.');
    });
    const damage = String(rec.LeafDamage || '').split(',').map(x => x.trim()).filter(Boolean);
    damage.forEach(d => { if (PLANT_OPTIONS.LeafDamage.indexOf(d) === -1) throw new Error('"' + d + '" is not a leaf damage choice.'); });
    rec.LeafDamage = PLANT_OPTIONS.LeafDamage.filter(d => damage.indexOf(d) !== -1).join(', ');
    plantNumber_(rec, 'BinesTrained', 'Number of bines on string', 0, MAX_BINES_PER_BAY, true);
    plantNumber_(rec, 'AvgBineHeightCm', 'Average bine height', 0, 1000, false);
    plantNumber_(rec, 'MaxBineHeightCm', 'Maximum bine height', 0, 1000, false);
    plantNumber_(rec, 'InternodeUnder1mCm', 'Internode spacing <1 m', 0, 100, false);
    plantNumber_(rec, 'Internode1to2mCm', 'Internode spacing 1–2 m', 0, 100, false);
    plantNumber_(rec, 'Internode2to3mCm', 'Internode spacing 2–3 m', 0, 100, false);
    plantNumber_(rec, 'AvgLateralLengthCm', 'Average lateral length', 0, 500, false);
    plantNumber_(rec, 'SnappedTipsBine', 'Snapped bine tips', 0, 1000, true);
    plantNumber_(rec, 'SnappedTipsLateral', 'Snapped lateral tips', 0, 1000, true);
    plantNumber_(rec, 'LeafColour', 'Leaf colour', 1, LEAF_COLOUR_STEPS, true);
    if (rec.MaxBineHeightCm !== '' && rec.AvgBineHeightCm !== '' && rec.MaxBineHeightCm < rec.AvgBineHeightCm) {
      throw new Error('Maximum bine height cannot be less than the average.');
    }
  }
  // Record number: next in the season, assigned by the server so devices never clash.
  if (!before) {
    const nums = table.rows.filter(r => r !== rec && r.Season === rec.Season).map(r => Number(r.RecordNumber) || 0);
    rec.RecordNumber = (nums.length ? Math.max.apply(null, nums) : 0) + 1;
  }
}


// ---------------------------------------------------------------------------
// Time Sheets
// One row per person per day (Timesheets), one per shift (TimesheetShifts) and one per task line
// (TimesheetTasks). A shift belongs to the day it starts: a finish earlier than the start means
// the next morning (7pm to 4am = 9 hours). Warnings never stop a day being saved.
// ---------------------------------------------------------------------------
const TS_DEFAULT_FORTNIGHT_START = '2026-01-05'; // a Monday; used until FortnightStartDate is set in Settings

function tsLines_(key) { return String(setting_(key) || '').split('|').map(x => x.trim()).filter(Boolean); }

function tsConfig_(user) {
  const blocks = [];
  readTable_('BlockVarieties').filter(b => toBool_(b.Active) && String(b.Block || '').trim()).forEach(b => {
    const n = String(b.Block).trim();
    if (blocks.indexOf(n) === -1) blocks.push(n);
  });
  return { tasks: tsLines_('TimesheetTasks'), places: blocks.concat(tsLines_('TimesheetPlaces')), leaveTypes: tsLines_('TimesheetLeaveTypes'), holidays: leaveHolidays_(),
    fortnightStart: tsFortnightStart_(), cutoff: tsCutoff_() };
}

function tsFortnightStart_() {
  const v = setting_('FortnightStartDate');
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : TS_DEFAULT_FORTNIGHT_START;
}
function tsCutoff_() {
  const m = /(\d{1,2}):(\d{2})/.exec(setting_('TimesheetEditCutoff') || '');
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '08:00';
}
function tsDayNumber_(iso) { return Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000); }
function tsAddDays_(iso, n) { return new Date((tsDayNumber_(iso) + n) * 86400000).toISOString().slice(0, 10); }
/** The 14-day pay period (Monday to Sunday twice) holding a date. */
function tsFortnight_(iso) {
  const start = tsFortnightStart_();
  const n = Math.floor((tsDayNumber_(iso) - tsDayNumber_(start)) / 14);
  const first = tsAddDays_(start, n * 14);
  return { start: first, end: tsAddDays_(first, 13), deadline: tsAddDays_(first, 14) + ' ' + tsCutoff_() };
}
function tsNowLocal_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm'); }

function tsMinutes_(t, what) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim());
  if (!m || +m[1] > 23 || +m[2] > 59) throw new Error(what + ' is not a valid time.');
  return +m[1] * 60 + +m[2];
}
function tsHhmm_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'HH:mm');
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v || ''));
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '';
}
function tsRound2_(n) { return Math.round(n * 100) / 100; }
function tsShiftHours_(start, finish, breakMin) {
  let mins = tsMinutes_(finish, 'Finish time') - tsMinutes_(start, 'Start time');
  if (mins <= 0) mins += 1440;
  return tsRound2_(Math.max(0, mins - breakMin) / 60);
}
function tsQuarter_(h) { return (Math.round(h * 4) / 4).toFixed(2).replace(/\.?0+$/, ''); }

/** Cleans a day sent by the app and works out hours and warnings. Throws a plain message for bad input. */
function tsCheckDay_(raw, leaveTypes) {
  const date = String(raw.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date + 'T00:00:00Z').getTime())) throw new Error('Choose a valid date.');
  const leaveType = String(raw.leaveType || '').trim();
  if (leaveType && leaveTypes.indexOf(leaveType) === -1) throw new Error('Choose a leave type from the list.');
  let leaveDays = leaveType ? Number(raw.leaveDays || 1) : 0;
  if (leaveType && [0.5, 1].indexOf(leaveDays) === -1) throw new Error('Leave is a half day or a whole day.');
  const shifts = (Array.isArray(raw.shifts) ? raw.shifts : []).slice(0, 6).map((s, i) => {
    const breakMin = Math.round(Number(s.breakMinutes || 0));
    if (!(breakMin >= 0 && breakMin <= 600)) throw new Error('Shift ' + (i + 1) + ': the break is not valid.');
    return { start: tsHhmm_(s.start), finish: tsHhmm_(s.finish), breakMinutes: breakMin };
  }).filter(s => s.start || s.finish);
  shifts.forEach((s, i) => {
    if (!s.start || !s.finish) throw new Error('Shift ' + (i + 1) + ': enter both a start and a finish time.');
    s.hours = tsShiftHours_(s.start, s.finish, s.breakMinutes);
  });
  const tasks = (Array.isArray(raw.tasks) ? raw.tasks : []).slice(0, 30).map((t, i) => {
    const hours = tsRound2_(Number(t.hours || 0));
    if (!(hours >= 0 && hours <= 24)) throw new Error('Task ' + (i + 1) + ': the time is not valid.');
    return { task: String(t.task || '').trim().slice(0, 100), block: String(t.block || '').trim().slice(0, 100), hours: hours };
  }).filter(t => t.task || t.block || t.hours);
  tasks.forEach((t, i) => { if (!t.task) throw new Error('Task ' + (i + 1) + ': choose the task.'); });
  if (!shifts.length && !leaveType && !tasks.length) throw new Error('Enter times, a leave type, or both.');
  const worked = tsRound2_(shifts.reduce((a, s) => a + s.hours, 0));
  const allocated = tsRound2_(tasks.reduce((a, t) => a + t.hours, 0));
  const warnings = [];
  shifts.forEach((s, i) => {
    const gross = s.hours + s.breakMinutes / 60;
    if (gross > 6 && !s.breakMinutes) warnings.push('Break time?' + (shifts.length > 1 ? ' (shift ' + (i + 1) + ')' : ''));
  });
  if (worked > 0) {
    if (allocated < worked - 0.001) warnings.push('Allocation short ' + tsQuarter_(worked - allocated) + ' hrs');
    else if (allocated > worked + 0.001) warnings.push('Over allocated ' + tsQuarter_(allocated - worked) + ' hrs');
  }
  return { date: date, leaveType: leaveType, leaveDays: leaveDays, shifts: shifts, tasks: tasks, comment: String(raw.comment || '').trim().slice(0, 500),
    worked: worked, allocated: allocated, warnings: warnings };
}

function tsSignature_(d) {
  return JSON.stringify([d.leaveType, d.leaveDays, d.comment, d.shifts.map(s => [s.start, s.finish, s.breakMinutes]), d.tasks.map(t => [t.task, t.block, t.hours])]);
}

/** Rewrites a tab keeping the rows that fail `drop`, then adds `add` (used to replace a day's shift and task rows). */
function tsReplaceRows_(name, drop, add) {
  const book = ssFor_(name);
  const sh = book.getSheetByName(name);
  const headers = headersOf_(sh);
  const last = sh.getLastRow();
  const keep = [];
  if (last > 1) {
    sh.getRange(2, 1, last - 1, headers.length).getValues().forEach(r => {
      if (!r.some(v => v !== '' && v !== null)) return;
      const o = headers.reduce((a, h, i) => { a[h] = r[i]; return a; }, {});
      if (!drop(o)) keep.push(r);
    });
    sh.getRange(2, 1, last - 1, headers.length).clearContent();
  }
  const rows = keep.concat(add.map(o => headers.map(h => (h in o ? o[h] : ''))));
  if (rows.length) sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function tsSave_(user, raw) {
  const cfg = tsConfig_(user);
  const day = tsCheckDay_(raw, cfg.leaveTypes);
  const fn = tsFortnight_(day.date);
  const late = tsNowLocal_() > fn.deadline;
  const lateReason = String(raw.lateReason || '').trim().slice(0, 500);
  if (late && !lateReason) { const e = new Error('This pay period is closed. Say why it is being added or changed, then save again.'); throw e; }
  ['Timesheets', 'TimesheetShifts', 'TimesheetTasks'].forEach(t => ensureSheet_(ssFor_(t), t, SCHEMA[t]));
  const email = String(user.UserEmail).toLowerCase();
  const id = email + '|' + day.date;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const now = new Date();
    const today = Utilities.formatDate(now, tz_(), 'yyyy-MM-dd');
    const book = ssFor_('Timesheets');
    const before = readTable_('Timesheets').filter(r => String(r.TimesheetID) === id)[0];
    let oldSig = '';
    if (before) {
      const oldShifts = readTable_('TimesheetShifts').filter(r => String(r.TimesheetID) === id).sort((a, b) => a.ShiftNumber - b.ShiftNumber)
        .map(r => ({ start: tsHhmm_(r.StartTime), finish: tsHhmm_(r.FinishTime), breakMinutes: Number(r.BreakMinutes || 0) }));
      const oldTasks = readTable_('TimesheetTasks').filter(r => String(r.TimesheetID) === id).sort((a, b) => a.LineNumber - b.LineNumber)
        .map(r => ({ task: r.Task, block: r.Block, hours: Number(r.Hours || 0) }));
      oldSig = tsSignature_({ leaveType: String(before.LeaveType || ''), leaveDays: Number(before.LeaveDays || 0), comment: String(before.Comment || ''), shifts: oldShifts, tasks: oldTasks });
    }
    const changed = !before || oldSig !== tsSignature_(day);
    const createdDay = before ? Utilities.formatDate(new Date(before.CreatedAt), tz_(), 'yyyy-MM-dd') : today;
    const flagged = !!before && changed && (createdDay !== today || late);
    const row = {
      TimesheetID: id, UserEmail: user.UserEmail, UserName: displayName_(user), WorkDate: day.date, LeaveType: day.leaveType, LeaveDays: day.leaveDays || '',
      WorkedHours: day.worked, AllocatedHours: day.allocated, Warnings: day.warnings.join('; '), Comment: day.comment,
      Edited: before ? (toBool_(before.Edited) || flagged) : false,
      EditCount: before ? Number(before.EditCount || 0) + (flagged ? 1 : 0) : 0,
      LastEditedAt: flagged ? now : (before ? before.LastEditedAt : ''),
      EntryStatus: late ? (before ? 'Change requested' : 'Late entry') : (before ? before.EntryStatus : ''),
      LateReason: late ? lateReason : (before ? before.LateReason : ''),
      CreatedAt: before ? before.CreatedAt : now, UpdatedAt: now
    };
    if (before && !changed && !late) return tsDayOut_(row, day);
    tsReplaceRows_('Timesheets', r => String(r.TimesheetID) === id, [row]);
    tsReplaceRows_('TimesheetShifts', r => String(r.TimesheetID) === id, day.shifts.map((s, i) => ({
      ShiftID: id + '|' + (i + 1), TimesheetID: id, UserEmail: user.UserEmail, WorkDate: day.date, ShiftNumber: i + 1,
      StartTime: s.start, FinishTime: s.finish, BreakMinutes: s.breakMinutes, Hours: s.hours })));
    tsReplaceRows_('TimesheetTasks', r => String(r.TimesheetID) === id, day.tasks.map((t, i) => ({
      TaskLineID: id + '|' + (i + 1), TimesheetID: id, UserEmail: user.UserEmail, WorkDate: day.date, LineNumber: i + 1,
      Task: t.task, Block: t.block, Hours: t.hours })));
    if (before && changed) {
      appendRows_('AuditLog', [{ AuditID: Utilities.getUuid(), TableName: 'Timesheets', RowID: id, ChangedBy: user.UserEmail, ChangedAt: now,
        Summary: 'Before: ' + oldSig + ' | After: ' + tsSignature_(day) + (late ? ' | Late: ' + lateReason : '') }], ssFor_('Timesheets'));
    }
    return tsDayOut_(row, day);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Clears a day. In an open pay period the day's rows are removed (logged in the AuditLog). After the period has closed
 * the day is kept as an empty "Change requested" row with the reason, so whoever does the timecards can see it.
 */
function tsClear_(user, body) {
  const date = String(body.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Choose a valid date.');
  const fn = tsFortnight_(date);
  const late = tsNowLocal_() > fn.deadline;
  const reason = String(body.lateReason || '').trim().slice(0, 500);
  if (late && !reason) throw new Error('This pay period is closed. Say why this day is being cleared, then try again.');
  ['Timesheets', 'TimesheetShifts', 'TimesheetTasks'].forEach(t => ensureSheet_(ssFor_(t), t, SCHEMA[t]));
  const id = String(user.UserEmail).toLowerCase() + '|' + date;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const before = readTable_('Timesheets').filter(r => String(r.TimesheetID) === id)[0];
    if (!before) return { cleared: true, nothing: true };
    const now = new Date();
    tsReplaceRows_('TimesheetShifts', r => String(r.TimesheetID) === id, []);
    tsReplaceRows_('TimesheetTasks', r => String(r.TimesheetID) === id, []);
    if (late) {
      tsReplaceRows_('Timesheets', r => String(r.TimesheetID) === id, [{
        TimesheetID: id, UserEmail: user.UserEmail, UserName: displayName_(user), WorkDate: date, LeaveType: '', LeaveDays: '', WorkedHours: 0, AllocatedHours: 0,
        Warnings: '', Comment: '', Edited: true, EditCount: Number(before.EditCount || 0) + 1, LastEditedAt: now, EntryStatus: 'Change requested',
        LateReason: 'Day cleared: ' + reason, CreatedAt: before.CreatedAt, UpdatedAt: now }]);
    } else {
      tsReplaceRows_('Timesheets', r => String(r.TimesheetID) === id, []);
    }
    appendRows_('AuditLog', [{ AuditID: Utilities.getUuid(), TableName: 'Timesheets', RowID: id, ChangedBy: user.UserEmail, ChangedAt: now,
      Summary: 'Day cleared (was ' + before.WorkedHours + ' hours)' + (late ? ' | Late: ' + reason : '') }], ssFor_('Timesheets'));
    return { cleared: true, kept: late };
  } finally {
    lock.releaseLock();
  }
}

function tsDayOut_(row, day) {
  return { day: { date: day.date, leaveType: day.leaveType, leaveDays: day.leaveDays, comment: day.comment, shifts: day.shifts, tasks: day.tasks,
    worked: day.worked, allocated: day.allocated, warnings: day.warnings, edited: toBool_(row.Edited), editCount: Number(row.EditCount || 0),
    entryStatus: String(row.EntryStatus || ''), lateReason: String(row.LateReason || '') } };
}

/** Days for a range of dates. People see only their own; admins can ask for anyone (or everyone with person = "*"). */
function tsList_(user, body) {
  const from = String(body.from || ''), to = String(body.to || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new Error('Choose a date range.');
  let who = String(user.UserEmail).toLowerCase();
  const asked = String(body.person || '').toLowerCase();
  if (asked && asked !== who) { requireAdmin_(user); who = asked; }
  const all = who === '*';
  const dateOf = v => (v instanceof Date ? Utilities.formatDate(v, tz_(), 'yyyy-MM-dd') : String(v || '').slice(0, 10));
  const mine = r => (all || String(r.UserEmail).toLowerCase() === who) && dateOf(r.WorkDate) >= from && dateOf(r.WorkDate) <= to;
  const shifts = readTable_('TimesheetShifts').filter(mine), tasks = readTable_('TimesheetTasks').filter(mine);
  const days = readTable_('Timesheets').filter(mine).map(r => {
    const id = String(r.TimesheetID);
    return { date: dateOf(r.WorkDate), person: r.UserEmail, name: r.UserName, leaveType: String(r.LeaveType || ''), leaveDays: Number(r.LeaveDays || 0),
      comment: String(r.Comment || ''), worked: Number(r.WorkedHours || 0), allocated: Number(r.AllocatedHours || 0),
      warnings: String(r.Warnings || '').split('; ').filter(Boolean), edited: toBool_(r.Edited), editCount: Number(r.EditCount || 0),
      entryStatus: String(r.EntryStatus || ''), lateReason: String(r.LateReason || ''),
      shifts: shifts.filter(s => String(s.TimesheetID) === id).sort((a, b) => a.ShiftNumber - b.ShiftNumber)
        .map(s => ({ start: tsHhmm_(s.StartTime), finish: tsHhmm_(s.FinishTime), breakMinutes: Number(s.BreakMinutes || 0), hours: Number(s.Hours || 0) })),
      tasks: tasks.filter(t => String(t.TimesheetID) === id).sort((a, b) => a.LineNumber - b.LineNumber)
        .map(t => ({ task: t.Task, block: t.Block, hours: Number(t.Hours || 0) })) };
  });
  const people = requireAdminQuiet_(user) ? readTable_('Users').filter(u => String(u.UserEmail || '').trim() && toBool_(u.Active))
    .map(u => ({ email: String(u.UserEmail).toLowerCase(), name: displayName_(u) })) : [];
  return { days: days, people: people };
}
function requireAdminQuiet_(user) { try { requireAdmin_(user); return true; } catch (e) { return false; } }

// ---------------------------------------------------------------------------
// Excel feed (Power Query reads this). One CSV per Time Sheets tab, at
//   <web app address>?excel=Timesheets&key=<secret>   (also TimesheetShifts, TimesheetTasks)
// The secret is made from the Hop Farm menu (Create Excel link) and kept in Script Properties.
// Optional: &from=YYYY-MM-DD&to=YYYY-MM-DD limits the days. Read only; nothing here can change data.
// ---------------------------------------------------------------------------
const EXCEL_KEY_PROP = 'EXCEL_KEY';
const EXCEL_TABLES = ['Payroll', 'Timesheets', 'TimesheetShifts', 'TimesheetTasks', 'Leave'];
const PAYROLL_SHIFT_COLUMNS = 3; // shifts 1 to 3 get their own columns; any more go in ExtraShifts
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function excelKey_() { return PropertiesService.getScriptProperties().getProperty(EXCEL_KEY_PROP) || ''; }

function sameText_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Excel shows people by name, never by email. Current names come from Users; the name saved with the day is the fallback. */
function excelNames_() {
  const names = {};
  readTable_('Users').forEach(u => { if (String(u.UserEmail || '').trim()) names[String(u.UserEmail).toLowerCase()] = displayName_(u); });
  return names;
}

function excelCell_(col, v) {
  if (v instanceof Date) return col === 'WorkDate' ? Utilities.formatDate(v, tz_(), 'yyyy-MM-dd')
    : (col === 'StartTime' || col === 'FinishTime') ? Utilities.formatDate(v, tz_(), 'HH:mm') : v.toISOString();
  if (col === 'Edited') return toBool_(v) ? 'TRUE' : 'FALSE';
  return v === null || v === undefined ? '' : v;
}

/** The rows of a Time Sheets tab as plain objects (dates and times as text), people by name. */
function excelRows_(table, from, to, names) {
  const sh = ssFor_(table).getSheetByName(table);
  return (sh ? readSheetObjects_(sh) : []).map(r => {
    const o = {};
    SCHEMA[table].forEach(h => { o[h] = excelCell_(h, r[h]); });
    const email = String(o.UserEmail || '').toLowerCase();
    o.Name = names[email] || o.UserName || email.split('@')[0];
    o.TimesheetID = o.Name + ' ' + o.WorkDate;
    if (o.ShiftID !== undefined) o.ShiftID = o.TimesheetID + ' shift ' + o.ShiftNumber;
    if (o.TaskLineID !== undefined) o.TaskLineID = o.TimesheetID + ' task ' + o.LineNumber;
    return o;
  }).filter(o => (!from || o.WorkDate >= from) && (!to || o.WorkDate <= to));
}

function excelCsv_(table, from, to) {
  if (EXCEL_TABLES.indexOf(table) === -1) throw new Error('Unknown table.');
  const names = excelNames_();
  if (table === 'Payroll') return payrollCsv_(from, to, names);
  if (table === 'Leave') return leaveCsv_(from, to, names);
  const headers = SCHEMA[table].filter(h => h !== 'UserName').map(h => (h === 'UserEmail' ? 'Name' : h));
  return toCsv_(headers, excelRows_(table, from, to, names).map(o => headers.map(h => o[h])));
}

/** Every leave request (any status) that touches the date range, people by name, ready for payroll. */
function leaveCsv_(from, to, names) {
  const headers = ['Name', 'LeaveType', 'Status', 'FirstDay', 'LastDay', 'FirstDayHalf', 'LastDayHalf', 'WorkingDays', 'ReturnDate', 'PastDated',
    'AppliedAt', 'DecidedBy', 'DecidedAt', 'ApproverNote', 'Note'];
  const iso = v => (v instanceof Date ? v.toISOString() : v === null || v === undefined ? '' : v);
  const rows = readTable_('LeaveRequests').filter(r => {
    const a = leaveDateText_(r.FirstDay), b = leaveDateText_(r.LastDay);
    return (!from || b >= from) && (!to || a <= to);
  }).map(r => {
    const email = String(r.UserEmail || '').toLowerCase();
    const o = { Name: names[email] || r.UserName || email.split('@')[0], LeaveType: r.LeaveType, Status: r.Status,
      FirstDay: leaveDateText_(r.FirstDay), LastDay: leaveDateText_(r.LastDay), FirstDayHalf: toBool_(r.FirstDayHalf) ? 'TRUE' : 'FALSE',
      LastDayHalf: toBool_(r.LastDayHalf) ? 'TRUE' : 'FALSE', WorkingDays: r.WorkingDays, ReturnDate: leaveDateText_(r.ReturnDate),
      PastDated: toBool_(r.PastDated) ? 'TRUE' : 'FALSE', AppliedAt: iso(r.AppliedAt), DecidedBy: r.DecidedBy, DecidedAt: iso(r.DecidedAt),
      ApproverNote: r.ApproverNote, Note: r.Note };
    return headers.map(h => iso(o[h]));
  }).sort((a, b) => String(a[3]).localeCompare(String(b[3])) || String(a[0]).localeCompare(String(b[0])));
  return toCsv_(headers, rows);
}

/** One row per person per day with the shifts and tasks alongside, ready for timecards. */
function payrollCsv_(from, to, names) {
  const days = excelRows_('Timesheets', from, to, names);
  const shifts = excelRows_('TimesheetShifts', from, to, names);
  const tasks = excelRows_('TimesheetTasks', from, to, names);
  const headers = ['Name', 'WorkDate', 'Weekday', 'LeaveType', 'LeaveDays'];
  for (let i = 1; i <= PAYROLL_SHIFT_COLUMNS; i++) headers.push('Shift' + i + 'Start', 'Shift' + i + 'Finish', 'Shift' + i + 'BreakMin');
  headers.push('ExtraShifts', 'TotalBreakMin', 'WorkedHours', 'AllocatedHours', 'Tasks', 'Comment', 'Warnings', 'Edited', 'EditCount', 'LastEditedAt', 'EntryStatus', 'LateReason');
  days.sort((a, b) => String(a.Name).localeCompare(String(b.Name)) || String(a.WorkDate).localeCompare(String(b.WorkDate)));
  const rows = days.map(d => {
    const mine = shifts.filter(s => s.TimesheetID === d.TimesheetID).sort((a, b) => a.ShiftNumber - b.ShiftNumber);
    const out = [d.Name, d.WorkDate, WEEKDAYS[new Date(d.WorkDate + 'T00:00:00Z').getUTCDay()], d.LeaveType, d.LeaveDays];
    for (let i = 0; i < PAYROLL_SHIFT_COLUMNS; i++) {
      const s = mine[i];
      out.push(s ? s.StartTime : '', s ? s.FinishTime : '', s ? s.BreakMinutes : '');
    }
    out.push(mine.slice(PAYROLL_SHIFT_COLUMNS).map(s => s.StartTime + '-' + s.FinishTime + ' (break ' + s.BreakMinutes + ' min)').join('; '));
    out.push(mine.reduce((a, s) => a + Number(s.BreakMinutes || 0), 0), d.WorkedHours, d.AllocatedHours);
    out.push(tasks.filter(t => t.TimesheetID === d.TimesheetID).sort((a, b) => a.LineNumber - b.LineNumber)
      .map(t => t.Task + (t.Block ? ' (' + t.Block + ')' : '') + ' ' + t.Hours + 'h').join('; '));
    out.push(d.Comment, d.Warnings, d.Edited, d.EditCount, d.LastEditedAt, d.EntryStatus, d.LateReason);
    return out;
  });
  return toCsv_(headers, rows);
}

function excelFeed_(p) {
  const key = excelKey_();
  if (!key || !sameText_(p.key || '', key) || EXCEL_TABLES.indexOf(String(p.excel)) === -1) {
    return ContentService.createTextOutput('Not found.').setMimeType(ContentService.MimeType.TEXT);
  }
  const ok = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
  return ContentService.createTextOutput(excelCsv_(String(p.excel), ok(p.from), ok(p.to))).setMimeType(ContentService.MimeType.CSV);
}


// ---------------------------------------------------------------------------
// Leave requests
// A request is Pending until the Owner approves or declines it. The first and last day can each be a
// half day (never a day in the middle). Working days skip weekends and public holidays.
// ---------------------------------------------------------------------------
const LEAVE_STATUSES = ['Pending', 'Approved', 'Declined', 'Cancelled'];

function leaveHolidays_() {
  return String(setting_('PublicHolidays') || '').split('|').map(x => x.trim()).filter(Boolean).map(x => {
    const m = /^(\d{4}-\d{2}-\d{2})\s*(.*)$/.exec(x);
    return m ? { date: m[1], name: m[2] } : null;
  }).filter(Boolean);
}
function leaveIsWorkingDay_(iso, holidays) {
  const dow = new Date(iso + 'T00:00:00Z').getUTCDay();
  return dow !== 0 && dow !== 6 && !holidays.some(h => h.date === iso);
}
/** Working days from first to last (weekends and holidays skipped); a half day at the start or end counts 0.5. */
function leaveWorkingDays_(first, last, firstHalf, lastHalf, holidays) {
  let n = 0;
  for (let d = first; d <= last; d = tsAddDays_(d, 1)) {
    if (!leaveIsWorkingDay_(d, holidays)) continue;
    n += 1;
    if (d === first && firstHalf) n -= 0.5;
    else if (d === last && lastHalf) n -= 0.5;
  }
  return n;
}
function leaveReturnDate_(last, holidays) {
  let d = tsAddDays_(last, 1);
  while (!leaveIsWorkingDay_(d, holidays)) d = tsAddDays_(d, 1);
  return d;
}
function leaveDateText_(v) { return v instanceof Date ? Utilities.formatDate(v, tz_(), 'yyyy-MM-dd') : String(v || '').slice(0, 10); }

function leaveOut_(r) {
  return { id: r.LeaveID, person: r.UserEmail, name: r.UserName, type: r.LeaveType, first: leaveDateText_(r.FirstDay), last: leaveDateText_(r.LastDay),
    firstHalf: toBool_(r.FirstDayHalf), lastHalf: toBool_(r.LastDayHalf), days: Number(r.WorkingDays || 0), returnDate: leaveDateText_(r.ReturnDate),
    note: String(r.Note || ''), pastDated: toBool_(r.PastDated), status: String(r.Status || ''), decidedBy: String(r.DecidedBy || ''),
    decidedAt: r.DecidedAt ? new Date(r.DecidedAt).toISOString() : '', approverNote: String(r.ApproverNote || ''),
    appliedAt: r.AppliedAt ? new Date(r.AppliedAt).toISOString() : '' };
}

function leaveEmail_(subject, rows, lines) {
  try {
    const to = parseEmailList_(setting_('LeaveEmails')).filter(x => EXPORT_EMAIL_RE.test(x));
    if (!to.length) return false;
    const headers = SCHEMA.LeaveRequests;
    MailApp.sendEmail({ to: to.join(','), subject: (environment_() === 'TEST' ? '[TEST] ' : '') + subject, body: lines.join('\n'),
      attachments: [Utilities.newBlob(toCsv_(headers, rows.map(r => headers.map(h => (r[h] instanceof Date ? r[h].toISOString() : r[h])))), 'text/csv', 'leave_request.csv')],
      name: 'Nelson Lakes Hops app' });
    return true;
  } catch (e) {
    return false;
  }
}

function leaveRequest_(user, r) {
  const id = String(r.requestId || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) throw new Error('Invalid request id');
  const types = tsLines_('TimesheetLeaveTypes');
  const type = String(r.type || '').trim();
  if (types.indexOf(type) === -1) throw new Error('Choose a leave type from the list.');
  const first = String(r.first || ''), last = String(r.last || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first) || !/^\d{4}-\d{2}-\d{2}$/.test(last)) throw new Error('Choose the first and last day.');
  if (last < first) throw new Error('The last day cannot be before the first day.');
  if (tsDayNumber_(last) - tsDayNumber_(first) > 366) throw new Error('A leave request can cover up to a year.');
  const holidays = leaveHolidays_();
  const firstHalf = r.firstHalf === true, lastHalf = r.lastHalf === true && last !== first;
  if (first === last && firstHalf && r.lastHalf === true) { /* one day: a single half day */ }
  let days = leaveWorkingDays_(first, last, firstHalf, lastHalf, holidays);
  if (r.days !== undefined && r.days !== null && r.days !== '' && Number(r.days) !== days) {
    const d = Number(r.days);
    const span = tsDayNumber_(last) - tsDayNumber_(first) + 1;
    if (!(d >= 0.5 && d <= span && d * 2 === Math.floor(d * 2))) throw new Error('Working days must be in half days, and fit between the first and last day.');
    days = d;
  }
  if (days <= 0) throw new Error('No working days in that period. Choose different days.');
  const note = String(r.note || '').trim().slice(0, 500);
  const today = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd');
  ensureSheet_(ssFor_('LeaveRequests'), 'LeaveRequests', SCHEMA.LeaveRequests);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const mineNow = String(user.UserEmail).toLowerCase();
    const dup = readTable_('LeaveRequests').filter(x => String(x.LeaveID) === id
      || (String(x.UserEmail).toLowerCase() === mineNow && x.LeaveType === type && leaveDateText_(x.FirstDay) === first && leaveDateText_(x.LastDay) === last
        && (x.Status === 'Pending' || x.Status === 'Approved') && toBool_(x.FirstDayHalf) === firstHalf && toBool_(x.LastDayHalf) === lastHalf))[0];
    if (dup) return { request: leaveOut_(dup), duplicate: true };
    const now = new Date();
    const rec = { LeaveID: id, UserEmail: user.UserEmail, UserName: displayName_(user), AppliedAt: now, LeaveType: type, FirstDay: first, LastDay: last,
      FirstDayHalf: firstHalf, LastDayHalf: lastHalf, WorkingDays: days, ReturnDate: leaveReturnDate_(last, holidays), Note: note,
      PastDated: first < today, Status: 'Pending', DecidedBy: '', DecidedAt: '', ApproverNote: '', UpdatedAt: now };
    appendRows_('LeaveRequests', [rec], ssFor_('LeaveRequests'));
    leaveEmail_('Leave request from ' + rec.UserName, [rec], ['Leave request from ' + rec.UserName, '', 'Type: ' + type,
      'From: ' + first + (firstHalf ? ' (half day)' : ''), 'To: ' + last + (lastHalf ? ' (half day)' : ''), 'Working days: ' + days,
      'Return to work: ' + rec.ReturnDate, rec.PastDated ? 'Dates already past: recorded after the fact.' : '', note ? 'Note: ' + note : '',
      '', 'It is waiting for the Owner to approve or decline in the app.']);
    return { request: leaveOut_(rec) };
  } finally {
    lock.releaseLock();
  }
}

/** People see their own last 12 months; the Owner can see everyone's (scope "all") or just those waiting (scope "pending"). */
function leaveList_(user, body) {
  const scope = String(body.scope || 'mine');
  const since = tsAddDays_(Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'), -366);
  let rows = readTable_('LeaveRequests').filter(r => leaveDateText_(r.LastDay) >= since);
  if (scope === 'mine') {
    const me = String(user.UserEmail).toLowerCase();
    rows = rows.filter(r => String(r.UserEmail).toLowerCase() === me);
  } else {
    requireOwner_(user);
    if (scope === 'pending') rows = rows.filter(r => r.Status === 'Pending');
  }
  rows.sort((a, b) => leaveDateText_(b.FirstDay).localeCompare(leaveDateText_(a.FirstDay)));
  return { requests: rows.map(leaveOut_), owner: isOwner_(user) };
}

function leaveCancel_(user, body) {
  const id = String(body.id || '');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = ssFor_('LeaveRequests').getSheetByName('LeaveRequests');
    const rows = readTable_('LeaveRequests');
    const r = rows.filter(x => String(x.LeaveID) === id)[0];
    if (!r || String(r.UserEmail).toLowerCase() !== String(user.UserEmail).toLowerCase()) throw new Error('That request was not found.');
    if (r.Status !== 'Pending' && r.Status !== 'Approved') throw new Error('This request is already ' + String(r.Status).toLowerCase() + '.');
    const wasApproved = r.Status === 'Approved';
    r.Status = 'Cancelled'; r.UpdatedAt = new Date();
    leaveWriteRow_(sh, r);
    if (wasApproved) leaveEmail_('Approved leave withdrawn by ' + r.UserName, [r], [r.UserName + ' has withdrawn approved leave.', '',
      'Type: ' + r.LeaveType, 'From: ' + leaveDateText_(r.FirstDay), 'To: ' + leaveDateText_(r.LastDay), 'Working days: ' + r.WorkingDays]);
    return { request: leaveOut_(r) };
  } finally {
    lock.releaseLock();
  }
}

function leaveDecide_(user, body) {
  requireOwner_(user);
  const decision = String(body.decision || '');
  if (['approve', 'decline'].indexOf(decision) === -1) throw new Error('Choose approve or decline.');
  const note = String(body.note || '').trim().slice(0, 500);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = ssFor_('LeaveRequests').getSheetByName('LeaveRequests');
    const r = readTable_('LeaveRequests').filter(x => String(x.LeaveID) === String(body.id || ''))[0];
    if (!r) throw new Error('That request was not found.');
    if (r.Status !== 'Pending') throw new Error('This request has already been ' + String(r.Status).toLowerCase() + '.');
    r.Status = decision === 'approve' ? 'Approved' : 'Declined';
    r.DecidedBy = displayName_(user); r.DecidedAt = new Date(); r.ApproverNote = note; r.UpdatedAt = new Date();
    leaveWriteRow_(sh, r);
    return { request: leaveOut_(r) };
  } finally {
    lock.releaseLock();
  }
}

/** Writes one request back over its own row (matched on LeaveID). */
function leaveWriteRow_(sh, rec) {
  const headers = headersOf_(sh);
  const idCol = headers.indexOf('LeaveID');
  const values = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), headers.length).getValues();
  const i = values.findIndex(r => String(r[idCol]) === String(rec.LeaveID));
  if (i === -1) throw new Error('That request was not found.');
  sh.getRange(i + 2, 1, 1, headers.length).setValues([headers.map(h => (h in rec ? rec[h] : ''))]);
}
