(() => {
  const labels={biserie:'Biserie',triserie:'Triserie',circuito:'Circuito'};
  const kind=(length,preferred)=>preferred==='circuito'||length>3?'circuito':length===3?'triserie':'biserie';
  const letter=index=>{
    let result='';
    for(let n=index+1;n>0;n=Math.floor((n-1)/26))result=String.fromCharCode(65+(n-1)%26)+result;
    return result;
  };
  function blocks(day){
    const figures=[];
    for(const [index,item] of day.items.entries()){
      const id=typeof item.blockId==='string'&&Object.hasOwn(day.combinations||{},item.blockId)?item.blockId:null;
      const previous=figures.at(-1);
      const entry={index,item};
      if(id&&previous?.id===id)previous.entries.push(entry);
      else figures.push({id,entries:[entry]});
    }
    return figures.map(({id,entries},index)=>{
      const settings=entries.length>=2&&id?day.combinations[id]:null;
      const number=index+1;
      return {id:settings?id:null,number,settings:settings?{...settings,kind:kind(entries.length,settings.kind)}:null,
        entries:entries.map((entry,i)=>({...entry,label:settings?number+letter(i):String(number).padStart(2,'0')}))};
    });
  }
  const details=item=>[['Series',item.series],['Repeticiones',item.reps],['Descanso',item.rest],
    ['Carga',item.load],['Tiempo',item.duration]];
  const blockDetails=settings=>[['Rondas',settings.rounds],['Entre ejercicios',settings.exerciseRest],
    ['Al finalizar la ronda',settings.roundRest]].filter(([,value])=>String(value??'').trim());

  const height=600, rowHeight=100, memberHeight=86;
  function sheets(day){
    const figures=blocks(day);
    const sized=figures.flatMap(block=>{
      if(!block.settings)return [{...block,height:rowHeight}];
      const headerHeight=24+(blockDetails(block.settings).length?14:0)+(String(block.settings.notes??'').trim()?34:0);
      const max=Math.floor((height-headerHeight)/memberHeight);
      const pages=Math.ceil(block.entries.length/max);
      const size=Math.ceil(block.entries.length/pages);
      return Array.from({length:pages},(_,i)=>{
        const entries=block.entries.slice(i*size,(i+1)*size);
        return {...block,entries,continued:i>0,headerHeight,height:headerHeight+entries.length*memberHeight};
      });
    });
    const pack=(limit)=>{
      const result=[];
      let used=limit;
      for(const block of sized){
        if(used+block.height>limit){result.push([]);used=0;}
        result.at(-1).push(block);
        used+=block.height;
      }
      return result;
    };
    const packed=pack(height);
    let pages=packed;
    if(day.pageLayout==='balanced'&&packed.length>1){
      if(figures.every(block=>!block.settings)){
        let offset=0;
        pages=packed.map((_,i)=>{
          const count=Math.floor(sized.length/packed.length)+(i<sized.length%packed.length?1:0);
          const page=sized.slice(offset,offset+count);
          offset+=count;
          return page;
        });
      }else{
        const total=sized.reduce((sum,block)=>sum+block.height,0);
        let low=Math.max(...sized.map(block=>block.height),Math.ceil(total/packed.length)),high=height;
        while(low<high){
          const middle=Math.floor((low+high)/2);
          if(pack(middle).length>packed.length)low=middle+1;
          else high=middle;
        }
        pages=pack(low);
      }
    }
    return pages.map(groups=>{
      const entries=groups.flatMap(group=>group.entries);
      return {groups,entries,offset:entries[0].index,items:entries.map(entry=>entry.item)};
    });
  }
  globalThis.FitRoutineBlocks={labels,blocks,details,blockDetails,sheets,height,memberHeight};
})();
