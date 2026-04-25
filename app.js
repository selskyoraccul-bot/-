const API_BASE = "/api";
const state = defaultState();
let currentPatientId = null;
let currentAnalysisId = null;
let currentGuardianId = null;
let currentTemplateId = null;
let syncJob = null;

const authPanel = document.getElementById("auth-panel");
const appPanel = document.getElementById("app-panel");
const logoutBtn = document.getElementById("logout-btn");

const patientsList = document.getElementById("patients-list");
const analysesList = document.getElementById("analyses-list");
const guardiansList = document.getElementById("guardians-list");
const templatesList = document.getElementById("templates-list");

init();

async function init() {
  bindEvents();
  const ok = await pullState();
  if (!ok) {
    alert("Не удалось подключиться к серверу. Запустите server.js и откройте сайт через него.");
  }
  renderAuthState();
  startSync();
}

function bindEvents() {
  document.getElementById("register-btn").addEventListener("click", registerUser);
  document.getElementById("login-btn").addEventListener("click", loginUser);
  logoutBtn.addEventListener("click", logoutUser);
  document.getElementById("add-patient-btn").addEventListener("click", addPatient);
  document.getElementById("patient-search").addEventListener("input", renderPatients);
  document.getElementById("patient-info-form").addEventListener("submit", savePatientInfo);
  document.getElementById("add-analysis-btn").addEventListener("click", addAnalysis);
  document.getElementById("save-analysis-btn").addEventListener("click", saveAnalysis);
  document.getElementById("save-diagnosis-btn").addEventListener("click", saveDiagnosis);
  document.getElementById("add-guardian-btn").addEventListener("click", addGuardian);
  document.getElementById("delete-guardian-btn").addEventListener("click", deleteGuardian);
  document.getElementById("guardian-form").addEventListener("submit", saveGuardian);
  document.getElementById("upload-template-btn").addEventListener("click", uploadTemplate);
  document.getElementById("open-template-btn").addEventListener("click", openTemplate);
  document.getElementById("delete-template-btn").addEventListener("click", deleteTemplate);

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  });
}

function defaultState() {
  return {
    users: [],
    sessionUserId: null,
    patients: [],
    analyses: [],
    diagnoses: [],
    guardians: [],
    templates: [],
  };
}

async function pullState() {
  try {
    const response = await fetch(`${API_BASE}/state`);
    if (!response.ok) return false;
    const remote = await response.json();
    const fresh = { ...defaultState(), ...remote };
    Object.keys(state).forEach((key) => delete state[key]);
    Object.assign(state, fresh);
    return true;
  } catch {
    return false;
  }
}

async function pushState() {
  try {
    await fetch(`${API_BASE}/state`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state),
    });
    return true;
  } catch {
    alert("Ошибка сохранения на сервер.");
    return false;
  }
}

function saveState() {
  void pushState();
}

function startSync() {
  if (syncJob) clearInterval(syncJob);
  syncJob = setInterval(async () => {
    if (!state.sessionUserId) return;
    const before = JSON.stringify(state);
    const ok = await pullState();
    if (!ok) return;
    if (before !== JSON.stringify(state)) {
      renderAuthState();
    }
  }, 3000);
}

function uid(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

function hashPassword(input) {
  return btoa(unescape(encodeURIComponent(input))).slice(0, 40);
}

function registerUser() {
  const username = document.getElementById("auth-username").value.trim();
  const password = document.getElementById("auth-password").value;
  if (!username || !password) return alert("Введите имя пользователя и пароль.");
  if (state.users.some((u) => u.username === username)) return alert("Такое имя пользователя уже существует.");
  state.users.push({ id: uid("u"), username, passwordHash: hashPassword(password) });
  saveState();
  alert("Пользователь зарегистрирован. Теперь войдите.");
}

function loginUser() {
  const username = document.getElementById("auth-username").value.trim();
  const password = document.getElementById("auth-password").value;
  const user = state.users.find((u) => u.username === username);
  if (!user || user.passwordHash !== hashPassword(password)) return alert("Неверное имя пользователя или пароль.");
  state.sessionUserId = user.id;
  saveState();
  renderAuthState();
}

function logoutUser() {
  state.sessionUserId = null;
  currentPatientId = null;
  currentAnalysisId = null;
  currentGuardianId = null;
  currentTemplateId = null;
  saveState();
  renderAuthState();
}

function renderAuthState() {
  const loggedIn = Boolean(state.sessionUserId);
  authPanel.classList.toggle("hidden", loggedIn);
  appPanel.classList.toggle("hidden", !loggedIn);
  logoutBtn.classList.toggle("hidden", !loggedIn);
  if (loggedIn) renderApp();
}

function renderApp() {
  renderPatients();
  renderAnalyses();
  renderDiagnosis();
  renderGuardians();
  renderTemplates();
}

function renderPatients() {
  const query = document.getElementById("patient-search").value.trim().toLowerCase();
  const rows = state.patients
    .filter((p) => !query || p.fullName.toLowerCase().includes(query))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "ru"));

  patientsList.innerHTML = rows
    .map((p) => `<li data-id="${p.id}" class="${p.id === currentPatientId ? "active" : ""}">${escapeHTML(p.fullName)}</li>`)
    .join("") || "<li>Пациентов пока нет.</li>";

  patientsList.querySelectorAll("li[data-id]").forEach((li) => {
    li.addEventListener("click", () => {
      currentPatientId = li.dataset.id;
      currentAnalysisId = null;
      currentGuardianId = null;
      fillPatientInfo();
      renderApp();
    });
  });
}

function addPatient() {
  const fullName = prompt("Введите ФИО / имя пациента:");
  if (!fullName || !fullName.trim()) return;
  if (state.patients.some((p) => p.fullName.toLowerCase() === fullName.trim().toLowerCase())) {
    return alert("Такой человек уже добавлен.");
  }
  state.patients.push({ id: uid("p"), fullName: fullName.trim(), birthDate: "", phone: "", notes: "" });
  saveState();
  renderPatients();
}

function fillPatientInfo() {
  const patient = state.patients.find((p) => p.id === currentPatientId);
  document.getElementById("info-name").value = patient?.fullName || "";
  document.getElementById("info-birth").value = patient?.birthDate || "";
  document.getElementById("info-phone").value = patient?.phone || "";
  document.getElementById("info-notes").value = patient?.notes || "";
}

function savePatientInfo(event) {
  event.preventDefault();
  if (!currentPatientId) return alert("Сначала выберите человека.");
  const patient = state.patients.find((p) => p.id === currentPatientId);
  if (!patient) return;
  const fullName = document.getElementById("info-name").value.trim();
  if (!fullName) return alert("ФИО не может быть пустым.");
  patient.fullName = fullName;
  patient.birthDate = document.getElementById("info-birth").value.trim();
  patient.phone = document.getElementById("info-phone").value.trim();
  patient.notes = document.getElementById("info-notes").value.trim();
  saveState();
  renderPatients();
  alert("Информация о пациенте обновлена.");
}

function analysesForCurrentPatient() {
  return state.analyses.filter((a) => a.patientId === currentPatientId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function renderAnalyses() {
  const list = analysesForCurrentPatient();
  analysesList.innerHTML = list
    .map((a) => `<li data-id="${a.id}" class="${a.id === currentAnalysisId ? "active" : ""}">${escapeHTML(a.title)}</li>`)
    .join("") || "<li>Документов пока нет.</li>";

  analysesList.querySelectorAll("li[data-id]").forEach((li) => {
    li.addEventListener("click", () => {
      currentAnalysisId = li.dataset.id;
      const row = state.analyses.find((a) => a.id === currentAnalysisId);
      document.getElementById("analysis-text").value = row?.content || "";
      renderAnalyses();
    });
  });

  if (!currentAnalysisId) document.getElementById("analysis-text").value = "";
}

function addAnalysis() {
  if (!currentPatientId) return alert("Сначала выберите человека в списке слева.");
  const title = prompt("Название документа анализов:");
  if (!title || !title.trim()) return;
  state.analyses.push({
    id: uid("a"),
    patientId: currentPatientId,
    title: title.trim(),
    content: "",
    updatedBy: state.sessionUserId,
    updatedAt: new Date().toISOString(),
  });
  saveState();
  renderAnalyses();
}

function saveAnalysis() {
  if (!currentAnalysisId) return alert("Выберите документ анализов.");
  const row = state.analyses.find((a) => a.id === currentAnalysisId);
  if (!row) return;
  row.content = document.getElementById("analysis-text").value;
  row.updatedBy = state.sessionUserId;
  row.updatedAt = new Date().toISOString();
  saveState();
  renderAnalyses();
  alert("Документ анализов обновлен и доступен всем пользователям.");
}

function renderDiagnosis() {
  const row = state.diagnoses.find((d) => d.patientId === currentPatientId);
  document.getElementById("diagnosis-text").value = row?.diagnosisText || "";
}

function saveDiagnosis() {
  if (!currentPatientId) return alert("Сначала выберите человека.");
  const text = document.getElementById("diagnosis-text").value;
  const existing = state.diagnoses.find((d) => d.patientId === currentPatientId);
  if (existing) {
    existing.diagnosisText = text;
    existing.updatedBy = state.sessionUserId;
    existing.updatedAt = new Date().toISOString();
  } else {
    state.diagnoses.push({
      patientId: currentPatientId,
      diagnosisText: text,
      updatedBy: state.sessionUserId,
      updatedAt: new Date().toISOString(),
    });
  }
  saveState();
  alert("Диагноз сохранен.");
}

function guardiansForCurrentPatient() {
  return state.guardians.filter((g) => g.patientId === currentPatientId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function renderGuardians() {
  const rows = guardiansForCurrentPatient();
  guardiansList.innerHTML = rows
    .map((g) => {
      const caption = `${g.fullName || "Без имени"}${g.relationType ? ` (${g.relationType})` : ""}`;
      return `<li data-id="${g.id}" class="${g.id === currentGuardianId ? "active" : ""}">${escapeHTML(caption)}</li>`;
    })
    .join("") || "<li>Опекунов пока нет.</li>";

  guardiansList.querySelectorAll("li[data-id]").forEach((li) => {
    li.addEventListener("click", () => {
      currentGuardianId = li.dataset.id;
      const row = state.guardians.find((g) => g.id === currentGuardianId);
      document.getElementById("guardian-name").value = row?.fullName || "";
      document.getElementById("guardian-phone").value = row?.phone || "";
      document.getElementById("guardian-relation").value = row?.relationType || "";
      document.getElementById("guardian-notes").value = row?.notes || "";
      renderGuardians();
    });
  });

  if (!currentGuardianId) {
    document.getElementById("guardian-form").reset();
  }
}

function addGuardian() {
  if (!currentPatientId) return alert("Сначала выберите человека в списке слева.");
  const fullName = prompt("Введите ФИО опекуна:");
  if (!fullName || !fullName.trim()) return;
  const relationType = (prompt("Введите степень родства:") || "").trim();
  const phone = (prompt("Введите телефон опекуна:") || "").trim();
  state.guardians.push({
    id: uid("g"),
    patientId: currentPatientId,
    fullName: fullName.trim(),
    phone,
    relationType,
    notes: "",
    updatedBy: state.sessionUserId,
    updatedAt: new Date().toISOString(),
  });
  saveState();
  renderGuardians();
}

function saveGuardian(event) {
  event.preventDefault();
  if (!currentGuardianId) return alert("Выберите опекуна.");
  const row = state.guardians.find((g) => g.id === currentGuardianId);
  if (!row) return;
  const fullName = document.getElementById("guardian-name").value.trim();
  if (!fullName) return alert("Укажите ФИО опекуна.");
  row.fullName = fullName;
  row.phone = document.getElementById("guardian-phone").value.trim();
  row.relationType = document.getElementById("guardian-relation").value.trim();
  row.notes = document.getElementById("guardian-notes").value.trim();
  row.updatedBy = state.sessionUserId;
  row.updatedAt = new Date().toISOString();
  saveState();
  renderGuardians();
  alert("Информация об опекуне обновлена и доступна всем пользователям.");
}

function deleteGuardian() {
  if (!currentGuardianId) return alert("Выберите опекуна для удаления.");
  if (!confirm("Удалить выбранного опекуна?")) return;
  state.guardians = state.guardians.filter((g) => g.id !== currentGuardianId);
  currentGuardianId = null;
  saveState();
  renderGuardians();
}

function renderTemplates() {
  templatesList.innerHTML = state.templates
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    .map((t) => `<li data-id="${t.id}" class="${t.id === currentTemplateId ? "active" : ""}">${escapeHTML(t.displayName)} | ${new Date(t.uploadedAt).toLocaleString("ru-RU")}</li>`)
    .join("") || "<li>Шаблонов пока нет.</li>";

  templatesList.querySelectorAll("li[data-id]").forEach((li) => {
    li.addEventListener("click", () => {
      currentTemplateId = li.dataset.id;
      renderTemplates();
    });
  });
}

function uploadTemplate() {
  const fileInput = document.getElementById("template-file");
  const file = fileInput.files[0];
  if (!file) return alert("Выберите файл шаблона.");
  const reader = new FileReader();
  reader.onload = () => {
    state.templates.push({
      id: uid("t"),
      displayName: file.name,
      mimeType: file.type || "application/octet-stream",
      dataUrl: String(reader.result),
      uploadedBy: state.sessionUserId,
      uploadedAt: new Date().toISOString(),
    });
    saveState();
    fileInput.value = "";
    renderTemplates();
    alert("Документ добавлен в шаблоны.");
  };
  reader.readAsDataURL(file);
}

function openTemplate() {
  if (!currentTemplateId) return alert("Выберите шаблон в списке.");
  const row = state.templates.find((t) => t.id === currentTemplateId);
  if (!row) return;
  const a = document.createElement("a");
  a.href = row.dataUrl;
  a.download = row.displayName;
  a.click();
}

function deleteTemplate() {
  if (!currentTemplateId) return alert("Выберите шаблон для удаления.");
  const row = state.templates.find((t) => t.id === currentTemplateId);
  if (!row) return;
  if (!confirm(`Удалить шаблон '${row.displayName}'?`)) return;
  state.templates = state.templates.filter((t) => t.id !== currentTemplateId);
  currentTemplateId = null;
  saveState();
  renderTemplates();
}

function activateTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-content").forEach((tab) => {
    tab.classList.toggle("active", tab.id === `tab-${tabName}`);
  });
}

function escapeHTML(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
