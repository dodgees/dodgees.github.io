# Vegan Community Calendar

Public page: `/calendar/`

A calendar of vegan community events in Omaha and Lincoln. Anyone can submit an event. It stays off the public calendar until an administrator sets **Status** to **Approved** on the private review sheet.

## Google files

These live on the owner Google account.

- Public calendar: [Vegan Community Calendar for Omaha and Lincoln](https://calendar.google.com/calendar/embed?src=5394e9fa8fa537b809f2e35cd2523ac2720e15ee07a8b58ef44bc658bee4fcb3%40group.calendar.google.com&ctz=America%2FChicago)
- Submission form: [Submit a vegan community event](https://docs.google.com/forms/d/e/1FAIpQLSc8N8b4tLttQSOTe2U4Pw97i5FO_Wwq5hWW-PBSohDGRdYzuA/viewform)
- Private review sheet: [Vegan Community Calendar submissions](https://docs.google.com/spreadsheets/d/1DpPt6nvs6fOxyD_Cxt2-lMCn1t3HWx5o5Gx_6olY2jg/edit)
- Approval script: `calendar/apps-script.gs`, pasted into the Apps Script project bound to that sheet

Do not share the review sheet publicly. Submitter name and email stay on that sheet and are not copied onto the public event.

## Administrators

Share both the review sheet and the calendar with each administrator as an editor. They can approve events from the sheet. The script runs as the Google account that installed the triggers.

To approve an event, set **Status** to **Approved**. To take a published event down, set **Status** to **Rejected**.

If an event repeats, describe the repeat on the form. An administrator adds the repeat on the calendar after approval. The script publishes a single event.

The sheet menu **Community calendar** can publish approved events or finish setup again. A backup publish also runs every 15 minutes.

## If setup has to be run again

1. Open the review sheet.
2. Choose **Extensions > Apps Script**.
3. Confirm `calendar/apps-script.gs` is the project source, then run `setupCommunityCalendar` or use **Community calendar > Finish setup**.
4. Approve the requested permissions if Google asks.

Setup leaves an existing form link to this spreadsheet alone, so it does not create a second responses tab.
