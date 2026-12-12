/* Controles locais. Não reconsultam o banco nem alteram a ordem dos registros. */
(function () {
  const positions = new Map();
  const disclosures = new Map();
  function draw(host, key, items, size, paint) {
    const total = Math.max(1,Math.ceil(items.length/size));
    const page = Math.min(positions.get(key) || 1,total);
    positions.set(key,page);
    const offset = (page-1)*size;
    const controls = document.createElement('div');
    controls.className = 'market-pages';
    controls.setAttribute('role','group');
    controls.setAttribute('aria-label','Paginação');
    function show(index) {
      const start = (index-1)*size;
      positions.set(key,index);
      paint(items.slice(start,start+size),start);
      if (total <= 1) return;
      controls.querySelector('[data-prev]').disabled = index===1;
      controls.querySelector('[data-next]').disabled = index===total;
      controls.querySelector('span').textContent = index+' / '+total+' · '+items.length+' registros';
    }
    if (total<=1) { paint(items,offset); return; }
    controls.innerHTML = '<button type="button" data-prev>‹ Anterior</button><span aria-live="polite"></span><button type="button" data-next>Próxima ›</button>';
    controls.addEventListener('click',event=>{
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      show(positions.get(key)+(button.hasAttribute('data-next') ? 1 : -1));
      if (button.disabled) controls.querySelector('button:enabled').focus({preventScroll:true});
      if (host.getBoundingClientRect().top<0) host.scrollIntoView({block:'start'});
    });
    show(page);
    host.after(controls);
  }

  function list(node,key,size=10) {
    if (!node) return;
    const host = node.closest('.table-wrap') || node;
    if (host.nextElementSibling?.classList.contains('market-pages')) host.nextElementSibling.remove();
    const items = Array.from(node.children);
    if (items.length<=size) { positions.delete(key); return; }
    draw(host,key,items,size,rows=>node.replaceChildren(...rows));
  }

  function remember(root,scope) {
    for (const el of root.querySelectorAll('details[data-fold]')) {
      const key=scope+':'+el.dataset.fold;
      if (disclosures.has(key)) el.open=disclosures.get(key);
      el.addEventListener('toggle',()=>{ if (el.isConnected) disclosures.set(key,el.open); });
    }
  }
  window.MarketPages={draw,list,remember};
})();
