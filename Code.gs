const SUMMARY_SHEET = "Ringkasan Percobaan";
const ANSWERS_SHEET = "Rincian Jawaban";
const SUMMARY_HEADERS = [
  "Waktu (UTC)", "Nama", "Percobaan ke", "Paket", "Skor", "Skor maksimal",
  "Jawaban benar", "Jawaban salah/parsial", "ID sesi"
];
const ANSWER_HEADERS = [
  "ID sesi", "Waktu (UTC)", "Nama", "Percobaan ke", "No. soal", "ID soal",
  "Subtes", "Topik", "Soal", "Jawaban peserta", "Kunci/opsi terbaik",
  "Status", "Poin", "Poin maksimal"
];

function initializeTracker() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("Buka Apps Script dari Google Sheet yang akan dipakai.");
  PropertiesService.getScriptProperties().setProperty("SPREADSHEET_ID", spreadsheet.getId());
  ensureSheet_(spreadsheet, SUMMARY_SHEET, SUMMARY_HEADERS);
  ensureSheet_(spreadsheet, ANSWERS_SHEET, ANSWER_HEADERS);
  return "Siap. Spreadsheet terhubung dan dua tab pemantauan sudah tersedia.";
}

function doPost(event) {
  try {
    const body = event && event.postData && event.postData.contents;
    if (!body || body.length > 150000) throw new Error("Data kosong atau terlalu besar.");
    const result = saveAttempt_(JSON.parse(body));
    return jsonOutput_(result);
  } catch (error) {
    console.error(error);
    return jsonOutput_({ ok: false, error: String(error.message || error) });
  }
}

function saveAttempt_(payload) {
  const name = cleanText_(payload.name, 60);
  const pack = cleanText_(payload.pack, 80);
  const answers = payload.answers;
  const attemptId = cleanText_(payload.attemptId, 80);
  if (
    !name ||
    !pack ||
    !/^[A-Za-z0-9._:-]{8,80}$/.test(attemptId) ||
    !Array.isArray(answers) ||
    answers.length < 1 ||
    answers.length > 100
  ) {
    throw new Error("Nama, paket, ID sesi, atau jumlah jawaban tidak valid.");
  }

  const normalizedName = safeCell_(name).toLocaleLowerCase("id-ID");
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const spreadsheetId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
    if (!spreadsheetId) throw new Error("Jalankan initializeTracker terlebih dahulu.");
    const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
    const summary = ensureSheet_(spreadsheet, SUMMARY_SHEET, SUMMARY_HEADERS);
    const details = ensureSheet_(spreadsheet, ANSWERS_SHEET, ANSWER_HEADERS);
    const rows = summary.getDataRange().getValues();
    if (rows.slice(1).some((row) => String(row[8]) === attemptId)) {
      return { ok: true, duplicate: true };
    }

    const attemptNumber = rows.slice(1).filter(
      (row) => String(row[1]).trim().toLocaleLowerCase("id-ID") === normalizedName
    ).length + 1;
    const completedAt = new Date();
    const preparedAnswers = answers.map((answer, index) => {
      const score = Number(answer.score);
      const maxScore = Number(answer.maxScore);
      if (!Number.isFinite(score) || !Number.isFinite(maxScore) || score < 0 || score > maxScore || maxScore < 1 || maxScore > 5) {
        throw new Error(`Nilai soal ${index + 1} tidak valid.`);
      }
      const selected = cleanText_(answer.selectedAnswer, 1000) || "(Tidak dijawab)";
      const correct = cleanText_(answer.correctAnswer, 1000);
      const isCorrect = Boolean(correct) && selected === correct;
      return {
        id: cleanText_(answer.id, 80),
        category: cleanText_(answer.category, 12),
        topic: cleanText_(answer.topic, 100),
        question: cleanText_(answer.question, 2000),
        selected,
        correct,
        score,
        maxScore,
        isCorrect
      };
    });
    const totalScore = preparedAnswers.reduce((sum, answer) => sum + answer.score, 0);
    const maxTotal = preparedAnswers.reduce((sum, answer) => sum + answer.maxScore, 0);
    const correctCount = preparedAnswers.filter((answer) => answer.isCorrect).length;
    const timestamp = Utilities.formatDate(completedAt, "UTC", "yyyy-MM-dd HH:mm:ss");

    summary.appendRow([
      timestamp, safeCell_(name), attemptNumber, safeCell_(pack), totalScore, maxTotal,
      correctCount, preparedAnswers.length - correctCount, attemptId
    ]);
    const answerRows = preparedAnswers.map((answer, index) => [
      attemptId, timestamp, safeCell_(name), attemptNumber, index + 1, safeCell_(answer.id),
      safeCell_(answer.category), safeCell_(answer.topic), safeCell_(answer.question),
      safeCell_(answer.selected), safeCell_(answer.correct),
      answer.isCorrect ? "Benar" : answer.score > 0 ? "Parsial / belum maksimal" : "Salah",
      answer.score, answer.maxScore
    ]);
    if (answerRows.length) {
      details.getRange(details.getLastRow() + 1, 1, answerRows.length, ANSWER_HEADERS.length).setValues(answerRows);
    }
    return { ok: true, attemptNumber: attemptNumber };
  } finally {
    lock.releaseLock();
  }
}

function ensureSheet_(spreadsheet, name, headers) {
  const sheet = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }
  return sheet;
}

function cleanText_(value, limit) {
  return String(value == null ? "" : value).trim().slice(0, limit);
}

function safeCell_(value) {
  const text = String(value == null ? "" : value);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function jsonOutput_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
