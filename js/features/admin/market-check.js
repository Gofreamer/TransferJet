/* Diagnóstico local. Somente dados já carregados, sem operações de escrita. */
(function () {
  function inspect(players, market, rosters) {
    const issues = [];
    const report = (group, name, message) => issues.push({group, name, message});
    const ids = new Map(), names = new Map(), league = new Map();
    function add(map,key,value) {
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(value);
    }
    for (const [club, list] of Object.entries(rosters)) {
      for (const agent of list || []) add(league,Market.normalize(agent.n || ""),club);
    }
    for (const p of players) {
      add(ids,p.id,p.name);
      add(names,Market.normalize(p.name),p);
    }
    for (const list of ids.values()) if (list.length>1)
      report("Identidade",list.join(" / "),"O mesmo identificador aparece em mais de um cadastro.");
    for (const [name,list] of names) {
      if (list.length>1) report("Identidade",list[0].name,"Nomes iguais. Confira se são homônimos antes de sincronizar.");
      const teams=league.get(name) || [];
      if (teams.length>1) report("Jet League",list[0].name,"Nome repetido nos elencos de "+teams.join(", ")+".");
    }
    for (const [key,p] of Object.entries(market.players || {})) {
      const name=p.name || key;
      const normalized=Market.normalize(name);
      const clubs=league.get(normalized) || [];
      if (clubs.length===1 && names.get(normalized)?.length===1) {
        if (p.status==="aposentado" || p.status==="livre" || p.status==="fora-liga")
          report("Jet League",name,"Status "+p.status+" no Market, ainda no elenco de "+clubs[0]+".");
        else if (p.team && p.team!==clubs[0]) report("Jet League",name,"Market em "+p.team+" e liga em "+clubs[0]+".");
      } else if (!clubs.length && p.team && Object.hasOwn(rosters,p.team) && !p.freeAgent &&
        !["aposentado","livre","fora-liga"].includes(p.status) && !Object.values(market.settings?.staff || {}).some(s=>s.playerKey===key && s.competitive===false))
        report("Jet League",name,"Sem correspondência pelo nome em "+p.team+". Confira renomeações.");
      const stats=p.stats || {};
      if (["P","V","D"].some(field=>stats[field]!=null && (!Number.isInteger(Number(stats[field])) || Number(stats[field])<0)) ||
          (stats.P!=null && Number(stats.V||0)+Number(stats.D||0)>Number(stats.P)))
        report("Desempenho",name,"Confira participações, vitórias e derrotas.");
      for (const row of Object.values(p.achievements || {})) {
        if (row.type!=="individual" && !row.teamName) report("Conquistas",name,"Conquista coletiva sem equipe.");
        else if (row.teamKind==="league" && row.teamName && row.teamKey!==ProfileData.clubKey(row.teamName))
          report("Conquistas",name,"Identificação da equipe divergente em "+row.teamName+".");
        if (row.playerId && row.playerId!==(p.id || "legacy:"+key)) report("Conquistas",name,"O identificador da conquista difere do cadastro.");
      }
      for (const row of Object.values(p.careerHistory || {})) {
        if (!row.teamName || (!row.fromCycle && !row.fromDate) || (row.fromDate && row.toDate && row.toDate<row.fromDate))
          report("Carreira",name,"Revise a equipe e o período da passagem por "+(row.teamName || "equipe não informada")+".");
      }
    }
    for (const t of Object.values(market.transfers || {})) {
      if (t.status!=="oficial") continue;
      if (!t.from || !t.to || t.from===t.to || players.filter(p=>Market.transferMatches(t,p,players)).length!==1)
        report("Transferências",t.playerName || t.playerKey || "Sem nome","Confira origem, destino e identidade do agente.");
    }
    for (const row of Object.values(market.settings?.staff || {})) {
      if (row.kind==="linked" && !players.some(p=>p.key===row.playerKey && p.id===row.playerId))
        report("Comissão",row.teamName || row.role,"O vínculo não corresponde a um agente cadastrado.");
    }
    return issues;
  }
  function render() {
    ProfileData.requireAdmin();
    const target=document.getElementById("adminTabContent"), {market,jet,ui}=AppState;
    const ready=ui.jetLoaded && ui.marketLoaded && ui.staffLoaded && ui.transfersLoaded &&
      ui.marketConnected && ui.jetConnected && !ui.marketError && !ui.jetError;
    const players=ready ? getAllPlayersFlat() : [];
    const issues=ready ? inspect(players,market,jet.rosters) : [];
    const groups=[...new Set(issues.map(item=>item.group))];
    const e=escapeHTML;
    target.innerHTML=`<section class="market-check"><h3>Integridade do mercado</h3>
      <p>Somente leitura. Os avisos indicam o que conferir e podem incluir homônimos ou mudanças intencionais.</p>
      <div class="check-count" role="status">${ready ? players.length+" agentes · "+Object.keys(jet.rosters).length+" equipes · "+issues.length+(issues.length===1?" aviso":" avisos") : "Aguardando conexão e dados completos. Tente novamente."}</div>
      <button class="btn-primary btn-sm" type="button">Verificar novamente</button>
      ${groups.map((group,i)=>{
        const rows=issues.filter(item=>item.group===group);
        return `<details ${i===0?"open":""}><summary>${e(group)} (${rows.length})</summary><ul>${rows.map(item=>`<li><strong>${e(item.name)}</strong> · ${e(item.message)}</li>`).join("")}</ul></details>`;
      }).join("")}</section>`;
    target.querySelector("button").addEventListener("click",render);
  }
  window.MarketCheck={inspect,render};
})();
