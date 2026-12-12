/* Apresentação local. Cada entrada da navegação lembra a aba selecionada. */
(function () {
  function tabs(root, kind, groups) {
    const bar = document.createElement("div");
    bar.className = "profile-tabs";
    bar.setAttribute("role","tablist");
    bar.setAttribute("aria-label",kind==="club"?"Perfil da equipe":"Perfil do agente");
    root.append(bar);
    const items = groups.map(([id,label,nodes,empty])=>{
      const panel = document.createElement("div");
      panel.id = kind+"-panel-"+id;
      panel.className = "profile-pane";
      panel.setAttribute("role","tabpanel");
      panel.tabIndex = 0;
      const button = document.createElement("button");
      button.type="button";
      button.id=kind+"-tab-"+id;
      button.setAttribute("role","tab");
      button.setAttribute("aria-controls",panel.id);
      panel.setAttribute("aria-labelledby",button.id);
      button.textContent=label;
      bar.append(button);
      panel.append(...nodes.filter(Boolean));
      if (!panel.children.length && empty) {
        const message=document.createElement("p");
        message.className="empty-state";
        message.textContent=empty;
        panel.append(message);
      }
      root.append(panel);
      return {id,button,panel};
    });
    function select(item,interactive) {
      for (const row of items) {
        const active=row===item;
        row.button.setAttribute("aria-selected",String(active));
        row.button.tabIndex=active?0:-1;
        row.panel.hidden=!active;
      }
      if (interactive) {
        history.replaceState({...history.state,profileTab:item.id},"");
        item.button.focus({preventScroll:true});
        if (item.id==="staff" || item.id==="titles") {
          const fold=item.panel.querySelector("details.staff-committee,details.club-agent-glory");
          if (fold) fold.open=true;
        }
      }
      if (item.id==="values") requestAnimationFrame(()=> {
        if(item.panel.isConnected && !item.panel.hidden) MarketUI.renderHistory();
      });
    }
    items.forEach((row,index)=>{
      row.button.addEventListener("click",()=>select(row,true));
      row.button.addEventListener("keydown",event=>{
        const i=({ArrowRight:(index+1)%items.length,ArrowLeft:(index+items.length-1)%items.length,Home:0,End:items.length-1})[event.key];
        if (i===undefined) return;
        event.preventDefault();
        select(items[i],true);
      });
    });
    select(items.find(row=>row.id===history.state?.profileTab) || items[0],false);
  }

  function club(root) {
    const pick=selector=>root.querySelector(selector);
    const legacy=pick(".legacy-grid");
    const intro=pick(".legacy-intro");
    const names=[".legacy-people.legends",".legacy-people.highlights",".legacy-former"];
    const roster=pick(".club-roster-section");
    const count=roster.querySelectorAll("tbody tr").length;
    tabs(root,"club",[
      ["roster","Elenco · "+count,[roster]],
      ["staff","Comissão",[pick(".staff-committee")],"Nenhum vínculo técnico registrado."],
      ["history","História",[intro,pick(".legacy-campaigns"),pick(".legacy-identity")],"História ainda não registrada."],
      ["titles","Títulos",[pick(".legacy-trophies"),pick(".club-agent-glory")],"Nenhum título registrado."],
      ["legacy","Legado",names.map(pick),"Nenhum integrante histórico registrado."]
    ]);
    legacy?.remove();
  }

  function player(root) {
    const pick=selector=>root.querySelector(selector);
    pick(".profile-header").append(pick(".value-panel"));
    tabs(root,"agent",[
      ["overview","Visão geral",[pick(".agent-performance"),pick('[data-fold="extra"]'),pick(".contract-summary"),pick(".staff-agent")]],
      ["career","Carreira",[pick(".career-grid")]],
      ["values","Valores",[pick(".value-section")]],
      ["awards","Conquistas",[pick(".agent-medals"),pick(".agent-glory")]]
    ]);
  }

  let mode="cards";
  try { if(localStorage.getItem("jetMarket.playerView")==="list") mode="list"; } catch {}
  function listing(list,players) {
    const table=mode==="list";
    document.querySelectorAll("[data-player-view]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.playerView===mode)));
    list.classList.toggle("cards-grid",!table);
    list.classList.toggle("player-list-mode",table);
    if (!table || !players.length) return false;
    const e=escapeHTML;
    list.innerHTML=`<div class="table-wrap"><table><thead><tr><th>Agente</th><th>Equipe</th><th>Rank</th><th>Valor</th><th>% de vitórias</th><th>Situação</th></tr></thead>
      <tbody>${players.map(p=>`<tr><td><button class="list-agent" data-premium-player="${e(p.key)}">${photoHTML(p,32)}<span>${e(p.name)}</span></button></td>
        <td>${e(p.club)}</td><td>${e(p.rank || "—")}</td><td>${p.marketValue?formatUSD(p.marketValue,true):"—"}</td>
        <td>${p.stats?.P?Math.round(p.stats.winRate*100)+"%":"—"}</td><td>${renderAgentStatusBadge(p.status) || "Ativo"}</td></tr>`).join("")}</tbody></table></div>`;
    return true;
  }
  document.addEventListener("click",event=>{
    const btn=event.target.closest("[data-player-view]");
    if (!btn) return;
    mode=btn.dataset.playerView;
    try { localStorage.setItem("jetMarket.playerView",mode); } catch {}
    renderPlayers();
  });
  window.ProfileLayout={club,player,listing};
})();
