/**
 * Vegan Community Calendar
 *
 * Paste this file into the Apps Script project bound to
 * "Vegan Community Calendar submissions", then run setupCommunityCalendar
 * once and approve the requested permissions.
 *
 * Anyone can submit the form. A submission stays off the public calendar
 * until an administrator sets Status to Approved.
 */

const CALENDAR_ID =
  '5394e9fa8fa537b809f2e35cd2523ac2720e15ee07a8b58ef44bc658bee4fcb3@group.calendar.google.com';
const CALENDAR_NAME = 'Vegan Community Calendar for Omaha and Lincoln';
const CALENDAR_DESCRIPTION =
  'Vegan community events in Omaha and Lincoln. Submissions are reviewed before they appear.';
const FORM_TITLE = 'Submit a vegan community event';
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
  'Calendar event ID',
  'Published at',
];

const QUESTIONS = {
  title: 'Event title',
  date: 'Event date',
  allDay: 'All-day event',
  start: 'Start time',
  end: 'End time',
  location: 'Location',
  description: 'Description',
  publicContact: 'Public website or contact',
  repeats: 'Does this event repeat?',
  name: 'Your name',
  email: 'Your email',
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Community calendar')
    .addItem('Publish approved events', 'publishApprovedEvents')
    .addItem('Finish setup', 'setupCommunityCalendar')
    .addToUi();
}

function setupCommunityCalendar() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TIME_ZONE);

  const form = getOrCreateForm_(ss);
  form.setTitle(FORM_TITLE);
  form.setDescription(
    'Share a vegan community event in Omaha or Lincoln. An administrator reviews each submission before it appears on the public calendar.'
  );
  form.setConfirmationMessage(
    'Thanks. Your event was submitted and will appear on the calendar after an administrator reviews it.'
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
  const alreadyLinked =
    form.getDestinationType() === FormApp.DestinationType.SPREADSHEET &&
    form.getDestinationId() === ss.getId();
  if (!alreadyLinked) {
    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  }

  const calendar = CalendarApp.getCalendarById(CALENDAR_ID);
  if (!calendar) {
    throw new Error('Calendar not found: ' + CALENDAR_ID);
  }
  calendar.setName(CALENDAR_NAME);
  calendar.setDescription(CALENDAR_DESCRIPTION);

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
  publishApprovedEvents();
}

function publishApprovedEvents() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) {
    throw new Error('Could not lock the review sheet.');
  }

  try {
    const sheet = getResponsesSheet_();
    ensureReviewColumns_(sheet);
    const headers = headerMap_(sheet);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return;

    const calendar = CalendarApp.getCalendarById(CALENDAR_ID);
    if (!calendar) {
      throw new Error('Community calendar was not found.');
    }

    const width = sheet.getLastColumn();
    const values = sheet.getRange(2, 1, lastRow - 1, width).getValues();

    values.forEach((row, index) => {
      const rowNumber = index + 2;
      const status = String(row[headers.Status - 1] || '').trim();
      const eventId = String(row[headers['Calendar event ID'] - 1] || '').trim();

      if (!status) {
        sheet.getRange(rowNumber, headers.Status).setValue(STATUS_PENDING);
        return;
      }

      if (status === STATUS_APPROVED && !eventId) {
        publishRow_(sheet, headers, row, rowNumber, calendar);
        return;
      }

      if (status === STATUS_REJECTED && eventId) {
        unpublishRow_(sheet, headers, rowNumber, calendar, eventId);
      }
    });
  } finally {
    lock.releaseLock();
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
      if (item.getTitle() === QUESTIONS.location && item.getType() === FormApp.ItemType.TEXT) {
        item.asTextItem().setHelpText('Include Omaha or Lincoln, plus the venue if there is one.');
      }
      if (item.getTitle() === QUESTIONS.description && item.getType() === FormApp.ItemType.PARAGRAPH_TEXT) {
        item
          .asParagraphTextItem()
          .setHelpText('What is happening, who is it for, and is it in Omaha or Lincoln?');
      }
    });
    return;
  }

  form
    .addTextItem()
    .setTitle(QUESTIONS.title)
    .setRequired(true);

  form
    .addDateItem()
    .setTitle(QUESTIONS.date)
    .setIncludesYear(true)
    .setRequired(true);

  form
    .addMultipleChoiceItem()
    .setTitle(QUESTIONS.allDay)
    .setChoiceValues(['No', 'Yes'])
    .setRequired(true);

  form.addTimeItem().setTitle(QUESTIONS.start).setRequired(false);
  form.addTimeItem().setTitle(QUESTIONS.end).setRequired(false);

  form
    .addTextItem()
    .setTitle(QUESTIONS.location)
    .setHelpText('Include Omaha or Lincoln, plus the venue if there is one.')
    .setRequired(false);

  form
    .addParagraphTextItem()
    .setTitle(QUESTIONS.description)
    .setHelpText('What is happening, who is it for, and is it in Omaha or Lincoln?')
    .setRequired(true);

  form
    .addTextItem()
    .setTitle(QUESTIONS.publicContact)
    .setHelpText('Only include a website, phone, or email if it should appear on the public calendar.')
    .setRequired(false);

  form
    .addParagraphTextItem()
    .setTitle(QUESTIONS.repeats)
    .setHelpText('If this repeats, say how often. An administrator will add the repeat on the calendar.')
    .setRequired(false);

  form
    .addTextItem()
    .setTitle(QUESTIONS.name)
    .setHelpText('Kept private. Used only if an administrator needs to follow up.')
    .setRequired(true);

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

function publishRow_(sheet, headers, row, rowNumber, calendar) {
  const title = String(row[headers[QUESTIONS.title] - 1] || '').trim();
  const dateValue = row[headers[QUESTIONS.date] - 1];
  const allDay = String(row[headers[QUESTIONS.allDay] - 1] || '').trim() === 'Yes';
  const startValue = row[headers[QUESTIONS.start] - 1];
  const endValue = row[headers[QUESTIONS.end] - 1];
  const location = String(row[headers[QUESTIONS.location] - 1] || '').trim();
  const description = String(row[headers[QUESTIONS.description] - 1] || '').trim();
  const publicContact = String(row[headers[QUESTIONS.publicContact] - 1] || '').trim();
  const repeats = String(row[headers[QUESTIONS.repeats] - 1] || '').trim();

  if (!title || !dateValue) {
    sheet
      .getRange(rowNumber, headers['Review notes'])
      .setValue('Missing event title or date.');
    return;
  }

  const day = asDate_(dateValue);
  if (!day) {
    sheet.getRange(rowNumber, headers['Review notes']).setValue('Could not read the event date.');
    return;
  }

  const details = [description];
  if (publicContact) details.push('Contact: ' + publicContact);
  if (repeats) details.push('Repeats: ' + repeats);
  const options = {
    description: details.filter(Boolean).join('\n\n'),
    location: location,
  };

  let event;
  if (allDay) {
    event = calendar.createAllDayEvent(title, day, options);
  } else {
    const start = combineDateAndTime_(day, startValue);
    if (!start) {
      sheet
        .getRange(rowNumber, headers['Review notes'])
        .setValue('Add a start time, or mark the event as all-day.');
      return;
    }
    let end = combineDateAndTime_(day, endValue);
    if (!end || end.getTime() <= start.getTime()) {
      end = new Date(start.getTime() + 60 * 60 * 1000);
    }
    event = calendar.createEvent(title, start, end, options);
  }

  sheet.getRange(rowNumber, headers['Calendar event ID']).setValue(event.getId());
  sheet.getRange(rowNumber, headers['Published at']).setValue(new Date());
}

function unpublishRow_(sheet, headers, rowNumber, calendar, eventId) {
  const event = calendar.getEventById(eventId);
  if (event) event.deleteEvent();
  sheet.getRange(rowNumber, headers['Calendar event ID']).setValue('');
  sheet.getRange(rowNumber, headers['Published at']).setValue('');
}

function asDate_(value) {
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  const parsed = new Date(value);
  if (isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function combineDateAndTime_(day, timeValue) {
  if (timeValue === '' || timeValue === null || typeof timeValue === 'undefined') {
    return null;
  }

  let hours;
  let minutes;
  if (Object.prototype.toString.call(timeValue) === '[object Date]' && !isNaN(timeValue.getTime())) {
    hours = timeValue.getHours();
    minutes = timeValue.getMinutes();
  } else {
    const match = String(timeValue)
      .trim()
      .match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
    if (!match) return null;
    hours = Number(match[1]);
    minutes = Number(match[2]);
    const meridiem = match[3] ? match[3].toUpperCase() : '';
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
  }

  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, 0);
}

function writeSetupSheet_(ss, form) {
  let sheet = ss.getSheetByName(SETUP_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SETUP_SHEET_NAME, 0);
  sheet.clear();
  sheet.getRange(1, 1, 6, 2).setValues([
    ['Item', 'Value'],
    ['Public calendar', CALENDAR_NAME],
    ['Calendar ID', CALENDAR_ID],
    ['Form ID', form.getId()],
    ['Published form', form.getPublishedUrl()],
    ['Review rule', 'Set Status to Approved to publish. Set Status to Rejected to keep it off the calendar.'],
  ]);
  sheet.setColumnWidth(1, 180);
  sheet.setColumnWidth(2, 720);
}

function installTriggers_() {
  const ss = SpreadsheetApp.getActive();
  ScriptApp.getProjectTriggers().forEach((trigger) => {
    ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('onFormSubmitMarkPending').forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger('onReviewEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('publishApprovedEvents').timeBased().everyMinutes(15).create();
}
