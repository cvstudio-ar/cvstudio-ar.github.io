'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
test('CVStudio primary web card takes its starting price from the live catalog',()=>{
 const html=read('index.html');
 assert.match(html,/<h3>Webs personalizadas<\/h3>\s*<strong class="service-price" data-web-start-price>Consultar precio<\/strong>/);
 assert.match(read('js/app.js'), /web-commerce-catalog[\s\S]*?\[data-web-start-price\]/);
 assert.match(html,/<h3>Currículum Profesional<\/h3>/);
});
test('four ARS website plan defaults match the pre-redesign catalog and checkout requires the live catalog',()=>{
 const js=read('js/web-commerce-inmobiliaria.js');
 for(const [id,amount] of [['web-basica',85000],['web-panel',105000],['web-catalogo',140000],['web-tienda',195000]]){
  assert.match(js, new RegExp(`id:'${id}',title:'[^']+',price:${amount}\\b`));
 }
 assert.match(js, /let pricingMismatch=true/);
 assert.match(js, /effective_price[\s\S]*?price:published\[i\][\s\S]*?pricingMismatch=false/);
 assert.match(js, /if\(!foreignOrder\(\)&&pricingMismatch\)/);
});
test('web detail dialogs and inquiry links no longer embed the November amounts',()=>{
 const html=read('otros-servicios/index.html');
 for(const id of ['web-basica','web-catalogo','web-tienda']) assert.ok(html.includes(`data-web-price="${id}"`));
 for(const [id,file] of [['web-basica','web-basica-presentacion'],['web-tienda','tienda-cvstudio-presentacion']]) {
  const js = read(`js/${file}.js`);
  assert.match(js, new RegExp(`CVStudioWebDemoContact\\?\\.\\('${id}'`));
  assert.doesNotMatch(js, /\$[\d.]+/);
 }
});
