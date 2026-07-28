"use strict";

// Aumann Agreement Game — client-side card generator.
// Fetches trivia from OpenTDB and renders a printable quizmaster sheet plus
// player cards. Port of the Python/LaTeX pipeline (Retreive.py + Header.tex.part).

const OPENTDB = "https://opentdb.com";

const els = {
  form: document.getElementById("config"),
  amount: document.getElementById("amount"),
  category: document.getElementById("category"),
  difficulty: document.getElementById("difficulty"),
  players: document.getElementById("players"),
  perpage: document.getElementById("perpage"),
  skiplong: document.getElementById("skiplong"),
  generate: document.getElementById("generate"),
  printCards: document.getElementById("print-cards"),
  printQuiz: document.getElementById("print-quizmaster"),
  status: document.getElementById("status"),
  output: document.getElementById("output"),
  quizmaster: document.getElementById("quizmaster"),
  cards: document.getElementById("cards"),
};

// OpenTDB grids: perpage -> {cols, rows}. Rows drives print page height.
const GRIDS = {
  16: { cols: 4, rows: 4 },
  9: { cols: 3, rows: 3 },
  4: { cols: 2, rows: 2 },
};

const LONG = 20; // Matches Retreive.py's ">= 20 chars" long-answer threshold.

function setStatus(msg, isError = false) {
  els.status.textContent = msg;
  els.status.classList.toggle("error", isError);
}

// Fisher–Yates shuffle (replaces Python's random.shuffle at Retreive.py:44).
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// OpenTDB is requested with encode=url3986, so every field is percent-encoded.
// decodeURIComponent restores the real text — this replaces the Python
// w3lib.replace_entities cleanup (Retreive.py:34-38). We render via textContent,
// so no HTML/LaTeX escaping is needed.
function decode(str) {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

async function loadCategories() {
  try {
    const res = await fetch(`${OPENTDB}/api_category.php`);
    const data = await res.json();
    for (const cat of data.trivia_categories || []) {
      const opt = document.createElement("option");
      opt.value = String(cat.id);
      opt.textContent = cat.name;
      els.category.appendChild(opt);
    }
  } catch {
    // Non-fatal: user can still generate with "Any category".
    setStatus("Could not load categories — you can still generate with 'Any category'.");
  }
}

// Fetch questions, retrying on OpenTDB's rate limit (code 5, ~1 req / 5s per IP).
async function fetchQuestions(params, attempt = 0) {
  const url = new URL(`${OPENTDB}/api.php`);
  url.search = new URLSearchParams(params).toString();

  const res = await fetch(url);
  const data = await res.json();

  switch (data.response_code) {
    case 0:
      return data.results;
    case 1:
      throw new Error(
        "Not enough questions for that category/difficulty. Try fewer questions, 'Any category', or 'Any' difficulty."
      );
    case 2:
      throw new Error("Invalid request parameters. Please adjust the settings and try again.");
    case 5:
      if (attempt < 3) {
        const wait = 5000 * (attempt + 1);
        setStatus(`Rate limited by OpenTDB — retrying in ${wait / 1000}s…`);
        await new Promise((r) => setTimeout(r, wait));
        return fetchQuestions(params, attempt + 1);
      }
      throw new Error("OpenTDB is rate limiting requests. Please wait a few seconds and try again.");
    default:
      throw new Error("OpenTDB returned no results. Please try again.");
  }
}

// Build the answer cards for one question.
// Base set = [correct, ...incorrect], shuffled (Retreive.py:41-44).
// For players > 4, pad with duplicated incorrect answers so there is one card
// per player, keeping exactly one correct card (README improvement #2).
function buildCards(question, players) {
  const correct = decode(question.correct_answer);
  const incorrect = question.incorrect_answers.map(decode);
  const cards = [correct, ...incorrect];

  let i = 0;
  while (cards.length < players) {
    cards.push(incorrect[i % incorrect.length]);
    i++;
  }
  return shuffle(cards);
}

function answerSizeClass(text) {
  if (text.length >= 28) return "answer xlong";
  if (text.length >= LONG) return "answer long";
  return "answer";
}

function render(questions, players, skipLong) {
  els.quizmaster.innerHTML = "";
  els.cards.innerHTML = "";

  let qNum = 0;
  let rendered = 0;
  let skipped = 0;

  for (const question of questions) {
    const correct = decode(question.correct_answer);
    const cards = buildCards(question, players);

    // Optional: drop questions whose answers won't fit (Retreive.py:46-48).
    if (skipLong && cards.some((a) => a.length >= LONG)) {
      skipped++;
      continue;
    }

    // Quizmaster line: "Q#: <question> (Correct answer: <answer>)" — Retreive.py:57.
    // The Q# label matches the card labels so the quizmaster can find each card.
    const li = document.createElement("li");
    const label = document.createElement("span");
    label.className = "qref";
    label.textContent = `Q${qNum}: `;
    const q = document.createElement("span");
    q.textContent = decode(question.question) + " ";
    const c = document.createElement("span");
    c.className = "correct";
    c.textContent = `(Correct answer: ${correct})`;
    li.append(label, q, c);
    els.quizmaster.appendChild(li);

    // One card per answer (mirrors the flashcard environment in Header.tex.part).
    for (const answer of cards) {
      const card = document.createElement("div");
      card.className = "card";
      const label = document.createElement("div");
      label.className = "qlabel";
      label.textContent = `Q${qNum}`;
      const ans = document.createElement("div");
      ans.className = answerSizeClass(answer);
      ans.textContent = answer;
      card.append(label, ans);
      els.cards.appendChild(card);
    }

    qNum++;
    rendered++;
  }

  return { rendered, skipped };
}

function applyGrid(perpage) {
  const grid = GRIDS[perpage] || GRIDS[16];
  document.documentElement.style.setProperty("--card-cols", grid.cols);
  document.documentElement.style.setProperty("--card-rows", grid.rows);
}

async function onGenerate(event) {
  event.preventDefault();
  els.generate.disabled = true;
  setStatus("Fetching questions from OpenTDB…");

  const amount = Math.max(1, Math.min(50, Number(els.amount.value) || 10));
  const players = Math.max(4, Math.min(20, Number(els.players.value) || 4));
  const perpage = Number(els.perpage.value) || 16;
  const skipLong = els.skiplong.checked;

  const params = { amount, type: "multiple", encode: "url3986" };
  if (els.category.value) params.category = els.category.value;
  if (els.difficulty.value) params.difficulty = els.difficulty.value;

  try {
    const questions = await fetchQuestions(params);
    applyGrid(perpage);
    const { rendered, skipped } = render(questions, players, skipLong);

    if (rendered === 0) {
      setStatus("All fetched questions had answers too long to fit. Try turning off 'Skip long answers'.", true);
      els.output.hidden = true;
      els.printCards.disabled = true;
      els.printQuiz.disabled = true;
    } else {
      els.output.hidden = false;
      els.printCards.disabled = false;
      els.printQuiz.disabled = false;
      const skipNote = skipped ? ` (${skipped} skipped for long answers)` : "";
      setStatus(`Generated ${rendered} question${rendered === 1 ? "" : "s"}, ${players} cards each${skipNote}. Ready to print.`);
    }
  } catch (err) {
    setStatus(err.message || "Something went wrong fetching questions.", true);
  } finally {
    els.generate.disabled = false;
  }
}

function printWith(bodyClass) {
  document.body.classList.add(bodyClass);
  const cleanup = () => {
    document.body.classList.remove(bodyClass);
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
}

els.form.addEventListener("submit", onGenerate);
els.printCards.addEventListener("click", () => printWith("print-cards-only"));
els.printQuiz.addEventListener("click", () => printWith("print-quizmaster-only"));

loadCategories();
