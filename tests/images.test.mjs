import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildImages,imageTag} from '../src/images.mjs';
test('photo pipeline generates bounded WebP variants and retina srcset',async()=>{const root=await mkdtemp(join(tmpdir(),'portfolio-'));try{await mkdir(join(root,'uploads'));await sharp({create:{width:1800,height:1200,channels:3,background:'#c0b29b'}}).jpeg().toFile(join(root,'uploads/photo.jpg'));const result=await buildImages(['uploads/photo.jpg'],root,join(root,'dist'));assert.deepEqual(result['uploads/photo.jpg'].map(v=>v.width),[480,960,1600,1800]);const html=imageTag('uploads/photo.jpg','/portfolio','alt="test" width="1600" height="1100"',result);assert.match(html,/srcset=/);assert.match(html,/\/portfolio\/images\//);assert.match(html,/width="1800" height="1200"/);assert.ok(!html.includes('/uploads/'));}finally{await rm(root,{recursive:true,force:true});}});
