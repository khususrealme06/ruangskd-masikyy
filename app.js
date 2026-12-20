const questions = questionBank;
const packageQuestionCounts = Object.fromEntries(
  practicePacks.map((pack) => [pack.id, pack.questions.length])
);
const categoryQuestionCounts = ["TWK", "TIU", "TKP"].reduce((counts, category) => {
  counts[category] = questions.filter((question) => question.category === category).length;
  return counts;
}, {});
if (
  questions.length !== 100 ||
  practicePacks.length !== 5 ||
  practicePacks.some((pack) => pack.questions.length !== 20) ||
  questions.some((question) =>
    question.matrix &&
    (![2, 3].includes(question.matrix.length) ||
      question.matrix.some((row) => row.length !== question.matrix.length))
  ) ||
  categoryQuestionCounts.TWK !== 30 ||
  categoryQuestionCounts.TIU !== 35 ||
  categoryQuestionCounts.TKP !== 35
) {
  throw new Error("Bank soal tidak valid: perlu 100 soal (30 TWK, 35 TIU, 35 TKP), 5 paket × 20 soal, dan matriks 2×2 atau 3×3.");
}

const screens = {
  home: document.querySelector("#home-screen"),
  quiz: document.querySelector("#quiz-screen"),
  result: document.querySelector("#result-screen")
};
const $ = (selector) => document.querySelector(selector);
const trackingEndpoint = String(window.RUANGSKD_TRACKING_URL || "").trim();
let session = null;
let timerInterval = null;
let installPrompt = null;
let lastSelection = "all";
let pendingSelection = "all";
let participantName = "";
let pendingSubmission = null;

function showScreen(name) {
  Object.entries(screens).forEach(([key, element]) => { element.hidden = key !== name; });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem("ruangskd-history") || '{"sessions":0,"best":0}');
  } catch {
    return { sessions: 0, best: 0 };
  }
}

function updateHomeProgress() {
  const history = getHistory();
  $("#home-progress").textContent = history.sessions ? `${history.sessions} sesi latihan selesai` : "Belum ada latihan";
  $("#progress-ring").textContent = history.sessions ? `${history.best}%` : "0%";
}

function requestStart(selection) {
  pendingSelection = selection;
  if (!trackingEndpoint) {
    startQuiz(selection, "");
    return;
  }
  $("#participant-name").value = participantName;
  $("#participant-dialog").showModal();
  $("#participant-name").focus();
}

function startQuiz(selection = "all", name = participantName) {
  const selected = selection === "all"
    ? [...questions]
    : selection.startsWith("P")
      ? questions.filter((question) => question.pack === selection)
      : questions.filter((question) => question.category === selection);
  lastSelection = selection;
  participantName = name;
  pendingSubmission = null;
  session = {
    questions: selected,
    answers: Array(selected.length).fill(null),
    index: 0,
    category: selection,
    mode: "practice",
    startedAt: Date.now(),
    secondsRemaining: selected.length * 60
  };
  const selectedPack = practicePacks.find((pack) => pack.id === selection);
  $("#quiz-mode-label").textContent = selectedPack
    ? `${selectedPack.name.toUpperCase()} · ${packageQuestionCounts[selection]} SOAL`
    : selection === "all"
      ? "PAKET LENGKAP · 100 SOAL"
      : `LATIHAN ${selection} · ${selected.length} SOAL`;
  $("#mode-hint").textContent = "Mode latihan menampilkan pembahasan setelah setiap jawaban.";
  $("#timer").classList.remove("urgent");
  showScreen("quiz");
  renderQuestion();
  clearInterval(timerInterval);
  timerInterval = setInterval(tick, 1000);
}

function tick() {
  if (!session) return;
  session.secondsRemaining -= 1;
  const minutes = Math.floor(Math.max(0, session.secondsRemaining) / 60);
  const seconds = Math.max(0, session.secondsRemaining) % 60;
  $("#timer").textContent = `◷ ${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  if (session.secondsRemaining <= 60) $("#timer").classList.add("urgent");
  if (session.secondsRemaining <= 0) finishQuiz();
}

function renderQuestion() {
  const question = session.questions[session.index];
  const answer = session.answers[session.index];
  $("#question-count").textContent = `${session.index + 1} / ${session.questions.length}`;
  $("#progress-bar").style.width = `${((session.index + 1) / session.questions.length) * 100}%`;
  $("#question-category").textContent = question.category;
  $("#question-category").className = `pill ${question.category}`;
  $("#question-topic").textContent = question.topic;
  $("#question-text").textContent = question.text;
  renderMatrix(question.matrix);
  $("#feedback").hidden = true;
  $("#feedback").className = "feedback";
  $("#options").replaceChildren();
  question.options.forEach((text, index) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "option";
    option.innerHTML = `<span class="option-key">${String.fromCharCode(65 + index)}</span><span></span>`;
    option.querySelector("span:last-child").textContent = text;
    option.addEventListener("click", () => selectAnswer(index));
    $("#options").append(option);
  });
  const next = $("#next-button");
  next.disabled = answer === null;
  next.innerHTML = answer === null
    ? 'Pilih jawaban <span aria-hidden="true">→</span>'
    : session.index === session.questions.length - 1
      ? 'Lihat hasil <span aria-hidden="true">→</span>'
      : 'Soal berikutnya <span aria-hidden="true">→</span>';
  if (answer !== null) showFeedback(answer);
}

function renderMatrix(matrix) {
  const container = $("#question-matrix");
  container.replaceChildren();
  container.hidden = !matrix;
  if (!matrix) return;
  const table = document.createElement("table");
  table.setAttribute("aria-label", `Tabel deret angka ${matrix.length} kali ${matrix.length}`);
  matrix.forEach((row) => {
    const tableRow = document.createElement("tr");
    row.forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      if (value === "?") cell.className = "missing-cell";
      tableRow.append(cell);
    });
    table.append(tableRow);
  });
  container.append(table);
}

function selectAnswer(index) {
  if (session.answers[session.index] !== null) return;
  const question = session.questions[session.index];
  session.answers[session.index] = index;
  [...$("#options").children].forEach((option, optionIndex) => {
    option.disabled = true;
    const best = question.scores ? question.scores[optionIndex] === 5 : optionIndex === question.answer;
    if (best) option.classList.add("correct");
    if (optionIndex === index) option.classList.add(best ? "selected" : "wrong");
  });
  showFeedback(index);
  $("#next-button").disabled = false;
  $("#next-button").innerHTML = session.index === session.questions.length - 1
    ? 'Lihat hasil <span aria-hidden="true">→</span>'
    : 'Soal berikutnya <span aria-hidden="true">→</span>';
}

function showFeedback(index) {
  const question = session.questions[session.index];
  const feedback = $("#feedback");
  const isCorrect = question.scores ? question.scores[index] === 5 : index === question.answer;
  feedback.hidden = false;
  feedback.className = `feedback${isCorrect ? "" : " wrong-feedback"}`;
  const scoreText = question.scores
    ? `Nilai TKP: ${question.scores[index]} dari 5.`
    : isCorrect ? "Jawaban tepat." : `Jawaban terbaik: ${String.fromCharCode(65 + question.answer)}.`;
  feedback.replaceChildren();
  const strong = document.createElement("strong");
  strong.textContent = scoreText;
  feedback.append(strong, document.createTextNode(question.explanation));
}

function goNext() {
  if (session.answers[session.index] === null) return;
  if (session.index < session.questions.length - 1) {
    session.index += 1;
    renderQuestion();
  } else {
    finishQuiz();
  }
}

function finishQuiz() {
  if (!session) return;
  clearInterval(timerInterval);
  const total = session.questions.reduce((sum, question, index) => {
    const answer = session.answers[index];
    if (answer === null) return sum;
    return sum + (question.scores ? question.scores[answer] : answer === question.answer ? 5 : 0);
  }, 0);
  const max = session.questions.length * 5;
  const percent = Math.round((total / max) * 100);
  const answeredCorrect = session.questions.reduce((count, question, index) => {
    const answer = session.answers[index];
    return count + (answer !== null && (question.scores ? question.scores[answer] === 5 : answer === question.answer) ? 1 : 0);
  }, 0);
  const elapsed = Math.max(0, Math.round((Date.now() - session.startedAt) / 60000));
  const submission = trackingEndpoint && participantName
    ? {
        attemptId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: participantName,
        pack: session.category === "all"
          ? "Paket lengkap"
          : practicePacks.find((pack) => pack.id === session.category)?.name || `Latihan ${session.category}`,
        score: total,
        maxScore: max,
        answers: session.questions.map((question, index) => {
          const chosenIndex = session.answers[index];
          const score = chosenIndex === null
            ? 0
            : question.scores
              ? question.scores[chosenIndex]
              : chosenIndex === question.answer ? 5 : 0;
          const bestIndex = question.scores ? question.scores.indexOf(5) : question.answer;
          return {
            id: question.id,
            category: question.category,
            topic: question.topic,
            question: question.text,
            selectedAnswer: chosenIndex === null ? "(Tidak dijawab)" : question.options[chosenIndex],
            correctAnswer: question.options[bestIndex],
            score,
            maxScore: 5
          };
        })
      }
    : null;
  const oldHistory = getHistory();
  const history = { sessions: oldHistory.sessions + 1, best: Math.max(oldHistory.best, percent) };
  localStorage.setItem("ruangskd-history", JSON.stringify(history));
  $("#result-score").textContent = `${total}/${max}`;
  $("#result-correct").textContent = `${answeredCorrect}/${session.questions.length}`;
  $("#result-time").textContent = `${elapsed} mnt`;
  $("#result-title").textContent = percent >= 80 ? "Keren, penalaranmu tajam!" : percent >= 50 ? "Progres yang bagus!" : "Terus berlatih, ya!";
  $("#result-message").textContent = percent >= 80
    ? "Kamu sudah menunjukkan pemahaman yang kuat. Pertahankan konsistensinya!"
    : "Cek lagi pembahasan dan coba latihan sekali lagi untuk memperkuat pemahaman.";
  const categories = ["TWK", "TIU", "TKP"].filter((category) => session.questions.some((question) => question.category === category));
  $("#result-breakdown").replaceChildren(...categories.map((category) => {
    const totalByCategory = session.questions.reduce((sum, question, index) => {
      if (question.category !== category || session.answers[index] === null) return sum;
      const answer = session.answers[index];
      return sum + (question.scores ? question.scores[answer] : answer === question.answer ? 5 : 0);
    }, 0);
    const maxByCategory = session.questions.filter((question) => question.category === category).length * 5;
    const row = document.createElement("div");
    row.className = "breakdown-row";
    row.innerHTML = `<span>${category}</span><span>${totalByCategory} / ${maxByCategory} poin</span>`;
    return row;
  }));
  pendingSubmission = submission;
  $("#retry-submit").hidden = true;
  $("#submission-status").textContent = submission
    ? "Mengirim hasil ke dashboard pemilik..."
    : "Pemantauan online belum aktif; hasil sesi ini hanya tersimpan di perangkat.";
  session = null;
  updateHomeProgress();
  showScreen("result");
  if (submission) submitAttempt();
}

async function submitAttempt() {
  if (!pendingSubmission || !trackingEndpoint) return;
  $("#submission-status").textContent = "Mengirim hasil ke dashboard...";
  try {
    await fetch(trackingEndpoint, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(pendingSubmission)
    });
    $("#submission-status").textContent = "Permintaan pengiriman sudah dikirim. Cek Google Sheet beberapa saat lagi karena konfirmasi lintas situs tidak tersedia.";
    $("#retry-submit").hidden = true;
  } catch (error) {
    console.error("Hasil latihan gagal dikirim:", error);
    $("#submission-status").textContent = "Pengiriman gagal. Periksa koneksi, lalu coba kirim lagi.";
    $("#retry-submit").hidden = false;
  }
}

document.querySelectorAll(".package-card").forEach((card) => card.addEventListener("click", () => requestStart(card.dataset.package)));
document.querySelectorAll("[data-category]").forEach((card) => card.addEventListener("click", () => requestStart(card.dataset.category)));
$("#start-button").addEventListener("click", () => requestStart("all"));
$("#next-button").addEventListener("click", goNext);
$("#participant-form").addEventListener("submit", (event) => {
  event.preventDefault();
  participantName = $("#participant-name").value.trim();
  if (!participantName) return;
  $("#participant-dialog").close();
  startQuiz(pendingSelection, participantName);
});
$("#cancel-start").addEventListener("click", () => $("#participant-dialog").close());
$("#exit-button").addEventListener("click", () => {
  if (window.confirm("Keluar dari latihan? Progres sesi ini tidak akan disimpan.")) {
    clearInterval(timerInterval);
    session = null;
    showScreen("home");
  }
});
$("#home-button").addEventListener("click", () => showScreen("home"));
$("#retry-button").addEventListener("click", () => startQuiz(lastSelection));
$("#retry-submit").addEventListener("click", submitAttempt);
updateHomeProgress();
$("#twk-count").firstChild.textContent = `${categoryQuestionCounts.TWK} soal `;
$("#tiu-count").firstChild.textContent = `${categoryQuestionCounts.TIU} soal `;
$("#tkp-count").firstChild.textContent = `${categoryQuestionCounts.TKP} soal `;
if (!trackingEndpoint) {
  $("#tracking-status-home").hidden = false;
  $("#tracking-status-home").textContent = "Pemantauan nama dan jawaban belum diaktifkan. Pemilik aplikasi perlu menghubungkan Google Sheet melalui config.js.";
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  $("#install-button").hidden = false;
});
$("#install-button").addEventListener("click", async () => {
  if (!installPrompt) {
    window.alert("Di iPhone/iPad: buka halaman ini di Safari, ketuk tombol Bagikan, lalu pilih Tambahkan ke Layar Utama. Di Android: buka menu browser lalu pilih Instal aplikasi atau Tambahkan ke layar utama.");
    return;
  }
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $("#install-button").hidden = true;
});
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch((error) => console.error("Service worker gagal didaftarkan:", error)));
}
