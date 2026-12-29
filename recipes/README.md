# Vegan Community Recipes

Public page: `/recipes/`

A collection of vegan recipes. Anyone can submit a recipe. It stays off the public page until an administrator sets **Status** to **Approved** on the private review sheet. A submitter may enter a name or leave it blank. The email stays private.

## Google files

These live on the owner Google account.

- Public recipe sheet: [Vegan Community Recipes](https://docs.google.com/spreadsheets/d/1mf9xCqjSVVbJnFvXZ9w54ZnRT395iFuDymoqBWej7zs/edit)
- Submission form: [Submit a vegan community recipe](https://docs.google.com/forms/d/e/1FAIpQLSdZFzyjAfpUJqPA6gRYdd99IZbI5DBfo7NmoCcGFzSNF8_CAg/viewform)
- Private review sheet: [Vegan Community Recipes submissions](https://docs.google.com/spreadsheets/d/1IfavcR1f1vAGGLgbQRqF15UDfj3pRKwL0aEG8GKwF0o/edit)
- Approval script: `recipes/apps-script.gs`, pasted into the Apps Script project bound to the review sheet

The public sheet holds only approved titles, ingredients, steps, and an optional name. Do not share the review sheet publicly. Submitter email stays on that sheet and is not copied onto the public sheet.

## Administrators

Share the review sheet with each administrator as an editor. They can approve recipes from the sheet. The script runs as the Google account that installed the triggers.

To approve a recipe, set **Status** to **Approved**. To take a published recipe down, set **Status** to **Rejected**.

The sheet menu **Community recipes** can publish approved recipes or finish setup again. A backup publish also runs every 15 minutes.

## If setup has to be run again

1. Open the review sheet.
2. Choose **Extensions > Apps Script**.
3. Confirm `recipes/apps-script.gs` is the project source, then run `setupCommunityRecipes` or use **Community recipes > Finish setup**.
4. Approve the requested permissions if Google asks.

Setup leaves an existing form link to this spreadsheet alone, so it does not create a second responses tab. Setup also keeps the public recipe sheet viewable by anyone with the link, so the public page can read approved recipes.
