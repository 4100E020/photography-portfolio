window.CMS_MANUAL_INIT=true;
let config;
const status=document.querySelector('#setup-status');
const error=document.querySelector('#error');
fetch('./config.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('讀取設定失敗');return r.json();}).then(data=>{
 config=data;
 const ready=!JSON.stringify(data.backend).includes('REPLACE_');
 status.textContent=ready?'已設定 GitHub。登入後即可管理作品。':'尚未啟用正式登入：需要完成 GitHub 儲存庫與 OAuth 登入服務設定。你可以先試用後台介面。';
 document.querySelector('#enter').hidden=!ready;
}).catch(e=>{status.textContent=e.message;});
async function start(demo){
 if(!config){error.textContent='後台設定尚未載入，請稍後再試。';return;}
 error.textContent='正在載入作品管理介面…';
 const c=structuredClone(config);
 if(demo){c.backend={name:'test-repo'};delete c.publish_mode;document.querySelector('#cms-note').hidden=false;}
 if(demo){
  try {
   const seed=await fetch('./demo.json').then(r=>r.json());
   const absolute=p=>new URL('../'+p.replace(/^\/+/,''),location.href).href;
   seed.site.hero=absolute(seed.site.hero);
   seed.albums.forEach(a=>{a.cover=absolute(a.cover);a.photos.forEach(p=>p.image=absolute(p.image));});
   const files={};
   seed.albums.forEach(a=>{files[a.slug+'.json']={path:'content/albums/'+a.slug+'.json',content:JSON.stringify(a)};});
   window.repoFiles={content:{'site.json':{path:'content/site.json',content:JSON.stringify(seed.site)},albums:files},'content/albums':files};
  }catch{error.textContent='無法載入試用資料，請重新整理後再試。';return;}
 }
 try {
  await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='./decap-cms-3.8.3.js';script.onload=resolve;script.onerror=()=>reject(new Error('無法載入後台程式，請確認網路後重試。'));document.head.append(script);});
  if(!window.CMS)throw new Error('作品管理程式未正確載入。');
  const h=window.h;
  const previewAsset=(path,getAsset)=>{const asset=String(getAsset(path));return /^(blob:|data:|https?:)/.test(asset)?asset:new URL('../'+asset.replace(/^\/+/ ,''),location.href).href;};
  window.CMS.registerPreviewTemplate('albums',({entry,getAsset})=>{
   const data=entry.get('data').toJS();
   const img=path=>path ? previewAsset(path,getAsset) : '';
   return h('main',{style:{padding:'28px',background:'#f4f3ed',color:'#263b33',minHeight:'100vh'}},
    h('p',{className:'eyebrow'},data.label||'PROJECT PREVIEW'),
    h('h1',{style:{fontSize:'36px',margin:'20px 0'}},data.title||'攝影專案名稱'),
    h('p',{style:{fontSize:'13px',marginBottom:'24px'}},data.description||'專案介紹'),
    data.cover?h('img',{src:img(data.cover),alt:data.coverAlt||'',style:{width:'100%',marginBottom:'24px',maxHeight:'500px',objectFit:'cover',objectPosition:data.coverPosition||'50% 50%'}}):null,
    h('div',{style:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'16px'}},...(data.photos||[]).filter(p=>p.image).map((p,i)=>h('figure',{key:i,style:{gridColumn:p.span==='wide'?'1/-1':'auto'}},h('img',{src:img(p.image),alt:p.alt||'',style:{width:'100%'}}),h('figcaption',null,p.caption||'')))));
  });
  window.CMS.registerPreviewTemplate('site',({entry,getAsset})=>{
   const data=entry.get('data').toJS();
   const dark=data.theme==='dark';
   return h('main',{style:{padding:'28px',background:dark?'#151e1b':data.theme==='sand'?'#eee6da':'#f4f3ed',color:dark?'#ecece0':'#263b33',minHeight:'100vh'}},
    h('p',{style:{fontSize:'24px',fontWeight:700}},data.name||'FRAME'),
    h('p',{className:'eyebrow'},data.subtitle||''),
    h('h1',{style:{fontSize:'48px',whiteSpace:'pre-line',margin:'30px 0'}},data.headline||'首頁主標'),
    h('p',{style:{fontSize:'13px',marginBottom:'24px'}},data.intro||''),
    data.hero?h('img',{src:previewAsset(data.hero,getAsset),alt:data.heroAlt||'',style:{width:'100%',objectPosition:data.heroPosition||'50% 50%'}}):null,
    h('p',{style:{fontSize:'12px',marginTop:'24px'}},'區塊順序：'+(data.sections||[]).join(' → ')),
    h('p',{style:{fontSize:'12px'}},'版面：'+(data.layout||'')+' / '+(data.columns||3)+' 欄 / 間距 '+(data.gap||24)+'px'));
  });
  window.CMS.registerPreviewStyle(new URL('../assets/style.css',location.href).href);
  window.CMS.init({config:{...c,load_config_file:false}});
  document.querySelector('#setup').hidden=true;
 }catch(e){error.textContent=e.message;document.querySelector('#cms-note').hidden=true;}
}
document.querySelector('#enter').addEventListener('click',()=>start(false));
document.querySelector('#demo').addEventListener('click',()=>start(true));
