const test=require('node:test');
const assert=require('node:assert/strict');
const {context,load}=require('./helpers.cjs');
const fixture=require('./fixtures/club-legacy.cjs');
function setup(profile=fixture()) {
  const c=load(context({isMarketAdmin:()=>false}),'js/core/state.js','js/utils/format.js','js/services/market.js','js/services/profile-data.js','js/app.js','js/features/market/profile-views.js','js/features/market/club-legacy.js');
  c.AppState.jet.rosters={'KOF 12':[{n:'Jenny'},{n:'Jun'}],Other:[{n:'Homônimo'}]};
  c.AppState.market.players={'KOF 12_Jenny':{id:'jenny-1',name:'Jenny',photo:'https://example.invalid/jenny.png'},'KOF 12_Jun':{name:'Jun'}};
  c.AppState.market.settings.clubProfiles={[c.ProfileData.clubKey('KOF 12')]:profile};
  return c;
}
test('legado renderiza campanhas em ordem natural e não inventa temporadas dos contadores',()=>{
  const c=setup();const before=JSON.stringify(c.AppState);
  const html=c.ClubLegacy.body('KOF 12');
  assert.ok(html.indexOf('Temporada 1')<html.lastIndexOf('Temporada 2'));
  const campaigns=c.ClubLegacy.sortedCampaigns({ten:{cycle:'C.10'},two:{cycle:'C.2'},unknown:{notes:'Preservar período desconhecido'}});
  assert.deepEqual(Array.from(campaigns,row=>row.cycle),['C.2','C.10',undefined]);
  assert.equal(c.ClubLegacy.sortedCampaigns({one:{cycle:'C.1'},two:{cycle:'C.2'}},'desc')[0].cycle,'C.2');
  const gallery=html.slice(html.indexOf('legacy-trophy-grid'),html.indexOf('legacy-story-grid'));
  assert.match(gallery,/Temporada 2 · Temporada 3/);assert.doesNotMatch(gallery,/Temporada 1/);
  assert.equal(c.ClubLegacy.medal('10º lugar'),'');assert.equal(c.ClubLegacy.medal('1º lugar'),'gold');assert.equal(c.ClubLegacy.medal('Vice-campeão'),'silver');
  assert.equal(JSON.stringify(c.AppState),before);
  const countsOnly=setup({titles:{nacional:3}}).ClubLegacy.body('KOF 12');
  assert.match(countsOnly,/Temporadas dos títulos não registradas/);assert.doesNotMatch(countsOnly,/legacy-campaigns/);
});
test('legado omite seções vazias e mantém todos os períodos e notas dos antigos membros',()=>{
  const c=setup({});assert.equal(c.ClubLegacy.body('KOF 12'),'<div class="club-institution legacy-grid"></div>');
  assert.doesNotMatch(c.ClubLegacy.header('KOF 12',2),/Fundação|Legado campeão/);
  c.AppState.market.settings.clubProfiles[c.ProfileData.clubKey('KOF 12')]={formerMembers:{one:{name:'Jenny',fromCycle:'C.1',toCycle:'C.2',fromDate:'2026-01-02',toDate:'2026-06-03',teamName:'KOF 12',binding:'Empréstimo',notes:'Linha 1\nLinha 2'}}};
  const html=c.ClubLegacy.body('KOF 12');
  for(const text of ['C.1','C.2','2026-01-02','2026-06-03','Empréstimo','Linha 1\nLinha 2'])assert.ok(html.includes(text));
  assert.match(html,/data-premium-player="KOF 12_Jenny"/);
});
test('ídolos usam apenas correspondências únicas, preservam vírgulas e não criam personagens',()=>{
  const c=setup({legends:'Jenny\nNome, sobrenome\nHomônimo'});
  c.AppState.jet.rosters.Duplicate=[{n:'Homônimo'}];
  assert.equal(c.ClubLegacy.personEntries('Nome, sobrenome').length,1);
  const players=[{key:'one',id:'p1',name:'Homônimo'},{key:'two',id:'p2',name:'Homônimo'}];
  assert.equal(c.ClubLegacy.resolvePerson({name:'Homônimo'},players),null);
  assert.equal(c.ClubLegacy.resolvePerson({name:'Homônimo',playerId:'p2'},players).key,'two');
  assert.equal(c.ClubLegacy.resolvePerson({name:'Homônimo',playerId:'missing'},players),null);
  const html=c.ClubLegacy.body('KOF 12');
  assert.match(html,/jenny.png/);assert.match(html,/Nome, sobrenome/);
  assert.equal((html.match(/data-premium-player=/g)||[]).length,1);
});
test('legado escapa dados e não mostra auditoria administrativa ao visitante',()=>{
  const c=setup({description:'<img onerror=evil>',cover:'javascript:evil()',legends:'<script>evil</script>',bestEra:'Texto preservado',changeLog:{x:{at:1,actor:'admin',changes:{founded:{after:'C.1'}}}}});
  assert.match(c.ClubLegacy.header('KOF 12',2),/&lt;img/);assert.doesNotMatch(c.ClubLegacy.header('KOF 12',2),/src="javascript:/);
  assert.match(c.ClubLegacy.body('KOF 12'),/&lt;script/);assert.doesNotMatch(c.ClubLegacy.body('KOF 12'),/club-profile-audit/);
  c.isMarketAdmin=()=>true;assert.doesNotMatch(c.ClubLegacy.body('KOF 12'),/club-profile-audit/);assert.equal(Object.keys(c.ProfileData.clubProfile('KOF 12').changeLog).length,1);
});

test('legado projeta passagens oficiais antigas, com entrada conhecida e sem duplicar registro manual',()=>{
  const c=setup({formerMembers:{manual:{name:'Jenny',toDate:'2026-10-04',notes:'Registro manual'}}});
  const movement=(from,to,date,season)=>({playerId:'jenny-1',playerKey:'KOF 12_Jenny',playerName:'Jenny',from,to,date,season,status:'oficial'});
  c.AppState.market.transfers={first:movement('KOF 12','Other','2026-10-04','C.1'),arrival:movement('Other','KOF 12','2026-10-10','C.2'),exit:movement('KOF 12','Other','2026-10-17','C.3'),rumor:{...movement('KOF 12','Rumor','2026-10-18','C.4'),status:'negociando'}};
  const before=JSON.stringify(c.AppState);
  const html=c.ClubLegacy.body('KOF 12');
  assert.equal((html.match(/legacy-former-person/g)||[]).length,2);
  assert.match(html,/C\.2 · 2026-10-10 → C\.3 · 2026-10-17/);
  assert.match(html,/Registro manual/);assert.doesNotMatch(html,/Rumor/);
  assert.equal(JSON.stringify(c.AppState),before);
});
test('aposentadoria mantém o histórico no último clube sem alterar elenco nem duplicar registros',()=>{
  const c=setup({});
  const person=c.AppState.market.players['KOF 12_Jenny'];
  Object.assign(person,{status:'aposentado',team:'KOF 12',careerHistory:{first:{
    teamKind:'league',teamName:'KOF 12',playerId:'legacy:KOF 12_Jenny',fromCycle:'Temporada 1',toCycle:'Temporada 3'
  }}});
  const before=JSON.stringify(c.AppState);
  const html=c.ClubLegacy.body('KOF 12');
  assert.match(html,/Temporada 1 → Temporada 3/);
  assert.match(html,/Aposentadoria/);
  assert.match(html,/data-premium-player="KOF 12_Jenny"/);
  assert.doesNotMatch(c.ClubLegacy.body('Other'),/Jenny/);
  assert.equal(JSON.stringify(c.AppState),before);
  c.AppState.market.settings.clubProfiles[c.ProfileData.clubKey('KOF 12')].formerMembers={one:{name:'Jenny',toCycle:'Temporada 3'}};
  assert.equal(c.ClubLegacy.body('KOF 12').match(/legacy-former-person/g).length,1);
  person.team='Other';
  assert.match(c.ClubLegacy.body('Other'),/Entrada não registrada → Saída não registrada/);
  person.status='ativo';
  assert.doesNotMatch(c.ClubLegacy.body('Other'),/Aposentadoria/);
});

test('carreira acompanha aposentadoria, retorno, empréstimo e comissão sem revelar auditoria',()=>{
  const c=setup({});
  const raw=c.AppState.market.players['KOF 12_Jenny'];
  Object.assign(raw,{team:'Other',status:'emprestado',changeLog:{
    third:{at:3,changes:{team:{before:'KOF 12',after:'Other'},status:{before:'ativo',after:'emprestado'}}},
    first:{at:1,actor:'privado',changes:{status:{before:'ativo',after:'aposentado'}}},
    second:{at:2,changes:{status:{before:'aposentado',after:'ativo'}}}
  }});
  c.StaffData={forPlayer:()=>({role:'Coach',teamName:'Other',status:'active',startCycle:'T4'}),isCombatant:()=>true};
  const before=JSON.stringify(c.AppState);
  const events=c.ProfileViews.careerEvents(c.getAllPlayersFlat().find(p=>p.id==='jenny-1'));
  assert.deepEqual(Array.from(events,item=>item.label),['Aposentadoria','Retorno à atividade','Empréstimo','Coach']);
  assert.equal(events[0].team,'KOF 12');
  assert.equal(events[2].team,'Other');
  assert.doesNotMatch(JSON.stringify(events),/privado/);
  assert.equal(JSON.stringify(c.AppState),before);
});
test('integridade aponta possíveis conflitos sem alterar dados nem corrigir homônimos',()=>{
  const c=setup({});
  load(c,'js/features/admin/market-check.js');
  const {market,jet}=c.AppState;
  Object.assign(market.players['KOF 12_Jenny'],{stats:{P:1,V:2},achievements:{a:{type:'nacional'}},careerHistory:{b:{teamName:'Other'}}});
  market.settings.staff={a:{kind:'linked',playerKey:'ausente'}};
  market.transfers={t:{status:'oficial',from:'Other',to:'Other'}};
  const before=JSON.stringify(c.AppState);
  const players=c.getAllPlayersFlat();
  const issues=c.MarketCheck.inspect([...players,players[0]],market,jet.rosters);
  for(const group of ['Identidade','Carreira','Comissão','Transferências','Conquistas','Desempenho'])
    assert.ok(issues.some(issue=>issue.group===group),group);
  assert.equal(JSON.stringify(c.AppState),before);
});

test('transferência posterior não muda o clube da aposentadoria anterior',()=>{
  const c=setup({});
  const player=c.AppState.market.players['KOF 12_Jenny'];
  Object.assign(player,{team:'Other',status:'ativo',changeLog:{
    '-0000000000000000001':{changes:{status:{before:'ativo',after:'aposentado'}}},
    '-0000000000000000002':{changes:{status:{before:'aposentado',after:'ativo'}}}
  }});
  c.AppState.market.transfers={'-0000000000000000003':{playerId:player.id,status:'oficial',from:'KOF 12',to:'Other',date:'2227-08-01',type:'emprestimo'}};
  const events=c.ProfileViews.careerEvents(c.getAllPlayersFlat().find(p=>p.id===player.id));
  assert.deepEqual(Array.from(events,e=>e.team),['KOF 12','KOF 12','Other']);
  assert.equal(events[2].label,'Empréstimo');
  assert.equal(c.ClubLegacy.body('KOF 12').match(/legacy-former-person/g).length,1);
});
