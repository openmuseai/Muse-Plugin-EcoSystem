import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFile} from 'node:fs/promises';
import {rendererSource} from '../scripts/renderer-source.mjs';
const {functions} = rendererSource();
const bridge = await readFile(new URL('../src/bridge.js', import.meta.url), 'utf8');
const context = () => {
 const env={window:{},document:{getElementById:()=>({}),addEventListener:()=>{}},requestAnimationFrame:()=>{}};
 runInNewContext(functions+'\n'+bridge,env);return env;
};
const record=(type,seq,data)=>({type,seq,data});
test('upstream renderer preserves messages, thinking, completed tools and escapes HTML',()=>{
 const env=context();env.input={events:[
 record('user/message',1,{content:[{type:'text',text:'<script>secret()</script>'}]}),
 record('assistant/message',2,{turn:1,step:1,content:[{type:'reasoning',text:'Check first'},{type:'text',text:'**Answer**'}]}),
 record('tool/call',3,{turn:1,step:2,callId:'tool-1',name:'read',arguments:'{}'}),
 record('tool/result',4,{turn:1,step:2,content:[{type:'tool-result',toolCallId:'tool-1',content:[{type:'text',text:'done'}]}]})],live:[],optimistic:[]};
 const html=runInNewContext('renderProjection(input)',env);
 assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>secret'));
 assert.ok(html.includes('thinking'));assert.ok(html.includes('<strong>Answer</strong>'));
 assert.ok(html.includes('read'));assert.ok(html.includes('Done'));
});
test('live projection is replaced by the durable message without duplicate text',()=>{
 const env=context();env.input={events:[],live:[{text:'streamed',reasoning:'working'}],optimistic:[]};
 assert.equal(runInNewContext('renderProjection(input)',env).split('streamed').length,2);
 env.input={events:[record('assistant/message',1,{turn:1,step:1,content:[{type:'text',text:'streamed'}]})],live:[],optimistic:[]};
 const html=runInNewContext('renderProjection(input)',env);assert.equal(html.split('streamed').length,2);
 assert.ok(!html.includes('streaming'));
});
test('built artifact pins the host ABI and contains no standalone network client',async()=>{
 const bundle=JSON.parse(await readFile(new URL('../flutter/assets/conversation.json',import.meta.url),'utf8'));
 assert.ok(bundle.manifest.artifacts.every(a=>a.abi==='openmuse.dsh-conversation/1'));
 assert.ok(!/fetch\(|new WebSocket|new EventSource|\/api\/rpc/.test(bundle.html));
 assert.ok(bundle.html.includes('host(\'ready\')'));
});

test('relative resources become escaped bridge links without direct navigation',()=>{
 const env=context();env.input={events:[record('assistant/message',1,{turn:1,step:1,
  content:[{type:'text',text:'[Read](docs/qa.md)'}]})],live:[],optimistic:[]};
 const html=runInNewContext('renderProjection(input)',env);
 assert.ok(html.includes('data-resource="docs%2Fqa.md"'));
 assert.ok(html.includes('href="#resource"'));
});
