---
title: Meme Prompt Studio
emoji: 🎨
colorFrom: green
colorTo: blue
sdk: static
app_file: index.html
pinned: false
---

# Meme Prompt Studio Phase 2.3.1

Static HTML / CSS / JS browser app. Upload one base meme, select regions, attach up to 10 references, set global style, generate an annotated overview and prompt, copy individual images, and export ZIP.

**Phase 2.3.1** changes: preservation instructions are explicitly separated into original-meme and reference-source properties, including multiple checkboxes and optional notes. Existing drafts with the older `preserve` value are migrated into the original-meme note without discarding content. Export includes a precision/quick share mode using the Web Share API: quick = overview image + prompt; precision = overview image + original meme + annotated meme + ALL uploaded reference images, even if not yet selected in a region card + prompt. No API calls or server image uploads. The receiving app may drop files, prompt text, or not open a particular ChatGPT Project; this cannot be guaranteed. Each image also retains independent copy/download actions, and ZIP backup remains available.

Run locally with VS Code Live Server, or upload all four files to a Hugging Face Static Space. For mobile sharing, use a secure HTTPS origin. Share functionality must be tested on the device/browser and recipient app.

**Phase 2.3.1 fix:** Share count is shown before sharing, including filenames. Precision mode always includes all uploaded references. For two references, it should prepare 5 images + Prompt. Actual recipient handling requires device testing.
