import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { assetURL } from './model.mjs';
export async function buildImages(paths,publicRoot,dist) {
 const manifest={};await mkdir(resolve(dist,'images'),{recursive:true});
 for(const path of new Set(paths)){
  if(path.startsWith('https://'))continue;
  if(extname(path).toLowerCase()==='.svg'){if(path.replace(/^\/+/, '').startsWith('assets/'))continue;throw new Error('Please upload JPG, PNG, WebP, AVIF or TIFF, not SVG: '+path);}
  if(!/\.(jpe?g|png|webp|avif|tiff?)$/i.test(path))throw new Error('Unsupported image format: '+path);
  const input=await readFile(resolve(publicRoot,decodeURIComponent(assetURL(path).slice(1))));
  const hash=createHash('sha256').update(input).digest('hex').slice(0,20);
  const metadata=await sharp(input,{limitInputPixels:100000000}).metadata();
  const rotated=metadata.autoOrient || metadata;
  const widths=[480,960,1600,2400].filter(w=>w<(rotated.width||metadata.width));
  widths.push(Math.min(rotated.width||metadata.width,2400));
  const variants=[];
  for(const width of [...new Set(widths)]){
   const file=`images/${hash}-${width}.webp`;
   const {data,info}=await sharp(input,{limitInputPixels:100000000}).rotate().resize({width,withoutEnlargement:true}).webp({quality:83,effort:4}).toBuffer({resolveWithObject:true});
   await writeFile(resolve(dist,file),data);variants.push({file,width:info.width,height:info.height});
  }
  manifest[path]=variants;
 }
 return manifest;
}
export {imageTag} from '../public/assets/render.mjs';
