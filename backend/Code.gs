/**
 * Cadence PWA — Google Apps Script REST Backend
 *
 * Onglets gérés : Tasks, Workouts, Goals, HealthCheckins, AgentActions
 *
 * Configuration recommandée :
 * 1. Exécuter `setupSheets()` une fois depuis l'éditeur Apps Script.
 * 2. Définir la propriété de script `API_TOKEN` (Paramètres du projet > Propriétés du script)
 *    ou modifier FALLBACK_API_TOKEN ci-dessous.
 * 3. Déployer > Nouveau déploiement > Application Web :
 *    - Exécuter en tant que : Moi
 *    - Qui a accès : Tout le monde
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

/**
 * Crée les 5 onglets et leurs colonnes s'ils n'existent pas encore.
 */
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetNames = Object.keys(SHEET_SCHEMAS);

  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var headers = SHEET_SCHEMAS[name];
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
        .setBackground('#141821')
        .setFontColor('#FFFFFF');
    }

    // Format text-sensitive columns (date, time_block, exercises_json, payload_json) as plain text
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

  if (val instanceof Date) {
    var tz = Session.getScriptTimeZone() || 'Europe/Paris';
    if (header === 'date' || header === 'deadline') {
      return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
    }
    return val.toISOString();
  }

  if (header === 'completed') {
    if (typeof val === 'boolean') return val;
    return String(val).toLowerCase() === 'true';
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

  for (var r = 0; r < values.length; r++) {
    var rowArr = values[r];
    var obj = {};
    var hasId = false;

    for (var c = 0; c < rawHeaders.length; c++) {
      var key = String(rawHeaders[c] || '').trim();
      if (!key) continue;
      var normalized = normalizeCellValue_(key, rowArr[c]);
      obj[key] = normalized;
      if (key === 'id' && String(normalized).trim() !== '') {
        hasId = true;
      }
    }

    if (hasId) {
      rows.push(obj);
    }
  }

  return rows;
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
        service: 'Cadence Apps Script',
        timestamp: new Date().toISOString(),
      });
    }

    if (action === 'bootstrap') {
      var data = {};
      var names = Object.keys(SHEET_SCHEMAS);
      for (var i = 0; i < names.length; i++) {
        data[names[i]] = readSheetRows_(names[i]);
      }
      return jsonResponse_({
        ok: true,
        data: data,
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
      return i + 2; // 1-based sheet row index
    }
  }
  return -1;
}

function toSheetCell_(header, val) {
  if (val === null || val === undefined) return '';
  if (
    header === 'id' ||
    header === 'date' ||
    header === 'time_block' ||
    header === 'deadline' ||
    header === 'exercises_json' ||
    header === 'payload_json'
  ) {
    return String(val);
  }
  return val;
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    if (!isTokenValid_(payload.token)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized: invalid token' });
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

      var rowIndex = findRowIndexById_(sheet, idColIndex, entityId);

      if (opItem.op === 'delete') {
        if (rowIndex > 1) {
          sheet.deleteRow(rowIndex);
        }
        processed++;
        continue;
      }

      // upsert
      var rowValues = [];
      for (var c = 0; c < headers.length; c++) {
        var h = headers[c];
        rowValues.push(toSheetCell_(h, data[h]));
      }

      if (rowIndex > 1) {
        sheet.getRange(rowIndex, 1, 1, headers.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      processed++;
    }

    return jsonResponse_({
      ok: true,
      processed: processed,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (releaseErr) {}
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
    // Études
    makeTask_('task-etudes-1', "Envoyer le compte rendu d'ESE Info Python (antenne GRAVES)", 'Études', 'high', today),
    makeTask_('task-etudes-2', "Mail à Bouter pour Uppsala à propos de l'agreement avec l'Université de Bordeaux", 'Études', 'high', today),
    makeTask_('task-etudes-3', "Envoyer des mails aux masters auxquels je suis censé être inéligible (ECTS) pour confirmer si c'est vraiment mort", 'Études', 'high', today),
    makeTask_('task-etudes-4', 'Révisions de Maths', 'Études', 'medium', today),
    makeTask_('task-etudes-5', 'Aller au CMI', 'Études', 'medium', today),

    // Carrière
    makeTask_('task-carriere-1', 'Finaliser le stage', 'Carrière', 'high', today),
    makeTask_('task-carriere-2', 'Trouver un taff (Leclerc, Intermarché, intérim, EHPAD pour le truc de Pierre, boulangerie)', 'Carrière', 'high', today),
    makeTask_('task-carriere-3', "Regarder le programme V.I.E pour un métier à l'étranger", 'Carrière', 'low', today),

    // Admin & Finances
    makeTask_('task-admin-1', 'Virement à Didi : 36 € (raclette)', 'Admin & Finances', 'high', today),
    makeTask_('task-admin-2', 'Passer à la banque', 'Admin & Finances', 'medium', today),
    makeTask_('task-admin-3', 'Faire les papiers du permis', 'Admin & Finances', 'medium', today),
    makeTask_('task-admin-4', 'Vendre habits et lisseur sur Vinted', 'Admin & Finances', 'low', today),
    makeTask_('task-admin-5', "Se renseigner sur l'investissement", 'Admin & Finances', 'low', today),

    // Perso
    makeTask_('task-perso-1', 'Cadeaux de Noël', 'Perso', 'high', today),
    makeTask_('task-perso-2', 'Aller se faire tester', 'Perso', 'high', today),
    makeTask_('task-perso-3', 'Préparer le voyage Asie été 2027', 'Perso', 'low', today),

    // Boîte à idées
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
