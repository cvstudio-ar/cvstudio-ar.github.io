(() => {
  "use strict";
  if (!privateRoutine || window.parent===window) return;
  const safeParent = run => event => {
    if (event.origin===location.origin && event.source===window.parent && event.data?.scope==="fit-private-routine") run(event.data);
  };
  function currentRoutine() {
    return {
      ...routine,
      items:routine.items.map(({customImage, ...item})=>({...item,sourceId:remoteId(item)}))
    };
  }
  function send(action,extra={}) {
    window.parent.postMessage({scope:"fit-private-routine",action,...extra},location.origin);
  }
  const pdfOnly=new URLSearchParams(location.search).get("rutina-privada")==="pdf";
  addEventListener("message",safeParent(({action,data})=>{
    if (action==="load" && data && Array.isArray(data.items)) {
      routine={...defaultData(),...data,visualMode:"3d",
        items:data.items.map(({customImage,...item})=>item)};
      if (!routine.items.length) routine.items=[defaultItem()];
      FitCombineEditor.clear();
      active=0;
      for (const key of ["brand","subbrand","day","group","student","date","accent"]) byId(key).value=routine[key]||"";
      selectRow(0);
      send("loaded");
    }
    if (action==="read") send("snapshot",{data:currentRoutine()});
    if (action==="pdf") pdfExportA4(Array.isArray(data)?data:undefined).finally(()=>send("pdf-finished"));
    if (action==="render-sheets" && Array.isArray(data)) {
      pdfExportA4(data,true).then(result=>send("rendered-sheets",result),()=>send("render-failed"));
    }
  }));
  for (const id of ["customPose","resetPhoto","fitModelFile","fitModelRemove"]) {
    const element=byId(id);
    if (element) (element.closest("label") || element).hidden=true;
  }
  document.querySelectorAll(".minihint").forEach(node=>{
    if (/imagen propia|foto personalizada|borrador se guarda/i.test(node.textContent)) node.hidden=true;
  });
  const frameHost=document.createElement("div");
  frameHost.className="fit-editor-host";
  const editor=document.querySelector(".app");
  editor.before(frameHost);
  frameHost.append(editor);
  if (!pdfOnly) {
    document.body.classList.add("routine-embedded");
    const fields=editor.querySelector(".editor");
    const workspace=editor.querySelector(".workspace");
    const names=["Portada y datos del día","Ejercicios del día","Editar ejercicio","Herramientas de la hoja"];
    [...fields.querySelectorAll(":scope > h2")].forEach((heading,i)=>{
      const group=document.createElement("details");
      group.className="routine-group";
      group.open=i===1 || i===2;
      const summary=document.createElement("summary");
      summary.textContent=names[i];
      if(i===1)summary.append(heading.querySelector(".chip"));
      group.append(summary);
      heading.after(group);
      while(group.nextElementSibling && group.nextElementSibling.tagName!=="H2")group.append(group.nextElementSibling);
      heading.remove();
    });
    workspace.querySelector(".toolbar span").textContent="Vista previa · Seleccioná una ficha para editarla";
    byId("print").hidden=true;
    let previous=0;
    const resize=()=>{
      if(!workspace.clientWidth)return;
      const style=getComputedStyle(workspace);
      const width=workspace.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      workspace.style.setProperty("--fit-preview-scale",Math.min(1,width/900));
      const height=Math.ceil(frameHost.getBoundingClientRect().height)+1;
      if(height!==previous){previous=height;send("height",{height});}
    };
    const observer=new ResizeObserver(resize);
    observer.observe(frameHost);
    observer.observe(workspace);
    resize();
  }
  send("ready");
})();
