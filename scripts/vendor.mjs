import { readFile, writeFile, mkdtemp, rm, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
const scriptSHA = 'ca560e0e5cdb5e661360ffd9714ed722801451e71279b831a6ae59a4aa1415be';
const archiveSHA = '801dec0676ee7b508a9c1039fb6ac235301c29c9359c981a4cbfaf2b8a37a955cdd3ef715889d73b7e587973398d6afb04ceef9a2b49d4103353b58e3a8ae205';
export async function ensureCMS(root) {
 const target=resolve(root,'public/admin/decap-cms-3.8.3.js');
 try {const existing=await readFile(target);if(createHash('sha256').update(existing).digest('hex')===scriptSHA)return;}catch{}
 console.log('Preparing pinned Decap CMS 3.8.3 from the npm registry…');
 const response=await fetch('https://registry.npmjs.org/decap-cms/-/decap-cms-3.8.3.tgz',{signal:AbortSignal.timeout(90000)});
 if(!response.ok)throw new Error('Could not download Decap CMS: '+response.status);
 const archive=Buffer.from(await response.arrayBuffer());
 if(createHash('sha512').update(archive).digest('hex')!==archiveSHA)throw new Error('Decap CMS archive integrity mismatch');
 const temp=await mkdtemp(resolve(tmpdir(),'portfolio-cms-'));
 try {
  const file=resolve(temp,'cms.tgz');await writeFile(file,archive);
  const data=execFileSync('tar',['-xOf',file,'package/dist/decap-cms.js'],{maxBuffer:20*1024*1024});
  if(createHash('sha256').update(data).digest('hex')!==scriptSHA)throw new Error('Decap CMS script integrity mismatch');
  await mkdir(resolve(root,'public/admin'),{recursive:true});await writeFile(target,data);
 } finally {await rm(temp,{recursive:true,force:true});}
}
