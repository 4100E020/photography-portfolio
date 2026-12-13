import * as cloud from './cloud.mjs?v=studio3';

const gate = document.querySelector('#entry');
const message = gate.querySelector('[role=status]');
const file = gate.querySelector('input[type=file]');
const submit = gate.querySelector('button');

async function openStudio() {
  const remote = await cloud.info();
  const { startStudio } = await import('./studio.js?v=studio3');
  await startStudio(remote);
  document.body.classList.remove('locked');
  gate.hidden = true;
}

async function enter(action) {
  submit.disabled = true;
  message.textContent = '正在連接雲端…';
  try {
    await action();
    await openStudio();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}
submit.onclick = () => cloud.signedIn() ? enter(async () => {}) : file.click();
file.onchange = () => {
  const key = file.files[0];
  file.value = '';
  if (key) enter(() => cloud.login(key, gate.querySelector('[type=checkbox]').checked));
};
if (cloud.signedIn()) enter(async () => {});
