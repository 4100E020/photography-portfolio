import { escapeHTML as e } from './content.mjs?v=design1';
import { external, platforms } from './links.mjs';

export function inquiryForm(site) {
  const channels = ['line','instagram'].filter(k => external(site[k],platforms[k][1]));
  if (!site.email && !channels.length) return '';
  return `<details class="inquiry"><summary>整理拍攝需求</summary><form class="inquiry-form">
    <label>拍攝類型<select name="category">${site.categories.map(c => `<option value="${e(c.id)}">${e(c.name)}</option>`).join('')}</select></label>
    <label>預計日期（選填）<input type="date" name="date"></label>
    <label>拍攝地點（選填）<input name="place" maxlength="180" placeholder="城市或場地"></label>
    <label>拍攝想法<textarea name="idea" rows="3" maxlength="1200" placeholder="想記錄什麼？有沒有喜歡的作品？"></textarea></label>
    <div class="inquiry-actions">${site.email ? `<button type="submit" data-email="${e(site.email)}">開啟 Email 草稿 ↗</button>` : ''}<button type="button" data-copy-inquiry>複製需求</button>
    ${channels.map(k => `<a href="${e(external(site[k],platforms[k][1]))}" target="_blank" rel="noopener noreferrer">${platforms[k][0]} ↗</a>`).join('')}</div>
    <p role="status" aria-live="polite"></p><textarea class="copy-fallback" aria-label="可複製的委託內容" readonly hidden></textarea>
    </form></details>`;
}

export function bindInquiry(doc, search) {
  const form = doc.querySelector('.inquiry-form');
  if (!form) return;
  const {category,date,place,idea} = form.elements;
  const album = search.get('reference');
  if (album) {
    form.closest('details').open = true;
    if ([...category.options].some(o=>o.value === search.get('category'))) category.value = search.get('category');
    idea.value = '我喜歡《' + album.slice(0,150) + '》的拍攝風格。';
  }
  const brief = () => ['拍攝委託｜' + category.selectedOptions[0].text,
    date.value && '預計日期：' + date.value,place.value.trim() && '拍攝地點：' + place.value.trim(),
    idea.value.trim()].filter(Boolean).join('\n');
  form.onsubmit = event => {
    event.preventDefault();
    const email = form.querySelector('[data-email]')?.dataset.email;
    if (email) location.href = 'mailto:' + email + '?subject=' + encodeURIComponent('拍攝委託｜'+category.selectedOptions[0].text) + '&body=' + encodeURIComponent(brief());
  };
  form.querySelector('[data-copy-inquiry]').onclick = async () => {
    const fallback = form.querySelector('.copy-fallback'), status = form.querySelector('[role=status]');
    try {
      await navigator.clipboard.writeText(brief());
      fallback.hidden = true;
      status.textContent = '已複製，可以貼到聯絡訊息。';
    } catch {
      fallback.hidden = false;
      fallback.value = brief();
      fallback.focus();
      fallback.select();
      status.textContent = '已選取需求文字，請複製後貼到訊息。';
    }
  };
}
