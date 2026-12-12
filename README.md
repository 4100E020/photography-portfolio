# FRAME 攝影作品集

目前狀態：可執行的前台、後台試用與部署原始碼已完成。GitHub 帳號 4100E020 已確認連接，儲存庫為 [4100E020/photography-portfolio](https://github.com/4100E020/photography-portfolio)。OAuth Worker 尚未部署；正式後台儲存仍待完成登入服務設定。FRAME 是暫用名稱；圖片是本專案原創的示意插畫，不是攝影作品。

## 開啟預覽

需要 Node.js 22 或以上版本。

```sh
npm ci
npm run dev
```

開啟 http://127.0.0.1:4173 。後台在 `/admin/`，可選「試用後台操作」再按「登入」。試用後台資料是獨立的暫存資料，初始相簿使用示意內容，不會更動前台或 GitHub。正式使用需要完成下面的帳號連接。

```sh
npm run check
npm run build
```

`dist/` 是網站產物，不能直接修改。修改來源內容後重新執行 build；本機預覽沒有自動重新建置功能。

## 架構與資料

| 位置 | 用途 |
| --- | --- |
| `content/site.json` | 攝影分類、個人介紹、首頁封面、配色、欄數、間距與區塊順序 |
| `content/albums/*.json` | 每個攝影專案獨立檔案，包含封面、分類、介紹、公開狀態與排序後的照片清單 |
| `public/uploads/` | 後台上傳的網頁用來源照片 |
| `src/model.mjs` | 資料驗證、路徑處理與輸出轉義 |
| `src/images.mjs` | 自動旋轉、多尺寸 WebP 輸出及 srcset |
| `public/assets/render.mjs` | 首頁、相簿與工作室預覽共用 HTML 樣板。建置時透過 `src/templates.mjs` 產生獨立靜態頁面 |
| `public/assets/` | 響應式樣式、分類篩選與鍵盤／觸控看圖 |
| `src/cms-config.json` | Decap CMS 後台欄位與 GitHub 設定 |
| `public/admin/` | 後台啟動頁、即時欄位預覽、固定版本 CMS 與授權文件 |
| `auth/` | 可部署的 GitHub OAuth 登入 Worker；尚未部署 |
| `.github/workflows/pages.yml` | 檢查內容、產生網站並部署至 GitHub Pages |
| `tests/` | 內容、路徑、圖片處理與 OAuth 的測試 |

前台不需要常駐資料庫或執行伺服器。後台透過 GitHub 寫入內容，每次發佈都有 Git 提交紀錄；可由 GitHub 還原舊版本。修改 JSON 不會直接暴露在前台，必須通過建置與部署。

目前適合個人精選攝影作品集。大量 RAW 原檔、數萬張交件照片應存放於獨立圖庫或物件儲存服務，再擴充媒體介面，不應放進 Git 儲存庫。

## 視覺工作室

正式入口：`/admin/studio.html`。管理入口也提供「開啟視覺工作室」按鈕。

- 左側切換／搜尋相簿，中間縮圖編排，右側調整選取照片。照片可使用拖曳把手排序，手機也可使用前移／後移按鈕。
- 一次最多加入 50 張 JPG、PNG、WebP 或 AVIF（單張 ≤12 MB），在瀏覽器轉成最長邊不超過 2400px 的圖片；優先使用 WebP，編碼器不支援時自動接受 PNG 或改用 JPEG／PNG。副檔名與備份匯入依實際 MIME 格式處理，PNG 透明度可保留。原始檔案不被修改。
- 按照片下方的「編輯」，或直接點網頁預覽中的照片。可選原比例、1:1、4:5、3:2、2:3、4:3、16:9、9:16 或自訂寬高比。按「看原圖」比較，按「套用」才更新草稿。
- 拖曳構圖、雙指縮放或拉動 100–400% 滑桿。可用九宮格及方向鍵微調。原比例且未放大時，完整畫面沒有裁切空間。裁切是相簿版面效果，點開大圖仍能看完整照片。發佈前請先在來源檔移除不希望訪客看到的內容。
- 版面寬度為所在欄的 20–100%。按「移動位置」可在欄內拖曳，滿寬時先縮到 80%。左右位置依剩餘空間計算，另可保留 0–240px 頂部留白。
- 可用無框、白框或黑框，粗細 0–80px。窄欄最多使用欄內照片寬度的 20% 作為單側邊框。「批次加框」只更新選取照片的框色和粗細。「套用全部設定」也會複製裁切、縮放及欄內位置。
- 按「編輯首頁」後可點預覽文字定位欄位、換主圖、調整主圖版型、編輯文案、合作信箱與 Instagram。可重排作品、關於、聯絡區塊與相簿，設定色調、欄數和間距。預覽只列出勾選公開的相簿，主圖獨立顯示。
- 每本相簿獨立設定 1–4 欄、0–64px 間距、自由跨欄／整齊網格／單欄故事，以及三種背景。網格內按「顯示跨欄」可切換為自由跨欄。單欄和窄螢幕以一欄顯示。
- 網頁預覽使用與前台相同的相簿樣式及欄位，提供桌機、平板、手機與折疊外螢幕寬度；這是螢幕寬度預覽，不是鉸鏈實機模擬。
- 編輯以 IndexedDB 自動保存於目前瀏覽器，儲存失敗會顯示錯誤；復原／重做保留最近 50 個操作，操作歷史不跨重新整理保留。另一分頁更新同一草稿時暫停自動儲存，避免靜默覆寫。
- 可匯出包含 JSON 內容與新照片的 ZIP，再以「匯入備份」還原（接受工作室原始匯出的未重新壓縮 ZIP，最大 250 MB）。既有照片繼續引用原儲存庫中的檔案；ZIP 不是獨立網站副本。
- 匯出帶有完整相簿清單。正式套用時須依清單同步刪除舊相簿，不能只覆蓋新增檔案。

依目前決定，正式登入與 GitHub 發佈尚未啟用。視覺工作室不會更動公開網站；「公開此專案」只改草稿設定。瀏覽器資料清除後可能遺失草稿，換裝置前請匯出備份。

## 日常管理（進階 CMS，正式登入待設定）

1. 開啟正式網站的 `/admin/`，使用具有儲存庫寫入權限的 GitHub 帳號登入。
2. 先在「網站與排版」設定名稱、聯絡方式與攝影分類。分類可新增及拖曳排序，分類代碼建立後請保持穩定。
3. 進入「攝影專案／相簿」，新增專案、選擇分類、挑選封面與上傳照片。照片清單可以拖曳排序，單張照片可選一般或跨欄。
4. 調整專案的「首頁排序」數字。預設不公開；準備完成後開啟「公開此專案」。
5. 在編輯流程儲存草稿、標示就緒，再發佈。發佈後等 GitHub Actions 成功，公開網站才會更新。草稿有獨立分支／PR，網站不會自動展示未合併內容。

排版選項包括編輯式跨欄、等寬網格、單欄大圖、桌機 2–4 欄、8–64px 間距、三種配色、封面焦點、照片順序與首頁三個區塊順序。這是響應式版型編輯，並非任意座標的畫布拖放工具。

圖片請使用 JPG、PNG、WebP、AVIF 或 TIFF，單檔不超過 12 MB、像素不超過一億。不要上傳 RAW 或 SVG；示意 SVG 僅放在程式管理的 assets 目錄。建置會自動旋轉與產生 480、960、1600、2400px 以內的 WebP，較小來源不放大；WebP 不保留來源 EXIF。網站產物不包含 uploads 來源檔。

若使用公開 GitHub 儲存庫，儲存庫裡的來源照片和資料本身可被他人查看；「未公開」只控制前台展示。機密客戶照片需另外採用有存取控制的儲存方案。

## 連接 GitHub 與正式發佈

已確認 GitHub 帳號為 4100E020，並建立 photography-portfolio 儲存庫。OAuth 服務設定尚待完成。不要把密碼、token 或 Client Secret 貼進聊天、程式碼或 GitHub 儲存庫。

1. 連接 GitHub，選定或新建儲存庫，把本專案推送至 `main`。
2. 在 GitHub 儲存庫 Settings → Pages，把部署來源設為 GitHub Actions。
3. 建立 GitHub OAuth App：Homepage URL 設為網站 URL，Authorization callback URL 設為實際 Worker URL 加 `/callback`。
4. 將 `auth/wrangler.toml` 中的 `ADMIN_ORIGIN` 設為後台所在的 HTTPS origin（不帶路徑），例如 `https://owner.github.io`；設定實際 `GITHUB_REPO`、`GITHUB_CLIENT_ID`。Client Secret 必須用 Worker secret 保存。
5. 在 Cloudflare 帳號登入後，於 `auth/` 執行下列指令部署登入服務。尚未執行；正式部署前需確認使用的帳號與服務。

```sh
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler deploy
```

6. 在 GitHub Repository variables 新增 `AUTH_BASE_URL`，內容為 Worker 的 HTTPS origin。
7. 重新執行 Pages workflow。Workflow 自動帶入儲存庫名稱和 GitHub Pages 子路徑。測試正式登入 → 上傳 → 儲存草稿 → 發佈 → Actions 成功 → 公開網站看到新照片。

公開儲存庫預設只要求 `public_repo` OAuth scope。若改用私有儲存庫，必須確認 GitHub Pages 帳號方案可用，並同步調整 Worker 的 `GITHUB_SCOPE` 和 CMS 的 `auth_scope` 為 `repo`。OAuth App 的權限範圍依 GitHub OAuth 設計，不是限定單一 repo 的 GitHub App；Worker 會額外檢查目標儲存庫的寫入權限。

OAuth Worker 使用隨機 state、Secure/HttpOnly Cookie、固定回傳 origin、來源視窗檢查與儲存庫權限驗證。Client Secret 僅存在伺服器環境。正式 GitHub 登入與發佈仍需要實際服務的端到端驗證，目前測試使用 mock GitHub 回應。

若選擇其他託管 OAuth 服務，可換掉 `backend.base_url`，不必重寫前台或內容模型。

## 已驗證與尚待驗證

- 13 項自動測試通過，包括草稿不進公開輸出、分類關聯、重複網址、HTML 轉義、GitHub Pages 子路徑、WebP 多尺寸及 OAuth 拒絕未授權帳號。
- 瀏覽器已驗證桌機、768px、375px、344px 寬度，沒有水平溢出；已操作分類篩選、獨立相簿、照片檢視器及 Escape 回復焦點。
- 已開啟 Decap 後台試用、新增相簿表單與媒體管理介面。尚未驗證實際 GitHub 上傳、草稿 PR、合併發佈與 OAuth 實際登入。
- 折疊裝置使用 viewport-segments media queries 避開鉸鏈分區。不支援該 API 時採一般響應式排列。尚未用實際折疊手機或鉸鏈模擬器驗證，不能宣稱涵蓋所有機型與姿態。
- CMS 操作介面含第三方 Decap 的標準元件；手機的 CMS 編輯體驗仍需後續實機測試。前台不受 CMS JavaScript 載入影響。

## 第三方元件與來源

Decap CMS 3.8.3 使用固定版本並隨網站提供，避免每次登入依賴 CDN。建置會從 npm 官方 registry 下載 `decap-cms@3.8.3`，驗證固定的 archive SHA-512 與 script SHA-256 後複製至網站；編譯後的大型 JavaScript 不放入 Git 歷史。來源為 npm 官方 registry 的 `decap-cms@3.8.3`，授權見 `public/admin/DECAP-LICENSE.txt` 與 `decap-cms.js.LICENSE.txt`。圖片處理使用 sharp，版本固定於 package-lock.json。

- [Decap GitHub backend](https://decapcms.org/docs/github-backend/)
- [Decap OAuth proxy contract](https://decapcms.org/docs/backends-overview/)
- [GitHub Pages deployment](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
- [Viewport Segments API](https://developer.chrome.com/blog/viewport-segments-api-shipped)
