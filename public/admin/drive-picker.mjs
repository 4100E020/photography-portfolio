const $ = (id) => document.getElementById(id);
const mimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
export async function fetchPhotos(docs, token, notify) {
  if (docs.length > 50) throw Error('每次最多選 50 張照片');
  const files = [],
    errors = [];
  for (const [i, doc] of docs.entries()) {
    notify('讀取 ' + (i + 1) + ' / ' + docs.length);
    try {
      if (!mimeTypes.includes(doc.mimeType) || Number(doc.sizeBytes) > 12582912)
        throw Error('格式或大小不符');
      const headers = { Authorization: 'Bearer ' + token };
      if (doc.resourceKey) headers['X-Goog-Drive-Resource-Keys'] = doc.id + '/' + doc.resourceKey;
      const response = await fetch(
        'https://www.googleapis.com/drive/v3/files/' +
          encodeURIComponent(doc.id) +
          '?alt=media&supportsAllDrives=true',
        { headers, credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(90000) },
      );
      if (!response.ok) throw Error('無法下載，請確認讀取權限');
      if (Number(response.headers.get('content-length')) > 12582912) throw Error('超過 12 MB');
      const blob = await response.blob();
      if (blob.size > 12582912) throw Error('超過 12 MB');
      files.push(new File([blob], doc.name, { type: doc.mimeType }));
    } catch (e) {
      errors.push(doc.name + ' · ' + e.message);
    }
  }
  return { files, errors };
}
let ready;
function loadScript(url) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.onload = resolve;
    script.onerror = () => reject(Error('Google 服務載入失敗'));
    document.head.append(script);
  });
}
function googleLibraries() {
  return (ready ??= Promise.all([
    loadScript('https://accounts.google.com/gsi/client'),
    loadScript('https://apis.google.com/js/api.js'),
  ])
    .then(
      () =>
        new Promise((resolve, reject) =>
          gapi.load('picker', { callback: resolve, onerror: reject, timeout: 15000, ontimeout: reject }),
        ),
    )
    .catch(() => {
      ready = null;
      throw Error('無法載入 Google Picker');
    }));
}
export function setupDrive({ upload, openFiles }) {
  const dialog = $('drive-dialog'),
    web = $('web-drive'),
    message = (text) => ($('drive-message').textContent = text);
  const keys = ['g-client', 'g-key', 'g-project'];
  let config = {};
  try {
    config = JSON.parse(localStorage.getItem('frame.drive.public-config')) || {};
  } catch {}
  function prepare() {
    if (!keys.every((k) => config[k])) return;
    web.disabled = true;
    googleLibraries().then(
      () => {
        web.disabled = false;
        message('');
      },
      (e) => {
        web.disabled = false;
        message(e.message);
      },
    );
  }
  $('drive-import').onclick = () => {
    for (const k of keys) $(k).value = config[k] || '';
    message('');
    dialog.showModal();
    prepare();
  };
  $('device-drive').onclick = () => {
    dialog.close();
    openFiles();
  };
  $('g-save').onclick = () => {
    config = Object.fromEntries(keys.map((k) => [k, $(k).value.trim()]));
    if (
      !config['g-client'].endsWith('.apps.googleusercontent.com') ||
      !/^\d+$/.test(config['g-project']) ||
      !config['g-key']
    ) {
      message('請確認三個 Google Cloud 欄位');
      return;
    }
    localStorage.setItem('frame.drive.public-config', JSON.stringify(config));
    prepare();
    $('drive-config').open = false;
  };
  web.onclick = () => {
    if (!window.google?.picker || !config['g-client']) {
      $('drive-config').open = true;
      message('網頁選圖需要設定 Google Cloud 專案，或使用上方裝置選圖。');
      prepare();
      return;
    }
    const client = google.accounts.oauth2.initTokenClient({
      client_id: config['g-client'],
      scope: 'https://www.googleapis.com/auth/drive.file',
      error_callback: () => message('授權已取消或視窗未能開啟'),
      callback: (result) => {
        if (!result.access_token) {
          message('Google 帳戶授權失敗');
          return;
        }
        const token = result.access_token;
        const view = new google.picker.DocsView()
          .setIncludeFolders(true)
          .setMimeTypes(mimeTypes.join(','));
        const picker = new google.picker.PickerBuilder()
          .addView(view)
          .setDeveloperKey(config['g-key'])
          .setAppId(config['g-project'])
          .setOrigin(location.origin)
          .setOAuthToken(token)
          .setMaxItems(50)
          .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
          .setCallback(async (event) => {
            if (event.action === google.picker.Action.CANCEL) {
              dialog.close();
              return;
            }
            if (event.action !== google.picker.Action.PICKED) return;
            if (!dialog.open) dialog.showModal();
            try {
              const { files, errors } = await fetchPhotos(event.docs, token, message);
              if (files.length) await upload(files);
              if (errors.length) message(errors.join('\n'));
              else dialog.close();
            } catch (e) {
              message(e.message);
            }
          })
          .build();
        // A native modal would cover Google's picker iframe.
        dialog.close();
        picker.setVisible(true);
      },
    });
    client.requestAccessToken();
  };
}
