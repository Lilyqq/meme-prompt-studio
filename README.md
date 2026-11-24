---
title: Meme Prompt Studio
emoji: 🎨
colorFrom: green
colorTo: blue
sdk: static
app_file: index.html
pinned: false
---

# Meme Prompt Studio · Phase 2.5

## 新增：極速模式
首頁預設開啟「⚡ 極速」。上傳原始梗圖＋人物照片，選擇忠實重演／搞笑加強／黑白線條，即可透過手機原生分享一次傳送 **兩張完整解析度圖片與 Prompt**。不需畫框，也不使用會縮小五官細節的總覽圖。

在多位人物素材時，可從下拉選擇本次要使用的人物；若梗圖有多個待替換角色，請進入「① 素材 → ② 框選 → ③ 修改卡片」的進階模式。進階模式的全域風格、一鍵精準分享、所有素材與備份功能均保留。

## 部署
將 `index.html`、`styles.css`、`app.js`、`README.md` 放到 Hugging Face Static Space 根目錄。可直接以 HTTPS 網址從手機瀏覽器開啟。不需要 API Key 或後端。

## 注意
- 系統分享是否同時帶入兩張圖與文字，取決於接收 App 的分享支援；請在 ChatGPT 實際確認。
- 本工具不直接生成圖片，也不能強制將內容送至指定 ChatGPT 專案。
- 草稿仍沿用既有 IndexedDB 名稱 `meme-prompt-studio-phase1`，與前一版相容。
- 原圖與人物照只儲存在瀏覽器本機，使用分享功能時才交由系統分享至選定 App。
