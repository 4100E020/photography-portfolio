// A small Decap-compatible OAuth proxy. Secrets are Worker environment secrets.
const cookieName='__Host-portfolio_oauth';
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const fail=(status,message)=>new Response(message,{status,headers});
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const cookie=(value,age=600)=>`${cookieName}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
function popup(token,origin) {
 const scriptNonce=nonce();
 const payload=JSON.stringify('authorization:github:success:'+JSON.stringify({token,provider:'github'})).replace(/</g,'\\u003c');
 const target=JSON.stringify(origin);
 const script=`const target=${target};const receive=e=>{if(e.origin!==target||e.source!==window.opener||e.data!=='authorizing:github')return;window.removeEventListener('message',receive);window.opener.postMessage(${payload},target);window.close();};window.addEventListener('message',receive);if(window.opener)window.opener.postMessage('authorizing:github',target);`;
 return new Response(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>GitHub 登入完成</title><p>登入完成，正在返回作品管理。</p><script nonce="${scriptNonce}">${script}</script></html>`,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Set-Cookie':cookie('',0),'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${scriptNonce}'; base-uri 'none'; frame-ancestors 'none'`}});
}
export default {
 async fetch(request,env) {
  const url=new URL(request.url);
  if(request.method!=='GET')return fail(405,'Method not allowed');
  if(url.pathname!=='/auth'&&url.pathname!=='/callback')return fail(404,'Not found');
  if(!env.GITHUB_CLIENT_ID||!env.GITHUB_CLIENT_SECRET||!env.ADMIN_ORIGIN||!env.GITHUB_REPO)return fail(503,'OAuth is not configured');
  let origin;
  try {const parsed=new URL(env.ADMIN_ORIGIN);if(parsed.protocol!=='https:'||parsed.origin!==env.ADMIN_ORIGIN)throw Error();origin=parsed.origin;}catch{return fail(503,'ADMIN_ORIGIN must be an exact HTTPS origin');}
  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(env.GITHUB_REPO))return fail(503,'Invalid repository');
  const callback=url.origin+'/callback';
  if(url.pathname==='/auth'){
   if(url.searchParams.get('provider')!=='github')return fail(400,'Unsupported provider');
   const state=nonce();
   const authorize=new URL('https://github.com/login/oauth/authorize');
   // Scope is controlled by the operator, never by incoming query parameters.
   authorize.search=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,redirect_uri:callback,scope:env.GITHUB_SCOPE==='repo'?'repo':'public_repo',state}).toString();
   return new Response(null,{status:302,headers:{...headers,Location:authorize.href,'Set-Cookie':cookie(state)}});
  }
  const state=url.searchParams.get('state');
  const saved=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  if(!state||!/^[a-f0-9]{64}$/.test(state)||state!==saved)return fail(403,'Invalid or expired OAuth state. Close this window and try logging in again.');
  const code=url.searchParams.get('code');
  if(!code||code.length>512)return fail(400,'GitHub authorization was cancelled or did not provide a code.');
  try {
   const response=await fetch('https://github.com/login/oauth/access_token',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,code,redirect_uri:callback}),signal:AbortSignal.timeout(15000)});
   const data=await response.json();
   if(!response.ok||!data.access_token)return fail(401,'Could not complete GitHub authorization.');
   const repo=await fetch('https://api.github.com/repos/'+env.GITHUB_REPO,{headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+data.access_token,'User-Agent':'photography-portfolio-auth','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
   if(!repo.ok)return fail(403,'This account cannot access the portfolio repository.');
   const access=await repo.json();
   if(!access.permissions?.push)return fail(403,'This account does not have permission to manage this portfolio.');
   return popup(data.access_token,origin);
  } catch {return fail(502,'GitHub is unavailable. Please try again.');}
 }
};
