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
  addEventListener("message",safeParent(({action,data})=>{
    if (action==="load" && data && Array.isArray(data.items)) {
      routine={...defaultData(),...data,visualMode:"3d",
        items:data.items.slice(0,6).map(({customImage,...item})=>item)};
      if (!routine.items.length) routine.items=[defaultItem()];
      active=0;
      for (const key of ["brand","subbrand","day","group","student","date","accent"]) byId(key).value=routine[key]||"";
      selectRow(0);
      send("loaded");
    }
    if (action==="read") send("snapshot",{data:currentRoutine()});
    if (action==="pdf") pdfExportA4().finally(()=>send("pdf-finished"));
  }));
  for (const id of ["customPose","resetPhoto","importButton","export","fitModelFile","fitModelRemove"]) {
    const element=byId(id);
    if (element) (element.closest("label") || element).hidden=true;
  }
  document.querySelectorAll(".minihint").forEach(node=>{
    if (node.textContent.includes("imagen propia")) node.hidden=true;
  });
  const frameHost=document.createElement("div");
  frameHost.className="fit-editor-host";
  const editor=document.querySelector(".app");
  editor.before(frameHost);
  frameHost.append(editor);
  send("ready");
})();
