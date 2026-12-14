import * as cloud from './cloud.mjs?v=login5';

const gate = document.querySelector('#entry');
const form = document.querySelector('#entry-form');
const message = gate.querySelector('[role=status]');
const file = document.querySelector('#entry-file');
const secret = document.querySelector('#entry-secret');
const remember = document.querySelector('#entry-remember');
const submit = form.querySelector('button');
let entering = false;

async function enter(input) {
  if (entering) return;
  entering = true;
  submit.disabled = file.disabled = true;
  message.textContent = '正在驗證雲端工作室…';
  try {
    if (input !== undefined) await cloud.login(input, remember.checked);
    const remote = await cloud.info();
    if (gate.dataset.reauthenticate) {
      location.reload();
      return;
    }
    const { startStudio } = await import('./studio.js?v=login5');
    await startStudio(remote);
    document.body.classList.remove('locked');
    gate.hidden = true;
    message.textContent = '';
  } catch (error) {
    message.textContent = error.status === 401
      ? '登入已失效或金鑰不符。請重新貼上管理金鑰或選檔。'
      : error.message;
  } finally {
    entering = false;
    submit.disabled = file.disabled = false;
  }
}

form.onsubmit = event => {
  event.preventDefault();
  const input = secret.value;
  secret.value = '';
  void enter(input);
};
file.onchange = () => {
  const input = file.files[0];
  file.value = '';
  secret.value = '';
  if (input) void enter(input);
};
if (cloud.signedIn()) void enter();
