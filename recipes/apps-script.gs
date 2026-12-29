/**
 * Vegan Community Recipes
 *
 * Paste this file into the Apps Script project bound to
 * "Vegan Community Recipes submissions", then run setupCommunityRecipes
 * once and approve the requested permissions.
 *
 * Anyone can submit the form. A submission stays off the public recipe list
 * until an administrator sets Status to Approved.
 */

const REVIEW_SPREADSHEET_ID = '1IfavcR1f1vAGGLgbQRqF15UDfj3pRKwL0aEG8GKwF0o';
const PUBLIC_SPREADSHEET_ID = '1mf9xCqjSVVbJnFvXZ9w54ZnRT395iFuDymoqBWej7zs';
const PUBLIC_SHEET_NAME = 'Published';
const FORM_TITLE = 'Submit a vegan community recipe';
const RESPONSES_SHEET_NAME = 'Form Responses';
const SETUP_SHEET_NAME = 'Setup';
const TIME_ZONE = 'America/Chicago';

const STATUS_PENDING = 'Pending';
const STATUS_APPROVED = 'Approved';
const STATUS_REJECTED = 'Rejected';
const REVIEW_HEADERS = [
  'Status',
  'Reviewer',
  'Review notes',
  'Published ID',
  'Published at',
];
const PUBLIC_HEADERS = [
  'Published ID',
  'Title',
  'Ingredients',
  'Steps',
  'Credit',
  'Published at',
];

const QUESTIONS = {
  title: 'Recipe title',
  ingredients: 'Ingredients',
  steps: 'Steps',
  credit: 'Name to show',
  email: 'Your email',
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Community recipes')
    .addItem('Publish approved recipes', 'publishApprovedRecipes')
    .addItem('Finish setup', 'setupCommunityRecipes')
    .addToUi();
}

function setupCommunityRecipes() {
  const ss = SpreadsheetApp.getActive();
  if (ss.getId() !== REVIEW_SPREADSHEET_ID) {
    throw new Error('Run setup from the private recipe review sheet.');
  }
  ss.setSpreadsheetTimeZone(TIME_ZONE);

  const form = getOrCreateForm_(ss);
  form.setTitle(FORM_TITLE);
  form.setDescription(
    'Share a vegan recipe. An administrator reviews each submission before it appears on the public recipe page. A name is optional.'
  );
  form.setConfirmationMessage(
    'Thanks. Your recipe was submitted and will appear on the recipe page after an administrator reviews it.'
  );
  form.setCollectEmail(false);
  form.setLimitOneResponsePerUser(false);
  form.setAllowResponseEdits(false);
  form.setShowLinkToRespondAgain(false);
  form.setPublishingSummary(false);
  form.setAcceptingResponses(true);
  if (!form.isPublished()) {
    form.setPublished(true);
  }

  ensureQuestions_(form);
  if (!formIsLinkedTo_(form, ss.getId())) {
    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  }

  const publicFile = DriveApp.getFileById(PUBLIC_SPREADSHEET_ID);
  publicFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  const responses = waitForResponsesSheet_(ss);
  ensureReviewColumns_(responses);
  writeSetupSheet_(ss, form);
  installTriggers_();
  SpreadsheetApp.flush();

  const url = form.getPublishedUrl();
  Logger.log('Published form: ' + url);
  try {
    SpreadsheetApp.getUi().alert('Setup finished.\n\nForm: ' + url);
  } catch (err) {
    Logger.log('Setup finished. Form: ' + url);
  }
}

function onFormSubmitMarkPending(e) {
  const sheet = e && e.range ? e.range.getSheet() : getResponsesSheet_();
  const row = e && e.range ? e.range.getRow() : sheet.getLastRow();
  ensureReviewColumns_(sheet);
  const headers = headerMap_(sheet);
  const statusCell = sheet.getRange(row, headers.Status);
  if (!String(statusCell.getValue()).trim()) {
    statusCell.setValue(STATUS_PENDING);
  }
}

function onReviewEdit(e) {
  if (!e || !e.range) return;
  const sheet = e.range.getSheet();
  if (sheet.getName() === SETUP_SHEET_NAME) return;
  const headers = headerMap_(sheet);
  if (!headers.Status) return;
  const startCol = e.range.getColumn();
  const endCol = startCol + e.range.getNumColumns() - 1;
  if (headers.Status < startCol || headers.Status > endCol) return;
  publishApprovedRecipes();
}

function publishApprovedRecipes() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) {
    throw new Error('Could not lock the review sheet.');
  }

  try {
    const sheet = getResponsesSheet_();
    ensureReviewColumns_(sheet);
    const headers = headerMap_(sheet);
    const lastRow = sheet.getLastRow();
    const published = [];

    if (lastRow >= 2) {
      const width = sheet.getLastColumn();
      const values = sheet.getRange(2, 1, lastRow - 1, width).getValues();

      values.forEach((row, index) => {
        const rowNumber = index + 2;
        const status = String(row[headers.Status - 1] || '').trim();

        if (!status) {
          sheet.getRange(rowNumber, headers.Status).setValue(STATUS_PENDING);
          return;
        }

        if (status !== STATUS_APPROVED) {
          if (String(row[headers['Published ID'] - 1] || '').trim()) {
            sheet.getRange(rowNumber, headers['Published ID']).setValue('');
            sheet.getRange(rowNumber, headers['Published at']).setValue('');
          }
          return;
        }

        const title = String(row[headers[QUESTIONS.title] - 1] || '').trim();
        const ingredients = String(row[headers[QUESTIONS.ingredients] - 1] || '').trim();
        const steps = String(row[headers[QUESTIONS.steps] - 1] || '').trim();
        const credit = String(row[headers[QUESTIONS.credit] - 1] || '').trim();

        if (!title || !ingredients || !steps) {
          sheet
            .getRange(rowNumber, headers['Review notes'])
            .setValue('Missing recipe title, ingredients, or steps.');
          return;
        }

        let publishedId = String(row[headers['Published ID'] - 1] || '').trim();
        let publishedAt = row[headers['Published at'] - 1];
        if (!publishedId) {
          publishedId = Utilities.getUuid();
          publishedAt = new Date();
          sheet.getRange(rowNumber, headers['Published ID']).setValue(publishedId);
          sheet.getRange(rowNumber, headers['Published at']).setValue(publishedAt);
        }

        published.push([publishedId, title, ingredients, steps, credit, publishedAt || new Date()]);
      });
    }

    writePublicRecipes_(published);
  } finally {
    lock.releaseLock();
  }
}

function writePublicRecipes_(rows) {
  const ss = SpreadsheetApp.openById(PUBLIC_SPREADSHEET_ID);
  let sheet = ss.getSheetByName(PUBLIC_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(PUBLIC_SHEET_NAME);
  sheet.clear();
  sheet.getRange(1, 1, 1, PUBLIC_HEADERS.length).setValues([PUBLIC_HEADERS]);
  if (rows.length) {
    sheet.getRange(2, 1, rows.length, PUBLIC_HEADERS.length).setValues(rows);
  }
  sheet.setFrozenRows(1);
}

function formIsLinkedTo_(form, spreadsheetId) {
  try {
    return (
      form.getDestinationType() === FormApp.DestinationType.SPREADSHEET &&
      form.getDestinationId() === spreadsheetId
    );
  } catch (err) {
    return false;
  }
}

function getOrCreateForm_(ss) {
  const storedId = PropertiesService.getDocumentProperties().getProperty('formId');
  if (storedId) {
    return FormApp.openById(storedId);
  }

  const form = FormApp.create(FORM_TITLE);
  PropertiesService.getDocumentProperties().setProperty('formId', form.getId());
  return form;
}

function ensureQuestions_(form) {
  const items = form.getItems();
  if (items.length) {
    items.forEach((item) => {
      if (item.getTitle() === QUESTIONS.ingredients && item.getType() === FormApp.ItemType.PARAGRAPH_TEXT) {
        item.asParagraphTextItem().setHelpText('List each ingredient on its own line.');
      }
      if (item.getTitle() === QUESTIONS.steps && item.getType() === FormApp.ItemType.PARAGRAPH_TEXT) {
        item.asParagraphTextItem().setHelpText('Write the steps in order, one step per line.');
      }
      if (item.getTitle() === QUESTIONS.credit && item.getType() === FormApp.ItemType.TEXT) {
        item
          .asTextItem()
          .setRequired(false)
          .setHelpText('Optional. Leave this blank to publish the recipe without a name.');
      }
      if (item.getTitle() === QUESTIONS.email && item.getType() === FormApp.ItemType.TEXT) {
        item.asTextItem().setHelpText('Kept private. Used only if an administrator needs to follow up.');
      }
    });
    return;
  }

  form.addTextItem().setTitle(QUESTIONS.title).setRequired(true);

  form
    .addParagraphTextItem()
    .setTitle(QUESTIONS.ingredients)
    .setHelpText('List each ingredient on its own line.')
    .setRequired(true);

  form
    .addParagraphTextItem()
    .setTitle(QUESTIONS.steps)
    .setHelpText('Write the steps in order, one step per line.')
    .setRequired(true);

  form
    .addTextItem()
    .setTitle(QUESTIONS.credit)
    .setHelpText('Optional. Leave this blank to publish the recipe without a name.')
    .setRequired(false);

  const emailItem = form.addTextItem().setTitle(QUESTIONS.email).setRequired(true);
  emailItem.setHelpText('Kept private. Used only if an administrator needs to follow up.');
  emailItem.setValidation(
    FormApp.createTextValidation().requireTextIsEmail().setHelpText('Enter a valid email address.').build()
  );
}

function waitForResponsesSheet_(ss) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const sheet = findResponsesSheet_(ss);
    if (sheet && sheet.getLastRow() >= 1 && sheet.getLastColumn() >= 1) {
      return sheet;
    }
    Utilities.sleep(1000);
  }
  throw new Error('The form response sheet was not created.');
}

function findResponsesSheet_(ss) {
  const named = ss.getSheetByName(RESPONSES_SHEET_NAME);
  if (named) return named;
  const sheets = ss.getSheets();
  let found = null;
  let foundWithRows = null;
  for (let i = 0; i < sheets.length; i++) {
    const header = String(sheets[i].getRange(1, 1).getValue());
    if (header !== 'Timestamp') continue;
    found = sheets[i];
    if (sheets[i].getLastRow() > 1) foundWithRows = sheets[i];
  }
  return foundWithRows || found;
}

function getResponsesSheet_() {
  const sheet = findResponsesSheet_(SpreadsheetApp.getActive());
  if (!sheet) throw new Error('Form responses sheet was not found.');
  return sheet;
}

function ensureReviewColumns_(sheet) {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(String);
  REVIEW_HEADERS.forEach((header) => {
    if (headers.indexOf(header) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(header);
      headers.push(header);
    }
  });

  const map = headerMap_(sheet);
  const statusRange = sheet.getRange(2, map.Status, Math.max(sheet.getMaxRows() - 1, 1), 1);
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList([STATUS_PENDING, STATUS_APPROVED, STATUS_REJECTED], true)
    .setAllowInvalid(false)
    .build();
  statusRange.setDataValidation(rule);
  sheet.setFrozenRows(1);
}

function headerMap_(sheet) {
  const lastColumn = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0];
  const map = {};
  headers.forEach((header, index) => {
    map[String(header)] = index + 1;
  });
  return map;
}

function writeSetupSheet_(ss, form) {
  let sheet = ss.getSheetByName(SETUP_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SETUP_SHEET_NAME, 0);
  sheet.clear();
  sheet.getRange(1, 1, 7, 2).setValues([
    ['Item', 'Value'],
    ['Public recipes', 'Vegan Community Recipes'],
    ['Public spreadsheet ID', PUBLIC_SPREADSHEET_ID],
    ['Review spreadsheet ID', REVIEW_SPREADSHEET_ID],
    ['Form ID', form.getId()],
    ['Published form', form.getPublishedUrl()],
    ['Review rule', 'Set Status to Approved to publish. Set Status to Rejected to keep it off the recipe page.'],
  ]);
  sheet.setColumnWidth(1, 200);
  sheet.setColumnWidth(2, 720);
}

function installTriggers_() {
  const ss = SpreadsheetApp.getActive();
  ScriptApp.getProjectTriggers().forEach((trigger) => {
    ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('onFormSubmitMarkPending').forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger('onReviewEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('publishApprovedRecipes').timeBased().everyMinutes(15).create();
}
