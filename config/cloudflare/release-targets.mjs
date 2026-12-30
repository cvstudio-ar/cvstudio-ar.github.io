import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {bindingSuffix} from './demos/persistent-agenda.mjs';
const path='config/cloudflare/demos/private-agenda-sources.json';
const previous=JSON.parse(execFileSync('git',['show','HEAD^:'+path],{encoding:'utf8'}));
const sources=JSON.parse(readFileSync(path,'utf8'));
const provisioned=JSON.parse(readFileSync(process.argv[2],'utf8'));
const targets=Object.keys(sources).filter(slug=>JSON.stringify(previous[slug])!==JSON.stringify(sources[slug]) ||
  Object.hasOwn(provisioned,'MASTER_ADMIN_'+bindingSuffix(slug)));
console.log(targets.join(','));
