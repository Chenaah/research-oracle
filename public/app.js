const form = document.querySelector("#oracle-form");
const experimentTypeInput = document.querySelector("#experiment-type");
const importanceInput = document.querySelector("#importance");
const contextChoiceInput = document.querySelector("#context-choice");
const birthdayInput = document.querySelector("#birthday");
const moodInput = document.querySelector("#mood");
const outputLanguageInput = document.querySelector("#output-language");
const clearButton = document.querySelector("#clear-button");
const surpriseButton = document.querySelector("#surprise-button");
const statusLine = document.querySelector("#status-line");
const emptyState = document.querySelector("#empty-state");
const resultPanel = document.querySelector("#result-panel");
const seedOutput = document.querySelector("#seed-output");
const explanationOutput = document.querySelector("#explanation-output");
const suggestionOutput = document.querySelector("#suggestion-output");
const baseBankOutput = document.querySelector("#base-bank-output");
const signalList = document.querySelector("#signal-list");
const historyList = document.querySelector("#history-list");
const historyTemplate = document.querySelector("#history-template");
const signalTemplate = document.querySelector("#signal-template");
const copyButtons = document.querySelectorAll(".copy-button");

const FORM_STORAGE_KEY = "research-oracle-form-v2";
const HISTORY_STORAGE_KEY = "research-oracle-history-v2";
const MAX_HISTORY_ITEMS = 6;

const EXAMPLES = {
  rl: {
    experimentType: "train rl",
    importance: "deadline tomorrow",
    contextChoice: "changed reward",
    birthday: "",
    mood: "deadline panic",
    outputLanguage: "english",
  },
  sim: {
    experimentType: "run sim",
    importance: "paper deadline",
    contextChoice: "rolled back half a commit",
    birthday: "",
    mood: "confused but committed",
    outputLanguage: "english",
  },
  data: {
    experimentType: "collect data",
    importance: "advisor is waiting",
    contextChoice: "cleaned the data vaguely",
    birthday: "",
    mood: "cautiously hopeful",
    outputLanguage: "english",
  },
};

let history = loadHistory();

restoreForm();
renderHistory();
focusPrimaryField();

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const payload = readForm();
  persistForm(payload);
  setBusy(true, "Deriving a seed from your location, date, mood, and experimental instability...");

  try {
    const response = await fetch("/api/oracle", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!response.ok) {
      const message = data.userMessage || fallbackUserMessage(response.status);
      throw new Error(message || "Oracle consultation failed.");
    }

    renderOutputs(data.outputs, data.signals, data.baseNumberBank);
    addHistoryEntry(payload, data.outputs, data.signals, data.baseNumberBank);
    setBusy(false, "Lucky seed generated.");
  } catch (error) {
    setBusy(false, error instanceof Error ? error.message : String(error));
  }
});

clearButton.addEventListener("click", () => {
  applyFormData({
    experimentType: "train rl",
    importance: "paper deadline",
    contextChoice: "switched seed",
    birthday: "",
    mood: "deadline panic",
    outputLanguage: "english",
  });
  persistForm(readForm());
  resetOutputs();
  setStatus("Cleared.");
  focusPrimaryField();
});

surpriseButton.addEventListener("click", () => {
  const choices = Object.values(EXAMPLES);
  const picked = choices[Math.floor(Math.random() * choices.length)];
  applyFormData(picked);
  persistForm(readForm());
  setStatus("Example loaded.");
});

for (const input of [
  experimentTypeInput,
  importanceInput,
  contextChoiceInput,
  birthdayInput,
  moodInput,
  outputLanguageInput,
]) {
  input.addEventListener("input", () => {
    persistForm(readForm());
  });
  input.addEventListener("change", () => {
    persistForm(readForm());
  });
}

historyList.addEventListener("click", (event) => {
  const button = event.target.closest(".history-item");
  if (!button) {
    return;
  }

  const index = Number(button.dataset.index);
  const entry = history[index];
  if (!entry) {
    return;
  }

  applyFormData(entry.input);
  renderOutputs(entry.outputs, entry.signals, entry.baseNumberBank);
  persistForm(readForm());
  setStatus("Loaded from recent readings.");
});

for (const button of copyButtons) {
  button.addEventListener("click", async () => {
    const target = document.querySelector(`#${button.dataset.copyTarget}`);
    const content = target?.textContent?.trim();
    if (!content) {
      return;
    }

    try {
      await navigator.clipboard.writeText(content);
      setStatus("Copied to clipboard.");
    } catch {
      setStatus("Copy failed.");
    }
  });
}

function readForm() {
  return {
    experimentType: experimentTypeInput.value,
    importance: importanceInput.value,
    contextChoice: contextChoiceInput.value,
    birthday: birthdayInput.value,
    mood: moodInput.value,
    outputLanguage: outputLanguageInput.value,
  };
}

function applyFormData(data) {
  experimentTypeInput.value = data.experimentType || "train rl";
  importanceInput.value = data.importance || "paper deadline";
  contextChoiceInput.value = data.contextChoice || "switched seed";
  birthdayInput.value = data.birthday || "";
  moodInput.value = data.mood || "deadline panic";
  outputLanguageInput.value = data.outputLanguage || "english";
}

function renderOutputs(outputs, signals, baseNumberBank) {
  emptyState.classList.add("is-hidden");
  resultPanel.classList.remove("is-hidden");

  seedOutput.textContent = outputs?.luckySeed || "";
  explanationOutput.textContent = outputs?.explanation || "";
  suggestionOutput.textContent = outputs?.suggestion || "";
  baseBankOutput.textContent = formatBaseNumberBank(baseNumberBank);

  renderSignals(signals);
}

function renderSignals(signals) {
  signalList.innerHTML = "";

  const pills = summarizeSignals(signals);
  if (pills.length === 0) {
    const pill = signalTemplate.content.cloneNode(true).querySelector(".signal-pill");
    pill.textContent = "No extra inputs used";
    signalList.appendChild(pill);
    return;
  }

  pills.forEach((text) => {
    const pill = signalTemplate.content.cloneNode(true).querySelector(".signal-pill");
    pill.textContent = text;
    signalList.appendChild(pill);
  });
}

function summarizeSignals(signals) {
  if (!signals || typeof signals !== "object") {
    return [];
  }

  const items = [];
  if (signals.birthday) {
    items.push(`Birthday ${signals.birthday}`);
  }
  if (signals.weather?.unavailable) {
    items.push("Weather unavailable");
  } else if (signals.weather?.summary) {
    items.push(`${signals.location?.city || "Local"} ${signals.weather.summary}, ${formatNullableNumber(signals.weather.temperatureC)} C`);
  }
  if (signals.location?.label) {
    items.push(`Location ${signals.location.label}`);
  }
  if (signals.localDate) {
    items.push(`Date ${signals.localDate}`);
  }
  if (signals.mood) {
    items.push(`Mood ${signals.mood}`);
  }
  if (signals.outputLanguage) {
    items.push(`Language ${capitalize(signals.outputLanguage)}`);
  }
  return items;
}

function resetOutputs() {
  emptyState.classList.remove("is-hidden");
  resultPanel.classList.add("is-hidden");

  seedOutput.textContent = "";
  explanationOutput.textContent = "";
  suggestionOutput.textContent = "";
  baseBankOutput.textContent = "";
  signalList.innerHTML = "";
}

function addHistoryEntry(input, outputs, signals, baseNumberBank) {
  const entry = {
    input,
    outputs,
    signals,
    baseNumberBank,
    createdAt: Date.now(),
  };

  history = [entry, ...history].slice(0, MAX_HISTORY_ITEMS);
  localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
  renderHistory();
}

function renderHistory() {
  historyList.innerHTML = "";

  if (history.length === 0) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = "Recent seed readings will appear here.";
    historyList.appendChild(empty);
    return;
  }

  history.forEach((entry, index) => {
    const fragment = historyTemplate.content.cloneNode(true);
    const item = fragment.querySelector(".history-item");
    const title = fragment.querySelector(".history-title");
    const preview = fragment.querySelector(".history-preview");

    item.dataset.index = String(index);
    title.textContent = summarizeTitle(entry);
    preview.textContent = summarizePreview(entry.outputs?.explanation || "");
    historyList.appendChild(fragment);
  });
}

function summarizeTitle(entry) {
  const source = [
    entry.input?.experimentType,
    entry.input?.importance,
    entry.outputs?.luckySeed,
  ].filter(Boolean).join(" · ");

  return source.length > 76 ? `${source.slice(0, 73)}...` : source;
}

function summarizePreview(text) {
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

function restoreForm() {
  try {
    const saved = JSON.parse(localStorage.getItem(FORM_STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object") {
      return;
    }

    applyFormData(saved);
  } catch {
    // Ignore corrupted local state.
  }
}

function persistForm(data) {
  localStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(data));
}

function loadHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function setBusy(isBusy, text) {
  for (const element of [
    experimentTypeInput,
    importanceInput,
    contextChoiceInput,
    birthdayInput,
    moodInput,
    outputLanguageInput,
    clearButton,
    surpriseButton,
    form.querySelector("#submit-button"),
  ]) {
    element.disabled = isBusy;
  }

  setStatus(text);
}

function setStatus(text) {
  statusLine.textContent = text;
}

function fallbackUserMessage(status) {
  if (status === 429) {
    return "The oracle has been over-consulted. Try again later.";
  }

  if (status >= 500) {
    return "The oracle is temporarily unstable. Try again.";
  }

  return "Seed generation failed.";
}

function capitalize(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

function formatNullableNumber(value) {
  return typeof value === "number" ? value.toFixed(0) : "?";
}

function formatBaseNumberBank(bank) {
  if (!bank || typeof bank !== "object") {
    return "";
  }

  const sections = [
    formatBaseNumberSection("fixed", bank.fixed),
    formatBaseNumberSection("date", bank.date),
    formatBaseNumberSection("birthday", bank.birthday),
    formatBaseNumberSection("importance", bank.importance),
    formatBaseNumberSection("weather", bank.weather),
    formatBaseNumberSection("context", bank.context),
  ];

  return sections.filter(Boolean).join("\n\n");
}

function formatBaseNumberSection(label, entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return `${label}:\n- [none]`;
  }

  return `${label}:\n${entries.map((entry) => {
    const explanation = entry?.explanation ? ` - ${entry.explanation}` : "";
    return `- ${entry?.value || ""}${explanation}`;
  }).join("\n")}`;
}

function focusPrimaryField() {
  contextChoiceInput.focus();
}
