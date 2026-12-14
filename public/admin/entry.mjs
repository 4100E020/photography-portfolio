import * as cloud from './cloud.mjs?v=google6';
import { googleClientId } from './google-client.mjs';

const gate = document.querySelector('#entry');
const button = document.querySelector('#google-signin');
const message = gate.querySelector('[role=status]');
const remember = document.querySelector('#entry-remember');
const retry = document.querySelector('#retry-google');
let entering = false;

async function enter(credential) {
  if (entering) return;
  entering = true;
  message.textContent = '正在載入雲端工作室…';
  try {
    if (credential) await cloud.login(credential, remember.checked);
    const remote = await cloud.info();
    if (gate.dataset.reauthenticate) {
      location.reload();
      return;
    }
    const { startStudio } = await import('./studio.js?v=google6');
    await startStudio(remote);
    document.body.classList.remove('locked');
    gate.hidden = true;
    message.textContent = '';
  } catch (error) {
    message.textContent = error.message;
  } finally {
    entering = false;
  }
}

function showButton() {
  const id = window.google.accounts.id;
  id.initialize({ client_id: googleClientId, auto_select: false,
    callback: response => { if (response.credential) void enter(response.credential); } });
  id.renderButton(button, { theme:'outline', size:'large', text:'signin_with', locale:'zh_TW' });
}
function loadGoogle() {
  if (window.google?.accounts?.id) return showButton();
  retry.hidden = true;
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.onload = showButton;
  script.onerror = () => {
    script.remove();
    message.textContent = '無法載入 Google 登入，請確認網路後重試。';
    retry.hidden = false;
  };
  document.head.append(script);
}
retry.onclick = loadGoogle;
loadGoogle();
if (cloud.signedIn()) void enter();
