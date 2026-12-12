import { readFile, readdir, mkdir, rm, cp, writeFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validate, basePath, assetURL } from '../src/model.mjs';
import { ensureCMS } from './vendor.mjs';
import { buildImages } from '../src/images.mjs';
import { home, album } from '../src/templates.mjs';
const root=resolve(import.meta.dirname,'..');
await ensureCMS(root);
const json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const base=basePath(process.env.BASE_PATH||'');
const site=await json('content/site.json');
const files=(await readdir(resolve(root,'content/albums'))).filter(f=>f.endsWith('.json'));
const raw=await Promise.all(files.map(f=>json('content/albums/'+f)));
const {albums}=validate(site,raw);
for(const path of [site.hero,...raw.flatMap(a=>[a.cover,...a.photos.map(p=>p.image)])]) {
 if(path.startsWith('https://'))continue;
 const file=resolve(root,'public',decodeURIComponent(assetURL(path).slice(1)));
 const info=await stat(file).catch(()=>{throw new Error('Missing image: '+path);});
 if(info.size>12*1024*1024)throw new Error('Web image exceeds 12 MB: '+path);
}
const dist=resolve(root,'dist');await rm(dist,{recursive:true,force:true});await mkdir(dist,{recursive:true});
await cp(resolve(root,'public'),dist,{recursive:true});
const images=await buildImages([site.hero,...albums.flatMap(a=>[a.cover,...a.photos.map(p=>p.image)])],resolve(root,'public'),dist);
await rm(resolve(dist,'uploads'),{recursive:true,force:true});
await writeFile(resolve(dist,'index.html'),home(site,albums,base,images));
for(const a of albums){const dir=resolve(dist,'albums',a.slug);await mkdir(dir,{recursive:true});await writeFile(resolve(dir,'index.html'),album(site,a,base,images));}
const config=await json('src/cms-config.json');
if(process.env.GITHUB_REPO)config.backend.repo=process.env.GITHUB_REPO;
if(process.env.AUTH_BASE_URL)config.backend.base_url=process.env.AUTH_BASE_URL;
if(process.env.ADMIN_ORIGIN)config.backend.site_domain=new URL(process.env.ADMIN_ORIGIN).hostname;
await writeFile(resolve(dist,'admin/config.json'),JSON.stringify(config,null,2));
await writeFile(resolve(dist,'admin/demo.json'),JSON.stringify({site,albums},null,2));
await writeFile(resolve(dist,'admin/image-manifest.json'),JSON.stringify(images));
await writeFile(resolve(dist,'.nojekyll'),'');
console.log(`Built ${albums.length} public albums, base path: ${base||'/'} → dist/`);
