# L.S.P.E.N.D — 前端部署

呢個 package 只係前端（React + Vite + Tailwind），資料仍然靠你原本嘅 `/api/...` 後端。

## 放返入你部電腦

1. 先備份你原本嘅 project folder（尤其後端同資料庫檔案，唔好覆蓋）。
2. 解壓呢個 package，將入面嘅檔案放返原本 project 位置，取代前端檔案：
   `index.html`、`package.json`、`vite.config.ts`、`src/`
3. 確認你原本嘅後端照常行緊，而且 `/api/transactions`、`/api/stats/summary`、
   `/api/stats/by-category`、`/api/stats/monthly` 都通到。
4. 喺 project folder 行：

   ```bash
   npm install
   npm run build
   ```

5. 將 build 出嚟嘅 `dist/` 用你原本嘅方式 deploy／serve。

## 注意

- 淨係放個 folder 入去唔會自動更新，一定要重新 build 先見到新版。
- 如果頁面開到但冇數據，通常係後端冇行或者 `/api` 冇 proxy 到後端，唔係前端壞。
- 手機／平板版係 responsive 自動切換：用手機開就係手機版，唔使另外設定。
  預覽入面嘅「自動／手機／平板／桌面」切換掣只係預覽用，唔會出現喺正式版。
- 分類佔比圓環同預覽版一樣用 CSS `conic-gradient` 畫（唔用 SVG），
  避免部分 WebView 唔渲染動態 SVG 時圓環消失；中心會顯示當月總支出。
