---
title: Meme Prompt Studio
emoji: 🎨
colorFrom: green
colorTo: blue
sdk: static
app_file: index.html
pinned: false
---

# Meme Prompt Studio Phase 2.4

Static HTML / CSS / JS browser app. Upload one base meme, select regions, attach up to 10 references, set global style, generate an annotated overview and prompt, copy individual images, and export ZIP.

**Phase 2.3.1** changes: preservation instructions are explicitly separated into original-meme and reference-source properties, including multiple checkboxes and optional notes. Existing drafts with the older `preserve` value are migrated into the original-meme note without discarding content. Export includes a precision/quick share mode using the Web Share API: quick = overview image + prompt; precision = overview image + original meme + annotated meme + ALL uploaded reference images, even if not yet selected in a region card + prompt. No API calls or server image uploads. The receiving app may drop files, prompt text, or not open a particular ChatGPT Project; this cannot be guaranteed. Each image also retains independent copy/download actions, and ZIP backup remains available.

Run locally with VS Code Live Server, or upload all four files to a Hugging Face Static Space. For mobile sharing, use a secure HTTPS origin. Share functionality must be tested on the device/browser and recipient app.

**Phase 2.3.1 fix:** Share count is shown before sharing, including filenames. Precision mode always includes all uploaded references. For two references, it should prepare 5 images + Prompt. Actual recipient handling requires device testing.


## Phase 2.4 — 角色重演

在「修改卡片 → 替換人物」新增三個分開的來源：**外貌**、**表情神情**、**身體姿勢與手勢**。每項都能選擇原始梗圖、目前指定素材、任何已上傳素材或自訂描述，並可設定表情演出強度（忠實／適度誇張／高度戲劇化）。預設外貌以指定參考素材為準，表情與動作以原始梗圖為準。系統 Prompt 強調「讓人物重新演出，而非只是換臉」，並對來源衝突設定優先順序。

保留 Phase 2.3.1 的 **精準分享全部素材、快速分享、個別複製／下載、ZIP 匯出、IndexedDB 草稿**。原有草稿在讀取時自動使用 Phase 2.4 預設的表演設定，不刪除舊的欄位內容。請留意：舊版已填寫的自由描述及保留勾選不會由程式推斷成指定來源，必要時請至第三頁逐一檢查。
