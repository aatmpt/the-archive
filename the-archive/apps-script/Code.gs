/** The Archive — Google Apps Script back end.
 *  If this script was created from inside the Google Sheet (Extensions › Apps Script), leave SPREADSHEET_ID empty.
 */
const SPREADSHEET_ID = "";

function doGet() {
  return HtmlService.createTemplateFromFile("index").evaluate()
    .setTitle("The Archive — Music · Graphic · Fashion")
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** Returns { "Sheet name": [[row], [row], …] } with blank rows removed. */
function getSheetData(names) {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  const out = {};
  (names || []).forEach(function (n) {
    const sh = ss.getSheetByName(n);
    if (sh) out[n] = sh.getDataRange().getDisplayValues().filter(function (r) { return r.join("").trim() !== ""; });
  });
  if (!Object.keys(out).length) {
    throw new Error("Tab(s) not found: " + names.join(", ") + ". Tabs available: " + ss.getSheets().map(function (s) { return s.getName(); }).join(", "));
  }
  return out;
}