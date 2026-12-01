(() => {
  const selected=new Set();
  const fields=['name','rounds','exerciseRest','roundRest','notes'];
  let selecting=false, editingId;
  const model=()=>window.FitRoutineBlocks;
  const current=()=>model().blocks(routine).find(block=>block.entries.some(entry=>entry.index===active));
  const removeMembership=item=>{delete item.blockId;};
  function clear(){
    selected.clear();
    selecting=false;
    editingId=undefined;
  }
  function insert(items,index){
    routine.items.splice(index,0,...items);
    save();selectRow(index);
  }
  function detach(block,item){
    removeMembership(item);
    if(block.entries.length===2){
      for(const entry of block.entries)removeMembership(entry.item);
      delete routine.combinations[block.id];
    }
  }
  function selectionStatus(){
    const required={biserie:2,triserie:3}[byId('combineKind').value];
    byId('makeCombination').disabled=required?selected.size!==required:selected.size<2;
    byId('combineCount').textContent=selected.size+' seleccionados'+(required?' de '+required:'');
  }
  function combine(){
    const items=routine.items.filter(item=>selected.has(item)&&!item.blockId);
    if(items.length<2)return;
    const begin=routine.items.indexOf(items[0]);
    const id=crypto.randomUUID();
    (routine.combinations??={})[id]={kind:byId('combineKind').value==='circuito'?'circuito':'auto'};
    for(const item of items)item.blockId=id;
    routine.items=routine.items.filter(item=>!selected.has(item));
    clear();insert(items,begin);
  }
  function changeBlock(block,direction){
    const figures=model().blocks(routine);
    const index=figures.findIndex(figure=>figure.entries[0].index===block.entries[0].index);
    const neighbor=figures[index+direction];
    if(!neighbor)return;
    const item=routine.items[active];
    [figures[index],figures[index+direction]]=[neighbor,block];
    routine.items=figures.flatMap(figure=>figure.entries.map(entry=>entry.item));
    save();selectRow(routine.items.indexOf(item));
  }
  function moveRow(direction){
    const block=current();
    if(!block.settings){changeBlock(block,direction);return;}
    const next=active+direction;
    if(!block.entries.some(entry=>entry.index===next))return;
    [routine.items[active],routine.items[next]]=[routine.items[next],routine.items[active]];
    save();selectRow(next);
  }
  function duplicateRow(){
    insert([{...routine.items[active]}],active+1);
  }
  function deleteRow(){
    if(routine.items.length<=1){toast('La hoja debe contener al menos un ejercicio.');return;}
    const block=current(),[item]=routine.items.splice(active,1);
    selected.delete(item);
    if(block.settings)detach(block,item);
    save();selectRow(Math.max(0,active-1));
  }
  function render(sheet){
    const figures=model().blocks(routine);
    const block=figures.find(group=>group.entries.some(entry=>entry.index===active));
    byId('combineSelection').hidden=!selecting;
    byId('beginCombine').setAttribute('aria-expanded',String(selecting));
    byId('beginCombine').disabled=routine.items.filter(item=>!item.blockId).length<2&&!selecting;
    selectionStatus();
    const visible=selecting?figures:sheet.groups;
    byId('rowList').innerHTML=visible.map(group=>{
      const rows=group.entries.map(({item,index,label})=>{
        const name=safe(item.name||'Ejercicio');
        const check=selecting&&!group.settings?'<input type="checkbox" data-combine-index="'+index+'" aria-label="Seleccionar '+label+' '+name+'"'+(selected.has(item)?' checked':'')+'>':'';
        return '<div class="routine-row">'+check+'<button type="button" class="row-button '+(index===active?'selected':'')+'" data-index="'+index+'" aria-pressed="'+(index===active)+'"><span class="row-number">'+label+
          '</span><span><strong>'+name+'</strong><span class="cut">'+safe(item.series)+' series · '+safe(item.reps)+' reps · '+safe(item.rest)+' descanso</span></span></button></div>';
      }).join('');
      return group.settings?'<section class="routine-combo-list"><strong>'+safe(model().labels[group.settings.kind])+
        (group.settings.name?' · '+safe(group.settings.name):'')+'</strong>'+rows+'</section>':rows;
    }).join('');
    const [first,last]=[block.entries[0].index,block.entries.at(-1).index];
    byId('moveRowUp').disabled=active===(block.settings?first:0);
    byId('moveRowDown').disabled=active===(block.settings?last:routine.items.length-1);
    const settings=byId('combinationSettings');
    settings.hidden=!block.settings;
    byId('moveCombinationUp').disabled=first===0;
    byId('moveCombinationDown').disabled=last===routine.items.length-1;
    byId('combinationType').textContent=block.settings?model().labels[block.settings.kind]:'';
    if(editingId!==block.id){
      settings.querySelector('[name=kind]').value=block.settings?.kind==='circuito'&&routine.combinations[block.id].kind==='circuito'?'circuito':'auto';
      for(const name of fields)settings.querySelector('[name='+name+']').value=block.settings?.[name]??'';
      editingId=block.id;
    }
  }
  function init(){
    byId('beginCombine').onclick=()=>{
      selecting=!selecting;
      selected.clear();
      if(selecting)byId('combineKind').value='auto';
      updatePoster();
    };
    byId('combineKind').onchange=selectionStatus;
    byId('makeCombination').onclick=combine;
    byId('rowList').onclick=event=>{
      const row=event.target.closest('[data-index]');
      if(row)selectRow(Number(row.dataset.index));
    };
    byId('rowList').onchange=event=>{
      const index=event.target.dataset.combineIndex;
      if(index===undefined)return;
      const item=routine.items[Number(index)];
      if(event.target.checked)selected.add(item);else selected.delete(item);
      selectionStatus();
    };
    const settings=byId('combinationSettings');
    settings.oninput=event=>{
      const block=current(),input=event.target;
      if(!block.settings||!input.name)return;
      const value=input.name==='rounds'&&!input.validity.valid?'':input.value;
      routine.combinations[block.id][input.name]=value;
      save();updatePoster();
    };
    byId('appendCombination').onclick=()=>{
      const block=current();
      insert([{...defaultItem(),series:'',reps:'',rest:'',blockId:block.id}],block.entries.at(-1).index+1);
    };
    byId('removeFromCombination').onclick=()=>{
      const block=current(), [item]=routine.items.splice(active,1);
      detach(block,item);
      insert([item],block.entries.at(-1).index);
    };
    byId('ungroupCombination').onclick=()=>{
      const block=current();
      for(const {item} of block.entries)removeMembership(item);
      delete routine.combinations[block.id];
      save();selectRow(active);
    };
    byId('duplicateCombination').onclick=()=>{
      const block=current(),id=crypto.randomUUID();
      routine.combinations[id]={...routine.combinations[block.id]};
      insert(block.entries.map(({item})=>({...item,blockId:id})),block.entries.at(-1).index+1);
    };
    byId('moveCombinationUp').onclick=()=>changeBlock(current(),-1);
    byId('moveCombinationDown').onclick=()=>changeBlock(current(),1);
  }
  window.FitCombineEditor={clear,render,init,moveRow,duplicateRow,deleteRow};
})();
