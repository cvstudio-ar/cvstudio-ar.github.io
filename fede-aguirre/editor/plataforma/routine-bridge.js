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
  let previewScroll;
  addEventListener("message",safeParent(({action,data})=>{
    if (action==="load" && data && Array.isArray(data.items)) {
      routine={...defaultData(),...data,visualMode:"3d",
        items:data.items.map(({customImage,...item})=>item)};
      if (!routine.items.length) routine.items=[defaultItem()];
      FitCombineEditor.clear();
      active=0;
      for (const key of ["brand","subbrand","day","group","student","date","accent"]) byId(key).value=routine[key]||"";
      selectRow(0);
      if(previewScroll)previewScroll.scrollTop=0;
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
    fields.setAttribute("aria-label","Edición de ejercicios");
    fields.tabIndex=0;
    editor.addEventListener("click",()=>send("focus-workbench"));
    editor.addEventListener("keydown",event=>{
      if(event.key==="Tab")requestAnimationFrame(()=>send("focus-workbench"));
    });
    const status=byId("toast");
    status.setAttribute("role","status");
    fields.querySelector(".edit-top").after(status);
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
    const toolbar=workspace.querySelector(".toolbar");
    toolbar.querySelector("span").textContent="Vista previa A4";
    byId("print2").textContent="PDF del día";
    toolbar.insertAdjacentHTML("afterend",FitPreviewControls.controls);
    const poster=byId("poster");
    previewScroll=document.createElement("div");
    previewScroll.className="preview-scroll";
    previewScroll.tabIndex=0;
    previewScroll.setAttribute("role","region");
    previewScroll.setAttribute("aria-label","Hoja A4 de la rutina");
    poster.before(previewScroll);
    previewScroll.append(poster);
    FitPreviewControls.connect(editor,previewScroll,poster,{width:900,height:parseFloat(getComputedStyle(poster).height)});
    const indicator=byId("pageIndicator");
    let page;
    new MutationObserver(()=>{
      const current=indicator.textContent.match(/\d+/)?.[0];
      if(current!==page){page=current;previewScroll.scrollTop=0;}
    }).observe(indicator,{childList:true,characterData:true,subtree:true});
    byId("print").hidden=true;
  }
  send("ready");
})();
