import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createPrivateKey, createPublicKey, createHash, sign} from 'node:crypto';
const args=process.argv.slice(2);
const option=name=>{const i=args.indexOf(name);return i<0?undefined:args[i+1];};
const keyFile=option('--key-file'), origin=option('--origin');
const sequence=Number(option('--sequence')), expiresAt=option('--expires');
if(!keyFile || !origin || !Number.isSafeInteger(sequence) || sequence<0 ||
 !expiresAt || !Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt)<=Date.now()) {
 throw Error('Required: --key-file PKCS8 --origin HTTPS_ORIGIN --sequence INTEGER --expires ISO_DATE');
}
const url=new URL(origin);
if(url.protocol!=='https:' || url.username || url.password || url.origin!==origin)throw Error('HTTPS origin required');
const root=new URL('../',import.meta.url);
const bytes=await readFile(new URL('dist/conversation.json',root));
const bundle=JSON.parse(bytes);
const key=createPrivateKey(await readFile(keyFile));
if(key.asymmetricKeyType!=='ed25519')throw Error('Ed25519 key required');
const payload=Buffer.from(JSON.stringify({schema:'openmuse-mobile-market/v1',sequence,expiresAt,plugins:[{
 id:bundle.id,name:'DSH Conversation',version:bundle.version,description:'DSH Mobile conversation renderer',
 author:'OpenMuse',platforms:['android','ios'],runtime:'webview',permissions:[],
 bundle:origin+'/conversation.json',sha256:createHash('sha256').update(bytes).digest('hex')
}]}));
await mkdir(new URL('dist/',root),{recursive:true});
await writeFile(new URL('dist/index.json',root),JSON.stringify({payload:payload.toString('base64'),signature:sign(null,payload,key).toString('base64')}));
const publicKey=createPublicKey(key).export({type:'spki',format:'der'}).subarray(-32).toString('base64');
console.log(JSON.stringify({index:origin+'/index.json',publicKey,sequence,version:bundle.version}));
