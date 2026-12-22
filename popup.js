const $ = (selector) => document.querySelector(selector);
const SYSTEM_URL = /^(chrome|brave|chrome-extension|about|devtools|view-source):/i;

const MOON_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.2 14.2A8.4 8.4 0 0 1 9.8 3.8a8.5 8.5 0 1 0 10.4 10.4Z"/></svg>`;
const CHECK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.2 14.2A8.4 8.4 0 0 1 9.8 3.8a8.5 8.5 0 1 0 10.4 10.4Z"/><path d="m8 12 2.3 2.3L15.8 9"/></svg>`;

let allTabs = [];
let toastTimer, refreshTimer;
let firstRender = true;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

function toast(message, kind) {
  const node = $("#toast");
  $("#toast-text").textContent = message;
  node.className = "toast show" + (kind ? ` ${kind}` : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("show"), 3000);
}

const canHibernate = (tab) => !tab.active && !tab.discarded && !SYSTEM_URL.test(tab.url || "");

function hostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function hueFor(text) {
  let hue = 0;
  for (const char of text) hue = (hue * 31 + char.codePointAt(0)) % 360;
  return hue;
}

// discard pode rejeitar ou resolver sem aba; os dois contam como falha
async function discard(id) {
  try {
    return Boolean(await chrome.tabs.discard(id));
  } catch {
    return false;
  }
}

async function hibernate(tab, button) {
  button.disabled = true;
  if (await discard(tab.id)) {
    button.classList.add("done");
    button.innerHTML = CHECK_ICON;
    toast("Aba hibernada — RAM liberada.", "ok");
    // deixa o check aparecer antes de a lista ser reconstruída
    setTimeout(refresh, 380);
    return;
  }
  toast("O Brave não deixou hibernar esta aba.", "err");
  await refresh();
}

async function openTab(tab) {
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
  button.disabled = true; // render() reabilita o botão; mantém travado durante a operação

  const targets = allTabs.filter((tab) => canHibernate(tab) && !tab.audible);
  if (!targets.length) {
    toast("Nenhuma aba disponível para hibernar.", "");
    await refresh();
    return;
  }

  const results = await Promise.all(targets.map((tab) => discard(tab.id)));
  const ok = results.filter(Boolean).length;
  const fail = results.length - ok;

  if (!fail) toast(`${plural(ok, "aba hibernada", "abas hibernadas")}.`, "ok");
  else if (!ok) toast("O Brave não deixou hibernar nenhuma aba.", "err");
  else toast(`Hibernadas: ${ok} · falharam: ${fail}`, "");
  await refresh();
}

function favicon(tab) {
  const host = hostname(tab.url);
  const tile = el("div", "favicon");
  const hue = hueFor(host || tab.title || "aba");
  tile.style.setProperty("--icon-bg", `hsl(${hue} 30% 19%)`);
  tile.style.setProperty("--icon-fg", `hsl(${hue} 72% 74%)`);

  const fallback = () => {
    tile.replaceChildren();
    tile.textContent = (host || tab.title || "?").trim().charAt(0).toUpperCase() || "?";
  };

  if (!tab.url) {
    fallback();
    return tile;
  }

  const img = document.createElement("img");
  img.alt = "";
  img.onerror = fallback;
  // API interna _favicon: lê do cache do navegador, sem requisição externa
  img.src = chrome.runtime.getURL(
    "/_favicon/?pageUrl=" + encodeURIComponent(tab.url) + "&size=32"
  );
  tile.append(img);
  return tile;
}

function row(tab, animate) {
  const node = el("article", "tab" + (animate ? " enter" : ""));
  if (tab.active) node.classList.add("is-current");
  if (tab.discarded) node.classList.add("is-sleeping");

  node.append(favicon(tab));

  const info = el("div", "tab-info");
  const titleLine = el("div", "tab-title-line");

  const openButton = el("button", "open", tab.title || tab.url || "(sem título)");
  openButton.type = "button";
  openButton.title = tab.url || "";
  openButton.onclick = () => openTab(tab);
  titleLine.append(openButton);

  if (tab.active) titleLine.append(el("span", "mini-tag current", "ATUAL"));
  else if (tab.discarded) titleLine.append(el("span", "mini-tag sleeping", "HIBERNADA"));
  else if (tab.audible) titleLine.append(el("span", "mini-tag audio", "ÁUDIO"));

  const domain = hostname(tab.url);
  info.append(titleLine);
  if (domain) info.append(el("span", "tab-domain", domain));
  node.append(info);

  const action = el("button", "hibernate-btn");
  action.type = "button";
  if (canHibernate(tab)) {
    action.innerHTML = MOON_ICON;
    action.title = "Hibernar esta aba";
    action.setAttribute("aria-label", `Hibernar ${tab.title || tab.url || "aba"}`);
    action.onclick = () => hibernate(tab, action);
  } else if (tab.active) {
    action.innerHTML = MOON_ICON;
    action.disabled = true;
    action.title = "Não é possível hibernar a aba atual";
    action.setAttribute("aria-label", "Aba atual, não pode ser hibernada");
  } else if (tab.discarded) {
    action.innerHTML = CHECK_ICON;
    action.disabled = true;
    action.classList.add("is-asleep");
    action.title = "Aba hibernada";
    action.setAttribute("aria-label", "Aba hibernada");
  } else {
    action.hidden = true;
  }
  node.append(action);
  return node;
}

function render() {
  const query = $("#filter").value.trim().toLocaleLowerCase("pt-BR");
  const visible = allTabs.filter((tab) =>
    `${tab.title || ""} ${tab.url || ""}`.toLocaleLowerCase("pt-BR").includes(query)
  );

  const windowIds = [...new Set(allTabs.map((tab) => tab.windowId))];
  const asleep = allTabs.filter((tab) => tab.discarded).length;
  const canSleep = allTabs.filter(canHibernate).length;
  const canSleepOthers = allTabs.filter((tab) => canHibernate(tab) && !tab.audible).length;

  $("#count").textContent = plural(allTabs.length, "aberta", "abertas");
  $("#stats").textContent = plural(asleep, "hibernada", "hibernadas");
  $("#available").textContent = `${canSleep} ${canSleep === 1 ? "pode" : "podem"} hibernar`;
  $("#hibernate-others").disabled = canSleepOthers === 0;

  const nodes = [];
  let lastWindow;
  for (const tab of visible) {
    if (windowIds.length > 1 && tab.windowId !== lastWindow) {
      nodes.push(el("div", "win", `Janela ${windowIds.indexOf(tab.windowId) + 1}`));
      lastWindow = tab.windowId;
    }
    nodes.push(row(tab, firstRender));
  }

  const list = $("#tabs");
  const scroll = list.scrollTop;
  list.replaceChildren(...nodes);
  list.scrollTop = scroll;
  list.hidden = nodes.length === 0;

  const empty = $("#empty");
  empty.classList.toggle("show", nodes.length === 0);
  if (nodes.length === 0) {
    const hasTabs = allTabs.length > 0;
    empty.querySelector("strong").textContent = hasTabs ? "Nenhuma aba encontrada" : "Nenhuma aba aberta";
    empty.querySelector("p").textContent = hasTabs
      ? "Tente buscar por outro nome ou domínio."
      : "Abra uma aba no navegador para começar.";
  }

  firstRender = false;
}

async function refresh() {
  try {
    allTabs = await chrome.tabs.query({});
    render();
  } catch (error) {
    toast("Erro ao listar abas: " + error.message, "err");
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
$("#filter").addEventListener("keydown", (event) => {
  if (event.key === "Escape" && $("#filter").value) {
    $("#filter").value = "";
    render();
  }
});
$("#hibernate-others").addEventListener("click", hibernateOthers);

refresh();
