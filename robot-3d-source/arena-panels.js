const gutter = 10;
const rail = 42;
const stageMinimum = 280;
const clamp = (value,min,max) => Math.max(min,Math.min(max,value));

export function setupArenaPanels(page) {
  const narrow = matchMedia('(max-width: 960px)');
  const docks = [
    {name:'controls', label:'controls', min:244, width:300, open:true},
    {name:'editor', label:'code editor', min:250, width:390, open:false}
  ];

  for (const dock of docks) {
    dock.button = page.querySelector('[data-arena-toggle="'+dock.name+'"]');
    dock.splitter = page.querySelector('[data-arena-resize="'+dock.name+'"]');
    dock.body = page.querySelector('#'+dock.button.getAttribute('aria-controls'));
    dock.element = dock.body.closest('.arena-dock');
  }

  function panelBudget() {
    return page.clientWidth - stageMinimum - docks.reduce((sum,dock)=>sum+(dock.open?gutter:rail),0);
  }

  function fit() {
    const available = page.clientWidth;
    const open = docks.filter(dock=>dock.open);
    if (narrow.matches) {
      for (const dock of open) dock.actual = Math.min(dock.width,Math.max(0,available-rail-gutter));
    } else {
      const budget = panelBudget();
      const desired = open.reduce((sum,dock)=>sum+dock.width,0);
      const minimum = open.reduce((sum,dock)=>sum+dock.min,0);
      const fraction = desired>minimum?clamp((budget-minimum)/(desired-minimum),0,1):0;
      for (const dock of open) dock.actual = Math.round(dock.min+(dock.width-dock.min)*fraction);
    }
    for (const dock of docks) {
      page.style.setProperty('--arena-'+dock.name+'-size',(dock.open?dock.actual:rail)+'px');
      page.style.setProperty('--arena-'+dock.name+'-gutter',(dock.open?gutter:0)+'px');
      if (dock.open) {
        const {min,max}=bounds(dock);
        dock.splitter.setAttribute('aria-valuemin',String(min));
        dock.splitter.setAttribute('aria-valuemax',String(max));
        dock.splitter.setAttribute('aria-valuenow',String(dock.actual));
        dock.splitter.setAttribute('aria-valuetext',dock.actual+' pixels');
      }
    }
  }

  function bounds(dock) {
    const other=docks.find(item=>item!==dock);
    const maximum=narrow.matches?page.clientWidth-rail-gutter:panelBudget()-(other.open?other.actual:0);
    const max=Math.max(0,Math.floor(maximum));
    return {min:Math.min(dock.min,max),max};
  }

  function setOpen(dock, open) {
    if (open&&narrow.matches) {
      const other=docks.find(item=>item!==dock);
      if (other.open) setOpen(other,false);
    }
    dock.open=open;
    if (!open&&dock.body.contains(document.activeElement)) dock.button.focus();
    if (!open&&dock.name==='editor'&&dock.body.querySelector('.expanded')) dock.body.querySelector('#sketchExpand').click();
    dock.element.toggleAttribute('data-collapsed',!open);
    dock.body.hidden=!open;
    dock.splitter.hidden=!open;
    dock.button.setAttribute('aria-expanded',String(open));
    dock.button.textContent=(open?'Collapse ':'Show ')+dock.label;
    fit();
  }

  let drag=null;
  function resize(dock,value) {
    const {min,max}=bounds(dock);
    // Use the other panel's visible width during a drag so its edge stays put.
    if (!narrow.matches) {
      const other=docks.find(item=>item!==dock);
      if (other.open) other.width=other.actual;
    }
    dock.width=clamp(Math.round(value),min,max);
    fit();
  }

  for (const dock of docks) {
    const direction=dock.name==='controls'?1:-1;
    dock.button.addEventListener('click',()=>setOpen(dock,!dock.open));
    const handle=dock.splitter;
    handle.addEventListener('pointerdown',event=>{
      if(event.button!==0||drag) return;
      event.preventDefault();
      handle.focus();
      drag={id:event.pointerId,x:event.clientX,width:dock.actual,dock};
      handle.setPointerCapture(event.pointerId);
      page.classList.add('arena-resizing');
    });
    handle.addEventListener('pointermove',event=>{
      if(drag?.dock===dock&&event.pointerId===drag.id) resize(dock,drag.width+(event.clientX-drag.x)*direction);
    });
    function end(event) {
      if(drag?.dock!==dock||event.pointerId!==drag.id) return;
      drag=null;
      page.classList.remove('arena-resizing');
    }
    handle.addEventListener('pointerup',end);
    handle.addEventListener('pointercancel',end);
    handle.addEventListener('lostpointercapture',end);
    handle.addEventListener('keydown',event=>{
      const {min,max}=bounds(dock);
      const widths={ArrowLeft:dock.actual-16*direction,ArrowRight:dock.actual+16*direction,Home:min,End:max};
      if(!Object.hasOwn(widths,event.key)) return;
      event.preventDefault();
      resize(dock,widths[event.key]);
    });
  }

  narrow.addEventListener('change',()=>{
    if(narrow.matches&&docks.every(dock=>dock.open)) setOpen(docks[0],false);
    fit();
  });
  new ResizeObserver(fit).observe(page);
  return {showEditor:()=>setOpen(docks[1],true)};
}
