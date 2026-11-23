
---
title: Meme Prompt Studio
emoji: 🎨
colorFrom: green
colorTo: blue
sdk: static
app_file: index.html
pinned: false
---

# Meme Prompt Studio

A mobile-friendly visual meme prompt builder.

# Meme Prompt Studio Phase 2.1

Static HTML/CSS/JS. Launch with VS Code Live Server (localhost) or host over HTTPS for clipboard support.

## New in Phase 2.1
- Labeled creation overview image combining meme, annotated region image and reference cards.
- One-click copy overview image as PNG (supported secure-context browsers).
- One-click copy original meme, annotated image and each reference image individually.
- Download backup buttons for every original asset; no labels are drawn onto individual reference copies.
- Prompts use visible A/B/C labels rather than assuming ChatGPT receives original filenames.
- Full ZIP backup also contains overview image.

## Limitations
- On mobile, image clipboard support varies; use download as fallback.
- One image copy replaces previous clipboard content.
- For facial fidelity, attach full-resolution original photos in addition to overview.
- ChatGPT project uploads are manual; no API or server.
