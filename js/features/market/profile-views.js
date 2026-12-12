(function () {
  const e = value => escapeHTML(value);
  const expandedClubAchievements = new Set();
  function clubName(name, kind) {
    return kind !== "external" && kind !== "free" && Object.hasOwn(AppState.jet.rosters || {}, name)
      ? `<button class="text-button" data-premium-club="${e(name)}">${e(name)} ↗</button>` : `<strong>${e(name)}</strong>`;
  }
  function contract(p) {
    const term = !["none", "indefinite", "unspecified"].includes(p.contractMode);
    const fields = [
      ["Situação", ProfileData.contractLabel(p)],
      ["Início informado", [p.contractStart, p.contractStartDate].filter(Boolean).join(" · ") || "Não informado"],
      ["Ciclo / temporada final", !term ? "Não se aplica ao tipo de contrato" : p.contractUntil === "—" ? "Não informado" : p.contractUntil],
      ["Data final informada", !term ? "Não se aplica ao tipo de contrato" : p.contractEndDate || "Não informada"]
    ];
    return `<section class="contract-summary section"><div><span class="eyebrow">VÍNCULO CONTRATUAL</span><h2 class="section-h">${e(ProfileData.contractLabel(p))}</h2></div><dl>${fields.map(([label,value]) => `<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`).join("")}</dl>${p.bio || p.description || p.notes ? `<div class="profile-notes">${[p.bio, p.description, p.notes].filter(Boolean).map(note => `<p>${e(note)}</p>`).join("")}</div>` : ""}</section>`;
  }
  // Reconstitui eventos já salvos, sem copiar dados privados da auditoria ou
  // converter a data de edição no calendário fictício do RPG.
  function careerEvents(player) {
    const raw = AppState.market.players[player.key] || {};
    const events = [];
    const push = (label, team, period = "", former = false) => {
      if (team) events.push({label, team, period, former});
    };
    let team = raw.team;
    const logs = Object.entries(raw.changeLog || {}).filter(([,log]) => log?.changes?.status || log?.changes?.team);
    // O Firebase gera chaves cronológicas para os dois registros. Uma transferência
    // oficial pode mudar o clube sem gerar uma edição de perfil.
    const moves = Object.entries(AppState.market.transfers || {}).filter(([,t])=>
      t?.status==="oficial" && (t.playerId ? t.playerId===player.id : t.playerKey===player.key) && t.from && t.to);
    const ordered = moves.length && [...logs,...moves].every(([id])=>/^[-_a-zA-Z0-9]{20}$/.test(id));
    if (ordered) {
      for (const [id,t] of moves) logs.push([id,{changes:{team:{before:t.from,after:t.to}}}]);
      logs.sort(([a],[b])=>a===b?0:a<b?1:-1);
    } else {
      logs.sort(([,a],[,b])=>Number(b.at || 0)-Number(a.at || 0));
      if (moves.length) team = null;
    }
    for (const [, {changes}] of logs) {
      const status = changes.status;
      const before = changes.team ? changes.team.before : team;
      if (status && status.before !== status.after) {
        if (status.after === "aposentado") push("Aposentadoria", before, "", true);
        else if (status.before === "aposentado" && ["ativo","emprestado"].includes(status.after)) push("Retorno à atividade", team);
        else if (status.after === "livre" && status.before) push("Fim do vínculo", before, "", true);
        else if (status.after === "emprestado") push("Empréstimo", team);
      }
      team = before;
    }
    events.reverse();
    const past = new Set();
    for (const [,t] of moves.sort(([,a],[,b])=>String(a.date || "").localeCompare(String(b.date || "")))) {
      const period = [t.season,t.date].filter(Boolean).join(" · ");
      if (t.type==="emprestimo") push("Empréstimo",t.to,period);
      else if (t.date && past.has(t.to) && t.to!=="Livre") push("Retorno ao clube",t.to,period);
      if (t.date) past.add(t.from);
    }
    if (raw.leagueExit?.from && (!raw.leagueExit.playerId || raw.leagueExit.playerId === player.id)) {
      const exit = raw.leagueExit;
      if (!events.some(item=>item.former && item.team===exit.from && item.label==="Fim do vínculo"))
        push(exit.destination ? "Saída para " + exit.destination : "Saída da liga", exit.from, "", true);
    }
    if (player.status === "aposentado" && !events.some(item=>item.label==="Aposentadoria" && item.team===raw.team))
      push("Aposentadoria", raw.team, "", true);
    const staff = window.StaffData?.forPlayer(player);
    if (staff) {
      for (const row of Object.values(staff.careerHistory || {})) {
        if (row?.teamName) push(row.binding || "Comissão técnica", row.teamName,
          [row.fromCycle || row.fromDate,row.toCycle || row.toDate].filter(Boolean).join(" → "));
      }
      if (staff.status === "active") {
        push(staff.role || "Comissão técnica",staff.teamName,[staff.startCycle || staff.startDate,"Atual"].filter(Boolean).join(" → "));
        if (staff.competitive === false && player.status !== "aposentado" && raw.team && !player.freeAgent)
          push("Passou à comissão técnica",raw.team,"",true);
      }
    }
    return events;
  }
  function careerSummary(player) {
    const events = careerEvents(player);
    if (!events.length) return "";
    return `<details class="career-events"><summary>Marcos da carreira (${events.length})</summary><ul>${events.map(item=>
      `<li><strong>${e(item.label)}</strong> · ${e(item.team)}${item.period ? " · "+e(item.period) : ""}</li>`).join("")}</ul></details>`;
  }
  function career(p, automatic) {
    const rows = ProfileData.careerRows(p, automatic);
    const binding = row => String(row.binding || '').trim() || String(row.type || '').trim();
    const showBinding = rows.some(row => binding(row) && !/^(não informado|—|-)$/i.test(binding(row)));
    return `${careerSummary(p)}<p class="affiliation-now">Equipe atual: ${clubName(p.club, p.status === "fora-liga" ? "external" : p.freeAgent ? "free" : "league")} ${window.isMarketAdmin?.() ? `<button type="button" class="btn-gray btn-sm" data-edit-club-start="${e(p.key)}">Ajustar início na equipe</button>` : ""}</p><div class="table-wrap"><table class="career-table"><thead><tr><th>Equipe</th><th>Período informado</th>${showBinding ? "<th>Vínculo</th>" : ""}<th>Observações</th><th>Taxa oficial</th></tr></thead><tbody>${rows.map(row => `<tr><td>${clubName(row.teamName || row.club, row.teamKind)}</td><td>${e(row.from)} → ${e(row.to)}${row.fromCycle && row.fromDate || row.toCycle && row.toDate ? `<small>${e(row.fromDate || "Não informado")} → ${e(row.toDate || "Não informado")}</small>` : ""}</td>${showBinding ? `<td>${e(binding(row) || "—")}</td>` : ""}<td>${e(row.notes || "—")}</td><td>${row.fee != null && row.origins.includes("official") ? formatUSD(row.fee, true) : "—"}</td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-edit-club-start]");
    if (button) window.ProfileEditor?.openAgent(button.dataset.editClubStart, "club-start");
  });
  const unknown = value => value || "informação não registrada";
  const icons = { nacional:"🥇",lji:"🥈",mundial:"🏆",eventoEspecial:"🏅",individual:"⭐" };
  function clubCard({row, player}) {
    const type = ProfileData.achievementTypes[row.type] || "Conquista";
    const result = [row.result, row.season].filter(Boolean).map(e).join(" · ");
    const details = [row.competitionName && type, row.type === "individual" ? "Prêmio individual" : "Conquista coletiva",
      row.date, row.officialId && "Campeonato registrado"].filter(Boolean).map(e).join(" · ");
    return `<article class="glory-card">
      <details>
        <summary>
          <span class="glory-icon" aria-hidden="true">${icons[row.type] || "🏆"}</span>
          <span>${e(row.competitionName || type)}${result ? `<span class="glory-result">${result}</span>` : ""}</span>
        </summary>
        <small>${details}</small>
        ${row.notes ? `<p class="glory-notes">${e(row.notes)}</p>` : ""}
      </details>
      <div class="club-glory-links"><button type="button" class="text-button" data-premium-player="${e(player.key)}">${e(player.name)} ↗</button> · ${clubName(row.teamName,row.teamKind)}</div>
    </article>`;
  }
  function achievementCards(entries, staff = false) {
    return `<div class="glory-timeline">${entries.map(({row,player})=>`<article class="glory-card"><span class="glory-icon" aria-hidden="true">${icons[row.type] || "🏆"}</span><div><span class="eyebrow">${e(ProfileData.achievementTypes[row.type] || "Conquista")}</span><h3>${e(unknown(row.competitionName))}</h3><p class="glory-result">${e(unknown(row.result))}</p>${player ? `<p>Agente: <button class="text-button" data-premium-player="${e(player.key)}">${e(player.name)} ↗</button></p>` : ""}<dl><div><dt>Equipe representada</dt><dd>${row.teamName ? clubName(row.teamName,row.teamKind) : unknown("")}</dd></div><div><dt>Ciclo / temporada</dt><dd>${e(unknown(row.season))}</dd></div><div><dt>Data</dt><dd>${e(unknown(row.date))}</dd></div></dl>${row.notes ? `<p class="glory-notes">${e(row.notes)}</p>` : ""}<small>${staff ? "Conquista como manager / coach" : row.type==='individual' ? "Prêmio individual" : "Conquista coletiva"}${row.officialId ? " · Campeonato registrado" : ""}</small></div></article>`).join("")}</div>`;
  }
  function achievements(p) {
    const entries = Object.values(p.achievements || {}).map(row=>({row}));
    const linked = {};
    entries.forEach(({row})=>{if(row.legacySlot && row.type!=="individual") (linked[row.type] ||= new Set()).add(row.legacySlot);});
    return `<section class="section agent-glory"><div class="glory-heading"><h2 class="section-h">Histórico das conquistas</h2>${window.isMarketAdmin?.() ? `<button class="btn-primary btn-sm" id="manageAchievements" onclick="ProfileEditor.openAgent('${escapeInlineJsSingle(p.key)}','glory')">Gerenciar conquistas</button>` : ""}</div><div class="glory-coverage">${Object.entries(ProfileData.achievementTypes).filter(([key])=>key!=="individual" && p.titles?.[key]>0).map(([key,label])=>`<p>${label}: ${linked[key]?.size || 0} de ${e(p.titles[key])} título(s) com detalhes históricos.${p.titles[key]>(linked[key]?.size || 0) ? " Demais títulos: informação não registrada." : ""}</p>`).join("")}</div>${entries.length ? achievementCards(entries) : '<p class="empty-state">Conquistas detalhadas: informação não registrada.</p>'}</section>`;
  }
  function clubAchievements(name) {
    const visible=document.querySelector?.('details[data-club-achievements]');
    if(visible?.dataset.clubAchievements===name) {
      if(visible.open)expandedClubAchievements.add(name);
      else expandedClubAchievements.delete(name);
    }
    const entries = [];
    getAllPlayersFlat().forEach(player=>Object.values(player.achievements || {}).forEach(row=>{
      if (row.playerId === player.id && row.teamKind === "league" && row.teamName === name && row.teamKey === ProfileData.clubKey(name)) entries.push({row,player});
    }));
    return entries.length ? `<details class="section club-agent-glory history-disclosure" data-club-achievements="${e(name)}"${expandedClubAchievements.has(name)?' open':''}><summary class="history-disclosure-summary"><h2>Conquistas históricas dos agentes</h2></summary><div class="history-disclosure-content"><p class="market-note">Participações individuais pela equipe. Não alteram o quadro de títulos institucionais nem o elenco atual.</p><div class="club-glory-grid">${entries.map(clubCard).join("")}</div></div></details>` : "";
  }
  document.addEventListener('toggle',event=>{
    const el=event.target;
    if(!el.isConnected || !el.matches?.('details[data-club-achievements]'))return;
    if(el.open)expandedClubAchievements.add(el.dataset.clubAchievements);
    else expandedClubAchievements.delete(el.dataset.clubAchievements);
  },true);
  window.ProfileViews = { contract, career, careerEvents, clubName, achievements, clubAchievements, achievementCards };
})();
