const $ = (s) => document.querySelector(s);
const SYSTEM_URL = /^(chrome|brave|chrome-extension|about|devtools|view-source):/i;

let allTabs = [];
let toastTimer, refreshTimer;

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function toast(msg, kind) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = kind ? `show ${kind}` : "show";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3000);
}

const canHibernate = (t) => !t.active && !t.discarded && !SYSTEM_URL.test(t.url || "");

// discard pode rejeitar ou resolver sem aba; os dois contam como falha
async function discard(id) {
  try {
    return Boolean(await chrome.tabs.discard(id));
  } catch {
    return false;
  }
}

async function hibernate(tab) {
  if (await discard(tab.id)) toast("Aba hibernada — RAM liberada.", "ok");
  else toast("O Brave não deixou hibernar esta aba.", "err");
  await refresh();
}

async function open(tab) {
  try {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } catch {
    toast("Não foi possível abrir. A aba ainda existe?", "err");
    await refresh();
  }
}

async function hibernateOthers() {
  const button = $("#hibernate-others");
  button.disabled = true;
  await refresh(); // evita agir sobre uma lista velha
  const targets = allTabs.filter((t) => canHibernate(t) && !t.audible);
  const results = await Promise.all(targets.map((t) => discard(t.id)));
  const ok = results.filter(Boolean).length;
  const fail = results.length - ok;
  toast(`Hibernadas: ${ok}` + (fail ? `. Falharam: ${fail}` : ""), fail ? (ok ? "" : "err") : "ok");
  await refresh();
}

function favicon(tab) {
  const placeholder = () => el("span", "fav none");
  if (!tab.url) return placeholder();
  const img = el("img", "fav");
  img.alt = "";
  img.onerror = () => img.replaceWith(placeholder());
  // API interna _favicon: lê do cache do navegador, sem requisição externa
  img.src = chrome.runtime.getURL(
    "/_favicon/?pageUrl=" + encodeURIComponent(tab.url) + "&size=32"
  );
  return img;
}

function row(tab) {
  const r = el("div", "tab" + (tab.discarded ? " hibernated" : ""));
  const name = el("button", "open", tab.title || tab.url || "(sem título)");
  name.title = tab.url || "";
  name.onclick = () => open(tab);
  r.append(favicon(tab), name);

  const note = tab.active ? "atual" : tab.discarded ? "hibernada" : tab.audible ? "com áudio" : "";
  if (note) r.append(el("span", "note", note));

  if (canHibernate(tab)) {
    const b = el("button", "sleep", "Hibernar");
    b.onclick = () => hibernate(tab);
    r.append(b);
  }
  return r;
}

function render() {
  const q = $("#filter").value.trim().toLowerCase();
  const tabs = allTabs.filter((t) => `${t.title} ${t.url}`.toLowerCase().includes(q));
  const windows = [...new Set(allTabs.map((t) => t.windowId))];
  const asleep = allTabs.filter((t) => t.discarded).length;

  $("#stats").textContent = `${asleep} de ${allTabs.length} hibernadas`;
  $("#hibernate-others").disabled = !allTabs.some((t) => canHibernate(t) && !t.audible);

  const nodes = [];
  let last;
  for (const t of tabs) {
    if (windows.length > 1 && t.windowId !== last) {
      nodes.push(el("div", "win", `Janela ${windows.indexOf(t.windowId) + 1}`));
      last = t.windowId;
    }
    nodes.push(row(t));
  }
  if (!nodes.length) nodes.push(el("div", "empty", "Nenhuma aba corresponde ao filtro."));
  $("#tabs").replaceChildren(...nodes);
}

async function refresh() {
  try {
    allTabs = await chrome.tabs.query({});
    render();
  } catch (e) {
    toast("Erro ao listar abas: " + e.message, "err");
  }
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refresh, 250);
}

// onReplaced: o discard pode trocar o id da aba
for (const event of ["onUpdated", "onRemoved", "onCreated", "onActivated", "onMoved", "onReplaced", "onAttached"]) {
  chrome.tabs[event].addListener(scheduleRefresh);
}
$("#filter").addEventListener("input", render);
$("#hibernate-others").addEventListener("click", hibernateOthers);
refresh();
