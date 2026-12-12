/* Leituras idempotentes. Abrir o site nunca inicializa nem sobrescreve o banco. */
(function () {
  const subscriptions = new Map();
  const errors = new Map();

  function listen(group, db, path, receive, onError) {
    const key = `${group}:${path}`;
    if (subscriptions.has(key)) return;
    const ref = db.ref(path);
    const callback = snap => {
      if (subscriptions.get(key)?.callback !== callback) return;
      errors.delete(key);
      window.AppState.ui[`${group}Error`] = [...errors].find(([k]) => k.startsWith(group + ":"))?.[1] || null;
      receive(snap.val());
      updateConnectionStatus();
    };
    subscriptions.set(key, { ref, callback });
    ref.on("value", callback, error => {
      if (subscriptions.get(key)?.callback !== callback) return;
      errors.set(key, error.message || "Falha ao carregar dados");
      window.AppState.ui[`${group}Error`] = errors.get(key);
      // O Firebase remove listeners cancelados; permite uma nova tentativa explícita.
      subscriptions.delete(key);
      onError?.(error);
      updateConnectionStatus();
      document.dispatchEvent(new CustomEvent(`${group}:updated`));
    });
  }

  function connection(group, db) {
    listen(group, db, ".info/connected", value => {
      window.AppState.ui[`${group}Connected`] = value === true;
    });
  }

  window.startJetListeners = function () {
    const state = window.AppState;
    connection("jet", window.jetDb);
    for (const field of ["rosters", "teams", "currentSeason", "hallOfFame"]) {
      listen("jet", window.jetDb, window.JET_PATHS[field], value => {
        state.jet[field] = value || (field === "currentSeason" ? "Temporada 1" : field === "teams" ? [] : {});
        if (field === "rosters") state.ui.jetLoaded = true;
        state.jet.lastUpdated = Date.now();
        document.dispatchEvent(new CustomEvent("jet:updated"));
      });
    }
  };

  function stopGroup(group) {
    subscriptions.forEach(({ ref, callback }, key) => {
      if (key.startsWith(group + ":")) {
        ref.off("value", callback);
        subscriptions.delete(key);
      }
    });
    for (const key of errors.keys()) if (key.startsWith(group + ":")) errors.delete(key);
    window.AppState.ui[`${group}Error`] = null;
  }

  window.DataListeners = { listen, stopGroup };

  window.startMarketListeners = function () {
    const state = window.AppState;
    connection("market", window.marketDb);
    const defaults = { currency:"USD", currencySymbol:"US$", transferWindowOpen:false,
      jetLeagueUrl:"https://teste-jet.pages.dev", statsRound:null, staff:{} };
    for (const field of ["players", "transfers", "rumors"]) {
      listen("market", window.marketDb, field, value => {
        state.market[field] = value || {};
        if (field === "players") state.ui.marketLoaded = true;
        if (field === "transfers") state.ui.transfersLoaded = true;
        updated();
      });
    }
    for (const [field, fallback] of Object.entries(defaults)) {
      listen("market", window.marketDb, "settings/" + field, value => {
        state.market.settings[field] = value ?? fallback;
        if (field === "staff") state.ui.staffLoaded = true;
        updated();
      });
    }
    if (window.isMarketAdmin?.()) window.loadMarketAdminData();
    else if (state.ui.clubError) { stopGroup("club"); window.watchMarketClub(state.ui.selectedClub); }
  };

  function updated() { document.dispatchEvent(new CustomEvent("market:updated")); }
  // Visitantes recebem apenas o perfil do clube aberto. O editor e a auditoria
  // administrativos precisam da coleção completa.
  window.watchMarketClub = function(name) {
    if (!window.marketDb || !name || window.isMarketAdmin?.() || !Object.hasOwn(AppState.jet.rosters || {},name)) return;
    const key = ProfileData.clubKey(name);
    const path = "settings/clubProfiles/" + key;
    if (subscriptions.has("club:" + path) || errors.has("club:" + path)) return;
    stopGroup("club");
    listen("club", window.marketDb, path, value => {
      (AppState.market.settings.clubProfiles ||= {})[key] = value || {};
      updated();
    }, updated);
  };
  window.loadMarketAdminData = function() {
    if (!window.marketDb || !window.isMarketAdmin?.()) return;
    stopGroup("club");
    for (const field of ["clubProfiles","staffArchive","syncedMatches"]) {
      listen("adminData", window.marketDb, "settings/" + field, value => {
        AppState.market.settings[field] = value || {};
        AppState.ui[field+"Loaded"] = true;
        updated();
      }, () => { AppState.ui[field+"Loaded"] = false; updated(); });
    }
  };
  window.releaseMarketAdminData = function() {
    stopGroup("adminData");
    for (const field of ["clubProfiles","staffArchive","syncedMatches"]) {
      delete AppState.market.settings[field];
      AppState.ui[field+"Loaded"] = false;
    }
  };

  window.stopDataListeners = function () {
    subscriptions.forEach(({ ref, callback }) => ref.off("value", callback));
    subscriptions.clear();
    window.releaseMarketAdminData();
    window.AppState.ui.staffLoaded = false;
    errors.clear();
    window.AppState.ui.jetError = null;
    window.AppState.ui.marketError = null;
    window.AppState.ui.jetConnected = false;
    window.AppState.ui.marketConnected = false;
    window.stopFantasyListeners?.();
    updateConnectionStatus();
  };
})();

function updateConnectionStatus() {
  const el = document.getElementById("connectionStatus");
  if (!el) return;
  const ui = window.AppState.ui;
  const jetOk = ui.jetConnected && !ui.jetError;
  const marketOk = ui.marketConnected && !ui.marketError;
  const status = jetOk && marketOk ? "online" : jetOk || marketOk ? "partial" : "offline";
  el.innerHTML = `<span class="status-dot ${status}"></span> ${status === "online" ? "Online" : status === "partial" ? "Parcial" : "Offline"}`;
  el.className = `connection-status ${status}`;
  el.title = ui.jetError || ui.marketError || (status === "online" ? "Jet League + Market conectados" : "Aguardando conexão com Jet League e Market");
  document.dispatchEvent(new CustomEvent("connection:updated"));
}

window.updateConnectionStatus = updateConnectionStatus;
