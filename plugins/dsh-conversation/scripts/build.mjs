import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {rendererSource} from './renderer-source.mjs';
const root = new URL('../', import.meta.url);
const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const baseline = JSON.parse(await readFile(new URL('upstream.json', root), 'utf8'));
const source = await readFile(new URL('upstream/lan-mobile-pages.ts', root));
if (createHash('sha256').update(source).digest('hex') !== baseline.files['src/main/mobile/lan-mobile-pages.ts']) throw Error('Upstream digest mismatch');
const {css, functions} = rendererSource();
const bridge = await readFile(new URL('src/bridge.js', root), 'utf8');
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Muse Conversation</title><style>${css}\nhtml,body{height:100%;overflow:hidden}.messages{height:100%;padding:8px 16px 40px}.message{margin-bottom:8px}#older{margin:8px 16px}#status{position:fixed;bottom:0;left:0;padding:8px 16px;background:var(--paper)}:root[data-openmuse-theme="dark"]{--paper:#141416;--ink:#f5f5f6;--muted:#95979d;--line:#303034;--card:#1d1d20;--hover:#29292d;--surface:#202023;--brand:#6f86ff}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style></head><body><button id="older" hidden></button><div id="messages" class="messages" role="log" aria-live="polite"></div><div id="status" role="status"></div><script>${functions}\n${bridge}</script></body></html>`;
const digest = createHash('sha256').update(html).digest('hex');
const id = 'com.openmuse.dsh-conversation';
const targets = [{os:'android',arch:'aarch64',libc:'bionic'},{os:'ios',arch:'aarch64',libc:'darwin'}];
const bundle = {format:'openmuse-mobile-web/v1',uiProtocol:'a2ui/v0.9',id,version:pkg.version,html,
  card:{title:'DSH Conversation',summary:'Web conversation renderer',columns:1,height:'small'},
  preview:[{version:'v0.9',createSurface:{surfaceId:'main',catalogId:'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json'}},
    {version:'v0.9',updateComponents:{surfaceId:'main',components:[{id:'root',component:'Text',text:'DSH Conversation'}]}}],
  manifest:{manifest_version:2,id,name:'DSH Conversation',version:pkg.version,protocol:{major:1,minor:0},
    ui_runtime:{kind:'web-view',entrypoint:'index.html'},execution_connector:{kind:'none'},
    compatibility:{targets:targets.map(target=>({target,status:'supported'}))},
    artifacts:targets.map((target,i)=>({id:'renderer-'+i,kind:'web-bundle',target,digest:{algorithm:'sha256',value:digest},license:'MIT',abi:'openmuse.dsh-conversation/1'})),
    activation_events:['onPanel:mobile.plugin'],requested_permissions:[],presentation:{surfaces:['editor'],remote_capable:false},
    contributes:{panels:[{id:'mobile.plugin.'+id,region:'editor'}]}}};
for (const folder of ['dist','flutter/assets']) {
  await mkdir(new URL(folder+'/',root), {recursive:true});
  await writeFile(new URL(folder+'/conversation.json',root), JSON.stringify(bundle));
}
await writeFile(new URL('dist/index.html',root),html);
console.log(JSON.stringify({id,version:pkg.version,htmlBytes:Buffer.byteLength(html),sha256:digest,upstream:baseline.commit}));
