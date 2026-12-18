/**
 * Cadence PWA — Google Apps Script REST Backend (Compatible PWA + App Gemini)
 *
 * Onglets principaux : Tasks, Workouts, Goals, HealthCheckins, AgentActions
 * Onglets Gemini / IA : Guide_Gemini, Saisie_Sport_IA
 *
 * Fonctionnalités clés pour Gemini :
 * - Tolérance FR/EN sur priority, category, completed et status.
 * - Auto-génération d'ID et d'horodatage si Gemini ajoute une ligne sans `id`.
 * - Onglet `Saisie_Sport_IA` : permet à Gemini d'ajouter des séries à plat
 *   qui sont fusionnées automatiquement dans `Workouts` (exercises_json).
 * - Endpoints haut niveau (?action=summary, POST action=add_task | complete_task |
 *   add_idea | repay_debt | log_set | add_agent_action).
 */

var FALLBACK_API_TOKEN = 'CHANGE_ME_SECRET_TOKEN';

var SHEET_SCHEMAS = {
  Tasks: [
    'id',
    'title',
    'date',
    'time_block',
    'priority',
    'category',
    'goal_id',
    'completed',
    'completed_at',
    'notes',
    'created_at',
    'updated_at',
  ],
  Workouts: [
    'id',
    'date',
    'title',
    'template_id',
    'started_at',
    'finished_at',
    'duration_sec',
    'exercises_json',
    'notes',
    'updated_at',
  ],
  Goals: [
    'id',
    'title',
    'category',
    'current_value',
    'target_value',
    'unit',
    'deadline',
    'status',
    'updated_at',
  ],
  HealthCheckins: [
    'id',
    'date',
    'sleep_hours',
    'steps',
    'status_tag',
    'energy_score',
    'notes',
    'updated_at',
  ],
  AgentActions: [
    'id',
    'type',
    'title',
    'payload_json',
    'scheduled_at',
    'status',
    'created_at',
    'resolved_at',
  ],
};

var HELPER_SCHEMAS = {
  Guide_Gemini: ['Onglet', 'Rôle', 'Colonnes clés', 'Valeurs autorisées / Exemple'],
  Saisie_Sport_IA: ['date', 'seance', 'exercice', 'poids_kg', 'reps', 'traite'],
};

var GUIDE_GEMINI_ROWS = [
  [
    'Tasks',
    'Tâches du jour, À planifier (Inbox) et Boîte à idées',
    'id, title, date, time_block, priority, category, completed',
    "Laisser `id` vide (auto-généré). `date` = YYYY-MM-DD, ou vide \"\" pour À planifier. `priority`: high | medium | low. `category`: Études | Carrière | Admin & Finances | Perso | Sport | Idées. `completed`: FALSE | TRUE.",
  ],
  [
    'Goals',
    'Objectifs chiffrés et Dettes à rembourser',
    'id, title, category, current_value, target_value, unit, status',
    "Pour les dettes, `category` = Dettes, `current_value` = montant déjà remboursé (€), `target_value` = total dû (€). `status`: active | completed | paused.",
  ],
  [
    'Saisie_Sport_IA',
    'Journal simplifié pour ajouter des séries de musculation',
    'date, seance, exercice, poids_kg, reps, traite',
    "Ajouter une ligne par série (ex: 2026-12-17 | Pecs / Dos | Dips lestés (buste penché) | 45 | 6). Laisser `traite` vide : la prochaine synchro PWA la fusionne dans Workouts et passe `traite` à OUI.",
  ],
  [
    'Workouts',
    'Séances complètes (générées par la PWA ou Saisie_Sport_IA)',
    'id, date, title, exercises_json, notes',
    "Ne pas éditer `exercises_json` à la main : passer par `Saisie_Sport_IA` pour ajouter des séries.",
  ],
  [
    'AgentActions',
    'Propositions IA à valider dans la cloche (Inbox Agent V3)',
    'id, type, title, payload_json, status',
    "Laisser `id` vide, `type` ex: gmail_send, `status` = pending. L'utilisateur approuve ou rejette depuis la PWA.",
  ],
  [
    'HealthCheckins',
    'Check-ins bien-être & Apple Santé (V2)',
    'id, date, sleep_hours, steps, status_tag, energy_score, notes',
    'Une ligne par jour (`date` = YYYY-MM-DD).',
  ],
];

function getExpectedToken_() {
  var prop = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  return (prop && String(prop).trim()) || FALLBACK_API_TOKEN;
}

function isTokenValid_(token) {
  var expected = getExpectedToken_();
  return Boolean(token) && String(token).trim() === expected;
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function formatDateToday_() {
  var tz = Session.getScriptTimeZone() || 'Europe/Paris';
  return Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
}

function stripAccentsLower_(val) {
  var s = String(val || '').trim().toLowerCase();
  if (typeof s.normalize === 'function') {
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  return s;
}

function normalizePriority_(val) {
  var s = stripAccentsLower_(val);
  if (s === 'high' || s === 'haute' || s === 'haut' || s === 'urgente' || s === 'urgent' || s === 'elevee' || s === 'p1') {
    return 'high';
  }
  if (s === 'low' || s === 'basse' || s === 'bas' || s === 'faible' || s === 'p3') {
    return 'low';
  }
  return 'medium';
}

function normalizeBool_(val) {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  var s = stripAccentsLower_(val);
  return s === 'true' || s === 'oui' || s === 'vrai' || s === 'fait' || s === 'faite' || s === 'done' || s === 'x' || s === '1';
}

function normalizeCategory_(val) {
  var s = stripAccentsLower_(val);
  if (!s) return 'Perso';
  if (s.indexOf('etud') !== -1 || s.indexOf('cours') !== -1 || s.indexOf('master') !== -1) return 'Études';
  if (s.indexOf('carri') !== -1 || s.indexOf('projet') !== -1 || s.indexOf('travail') !== -1 || s.indexOf('stage') !== -1 || s.indexOf('taff') !== -1) return 'Carrière';
  if (s.indexOf('admin') !== -1 || s.indexOf('financ') !== -1 || s.indexOf('banque') !== -1) return 'Admin & Finances';
  if (s.indexOf('idee') !== -1 || s.indexOf('envie') !== -1) return 'Idées';
  if (s.indexOf('sport') !== -1 || s.indexOf('muscu') !== -1) return 'Sport';
  if (s.indexOf('dette') !== -1) return 'Dettes';
  if (s.indexOf('perso') !== -1) return 'Perso';
  return String(val).trim();
}

function normalizeStatus_(sheetName, val, completedBool) {
  var s = stripAccentsLower_(val);
  if (sheetName === 'Goals') {
    if (s === 'completed' || s === 'atteint' || s === 'termine' || s === 'terminee' || s === 'rembourse') return 'completed';
    if (s === 'paused' || s === 'pause' || s === 'en pause') return 'paused';
    return 'active';
  }
  if (sheetName === 'AgentActions') {
    if (s === 'approved' || s === 'approuve' || s === 'approuvee' || s === 'valide' || s === 'oui') return 'approved';
    if (s === 'rejected' || s === 'rejete' || s === 'rejetee' || s === 'refuse' || s === 'non') return 'rejected';
    if (s === 'executed' || s === 'execute' || s === 'fait') return 'executed';
    return 'pending';
  }
  return completedBool ? 'done' : 'active';
}

function makeAutoId_(prefix, rowNumber) {
  return 'ai-' + prefix + '-' + rowNumber + '-' + String(Date.now()).slice(-6);
}

function normalizeTimeBlock(val) {
  if (val === null || val === undefined || val === '') return '';
  var tz = Session.getScriptTimeZone() || 'Europe/Paris';
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz, 'HH:mm');
  }
  var s = String(val).trim();
  if (/^1899-12-/.test(s)) {
    var parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      return Utilities.formatDate(parsed, tz, 'HH:mm');
    }
  }
  return s;
}

/**
 * Crée les 5 onglets principaux + Guide_Gemini + Saisie_Sport_IA s'ils n'existent pas.
 */
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var allSchemas = {};
  var mainNames = Object.keys(SHEET_SCHEMAS);
  var helperNames = Object.keys(HELPER_SCHEMAS);
  var i;

  for (i = 0; i < mainNames.length; i++) {
    allSchemas[mainNames[i]] = SHEET_SCHEMAS[mainNames[i]];
  }
  for (i = 0; i < helperNames.length; i++) {
    allSchemas[helperNames[i]] = HELPER_SCHEMAS[helperNames[i]];
  }

  var sheetNames = Object.keys(allSchemas);

  for (i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var headers = allSchemas[name];
    var sheet = ss.getSheetByName(name);

    if (!sheet) {
      sheet = ss.insertSheet(name);
    }

    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      sheet
        .getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#1C1C1E')
        .setFontColor('#FFFFFF');
    }

    if (name === 'Tasks') {
      sheet.getRange('D:D').setNumberFormat('@');
    }

    for (var c = 0; c < headers.length; c++) {
      var colName = headers[c];
      if (
        colName === 'id' ||
        colName === 'date' ||
        colName === 'time_block' ||
        colName === 'deadline' ||
        colName === 'exercises_json' ||
        colName === 'payload_json'
      ) {
        sheet.getRange(2, c + 1, Math.max(1, sheet.getMaxRows() - 1), 1).setNumberFormat('@');
      }
    }
  }

  var guideSheet = ss.getSheetByName('Guide_Gemini');
  if (guideSheet && guideSheet.getLastRow() <= 1) {
    guideSheet
      .getRange(2, 1, GUIDE_GEMINI_ROWS.length, HELPER_SCHEMAS.Guide_Gemini.length)
      .setValues(GUIDE_GEMINI_ROWS);
  }

  return 'Setup complete: ' + sheetNames.join(', ');
}

function ensureSheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    setupSheets();
    sheet = ss.getSheetByName(name);
  }
  return sheet;
}

function normalizeCellValue_(header, val) {
  if (val === null || val === undefined || val === '') return '';

  if (header === 'time_block') {
    return normalizeTimeBlock(val);
  }

  if (val instanceof Date) {
    var tz = Session.getScriptTimeZone() || 'Europe/Paris';
    if (header === 'date' || header === 'deadline') {
      return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
    }
    return val.toISOString();
  }

  if (header === 'completed') {
    return normalizeBool_(val);
  }

  return val;
}

function readSheetRows_(sheetName) {
  var sheet = ensureSheet_(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  var width = Math.max(headers.length, sheet.getLastColumn());
  var rawHeaders = sheet.getRange(1, 1, 1, width).getValues()[0];
  var values = sheet.getRange(2, 1, lastRow - 1, width).getValues();
  var rows = [];
  var nowIso = new Date().toISOString();

  var colIndexMap = {};
  for (var hIdx = 0; hIdx < rawHeaders.length; hIdx++) {
    var hKey = String(rawHeaders[hIdx] || '').trim();
    if (hKey) colIndexMap[hKey] = hIdx;
  }

  for (var r = 0; r < values.length; r++) {
    var rowArr = values[r];
    var obj = {};

    for (var c = 0; c < rawHeaders.length; c++) {
      var key = String(rawHeaders[c] || '').trim();
      if (!key) continue;
      obj[key] = normalizeCellValue_(key, rowArr[c]);
    }

    var idVal = String(obj.id || '').trim();
    var hasMeaningfulContent = false;
    if (sheetName === 'Tasks' || sheetName === 'Goals' || sheetName === 'AgentActions') {
      hasMeaningfulContent = String(obj.title || '').trim() !== '';
    } else if (sheetName === 'Workouts' || sheetName === 'HealthCheckins') {
      hasMeaningfulContent = String(obj.date || '').trim() !== '';
    }

    if (!idVal && !hasMeaningfulContent) {
      continue;
    }

    // Auto-génération d'ID & normalisation pour les lignes ajoutées à la main / par Gemini
    var sheetRowNum = r + 2;
    var dirtyRow = false;

    if (!idVal && hasMeaningfulContent) {
      idVal = makeAutoId_(sheetName.toLowerCase().slice(0, 4), sheetRowNum);
      obj.id = idVal;
      dirtyRow = true;
    }

    if (sheetName === 'Tasks') {
      var normCat = normalizeCategory_(obj.category);
      var normPrio = normalizePriority_(obj.priority);
      var normDone = normalizeBool_(obj.completed);
      if (obj.category !== normCat) {
        obj.category = normCat;
        dirtyRow = true;
      }
      if (obj.priority !== normPrio) {
        obj.priority = normPrio;
        dirtyRow = true;
      }
      if (obj.completed !== normDone) {
        obj.completed = normDone;
        dirtyRow = true;
      }
      if (!obj.created_at) {
        obj.created_at = nowIso;
        dirtyRow = true;
      }
      if (!obj.updated_at) {
        obj.updated_at = nowIso;
        dirtyRow = true;
      }
    } else if (sheetName === 'Goals') {
      var normGoalCat = normalizeCategory_(obj.category || 'Perso');
      var normGoalStatus = normalizeStatus_('Goals', obj.status, false);
      if (obj.category !== normGoalCat) {
        obj.category = normGoalCat;
        dirtyRow = true;
      }
      if (obj.status !== normGoalStatus) {
        obj.status = normGoalStatus;
        dirtyRow = true;
      }
      if (obj.current_value === '' || obj.current_value === undefined) {
        obj.current_value = 0;
        dirtyRow = true;
      }
      if (!obj.updated_at) {
        obj.updated_at = nowIso;
        dirtyRow = true;
      }
    } else if (sheetName === 'AgentActions') {
      var normActionStatus = normalizeStatus_('AgentActions', obj.status, false);
      if (obj.status !== normActionStatus) {
        obj.status = normActionStatus;
        dirtyRow = true;
      }
      if (!obj.created_at) {
        obj.created_at = nowIso;
        dirtyRow = true;
      }
    } else if (!obj.updated_at) {
      obj.updated_at = nowIso;
      dirtyRow = true;
    }

    if (dirtyRow) {
      var writeValues = [];
      for (var wc = 0; wc < headers.length; wc++) {
        writeValues.push(toSheetCell_(headers[wc], obj[headers[wc]]));
      }
      sheet.getRange(sheetRowNum, 1, 1, headers.length).setValues([writeValues]);
    }

    rows.push(obj);
  }

  return rows;
}

/**
 * Fusionne les nouvelles séries ajoutées dans `Saisie_Sport_IA` (traite !== 'OUI')
 * vers l'onglet `Workouts` (`exercises_json`) automatiquement.
 */
function processAiSportLog_() {
  var logSheet = ensureSheet_('Saisie_Sport_IA');
  var lastRow = logSheet.getLastRow();
  if (lastRow <= 1) return 0;

  var rows = logSheet.getRange(2, 1, lastRow - 1, 6).getValues();
  var workoutsSheet = ensureSheet_('Workouts');
  var existingWorkouts = readSheetRows_('Workouts');
  var nowIso = new Date().toISOString();
  var mergedCount = 0;

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var rawDate = r[0];
    var seance = String(r[1] || '').trim() || 'Séance IA';
    var exercice = String(r[2] || '').trim();
    var poids = r[3] === '' || r[3] === null || r[3] === undefined ? 0 : Number(String(r[3]).replace(',', '.'));
    var reps = r[4] === '' || r[4] === null || r[4] === undefined ? 0 : parseInt(r[4], 10);
    var traite = String(r[5] || '').trim().toUpperCase();

    if (traite === 'OUI' || !exercice) continue;

    var dateKey = rawDate ? String(normalizeCellValue_('date', rawDate)).trim() : formatDateToday_();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      dateKey = formatDateToday_();
    }

    var targetWk = null;
    for (var w = 0; w < existingWorkouts.length; w++) {
      if (
        String(existingWorkouts[w].date) === dateKey &&
        stripAccentsLower_(existingWorkouts[w].title) === stripAccentsLower_(seance)
      ) {
        targetWk = existingWorkouts[w];
        break;
      }
    }

    if (!targetWk) {
      targetWk = {
        id: 'wk-ai-' + dateKey + '-' + (i + 1) + '-' + String(Date.now()).slice(-4),
        date: dateKey,
        title: seance,
        template_id: '',
        started_at: dateKey + 'T18:00:00.000Z',
        finished_at: dateKey + 'T18:45:00.000Z',
        duration_sec: 2700,
        exercises_json: '[]',
        notes: 'Séance complétée via Gemini / Saisie_Sport_IA',
        updated_at: nowIso,
      };
      existingWorkouts.push(targetWk);
    }

    var exercises = [];
    try {
      exercises = JSON.parse(targetWk.exercises_json || '[]');
      if (!Array.isArray(exercises)) exercises = [];
    } catch (e) {
      exercises = [];
    }

    var targetEx = null;
    for (var exIdx = 0; exIdx < exercises.length; exIdx++) {
      if (stripAccentsLower_(exercises[exIdx].name) === stripAccentsLower_(exercice)) {
        targetEx = exercises[exIdx];
        break;
      }
    }

    if (!targetEx) {
      targetEx = {
        id: 'ex-ai-' + (exercises.length + 1) + '-' + String(Date.now()).slice(-4),
        name: exercice,
        sets: [],
      };
      exercises.push(targetEx);
    }

    targetEx.sets.push({
      id: 's-ai-' + (targetEx.sets.length + 1) + '-' + String(Date.now()).slice(-4),
      weight_kg: isNaN(poids) ? 0 : poids,
      reps: isNaN(reps) ? 0 : reps,
      completed: true,
      completed_at: nowIso,
    });

    targetWk.exercises_json = JSON.stringify(exercises);
    targetWk.updated_at = nowIso;

    upsertRecordById_(workoutsSheet, 'Workouts', targetWk);
    logSheet.getRange(i + 2, 6).setValue('OUI');
    mergedCount++;
  }

  return mergedCount;
}

function buildSummaryPayload_() {
  processAiSportLog_();
  rolloverOverdueTasks_();
  syncDsRevisions_();
  var today = formatDateToday_();
  var tasks = readSheetRows_('Tasks');
  var goals = readSheetRows_('Goals');
  var workouts = readSheetRows_('Workouts');
  var agentActions = readSheetRows_('AgentActions');

  var todayTasks = [];
  var inboxTasks = [];
  var ideasCount = 0;

  for (var i = 0; i < tasks.length; i++) {
    var t = tasks[i];
    if (t.category === 'Idées') {
      if (!t.completed) ideasCount++;
      continue;
    }
    if (!t.date) {
      if (!t.completed) inboxTasks.push({ id: t.id, title: t.title, category: t.category, priority: t.priority });
      continue;
    }
    if (t.date === today) {
      todayTasks.push({
        id: t.id,
        title: t.title,
        category: t.category,
        priority: t.priority,
        completed: Boolean(t.completed),
        time_block: t.time_block || '',
      });
    }
  }

  var debts = [];
  var debtsRemaining = 0;
  for (var g = 0; g < goals.length; g++) {
    if (goals[g].category === 'Dettes') {
      var target = Number(goals[g].target_value) || 0;
      var curr = Number(goals[g].current_value) || 0;
      var rem = Math.max(0, target - curr);
      debtsRemaining += rem;
      debts.push({ id: goals[g].id, title: goals[g].title, remaining: rem, target: target });
    }
  }

  var pendingActions = [];
  for (var a = 0; a < agentActions.length; a++) {
    if (agentActions[a].status === 'pending') {
      pendingActions.push({
        id: agentActions[a].id,
        type: agentActions[a].type,
        title: agentActions[a].title,
      });
    }
  }

  var allClasses = getScheduleEvents_(false);
  var todayClasses = [];
  for (var c = 0; c < allClasses.length; c++) {
    if (allClasses[c].date === today && !allClasses[c].cancelled) {
      todayClasses.push({
        time_block: allClasses[c].time_block,
        title: allClasses[c].title,
        course_type: allClasses[c].course_type || '',
        location: allClasses[c].location || '',
      });
    }
  }

  return {
    ok: true,
    today: today,
    todayTasks: todayTasks,
    todayClasses: todayClasses,
    inboxTasks: inboxTasks,
    ideasCount: ideasCount,
    debtsRemaining: debtsRemaining,
    debts: debts,
    workoutsCount: workouts.length,
    pendingAgentActions: pendingActions,
  };
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (!isTokenValid_(params.token)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized: invalid token' });
    }

    var action = String(params.action || 'bootstrap').trim();

    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        service: 'Cadence Apps Script (Gemini-ready)',
        timestamp: new Date().toISOString(),
      });
    }

    if (action === 'summary') {
      return jsonResponse_(buildSummaryPayload_());
    }

    if (action === 'schedule') {
      var refresh = params.refresh === '1' || params.refresh === 'true';
      return jsonResponse_({
        ok: true,
        events: getScheduleEvents_(refresh),
        timestamp: new Date().toISOString(),
      });
    }

    if (action === 'bootstrap') {
      processAiSportLog_();
      rolloverOverdueTasks_();
      syncDsRevisions_();
      var data = {};
      var names = Object.keys(SHEET_SCHEMAS);
      for (var i = 0; i < names.length; i++) {
        data[names[i]] = readSheetRows_(names[i]);
      }
      return jsonResponse_({
        ok: true,
        data: data,
        scheduleEvents: getScheduleEvents_(false),
        timestamp: new Date().toISOString(),
      });
    }

    return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function findRowIndexById_(sheet, idColIndex, targetId) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  var ids = sheet.getRange(2, idColIndex + 1, lastRow - 1, 1).getValues();
  var needle = String(targetId).trim();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === needle) {
      return i + 2;
    }
  }
  return -1;
}

function toSheetCell_(header, val) {
  if (val === null || val === undefined) return '';
  if (header === 'time_block') {
    return normalizeTimeBlock(val);
  }
  if (
    header === 'id' ||
    header === 'date' ||
    header === 'deadline' ||
    header === 'exercises_json' ||
    header === 'payload_json'
  ) {
    return String(val);
  }
  return val;
}

function upsertRecordById_(sheet, sheetName, data) {
  var headers = SHEET_SCHEMAS[sheetName];
  var idColIndex = headers.indexOf('id');
  var rowIndex = idColIndex >= 0 ? findRowIndexById_(sheet, idColIndex, data.id) : -1;

  var rowValues = [];
  for (var c = 0; c < headers.length; c++) {
    var h = headers[c];
    rowValues.push(toSheetCell_(h, data[h]));
  }

  var targetRow = rowIndex > 1 ? rowIndex : sheet.getLastRow() + 1;
  if (sheetName === 'Tasks') {
    var tbCol = headers.indexOf('time_block');
    if (tbCol >= 0) {
      sheet.getRange(targetRow, tbCol + 1).setNumberFormat('@');
    }
  }

  if (rowIndex > 1) {
    sheet.getRange(rowIndex, 1, 1, headers.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
}

function makeUniqueAiId_(prefix) {
  return prefix + '-' + Date.now() + '-' + Math.floor(Math.random() * 9000 + 1000);
}

function handleHighLevelAction_(payload) {
  var action = String(payload.action || '').trim();
  var nowIso = new Date().toISOString();

  if (action === 'add_task') {
    var title = String(payload.title || '').trim();
    if (!title) return { ok: false, error: 'Missing title' };
    var task = {
      id: makeUniqueAiId_('ai-task'),
      title: title,
      date: payload.date ? String(payload.date).trim() : '',
      time_block: normalizeTimeBlock(payload.time_block),
      priority: normalizePriority_(payload.priority),
      category: normalizeCategory_(payload.category || 'Perso'),
      goal_id: payload.goal_id ? String(payload.goal_id).trim() : '',
      completed: false,
      completed_at: '',
      notes: payload.notes ? String(payload.notes).trim() : '',
      created_at: nowIso,
      updated_at: nowIso,
    };
    upsertRecordById_(ensureSheet_('Tasks'), 'Tasks', task);
    return { ok: true, action: action, id: task.id, title: task.title, task: task };
  }

  if (action === 'update_task') {
    var updSheet = ensureSheet_('Tasks');
    var updTasks = readSheetRows_('Tasks');
    var updIdNeedle = String(payload.id || '').trim();
    var updTitleNeedle = stripAccentsLower_(payload.title_match || '');
    var targetTask = null;
    var uIdx;

    // Prefer exact id, then uncompleted fuzzy match, then any fuzzy match
    for (uIdx = 0; uIdx < updTasks.length; uIdx++) {
      if (updIdNeedle && updTasks[uIdx].id === updIdNeedle) {
        targetTask = updTasks[uIdx];
        break;
      }
      if (updTitleNeedle && !updTasks[uIdx].completed && stripAccentsLower_(updTasks[uIdx].title).indexOf(updTitleNeedle) !== -1) {
        targetTask = updTasks[uIdx];
        break;
      }
    }
    if (!targetTask && updTitleNeedle) {
      for (uIdx = 0; uIdx < updTasks.length; uIdx++) {
        if (stripAccentsLower_(updTasks[uIdx].title).indexOf(updTitleNeedle) !== -1) {
          targetTask = updTasks[uIdx];
          break;
        }
      }
    }
    if (!targetTask) return { ok: false, error: 'Tâche introuvable : ' + (payload.title_match || payload.id) };

    if (payload.title !== undefined && String(payload.title).trim()) {
      targetTask.title = String(payload.title).trim();
    }
    if (payload.date !== undefined) {
      targetTask.date = String(payload.date || '').trim();
    }
    if (payload.time_block !== undefined) {
      targetTask.time_block = normalizeTimeBlock(payload.time_block);
    }
    if (payload.priority !== undefined) {
      targetTask.priority = normalizePriority_(payload.priority);
    }
    if (payload.category !== undefined) {
      targetTask.category = normalizeCategory_(payload.category);
    }
    if (payload.notes !== undefined) {
      targetTask.notes = String(payload.notes || '').trim();
    }
    targetTask.updated_at = nowIso;
    upsertRecordById_(updSheet, 'Tasks', targetTask);
    return { ok: true, action: action, id: targetTask.id, title: targetTask.title };
  }

  if (action === 'add_idea') {
    var ideaTitle = String(payload.title || '').trim();
    if (!ideaTitle) return { ok: false, error: 'Missing title' };
    var idea = {
      id: makeUniqueAiId_('ai-idea'),
      title: ideaTitle,
      date: '',
      time_block: '',
      priority: 'low',
      category: 'Idées',
      goal_id: '',
      completed: false,
      completed_at: '',
      notes: '',
      created_at: nowIso,
      updated_at: nowIso,
    };
    upsertRecordById_(ensureSheet_('Tasks'), 'Tasks', idea);
    return { ok: true, action: action, id: idea.id };
  }

  if (action === 'complete_task') {
    var tasksSheet = ensureSheet_('Tasks');
    var allTasks = readSheetRows_('Tasks');
    var idNeedle = String(payload.id || '').trim();
    var titleNeedle = stripAccentsLower_(payload.title_match || '');
    var matched = null;
    for (var i = 0; i < allTasks.length; i++) {
      if (idNeedle && allTasks[i].id === idNeedle) {
        matched = allTasks[i];
        break;
      }
      if (titleNeedle && !allTasks[i].completed && stripAccentsLower_(allTasks[i].title).indexOf(titleNeedle) !== -1) {
        matched = allTasks[i];
        break;
      }
    }
    if (!matched) return { ok: false, error: 'Task not found' };
    matched.completed = true;
    matched.completed_at = nowIso;
    matched.updated_at = nowIso;
    upsertRecordById_(tasksSheet, 'Tasks', matched);
    return { ok: true, action: action, id: matched.id, title: matched.title };
  }

  if (action === 'repay_debt') {
    var goalsSheet = ensureSheet_('Goals');
    var allGoals = readSheetRows_('Goals');
    var targetNeedle = stripAccentsLower_(payload.target_match || '');
    var amount = Number(String(payload.amount || 0).replace(',', '.'));
    if (!targetNeedle || isNaN(amount) || amount <= 0) {
      return { ok: false, error: 'Invalid target_match or amount' };
    }
    var debt = null;
    for (var g = 0; g < allGoals.length; g++) {
      if (allGoals[g].category === 'Dettes' && stripAccentsLower_(allGoals[g].title).indexOf(targetNeedle) !== -1) {
        debt = allGoals[g];
        break;
      }
    }
    if (!debt) return { ok: false, error: 'Debt not found' };
    var nextVal = Math.min(Number(debt.target_value) || 0, (Number(debt.current_value) || 0) + amount);
    debt.current_value = Math.round(nextVal * 10) / 10;
    debt.status = debt.current_value >= Number(debt.target_value) ? 'completed' : 'active';
    debt.updated_at = nowIso;
    upsertRecordById_(goalsSheet, 'Goals', debt);
    return { ok: true, action: action, id: debt.id, current_value: debt.current_value, target_value: debt.target_value };
  }

  if (action === 'log_set') {
    var exercice = String(payload.exercice || '').trim();
    if (!exercice) return { ok: false, error: 'Missing exercice' };
    var logSheet = ensureSheet_('Saisie_Sport_IA');
    logSheet.appendRow([
      payload.date ? String(payload.date).trim() : formatDateToday_(),
      payload.seance ? String(payload.seance).trim() : 'Séance IA',
      exercice,
      payload.weight_kg !== undefined && payload.weight_kg !== null ? Number(payload.weight_kg) : 0,
      payload.reps !== undefined && payload.reps !== null ? parseInt(payload.reps, 10) : 0,
      '',
    ]);
    var merged = processAiSportLog_();
    return { ok: true, action: action, merged: merged };
  }

  if (action === 'add_agent_action') {
    var actTitle = String(payload.title || '').trim();
    if (!actTitle) return { ok: false, error: 'Missing title' };
    var rawPayload =
      typeof payload.payload_json === 'string'
        ? payload.payload_json
        : JSON.stringify(payload.payload_json || {});
    var act = {
      id: makeUniqueAiId_('ai-act'),
      type: payload.type ? String(payload.type).trim() : 'assistant_proposal',
      title: actTitle,
      payload_json: rawPayload,
      scheduled_at: payload.scheduled_at ? String(payload.scheduled_at) : nowIso,
      status: 'pending',
      created_at: nowIso,
      resolved_at: '',
    };
    upsertRecordById_(ensureSheet_('AgentActions'), 'AgentActions', act);
    return { ok: true, action: action, id: act.id };
  }

  if (action === 'log_health') {
    return handleLogHealth_(payload);
  }

  if (action === 'push_subscribe') {
    return handlePushSubscribe_(payload);
  }

  if (action === 'push_unsubscribe') {
    return handlePushUnsubscribe_(payload);
  }

  return { ok: false, error: 'Unknown action: ' + action };
}

function buildAiContext_() {
  var tz = 'Europe/Paris';
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var timeNow = Utilities.formatDate(now, tz, 'HH:mm');
  var daysFr = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  var dayName = daysFr[now.getDay()];

  var in7 = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  var maxDate = Utilities.formatDate(in7, tz, 'yyyy-MM-dd');

  var tasks = readSheetRows_('Tasks');
  var goals = readSheetRows_('Goals');

  var upcomingTasks = [];
  var inboxTasks = [];

  for (var i = 0; i < tasks.length; i++) {
    var t = tasks[i];
    if (t.category === 'Idées') continue;
    if (!t.date) {
      if (!t.completed) {
        inboxTasks.push({ title: t.title, category: t.category, priority: t.priority });
      }
      continue;
    }
    if (t.date >= today && t.date <= maxDate) {
      upcomingTasks.push({
        title: t.title,
        date: t.date,
        time_block: t.time_block || '',
        category: t.category,
        priority: t.priority,
        completed: Boolean(t.completed),
      });
    }
  }

  var debts = [];
  for (var g = 0; g < goals.length; g++) {
    if (goals[g].category === 'Dettes') {
      var target = Number(goals[g].target_value) || 0;
      var curr = Number(goals[g].current_value) || 0;
      var rem = Math.max(0, target - curr);
      if (rem > 0) {
        debts.push({ title: goals[g].title, remaining: rem, target: target });
      }
    }
  }

  var scheduleEvents = getScheduleEvents_(false);
  var scheduleNext7Days = [];
  for (var se = 0; se < scheduleEvents.length; se++) {
    var ev = scheduleEvents[se];
    if (ev.cancelled) continue;
    if (ev.date >= today && ev.date <= maxDate) {
      scheduleNext7Days.push({
        date: ev.date,
        time_block: ev.time_block,
        title: ev.title,
        course_type: ev.course_type || '',
        location: ev.location || '',
      });
    }
  }

  var minHealthDate = addDaysToDateKey_(today, -7);
  var healthRows = readSheetRows_('HealthCheckins');
  var healthLast7Days = [];
  for (var hi = 0; hi < healthRows.length; hi++) {
    var hr = healthRows[hi];
    if (hr.date && hr.date >= minHealthDate && hr.date <= today) {
      healthLast7Days.push({
        date: hr.date,
        sleep_hours: hr.sleep_hours !== '' ? hr.sleep_hours : null,
        steps: hr.steps !== '' ? hr.steps : null,
        energy_score: hr.energy_score !== '' ? hr.energy_score : null,
        status_tag: hr.status_tag || '',
      });
    }
  }

  return {
    now: dayName + ' ' + today + ' ' + timeNow + ' (Europe/Paris)',
    today: today,
    upcomingTasks: upcomingTasks,
    scheduleNext7Days: scheduleNext7Days,
    inboxTasks: inboxTasks,
    activeDebts: debts,
    healthLast7Days: healthLast7Days,
    referenceExercises: [
      'Barre au front derrière la tête (barre EZ/droite)',
      'Curl en supination (barre EZ ou haltères incliné)',
      'Extensions triceps poulie haute (corde ou barre)',
      'Curls marteau (haltères)',
      'Élévations latérales',
      'Abdos (relevés de jambes suspendu)',
      'Presse à cuisses inclinée (45°) / Hack Squat',
      'Leg Curl assis',
      'Leg Extension',
      'Adducteurs machine',
      'Extensions mollets presse/machine',
      'Dips lestés (buste penché)',
      'Tractions pronation lestées',
      'Pompes',
      'Rowing barre (barre 20 kg)',
      'Abdos (relevés de jambes suspendu / crunch poulie)',
    ],
  };
}

function formatActionLabel_(act, res) {
  if (!res.ok) return (act.type || 'action') + ' : ' + (res.error || 'échec');
  if (act.type === 'add_task') {
    var where = act.date ? act.date + (act.time_block ? ' · ' + act.time_block : '') : 'À planifier';
    return 'Ajouté : ' + res.title + ' (' + where + ')';
  }
  if (act.type === 'update_task') return 'Mis à jour : ' + res.title;
  if (act.type === 'complete_task') return 'Terminé : ' + res.title;
  if (act.type === 'add_idea') return 'Idée : ' + act.title;
  if (act.type === 'repay_debt') {
    return 'Dette : -' + act.amount + ' € (' + res.current_value + '/' + res.target_value + ' €)';
  }
  if (act.type === 'log_set') {
    return 'Série : ' + act.exercice + ' ' + (act.weight_kg || 0) + ' kg × ' + act.reps;
  }
  if (act.type === 'add_agent_action') return 'Proposition IA : ' + act.title;
  return act.type;
}

function handleAiChat_(payload) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey || !String(apiKey).trim()) {
    return {
      ok: false,
      error: 'Clé GEMINI_API_KEY manquante dans Paramètres du projet > Propriétés du script Apps Script.',
    };
  }

  var text = payload.text ? String(payload.text).trim() : '';
  var audioBase64 = payload.audioBase64 ? String(payload.audioBase64).trim() : '';
  if (audioBase64.indexOf('base64,') !== -1) {
    audioBase64 = audioBase64.split('base64,')[1];
  }
  var mimeType = payload.mimeType ? String(payload.mimeType).trim() : 'audio/mp4';

  if (!text && !audioBase64) {
    return { ok: false, error: 'Envoie un message texte ou un enregistrement audio.' };
  }

  var context = buildAiContext_();
  var systemPrompt =
    "Tu es l'assistant personnel intégré à Cadence (tableau de bord iPhone). " +
    'Tu comprends le français, le langage oral, et les plans multi-lignes collés.\n\n' +
    'CONTEXTE ACTUEL (JSON) :\n' +
    JSON.stringify(context) +
    '\n\nRÈGLES :\n' +
    '- Réponds TOUJOURS en JSON strict conforme au schéma : {"reply":"string","transcript":"string (si audio)","actions":[...]}.\n' +
    '- `reply` : réponse courte, naturelle et amicale en français résumant ce que tu fais (ou répondant à la question si aucune action).\n' +
    '- `actions` : tableau (éventuellement vide []) contenant uniquement ces types :\n' +
    '  1. {"type":"add_task","title":"...","date":"YYYY-MM-DD ou \'\'","time_block":"HH:mm - HH:mm ou HH:mm ou \'\'","category":"Études|Carrière|Admin & Finances|Perso|Sport","priority":"high|medium|low"}\n' +
    '  2. {"type":"update_task","title_match":"extrait du titre existant","date":"YYYY-MM-DD ou \'\'","time_block":"HH:mm - HH:mm ou HH:mm ou \'\'","priority":"high|medium|low","category":"..."}\n' +
    '  3. {"type":"complete_task","title_match":"extrait du titre existant"}\n' +
    '  4. {"type":"add_idea","title":"..."}\n' +
    '  5. {"type":"repay_debt","target_match":"Stella|Maman|Didi","amount":50}\n' +
    '  6. {"type":"log_set","date":"YYYY-MM-DD","seance":"Bras & Épaules|Jambes - Machines|Pecs / Dos","exercice":"nom exact depuis referenceExercises","weight_kg":42.5,"reps":8}\n' +
    '  7. {"type":"add_agent_action","type_detail":"gmail_send","title":"...","payload_json":{"to":"...","subject":"...","preview":"..."}}\n' +
    '- Si aucune date n’est donnée pour une nouvelle tâche, mets `date: ""` (elle ira dans À planifier).\n' +
    '- Ne supprime jamais rien. Ne mets jamais de format ISO 1899 dans time_block.\n' +
    '- Si l’utilisateur demande plusieurs séries (ex: "3 séries de 8 à 45 kg"), émets 3 actions `log_set`.\n' +
    '- Si l’utilisateur pose juste une question (ex: "résume ma journée"), laisse `actions: []` et réponds clairement dans `reply`.';

  var userParts = [];
  if (text) {
    userParts.push({ text: text });
  } else {
    userParts.push({ text: 'Écoute cet enregistrement vocal en français, transcris-le brièvement dans `transcript`, et exécute les actions demandées.' });
  }
  if (audioBase64) {
    userParts.push({
      inlineData: {
        mimeType: mimeType,
        data: audioBase64,
      },
    });
  }

  var configuredModel = PropertiesService.getScriptProperties().getProperty('GEMINI_MODEL');
  var modelName =
    configuredModel && String(configuredModel).trim()
      ? String(configuredModel).trim().replace(/^models\//, '')
      : 'gemini-3.5-flash-lite';

  var endpoint =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(modelName) +
    ':generateContent?key=' +
    encodeURIComponent(String(apiKey).trim());

  var geminiBody = {
    systemInstruction: {
      parts: [{ text: systemPrompt }],
    },
    contents: [
      {
        role: 'user',
        parts: userParts,
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.2,
    },
  };

  var res = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify(geminiBody),
  });

  var code = res.getResponseCode();
  var rawText = res.getContentText();
  if (code < 200 || code >= 300) {
    var errMsg = 'Erreur API Gemini (HTTP ' + code + ')';
    try {
      var errObj = JSON.parse(rawText);
      if (errObj.error && errObj.error.message) {
        errMsg += ' : ' + errObj.error.message;
      }
    } catch (e) {}
    return { ok: false, error: errMsg };
  }

  var apiJson = JSON.parse(rawText);
  var modelText = '';
  try {
    var parts = apiJson.candidates[0].content.parts || [];
    for (var pi = 0; pi < parts.length; pi++) {
      if (parts[pi] && !parts[pi].thought && typeof parts[pi].text === 'string') {
        modelText += parts[pi].text;
      }
    }
    if (!modelText && parts[0] && typeof parts[0].text === 'string') {
      modelText = parts[0].text;
    }
  } catch (e) {
    return { ok: false, error: 'Réponse Gemini vide ou inattendue.' };
  }

  modelText = String(modelText).trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  var parsed;
  try {
    parsed = JSON.parse(modelText);
  } catch (e) {
    return { ok: false, error: 'JSON Gemini invalide : ' + modelText.slice(0, 180) };
  }

  var allowedTypes = {
    add_task: true,
    update_task: true,
    complete_task: true,
    add_idea: true,
    repay_debt: true,
    log_set: true,
    add_agent_action: true,
  };

  var rawActions = Array.isArray(parsed.actions) ? parsed.actions : [];
  var executed = [];

  if (rawActions.length > 0) {
    var writeLock = LockService.getScriptLock();
    writeLock.waitLock(15000);
    try {
      for (var a = 0; a < rawActions.length; a++) {
        var act = rawActions[a];
        if (!act || !act.type || !allowedTypes[act.type]) continue;
        var opPayload = {};
        var keys = Object.keys(act);
        for (var k = 0; k < keys.length; k++) {
          opPayload[keys[k]] = act[keys[k]];
        }
        opPayload.action = act.type;
        if (act.type === 'add_agent_action' && act.type_detail) {
          opPayload.type = act.type_detail;
        }
        var opRes = handleHighLevelAction_(opPayload);
        executed.push({
          type: act.type,
          ok: Boolean(opRes.ok),
          label: formatActionLabel_(act, opRes),
          error: opRes.error || '',
        });
      }
    } finally {
      try {
        writeLock.releaseLock();
      } catch (e) {}
    }
  }

  return {
    ok: true,
    reply: parsed.reply ? String(parsed.reply) : "C'est fait !",
    transcript: parsed.transcript ? String(parsed.transcript) : '',
    actions: executed,
  };
}

function doPost(e) {
  try {
    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    if (!isTokenValid_(payload.token)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized: invalid token' });
    }

    // Run ai_chat and push_test outside the global lock during external HTTP calls
    if (payload.action === 'ai_chat') {
      return jsonResponse_(handleAiChat_(payload));
    }
    if (payload.action === 'push_test') {
      return jsonResponse_(handlePushTest_());
    }

    var lock = LockService.getScriptLock();
    try {
      lock.waitLock(15000);

      if (payload.action) {
        return jsonResponse_(handleHighLevelAction_(payload));
      }

      var operations = Array.isArray(payload.operations) ? payload.operations : [];
      var processed = 0;

      for (var i = 0; i < operations.length; i++) {
        var opItem = operations[i];
        if (!opItem || !opItem.sheet || !SHEET_SCHEMAS[opItem.sheet]) continue;

        var sheetName = opItem.sheet;
        var headers = SHEET_SCHEMAS[sheetName];
        var sheet = ensureSheet_(sheetName);
        var data = opItem.data || {};
        var entityId = data.id ? String(data.id).trim() : '';
        if (!entityId) continue;

        var idColIndex = headers.indexOf('id');
        if (idColIndex === -1) continue;

        if (opItem.op === 'delete') {
          var rowIndex = findRowIndexById_(sheet, idColIndex, entityId);
          if (rowIndex > 1) {
            sheet.deleteRow(rowIndex);
          }
          processed++;
          continue;
        }

        upsertRecordById_(sheet, sheetName, data);
        processed++;
      }

      return jsonResponse_({
        ok: true,
        processed: processed,
        timestamp: new Date().toISOString(),
      });
    } finally {
      try {
        lock.releaseLock();
      } catch (releaseErr) {}
    }
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

/**
 * Pré-remplit le Google Sheet en un clic avec les vraies données personnelles
 * (16 tâches, 12 idées, 3 dettes, 3 séances de référence).
 * À exécuter manuellement depuis l'éditeur Apps Script après setupSheets().
 */
function seedMyRealData() {
  setupSheets();

  var tz = Session.getScriptTimeZone() || 'Europe/Paris';
  var now = new Date();
  var nowIso = now.toISOString();

  function dateOffset_(deltaDays) {
    var d = new Date(now.getTime());
    d.setDate(d.getDate() + deltaDays);
    return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  }

  var today = dateOffset_(0);
  var d1 = dateOffset_(-3);
  var d2 = dateOffset_(-2);
  var d3 = dateOffset_(-1);

  function clearDataRows_(sheetName) {
    var sheet = ensureSheet_(sheetName);
    var lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      sheet.deleteRows(2, lastRow - 1);
    }
    return sheet;
  }

  function writeRecords_(sheetName, records) {
    var sheet = clearDataRows_(sheetName);
    var headers = SHEET_SCHEMAS[sheetName];
    if (!records.length) return;
    var matrix = [];
    for (var i = 0; i < records.length; i++) {
      var row = [];
      if (name === 'Tasks') {
      sheet.getRange('D:D').setNumberFormat('@');
    }

    for (var c = 0; c < headers.length; c++) {
        row.push(toSheetCell_(headers[c], records[i][headers[c]]));
      }
      matrix.push(row);
    }
    sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
  }

  function makeTask_(id, title, category, priority, dateStr) {
    return {
      id: id,
      title: title,
      date: dateStr,
      time_block: '',
      priority: priority,
      category: category,
      goal_id: '',
      completed: false,
      completed_at: '',
      notes: '',
      created_at: nowIso,
      updated_at: nowIso,
    };
  }

  var tasks = [
    makeTask_('task-etudes-1', "Envoyer le compte rendu d'ESE Info Python (antenne GRAVES)", 'Études', 'high', today),
    makeTask_('task-etudes-2', "Mail à Bouter pour Uppsala à propos de l'agreement avec l'Université de Bordeaux", 'Études', 'high', today),
    makeTask_('task-etudes-3', "Envoyer des mails aux masters auxquels je suis censé être inéligible (ECTS) pour confirmer si c'est vraiment mort", 'Études', 'high', today),
    makeTask_('task-etudes-4', 'Révisions de Maths', 'Études', 'medium', today),
    makeTask_('task-etudes-5', 'Aller au CMI', 'Études', 'medium', today),

    makeTask_('task-carriere-1', 'Finaliser le stage', 'Carrière', 'high', today),
    makeTask_('task-carriere-2', 'Trouver un taff (Leclerc, Intermarché, intérim, EHPAD pour le truc de Pierre, boulangerie)', 'Carrière', 'high', today),
    makeTask_('task-carriere-3', "Regarder le programme V.I.E pour un métier à l'étranger", 'Carrière', 'low', today),

    makeTask_('task-admin-1', 'Virement à Didi : 36 € (raclette)', 'Admin & Finances', 'high', today),
    makeTask_('task-admin-2', 'Passer à la banque', 'Admin & Finances', 'medium', today),
    makeTask_('task-admin-3', 'Faire les papiers du permis', 'Admin & Finances', 'medium', today),
    makeTask_('task-admin-4', 'Vendre habits et lisseur sur Vinted', 'Admin & Finances', 'low', today),
    makeTask_('task-admin-5', "Se renseigner sur l'investissement", 'Admin & Finances', 'low', today),

    makeTask_('task-perso-1', 'Cadeaux de Noël', 'Perso', 'high', today),
    makeTask_('task-perso-2', 'Aller se faire tester', 'Perso', 'high', today),
    makeTask_('task-perso-3', 'Préparer le voyage Asie été 2027', 'Perso', 'low', today),

    makeTask_('idea-1', 'Aller se balader avec France', 'Idées', 'low', ''),
    makeTask_('idea-2', 'Cuisiner', 'Idées', 'low', ''),
    makeTask_('idea-3', 'Aller pique-niquer à la plage', 'Idées', 'low', ''),
    makeTask_('idea-4', 'Aller voir Louisa à Nantes', 'Idées', 'low', ''),
    makeTask_('idea-5', 'Rando avec les gars', 'Idées', 'low', ''),
    makeTask_('idea-6', 'Aller surfer', 'Idées', 'low', ''),
    makeTask_('idea-7', "Regarder pour organiser le voyage de l'année prochaine", 'Idées', 'low', ''),
    makeTask_('idea-8', "Tester le kickboxing, l'escalade, etc.", 'Idées', 'low', ''),
    makeTask_('idea-9', 'Soirée (Maison de Bois, Jetlag, Central do Brasil, Hublot / ancien Iboat)', 'Idées', 'low', ''),
    makeTask_('idea-10', "Se renseigner pour études de pilote et écoles d'ingénieurs", 'Idées', 'low', ''),
    makeTask_('idea-11', "Simulateur de vol ou vol d'initiation", 'Idées', 'low', ''),
    makeTask_('idea-12', 'Voir Gaspard, Stella et Pierre à Paris', 'Idées', 'low', ''),
  ];

  var goals = [
    {
      id: 'debt-stella',
      title: 'Stella (787 € + 20 € sac piscine papa)',
      category: 'Dettes',
      current_value: 0,
      target_value: 807,
      unit: '€',
      deadline: '',
      status: 'active',
      updated_at: nowIso,
    },
    {
      id: 'debt-maman',
      title: 'Maman (téléphone)',
      category: 'Dettes',
      current_value: 0,
      target_value: 620,
      unit: '€',
      deadline: '',
      status: 'active',
      updated_at: nowIso,
    },
    {
      id: 'debt-didi',
      title: 'Didi (raclette)',
      category: 'Dettes',
      current_value: 0,
      target_value: 36,
      unit: '€',
      deadline: '',
      status: 'active',
      updated_at: nowIso,
    },
  ];

  function makeEx_(idPrefix, name, repRange, restSeconds, instructions, progressionGoal, pairs, doneAt) {
    var sets = [];
    for (var s = 0; s < pairs.length; s++) {
      sets.push({
        id: idPrefix + '-s' + (s + 1),
        weight_kg: pairs[s][0],
        reps: pairs[s][1],
        completed: true,
        completed_at: doneAt,
      });
    }
    return {
      id: idPrefix,
      name: name,
      repRange: repRange,
      restSeconds: restSeconds,
      instructions: instructions,
      progressionGoal: progressionGoal,
      sets: sets,
    };
  }

  var workouts = [
    {
      id: 'ref-wk-bras-epaules',
      date: d1,
      title: 'Bras & Épaules',
      template_id: 'tpl-bras-epaules',
      started_at: d1 + 'T18:00:00.000Z',
      finished_at: d1 + 'T18:48:00.000Z',
      duration_sec: 2880,
      notes: 'Séries en ligne droite (ou option supersets antagonistes 1+2 et 3+4 avec 45s de repos).',
      updated_at: nowIso,
      exercises_json: JSON.stringify([
        makeEx_('w1-e1', 'Barre au front derrière la tête (barre EZ/droite)', '4x8-12 (RIR 0-1)', 90, "Coudes fixes largeur d'épaules, descendre légèrement derrière le crâne en contrôlant 2s.", 'Valider 4x12 propres à 40 kg puis augmenter.', [[40, 10], [40, 10], [40, 12], [40, 12]], d1 + 'T18:48:00.000Z'),
        makeEx_('w1-e2', 'Curl en supination (barre EZ ou haltères incliné)', '4x8-12 (RIR 0-1)', 80, 'Paumes vers le plafond, coudes fixes, zéro élan, descente contrôlée.', 'Rester entre 8 et 12 reps strictes.', [[14, 8], [14, 8], [14, 8], [14, 9]], d1 + 'T18:48:00.000Z'),
        makeEx_('w1-e3', 'Extensions triceps poulie haute (corde ou barre)', '3x10-15 (RIR 0-1)', 65, 'Coudes collés aux côtes, verrouiller en bas avec micro-pause.', "Approcher l'échec entre 10 et 15 reps.", [[18, 11], [18, 11], [18, 12]], d1 + 'T18:48:00.000Z'),
        makeEx_('w1-e4', 'Curls marteau (haltères)', '3x8-10 (RIR 0-1)', 65, 'Prise neutre, contrôler la descente sans balancer les épaules.', 'Consolider 16 kg (ou 3x12 à 14 kg).', [[16, 8], [16, 8], [16, 9]], d1 + 'T18:48:00.000Z'),
        makeEx_('w1-e5', 'Élévations latérales', '4x12-15 (RIR 0-1)', 60, "Bras légèrement fléchis, hauteur d'épaules sans élan, 1s de pause en haut.", 'Valider 4x15 propres à 12 kg.', [[12, 13], [12, 13], [12, 12], [12, 10]], d1 + 'T18:48:00.000Z'),
        makeEx_('w1-e6', 'Abdos (relevés de jambes suspendu)', '3x10-12 (RIR 0-1)', 60, 'Strict sans balancement, enrouler le bassin, descente freinée.', 'Valider 3x12 strictes.', [[0, 12], [0, 12], [0, 12]], d1 + 'T18:48:00.000Z'),
      ]),
    },
    {
      id: 'ref-wk-jambes',
      date: d2,
      title: 'Jambes - Machines',
      template_id: 'tpl-jambes',
      started_at: d2 + 'T17:30:00.000Z',
      finished_at: d2 + 'T18:23:00.000Z',
      duration_sec: 3180,
      notes: '',
      updated_at: nowIso,
      exercises_json: JSON.stringify([
        makeEx_('w2-e1', 'Presse à cuisses inclinée (45°) / Hack Squat', '4x8-10 (RIR 1-2)', 150, "Pieds largeur d'épaules bas sur le plateau, amplitude max sans décoller le bas du dos, micro-pause sans rebond.", 'Stabiliser 4 séries propres dans la plage 8-10 reps.', [[100, 8], [100, 8], [100, 9], [100, 15]], d2 + 'T18:23:00.000Z'),
        makeEx_('w2-e2', 'Leg Curl assis', '3x10-12 (RIR 0-1)', 90, 'Cuisses plaquées, tirage explosif, remontée contrôlée sur 3s.', "Valider 3x12 propres puis monter d'un cran.", [[36, 10], [36, 12], [43, 8]], d2 + 'T18:23:00.000Z'),
        makeEx_('w2-e3', 'Leg Extension', '3x12-15 (RIR 0-1)', 75, 'Fesses collées au siège, 1s de contraction en haut, freiner la descente.', 'Monter vers 3x15 propres à 29 kg puis augmenter.', [[29, 13], [29, 13], [29, 20]], d2 + 'T18:23:00.000Z'),
        makeEx_('w2-e4', 'Adducteurs machine', '3x12-15 (RIR 0-1)', 65, 'Étirement max, fermeture contrôlée avec courte pause jambes serrées.', 'Monter la charge dès que 3x15 est facile.', [[36, 15], [36, 15], [36, 20]], d2 + 'T18:23:00.000Z'),
        makeEx_('w2-e5', 'Extensions mollets presse/machine', '3x12-15 (RIR 0-1)', 60, 'Genoux déverrouillés, 2s de pause en bas pour couper le rebond.', 'Monter progressivement la charge avec 2s de pause en bas.', [[20, 15], [20, 15], [20, 20]], d2 + 'T18:23:00.000Z'),
      ]),
    },
    {
      id: 'ref-wk-pecs-dos',
      date: d3,
      title: 'Pecs / Dos',
      template_id: 'tpl-pecs-dos',
      started_at: d3 + 'T12:15:00.000Z',
      finished_at: d3 + 'T13:15:00.000Z',
      duration_sec: 3600,
      notes: 'Format conseillé en séries alternées antagonistes (Dips/Tractions 2 min repos ; Pompes/Rowing 1m30 repos) ou en ligne droite.',
      updated_at: nowIso,
      exercises_json: JSON.stringify([
        makeEx_('w3-e1', 'Dips lestés (buste penché)', '4x5-8 (RIR 1-2)', 180, 'Amplitude complète (épaule sous le coude), zéro rebond, descendre par la box.', 'Monter vers 4x7 puis 4x8 propres à 42,5 kg avant de passer à 45 kg.', [[42.5, 6], [42.5, 6], [42.5, 6], [42.5, 6]], d3 + 'T13:15:00.000Z'),
        makeEx_('w3-e2', 'Tractions pronation lestées', '4x5-8 (RIR 1-2)', 150, 'Abaisser les épaules avant de tirer, viser la barre avec le haut des pecs.', 'Valider 4x8 propres à 20 kg puis monter à 22,5 kg.', [[20, 7], [20, 7], [20, 7], [20, 6]], d3 + 'T13:15:00.000Z'),
        makeEx_('w3-e3', 'Pompes', '4 séries (RIR 1-2 puis RIR 0)', 120, 'Gainage strict. Option déficit pieds surélevés avec pause 1-2s en bas.', '+2-3 reps/semaine ou passer en déficit pieds surélevés (4x10-15).', [[0, 25], [0, 25], [0, 25], [0, 25]], d3 + 'T13:15:00.000Z'),
        makeEx_('w3-e4', 'Rowing barre (barre 20 kg)', '4x8-10 (RIR 1-2 puis RIR 0)', 105, 'Buste stable. Sur 2 séries, élargir la prise (coudes ~60°) vers le haut du ventre.', 'Monter à 67,5 ou 70 kg sur 4 séries.', [[65, 8], [65, 8], [65, 8], [65, 6]], d3 + 'T13:15:00.000Z'),
        makeEx_('w3-e5', 'Abdos (relevés de jambes suspendu / crunch poulie)', '3x10-12 (RIR 0-1)', 60, '', 'Valider 3x12 strictes puis alourdir ou durcir le levier.', [[0, 12], [0, 12], [0, 11]], d3 + 'T13:15:00.000Z'),
      ]),
    },
  ];

  writeRecords_('Tasks', tasks);
  writeRecords_('Goals', goals);
  writeRecords_('Workouts', workouts);

  var summary =
    'Seeded ' +
    tasks.length +
    ' tasks/ideas, ' +
    goals.length +
    ' debt goals, and ' +
    workouts.length +
    ' reference workouts.';
  Logger.log(summary);
  return summary;
}

// ============================================================================
// Web Push Notifications (relais Vercel /api/send-push + trigger 5 minutes)
// ============================================================================

var DEFAULT_PUSH_RELAY_URL = 'https://cadence-phi-three.vercel.app/api/send-push';
var PROP_PUSH_SUBS = 'PUSH_SUBSCRIPTIONS';
var PROP_PUSH_MORNING = 'PUSH_LAST_MORNING_DATE';
var PROP_PUSH_EVENING = 'PUSH_LAST_EVENING_DATE';
var PROP_PUSH_AGENT_IDS = 'PUSH_NOTIFIED_AGENT_IDS';

function getPushRelayUrl_() {
  var prop = PropertiesService.getScriptProperties().getProperty('PUSH_RELAY_URL');
  return (prop && String(prop).trim()) || DEFAULT_PUSH_RELAY_URL;
}

function getPushRelayToken_() {
  var prop = PropertiesService.getScriptProperties().getProperty('PUSH_SECRET');
  return (prop && String(prop).trim()) || getExpectedToken_();
}

function getPushSubscriptions_() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(PROP_PUSH_SUBS);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function savePushSubscriptions_(list) {
  var trimmed = list.slice(-10);
  PropertiesService.getScriptProperties().setProperty(PROP_PUSH_SUBS, JSON.stringify(trimmed));
}

function handlePushSubscribe_(payload) {
  var sub = payload.subscription || {};
  var endpoint = sub.endpoint ? String(sub.endpoint).trim() : '';
  var keys = sub.keys || {};
  var p256dh = keys.p256dh ? String(keys.p256dh).trim() : '';
  var auth = keys.auth ? String(keys.auth).trim() : '';

  if (!endpoint || endpoint.indexOf('https://') !== 0 || !p256dh || !auth) {
    return { ok: false, error: 'Abonnement push invalide.' };
  }

  var list = getPushSubscriptions_().filter(function (item) {
    return item && item.endpoint !== endpoint;
  });
  list.push({
    endpoint: endpoint,
    keys: { p256dh: p256dh, auth: auth },
    userAgent: payload.userAgent ? String(payload.userAgent).slice(0, 100) : '',
    updatedAt: new Date().toISOString(),
  });
  savePushSubscriptions_(list);
  return { ok: true, count: list.length };
}

function handlePushUnsubscribe_(payload) {
  var endpoint = payload.endpoint ? String(payload.endpoint).trim() : '';
  if (!endpoint) return { ok: false, error: 'Endpoint manquant.' };
  var list = getPushSubscriptions_().filter(function (item) {
    return item && item.endpoint !== endpoint;
  });
  savePushSubscriptions_(list);
  return { ok: true, count: list.length };
}

function sendWebPush_(notification) {
  var subs = getPushSubscriptions_();
  if (subs.length === 0) {
    return { ok: true, sent: 0, failed: 0 };
  }

  var relayUrl = getPushRelayUrl_();
  var token = getPushRelayToken_();
  var res = UrlFetchApp.fetch(relayUrl, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({
      token: token,
      subscriptions: subs.map(function (s) {
        return { endpoint: s.endpoint, keys: s.keys };
      }),
      notification: notification,
    }),
  });

  var code = res.getResponseCode();
  var raw = res.getContentText();
  var json = null;
  try {
    json = JSON.parse(raw);
  } catch (e) {}

  if (code < 200 || code >= 300 || !json || json.ok === false) {
    return {
      ok: false,
      error: (json && json.error) || 'Erreur relais push (HTTP ' + code + ')',
    };
  }

  if (Array.isArray(json.expiredEndpoints) && json.expiredEndpoints.length > 0) {
    var expiredSet = {};
    for (var i = 0; i < json.expiredEndpoints.length; i++) {
      expiredSet[json.expiredEndpoints[i]] = true;
    }
    var lock = LockService.getScriptLock();
    try {
      lock.waitLock(5000);
      var cleaned = getPushSubscriptions_().filter(function (item) {
        return item && !expiredSet[item.endpoint];
      });
      savePushSubscriptions_(cleaned);
    } catch (e) {
    } finally {
      try {
        lock.releaseLock();
      } catch (e) {}
    }
  }

  return json;
}

function handlePushTest_() {
  var subs = getPushSubscriptions_();
  if (subs.length === 0) {
    return { ok: false, error: 'Aucun appareil abonné. Active d’abord le bouton Push.' };
  }
  return sendWebPush_({
    title: 'Cadence — Notifications actives',
    body: 'Rappels 15 min avant RDV, mails/IA, brief 8h30 et bilan 19h00.',
    url: '/',
    tag: 'cadence-test',
  });
}

function parseTimeBlockStart_(tb) {
  var norm = normalizeTimeBlock(tb);
  if (!norm) return null;
  var part = norm.split('-')[0].trim();
  var m = part.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  var h = parseInt(m[1], 10);
  var min = parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return {
    str: (h < 10 ? '0' : '') + h + ':' + (min < 10 ? '0' : '') + min,
    minutes: h * 60 + min,
  };
}

function looksLikeMail_(text) {
  return /\b(e-?mails?|mails?|envoyer|répondre|repondre|gmail)\b/i.test(String(text || ''));
}

function getNotifiedAgentIds_() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(PROP_PUSH_AGENT_IDS);
    var parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveNotifiedAgentIds_(ids) {
  PropertiesService.getScriptProperties().setProperty(
    PROP_PUSH_AGENT_IDS,
    JSON.stringify(ids.slice(-100))
  );
}

/**
 * Exécutée automatiquement toutes les 5 minutes via setupNotificationTrigger().
 */
function checkAndSendReminders() {
  rolloverOverdueTasks_();
  syncDsRevisions_();
  if (getPushSubscriptions_().length === 0) return;

  var tz = 'Europe/Paris';
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var hour = parseInt(Utilities.formatDate(now, tz, 'H'), 10);
  var minute = parseInt(Utilities.formatDate(now, tz, 'm'), 10);
  var nowMin = hour * 60 + minute;

  var cache = CacheService.getScriptCache();
  var props = PropertiesService.getScriptProperties();

  var tasks = readSheetRows_('Tasks');
  var agentActions = readSheetRows_('AgentActions');

  var todayTotal = 0;
  var todayPending = [];
  var inboxCount = 0;
  var urgentMailCount = 0;

  for (var i = 0; i < tasks.length; i++) {
    var t = tasks[i];
    if (t.category === 'Idées') continue;
    var done = Boolean(t.completed);
    if (!done && t.priority === 'high' && looksLikeMail_(t.title)) {
      urgentMailCount++;
    }
    if (!t.date) {
      if (!done) inboxCount++;
      continue;
    }
    if (t.date === today) {
      todayTotal++;
      if (!done) todayPending.push(t);
    }
  }

  todayPending.sort(function (a, b) {
    var sa = parseTimeBlockStart_(a.time_block);
    var sb = parseTimeBlockStart_(b.time_block);
    return (sa ? sa.minutes : 9999) - (sb ? sb.minutes : 9999);
  });

  // 1. Rappel 15 min avant chaque RDV / tâche planifiée avec heure
  for (var j = 0; j < todayPending.length; j++) {
    var task = todayPending[j];
    var start = parseTimeBlockStart_(task.time_block);
    if (!start) continue;
    var diff = start.minutes - nowMin;
    if (diff >= 10 && diff <= 18) {
      var cacheKey = 'push_rem15_' + today + '_' + task.id;
      if (cache.get(cacheKey)) continue;
      var isMail = looksLikeMail_(task.title);
      var r = sendWebPush_({
        title: (isMail ? '✉️ ' : '⏰ ') + 'Dans ' + diff + ' min · ' + start.str,
        body: task.title + (task.category ? ' — ' + task.category : ''),
        url: '/',
        tag: 'cadence-task-' + task.id,
      });
      if (r.ok && r.sent > 0) {
        cache.put(cacheKey, '1', 21600);
      }
    }
  }

  // 2. Alertes mails / actions IA en attente (AgentActions)
  var notifiedIds = getNotifiedAgentIds_();
  var notifiedSet = {};
  for (var n = 0; n < notifiedIds.length; n++) notifiedSet[notifiedIds[n]] = true;

  var pendingAgents = [];
  var idsChanged = false;
  for (var a = 0; a < agentActions.length; a++) {
    var act = agentActions[a];
    if (act.status !== 'pending') continue;
    pendingAgents.push(act);
    if (notifiedSet[act.id]) continue;
    var actMail = looksLikeMail_(act.type + ' ' + act.title);
    var ar = sendWebPush_({
      title: actMail ? '✉️ Mail à valider' : '✨ Action IA à valider',
      body: act.title || 'Une action attend ta confirmation.',
      url: '/?action=inbox',
      tag: 'cadence-agent-' + act.id,
    });
    if (ar.ok && ar.sent > 0) {
      notifiedIds.push(act.id);
      notifiedSet[act.id] = true;
      idsChanged = true;
    }
  }
  if (idsChanged) saveNotifiedAgentIds_(notifiedIds);

  // 3. Brief du matin (08:30 - 08:44 Europe/Paris)
  if (nowMin >= 510 && nowMin <= 524 && props.getProperty(PROP_PUSH_MORNING) !== today) {
    var mTitle =
      todayPending.length > 0
        ? '☀️ Bonjour · ' + todayPending.length + ' tâche' + (todayPending.length > 1 ? 's' : '') + " aujourd'hui"
        : '☀️ Bonjour · ' + inboxCount + ' à planifier';
    var mParts = [];

    var todaySleepStr = formatTodaySleepForBrief_(today);
    if (todaySleepStr) {
      mParts.push(todaySleepStr + ' de sommeil');
    }

    if (todayPending.length > 0) {
      var preview = todayPending.slice(0, 2).map(function (item) {
        var st = parseTimeBlockStart_(item.time_block);
        return (st ? st.str + ' ' : '') + item.title;
      });
      mParts.push(preview.join(' · '));
    }
    if (urgentMailCount > 0) {
      mParts.push(urgentMailCount + ' mail' + (urgentMailCount > 1 ? 's' : '') + ' urgent' + (urgentMailCount > 1 ? 's' : ''));
    }
    if (todayPending.length > 0 && inboxCount > 0) {
      mParts.push(inboxCount + ' en Inbox');
    }
    if (pendingAgents.length > 0) {
      mParts.push(pendingAgents.length + ' action' + (pendingAgents.length > 1 ? 's' : '') + ' IA');
    }
    var mr = sendWebPush_({
      title: mTitle,
      body: mParts.join(' · ') || 'Bonne journée !',
      url: '/',
      tag: 'cadence-morning-' + today,
      urgency: 'normal',
    });
    if (mr.ok && mr.sent > 0) {
      props.setProperty(PROP_PUSH_MORNING, today);
    }
  }

  // 4. Bilan du soir (19:00 - 19:14 Europe/Paris)
  if (nowMin >= 1140 && nowMin <= 1154 && props.getProperty(PROP_PUSH_EVENING) !== today) {
    var eTitle = '';
    var eParts = [];
    if (todayPending.length > 0) {
      eTitle =
        '🌙 ' +
        todayPending.length +
        ' tâche' +
        (todayPending.length > 1 ? 's' : '') +
        ' restante' +
        (todayPending.length > 1 ? 's' : '') +
        ' ce soir';
      eParts.push(
        todayPending
          .slice(0, 2)
          .map(function (item) {
            return item.title;
          })
          .join(' · ')
      );
      if (pendingAgents.length > 0) {
        eParts.push(pendingAgents.length + ' action' + (pendingAgents.length > 1 ? 's' : '') + ' IA en attente');
      }
    } else if (todayTotal > 0) {
      eTitle = '🌙 Journée terminée · ' + todayTotal + '/' + todayTotal;
      eParts.push('Toutes tes tâches du jour sont cochées.');
    } else if (urgentMailCount > 0 || pendingAgents.length > 0) {
      eTitle = '🌙 Petit rappel du soir';
      if (urgentMailCount > 0) {
        eParts.push(urgentMailCount + ' mail' + (urgentMailCount > 1 ? 's' : '') + ' urgent' + (urgentMailCount > 1 ? 's' : ''));
      }
      if (pendingAgents.length > 0) {
        eParts.push(pendingAgents.length + ' action' + (pendingAgents.length > 1 ? 's' : '') + ' IA');
      }
    }

    if (eTitle) {
      var er = sendWebPush_({
        title: eTitle,
        body: eParts.join(' · '),
        url: '/',
        tag: 'cadence-evening-' + today,
        urgency: 'normal',
      });
      if (er.ok && er.sent > 0) {
        props.setProperty(PROP_PUSH_EVENING, today);
      }
    } else {
      props.setProperty(PROP_PUSH_EVENING, today);
    }
  }
}

/**
 * À exécuter UNE SEULE FOIS dans l'éditeur Apps Script pour activer les rappels toutes les 5 min.
 */
function setupNotificationTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'checkAndSendReminders') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('checkAndSendReminders').timeBased().everyMinutes(5).create();
  var msg = 'Déclencheur checkAndSendReminders créé (toutes les 5 minutes).';
  Logger.log(msg);
  return msg;
}

function removeNotificationTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  var removed = 0;
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'checkAndSendReminders') {
      ScriptApp.deleteTrigger(triggers[i]);
      removed++;
    }
  }
  var msg = removed + ' déclencheur(s) supprimé(s).';
  Logger.log(msg);
  return msg;
}

// ============================================================================
// Report automatique des tâches non terminées au lendemain (créneau le plus libre)
// ============================================================================

function parseTimeBlockInterval_(tb) {
  var norm = normalizeTimeBlock(tb);
  if (!norm) return null;
  var re = /(\d{1,2})\s*[:hH]\s*(\d{2})?/g;
  var matches = [];
  var m;
  while ((m = re.exec(norm)) !== null) {
    matches.push(m);
  }
  if (matches.length === 0) return null;

  var startH = parseInt(matches[0][1], 10);
  var startM = matches[0][2] ? parseInt(matches[0][2], 10) : 0;
  if (isNaN(startH) || isNaN(startM) || startH > 23 || startM > 59) return null;
  var start = startH * 60 + startM;

  var duration = 60;
  if (matches.length >= 2) {
    var endH = parseInt(matches[1][1], 10);
    var endM = matches[1][2] ? parseInt(matches[1][2], 10) : 0;
    if (!isNaN(endH) && !isNaN(endM) && endH <= 24 && endM <= 59) {
      var rawEnd = endH * 60 + endM;
      if (rawEnd > start) {
        duration = Math.max(15, Math.min(240, rawEnd - start));
      }
    }
  }
  return {
    start: start,
    end: Math.min(24 * 60, start + duration),
    duration: duration,
  };
}

function formatMinutesAsTime_(mins) {
  var clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  var h = Math.floor(clamped / 60);
  var m = clamped % 60;
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

function findLargestGapInWindow_(occupied, durationMin, windowStart, windowEnd) {
  if (windowEnd - windowStart < durationMin) return null;
  var clipped = [];
  for (var i = 0; i < occupied.length; i++) {
    var s = Math.max(windowStart, occupied[i].start);
    var e = Math.min(windowEnd, occupied[i].end);
    if (e > s) clipped.push({ start: s, end: e });
  }
  clipped.sort(function (a, b) {
    return a.start - b.start || a.end - b.end;
  });

  var merged = [];
  for (var j = 0; j < clipped.length; j++) {
    var last = merged.length > 0 ? merged[merged.length - 1] : null;
    if (!last || clipped[j].start > last.end) {
      merged.push({ start: clipped[j].start, end: clipped[j].end });
    } else if (clipped[j].end > last.end) {
      last.end = clipped[j].end;
    }
  }

  var gaps = [];
  var cursor = windowStart;
  for (var k = 0; k < merged.length; k++) {
    if (merged[k].start > cursor) {
      gaps.push({
        start: cursor,
        end: merged[k].start,
        length: merged[k].start - cursor,
        afterTask: cursor > windowStart,
      });
    }
    if (merged[k].end > cursor) cursor = merged[k].end;
  }
  if (windowEnd > cursor) {
    gaps.push({
      start: cursor,
      end: windowEnd,
      length: windowEnd - cursor,
      afterTask: cursor > windowStart,
    });
  }

  var best = null;
  for (var g = 0; g < gaps.length; g++) {
    if (gaps[g].length < durationMin) continue;
    if (!best || gaps[g].length > best.length || (gaps[g].length === best.length && gaps[g].start < best.start)) {
      best = gaps[g];
    }
  }
  if (!best) return null;

  var start = best.start;
  if (best.afterTask && best.length >= durationMin + 15) {
    start = best.start + 15;
  }
  var rounded = Math.ceil(start / 15) * 15;
  if (rounded + durationMin <= best.end) {
    start = rounded;
  }
  var end = start + durationMin;
  return {
    start: start,
    end: end,
    formatted: formatMinutesAsTime_(start) + ' - ' + formatMinutesAsTime_(end),
  };
}

function findMostAvailableSlot_(occupied, durationMin, nowMinutes) {
  var DAY_START = 8 * 60 + 30;
  var DAY_END = 21 * 60 + 30;
  var safeDur = Math.max(15, Math.min(240, durationMin || 60));
  var preferredStart =
    typeof nowMinutes === 'number'
      ? Math.max(DAY_START, Math.ceil(nowMinutes / 15) * 15)
      : DAY_START;

  if (preferredStart < DAY_END) {
    var slot = findLargestGapInWindow_(occupied, safeDur, preferredStart, DAY_END);
    if (slot) return slot;
  }
  if (preferredStart > DAY_START) {
    return findLargestGapInWindow_(occupied, safeDur, DAY_START, DAY_END);
  }
  return null;
}

function rolloverOverdueTasks_() {
  var tz = 'Europe/Paris';
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var tasks = readSheetRows_('Tasks');

  var overdue = [];
  var occupied = [];
  var existingIds = {};
  for (var idx0 = 0; idx0 < tasks.length; idx0++) {
    existingIds[String(tasks[idx0].id || '')] = true;
  }

  for (var i = 0; i < tasks.length; i++) {
    var t = tasks[i];
    if (t.category === 'Idées' || Boolean(t.completed)) continue;
    var d = String(t.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    if (d < today) {
      // Ne pas reporter une révision DS si le partiel est passé ou si aujourd'hui a déjà sa révision
      var dsMatch = String(t.id || '').match(/^ds-rev-(\d{4}-\d{2}-\d{2})-(.+)-\d{4}-\d{2}-\d{2}$/);
      if (dsMatch) {
        var examDate = dsMatch[1];
        var examSlug = dsMatch[2];
        if (today >= examDate || existingIds['ds-rev-' + examDate + '-' + examSlug + '-' + today]) {
          continue;
        }
      }
      overdue.push(t);
    } else if (d === today) {
      var iv = parseTimeBlockInterval_(t.time_block);
      if (iv) occupied.push({ start: iv.start, end: iv.end });
    }
  }

  if (overdue.length === 0) return 0;

  // Include today's Pronote classes so overdue tasks never collide with real classes
  var todaySchedule = getScheduleEvents_(false);
  for (var sc = 0; sc < todaySchedule.length; sc++) {
    var ev = todaySchedule[sc];
    if (ev.date !== today || ev.cancelled) continue;
    var evIv = parseTimeBlockInterval_(ev.time_block);
    if (evIv) occupied.push({ start: evIv.start, end: evIv.end });
  }

  var prioRank = function (p) {
    return p === 'high' ? 0 : p === 'medium' ? 1 : 2;
  };
  overdue.sort(function (a, b) {
    var pr = prioRank(a.priority) - prioRank(b.priority);
    if (pr !== 0) return pr;
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return String(a.time_block || '').localeCompare(String(b.time_block || ''));
  });

  var nowMin =
    parseInt(Utilities.formatDate(now, tz, 'H'), 10) * 60 +
    parseInt(Utilities.formatDate(now, tz, 'm'), 10);
  var nowIso = now.toISOString();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var sheet = ensureSheet_('Tasks');
    for (var j = 0; j < overdue.length; j++) {
      var item = overdue[j];
      var orig = parseTimeBlockInterval_(item.time_block);
      var duration = orig ? orig.duration : 60;
      var slot = findMostAvailableSlot_(occupied, duration, nowMin);
      if (slot) {
        occupied.push({ start: slot.start, end: slot.end });
      }
      var updated = {
        id: item.id,
        title: item.title,
        date: today,
        time_block: slot ? slot.formatted : '',
        priority: item.priority || 'medium',
        category: item.category || 'Perso',
        goal_id: item.goal_id || '',
        completed: false,
        completed_at: '',
        notes: item.notes || '',
        created_at: item.created_at || nowIso,
        updated_at: nowIso,
      };
      upsertRecordById_(sheet, 'Tasks', updated);
    }
    return overdue.length;
  } catch (e) {
    return 0;
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {}
  }
}

// ============================================================================
// Emploi du temps Pronote / Hyperplanning (iCal .ics -> Europe/Paris)
// ============================================================================

function unescapeIcsText_(str) {
  return String(str || '')
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateTime_(rawValue, tz) {
  var val = String(rawValue || '').trim();
  // Format UTC: 20261201T070000Z or local: 20261201T080000
  var m = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!m) return null;
  var year = parseInt(m[1], 10);
  var month = parseInt(m[2], 10) - 1;
  var day = parseInt(m[3], 10);
  var hour = parseInt(m[4], 10);
  var min = parseInt(m[5], 10);
  var sec = parseInt(m[6], 10);
  var isUtc = Boolean(m[7]);

  if (isUtc) {
    var dUtc = new Date(Date.UTC(year, month, day, hour, min, sec));
    return {
      date: Utilities.formatDate(dUtc, tz, 'yyyy-MM-dd'),
      time: Utilities.formatDate(dUtc, tz, 'HH:mm'),
    };
  }
  return {
    date: m[1] + '-' + m[2] + '-' + m[3],
    time: m[4] + ':' + m[5],
  };
}

function normalizeCourseType_(rawType) {
  var s = String(rawType || '').trim();
  if (!s) return '';
  var upper = s.toUpperCase();
  if (upper.indexOf('DS') === 0 || upper.indexOf('EXAM') !== -1 || upper.indexOf('EVAL') !== -1) return 'DS';
  if (upper.indexOf('TP') === 0) return 'TP';
  if (upper.indexOf('TD') === 0) return 'TD';
  if (upper.indexOf('CM') === 0 || upper.indexOf('COURS') === 0) return 'CM';
  if (upper.indexOf('SAE') !== -1 || upper.indexOf('SAÉ') !== -1) return 'SAÉ';
  return s.split('_')[0].slice(0, 12);
}

function parseIcsSchedule_(icsText, minDateKey, maxDateKey) {
  var tz = 'Europe/Paris';
  // RFC 5545 line unfolding
  var unfolded = String(icsText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '');

  var chunks = unfolded.split('BEGIN:VEVENT');
  var events = [];
  var seen = {};

  for (var i = 1; i < chunks.length; i++) {
    var block = chunks[i].split('END:VEVENT')[0];
    var lines = block.split('\n');
    var props = {};

    for (var l = 0; l < lines.length; l++) {
      var line = lines[l];
      if (!line) continue;
      var colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      var keyPart = line.slice(0, colonIdx).toUpperCase();
      var baseKey = keyPart.split(';')[0];
      var valPart = line.slice(colonIdx + 1);
      if (baseKey === 'DTSTART' || baseKey === 'DTEND' || baseKey === 'UID' || baseKey === 'SUMMARY' || baseKey === 'LOCATION' || baseKey === 'DESCRIPTION' || baseKey === 'STATUS') {
        props[baseKey] = valPart;
      }
    }

    var startInfo = parseIcsDateTime_(props.DTSTART, tz);
    var endInfo = parseIcsDateTime_(props.DTEND, tz);
    if (!startInfo || !endInfo) continue;
    if (minDateKey && startInfo.date < minDateKey) continue;
    if (maxDateKey && startInfo.date > maxDateKey) continue;

    var summary = unescapeIcsText_(props.SUMMARY);
    var location = unescapeIcsText_(props.LOCATION);
    var desc = unescapeIcsText_(props.DESCRIPTION);

    var subject = '';
    var rawType = '';
    var teacher = '';
    if (desc) {
      var descLines = desc.split('\n');
      for (var d = 0; d < descLines.length; d++) {
        var dl = descLines[d].trim();
        if (dl.indexOf('Matière :') === 0) subject = dl.slice(9).trim();
        else if (dl.indexOf('Type :') === 0) rawType = dl.slice(6).trim();
        else if (dl.indexOf('Enseignants :') === 0) teacher = dl.slice(13).trim();
        else if (dl.indexOf('Enseignant :') === 0) teacher = dl.slice(12).trim();
        else if (!location && dl.indexOf('Salle :') === 0) location = dl.slice(7).trim();
      }
    }

    var title = subject || (summary ? summary.split(' - ')[0].trim() : 'Cours');
    if (!rawType && summary) {
      var parts = summary.split(' - ');
      if (parts.length >= 2) rawType = parts[1].trim();
    }

    var cancelled =
      String(props.STATUS || '').toUpperCase() === 'CANCELLED' ||
      /annul[eé]/i.test(summary) ||
      /annul[eé]/i.test(desc);

    var uid = String(props.UID || '').trim();
    var id = uid
      ? 'ics-' + uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) + '-' + startInfo.date + '-' + startInfo.time.replace(':', '')
      : 'ics-' + startInfo.date + '-' + startInfo.time.replace(':', '') + '-' + i;

    if (seen[id]) continue;
    seen[id] = true;

    events.push({
      id: id,
      date: startInfo.date,
      start: startInfo.time,
      end: endInfo.time,
      time_block: startInfo.time + ' - ' + endInfo.time,
      title: title,
      subject: subject || title,
      course_type: normalizeCourseType_(rawType),
      location: location,
      teacher: teacher,
      cancelled: cancelled,
    });
  }

  events.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.start < b.start ? -1 : a.start > b.start ? 1 : 0;
  });
  return events;
}

function getScheduleEvents_(forceRefresh) {
  var icsUrl = PropertiesService.getScriptProperties().getProperty('PRONOTE_ICS_URL');
  if (!icsUrl || !String(icsUrl).trim()) return [];

  var cache = CacheService.getScriptCache();
  var cacheKey = 'pronote_schedule_v1';
  if (!forceRefresh) {
    try {
      var cached = cache.get(cacheKey);
      if (cached) {
        var parsedCache = JSON.parse(cached);
        if (Array.isArray(parsedCache)) return parsedCache;
      }
    } catch (e) {}
  }

  try {
    var res = UrlFetchApp.fetch(String(icsUrl).trim(), {
      method: 'get',
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() < 200 || res.getResponseCode() >= 300) {
      return [];
    }
    var tz = 'Europe/Paris';
    var now = new Date();
    var minDate = Utilities.formatDate(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), tz, 'yyyy-MM-dd');
    var maxDate = Utilities.formatDate(new Date(now.getTime() + 45 * 24 * 60 * 60 * 1000), tz, 'yyyy-MM-dd');
    var events = parseIcsSchedule_(res.getContentText('UTF-8'), minDate, maxDate);
    try {
      var serialized = JSON.stringify(events);
      if (serialized.length < 95000) {
        cache.put(cacheKey, serialized, 900); // 15 minutes
      }
    } catch (e) {}
    return events;
  } catch (e) {
    return [];
  }
}

// ============================================================================
// Planification automatique des révisions DS (tous les jours de J-14 à J-1)
// ============================================================================

function addDaysToDateKey_(dateKey, deltaDays) {
  var parts = String(dateKey || '').split('-');
  if (parts.length !== 3) return '';
  var d = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0));
  d.setUTCDate(d.getUTCDate() + deltaDays);
  var y = d.getUTCFullYear();
  var m = d.getUTCMonth() + 1;
  var day = d.getUTCDate();
  return y + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

function diffDaysDateKeys_(fromKey, toKey) {
  var p1 = String(fromKey || '').split('-');
  var p2 = String(toKey || '').split('-');
  if (p1.length !== 3 || p2.length !== 3) return 0;
  var d1 = Date.UTC(parseInt(p1[0], 10), parseInt(p1[1], 10) - 1, parseInt(p1[2], 10));
  var d2 = Date.UTC(parseInt(p2[0], 10), parseInt(p2[1], 10) - 1, parseInt(p2[2], 10));
  return Math.round((d2 - d1) / (24 * 60 * 60 * 1000));
}

function slugifySubject_(str) {
  return stripAccentsLower_(str)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'ds';
}

function syncDsRevisions_() {
  var events = getScheduleEvents_(false);
  if (!events || events.length === 0) return 0;

  var tz = 'Europe/Paris';
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var nowMin =
    parseInt(Utilities.formatDate(now, tz, 'H'), 10) * 60 +
    parseInt(Utilities.formatDate(now, tz, 'm'), 10);

  // Collecter les DS uniques à venir (par date + matière)
  var dsList = [];
  var dsSeen = {};
  for (var i = 0; i < events.length; i++) {
    var ev = events[i];
    if (ev.cancelled) continue;
    if (ev.course_type !== 'DS') continue;
    if (!ev.date || ev.date <= today) continue;
    var subject = String(ev.subject || ev.title || 'Partiel').trim();
    var slug = slugifySubject_(subject);
    var dsKey = ev.date + ':' + slug;
    if (dsSeen[dsKey]) continue;
    dsSeen[dsKey] = true;
    dsList.push({
      examDate: ev.date,
      subject: subject,
      slug: slug,
      timeBlock: ev.time_block || '',
      location: ev.location || '',
    });
  }

  if (dsList.length === 0) return 0;

  var tasks = readSheetRows_('Tasks');
  var existingIds = {};
  var occupiedByDate = {};

  for (var tIdx = 0; tIdx < tasks.length; tIdx++) {
    var tk = tasks[tIdx];
    existingIds[String(tk.id || '')] = true;
    if (!tk.date || tk.completed || tk.category === 'Idées') continue;
    var tkIv = parseTimeBlockInterval_(tk.time_block);
    if (tkIv) {
      if (!occupiedByDate[tk.date]) occupiedByDate[tk.date] = [];
      occupiedByDate[tk.date].push({ start: tkIv.start, end: tkIv.end });
    }
  }

  for (var eIdx = 0; eIdx < events.length; eIdx++) {
    var ce = events[eIdx];
    if (ce.cancelled || !ce.date) continue;
    var ceIv = parseTimeBlockInterval_(ce.time_block);
    if (ceIv) {
      if (!occupiedByDate[ce.date]) occupiedByDate[ce.date] = [];
      occupiedByDate[ce.date].push({ start: ceIv.start, end: ceIv.end });
    }
  }

  var toCreate = [];
  var nowIso = now.toISOString();

  for (var dIdx = 0; dIdx < dsList.length; dIdx++) {
    var ds = dsList[dIdx];
    var startDay = addDaysToDateKey_(ds.examDate, -14);
    if (startDay < today) startDay = today;
    var endDay = addDaysToDateKey_(ds.examDate, -1);

    var cursor = startDay;
    while (cursor && cursor <= endDay) {
      var taskId = 'ds-rev-' + ds.examDate + '-' + ds.slug + '-' + cursor;
      if (!existingIds[taskId]) {
        if (!occupiedByDate[cursor]) occupiedByDate[cursor] = [];
        var minStart = cursor === today ? nowMin : undefined;
        var slot = findMostAvailableSlot_(occupiedByDate[cursor], 60, minStart);
        if (slot) {
          occupiedByDate[cursor].push({ start: slot.start, end: slot.end });
        }
        var daysLeft = diffDaysDateKeys_(cursor, ds.examDate);
        toCreate.push({
          id: taskId,
          title: 'Révisions DS : ' + ds.subject + ' (J-' + daysLeft + ')',
          date: cursor,
          time_block: slot ? slot.formatted : '',
          priority: 'high',
          category: 'Études',
          goal_id: '',
          completed: false,
          completed_at: '',
          notes:
            'Partiel le ' +
            ds.examDate +
            (ds.timeBlock ? ' (' + ds.timeBlock + ')' : '') +
            (ds.location ? ' · ' + ds.location : ''),
          created_at: nowIso,
          updated_at: nowIso,
        });
        existingIds[taskId] = true;
      }
      cursor = addDaysToDateKey_(cursor, 1);
    }
  }

  if (toCreate.length === 0) return 0;

    var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var sheet = ensureSheet_('Tasks');
    for (var cIdx = 0; cIdx < toCreate.length; cIdx++) {
      upsertRecordById_(sheet, 'Tasks', toCreate[cIdx]);
    }
    return toCreate.length;
  } catch (e) {
    return 0;
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {}
  }
}

// ============================================================================
// Apple Santé (Raccourcis iOS -> HealthCheckins)
// ============================================================================

function parseLocaleFloat_(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return isFinite(val) ? val : null;
  var cleaned = String(val).trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return null;
  var num = Number(cleaned);
  return isFinite(num) ? num : null;
}

function handleLogHealth_(payload) {
  var dateStr = payload.date ? toDateStr_(payload.date) : '';
  if (!dateStr) dateStr = formatDateToday_();

  var existingRows = readSheetRows_('HealthCheckins');
  var existing = null;
  for (var i = 0; i < existingRows.length; i++) {
    if (existingRows[i].date === dateStr) {
      existing = existingRows[i];
      break;
    }
  }

  var nowIso = new Date().toISOString();
  var parsedSleep =
    payload.sleep_hours !== undefined ? parseLocaleFloat_(payload.sleep_hours) : null;
  var parsedSteps = payload.steps !== undefined ? parseLocaleFloat_(payload.steps) : null;
  var parsedEnergy =
    payload.energy_score !== undefined ? parseLocaleFloat_(payload.energy_score) : null;

  var record = {
    id: (existing && existing.id) || 'health-' + dateStr,
    date: dateStr,
    sleep_hours:
      parsedSleep !== null
        ? Math.round(Math.max(0, parsedSleep) * 100) / 100
        : existing && existing.sleep_hours !== ''
          ? existing.sleep_hours
          : '',
    steps:
      parsedSteps !== null
        ? Math.round(Math.max(0, parsedSteps))
        : existing && existing.steps !== ''
          ? existing.steps
          : '',
    status_tag:
      payload.status_tag !== undefined
        ? String(payload.status_tag || '').trim()
        : (existing && existing.status_tag) || '',
    energy_score:
      parsedEnergy !== null
        ? Math.max(1, Math.min(5, Math.round(parsedEnergy)))
        : existing && existing.energy_score !== ''
          ? existing.energy_score
          : '',
    notes:
      payload.notes !== undefined
        ? String(payload.notes || '').trim()
        : (existing && existing.notes) || '',
    updated_at: nowIso,
  };

  upsertRecordById_(ensureSheet_('HealthCheckins'), 'HealthCheckins', record);
  return { ok: true, action: 'log_health', record: record };
}

function formatTodaySleepForBrief_(todayKey) {
  var rows = readSheetRows_('HealthCheckins');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].date === todayKey) {
      var h = Number(rows[i].sleep_hours);
      if (isFinite(h) && h > 0) {
        var mins = Math.round(h * 60);
        var hh = Math.floor(mins / 60);
        var mm = mins % 60;
        return mm === 0 ? hh + 'h' : hh + 'h' + (mm < 10 ? '0' : '') + mm;
      }
    }
  }
  return '';
}
