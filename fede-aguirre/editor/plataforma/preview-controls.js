(() => {
  const controls='<div class="preview-zoom" role="group" aria-label="Escala de la vista previa">'+
    '<button type="button" data-preview-step="-1" aria-label="Reducir vista previa">−</button>'+
    '<output data-preview-percent aria-live="polite"></output>'+
    '<button type="button" data-preview-step="1" aria-label="Ampliar vista previa">+</button>'+
    '<button type="button" data-preview-fit>Ajustar</button>'+
    '<button type="button" data-preview-expand aria-pressed="false">Más espacio</button></div>';

  function connect(root,scroll,document,{width,height}={}){
    const output=root.querySelector('[data-preview-percent]');
    const smaller=root.querySelector('[data-preview-step="-1"]');
    const larger=root.querySelector('[data-preview-step="1"]');
    const fitButton=root.querySelector('[data-preview-fit]');
    const expand=root.querySelector('[data-preview-expand]');
    let requested=null,scale=0,maximum=0,minimum=0;
    function update(){
      const styles=getComputedStyle(scroll);
      const available=scroll.clientWidth-parseFloat(styles.paddingLeft)-parseFloat(styles.paddingRight)-2;
      if(available<=0)return;
      const contentWidth=width || Math.min(700,Math.ceil(available*1.18));
      if(!width)document.style.setProperty('--preview-document-width',contentWidth+'px');
      maximum=Math.min(1,available/contentWidth);
      const vertical=scroll.clientHeight-parseFloat(styles.paddingTop)-parseFloat(styles.paddingBottom)-2;
      const fitted=height?Math.min(maximum,Math.max(.01,vertical/height)):maximum*.86;
      minimum=Math.min(fitted,maximum*.48);
      scale=Math.max(minimum,Math.min(maximum,requested??fitted));
      document.style.setProperty('--preview-scale',String(scale));
      output.value=Math.round(scale*100)+'%';
      smaller.disabled=scale-minimum<.005;
      larger.disabled=maximum-scale<.005;
    }
    function step(direction){
      const previous=scale||1;
      const top=scroll.scrollTop/previous;
      requested=Math.max(minimum,Math.min(maximum,scale+direction*maximum*.17));
      update();
      scroll.scrollTop=top*scale;
    }
    smaller.onclick=()=>step(-1);
    larger.onclick=()=>step(1);
    fitButton.onclick=()=>{requested=null;update();scroll.scrollTop=0;};
    expand.onclick=()=>{
      const expanded=root.classList.toggle('preview-expanded');
      expand.textContent=expanded?'Menos espacio':'Más espacio';
      expand.setAttribute('aria-pressed',String(expanded));
    };
    const resize=new ResizeObserver(update);
    resize.observe(scroll);
    update();
    return ()=>resize.disconnect();
  }

  globalThis.FitPreviewControls={controls,connect};
})();
