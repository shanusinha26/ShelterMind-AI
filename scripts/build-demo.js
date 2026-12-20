import {mkdirSync,copyFileSync,writeFileSync,readdirSync,lstatSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const dist=join(root,'dist');mkdirSync(dist,{recursive:true});
const expected=new Set(['index.html','app.js','styles.css','visualization.js','planner.js','review.js','scenarios.js','transport.js','.nojekyll']);
if(lstatSync(dist).isSymbolicLink()||readdirSync(dist,{withFileTypes:true}).some(entry=>!entry.isFile()||!expected.has(entry.name)))throw new Error('dist/ contains unexpected entries. Use a clean build directory before publication.');
// Explicit public allowlist: never copy .env, database, server/provider code or logs.
for(const name of ['index.html','app.js','styles.css','visualization.js'])copyFileSync(join(root,'public',name),join(dist,name));
for(const name of ['planner.js','review.js','scenarios.js'])copyFileSync(join(root,'src',name),join(dist,name));
copyFileSync(join(root,'src','demo-transport.js'),join(dist,'transport.js'));
writeFileSync(join(dist,'.nojekyll'),'');
console.log('Static demo built in dist/. Serve over HTTP; no API key or backend required.');
