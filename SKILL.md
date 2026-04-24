---
name: baoyu-openai-image
description: Generate and edit images with OpenAI's official image models from Codex. Use when the user explicitly wants ChatGPT/OpenAI-style image generation, `gpt-image-2`, `chatgpt-image-latest`, or says "用 ChatGPT/OpenAI 生图" / "用 Codex 生图".
version: 0.1.0
metadata:
  openclaw:
    requires:
      anyBins:
        - bun
        - npx
---

# OpenAI Image

Official OpenAI image generation/editing for local Codex workflows.

This skill is for users who explicitly want ChatGPT/OpenAI-style image output in a reproducible local workflow.
It does **not** mean Codex itself is the image model. Codex runs the skill, while OpenAI's image API generates the image.

Use this skill when at least one of these is true:
- the user explicitly says ChatGPT, OpenAI, `gpt-image-2`, or `chatgpt-image-latest`
- the user wants "用 ChatGPT 生图", "用 OpenAI 生图", or "用 Codex 生图"
- the user wants OpenAI-backed image editing with reference images

Do **not** use this skill as the default image entry point. For generic "generate an image" requests without provider preference, keep using the normal image skills.

## Auth Gate

Before any generation attempt:

1. Check `OPENAI_API_KEY`.
2. If missing, stop immediately and tell the user the key is not configured.
3. If the API returns auth, billing, permission, or org-verification errors, surface the real error directly.
4. Do not keep retrying obvious auth failures.

## Script Directory

All runnable code lives in `scripts/`.

Agent execution rules:
1. Resolve this file's directory as `{baseDir}`
2. Script path = `{baseDir}/scripts/main.ts`
3. Runtime = `bun` if installed, otherwise `npx -y bun`

## Usage

```bash
# Basic generation
${BUN_X} {baseDir}/scripts/main.ts --prompt "A cinematic bookstore interior" --image out.png

# ChatGPT-style model
${BUN_X} {baseDir}/scripts/main.ts --prompt "A hand-drawn recipe card" --model chatgpt-image-latest --image out.png

# Edit from reference image(s)
${BUN_X} {baseDir}/scripts/main.ts --prompt "Turn this into a clean product hero shot" --ref source.png --image out.png

# Edit with mask
${BUN_X} {baseDir}/scripts/main.ts --prompt "Replace the background with soft studio lighting" --ref source.png --mask mask.png --image out.png

# Prompt files
${BUN_X} {baseDir}/scripts/main.ts --promptfiles system.md prompt.md --image out.png

# Multiple outputs
${BUN_X} {baseDir}/scripts/main.ts --prompt "Packaging design concepts" --image concepts.png --n 3

# JSON summary
${BUN_X} {baseDir}/scripts/main.ts --prompt "A bold magazine cover" --image cover.png --json
```

## Options

| Option | Description |
| --- | --- |
| `--prompt`, `-p` | Prompt text |
| `--promptfiles <files...>` | Concatenate prompt files |
| `--image <path>` | Output image path |
| `--ref <files...>` | Reference images for edits |
| `--mask <path>` | Optional mask for edits |
| `--model`, `-m` | Image model, default `gpt-image-2` |
| `--size <value>` | Image size such as `1024x1024`, `1536x1024`, or `auto` |
| `--quality <value>` | Quality such as `low`, `medium`, `high`, or `auto` |
| `--format <png|jpeg|webp>` | Output format |
| `--compression <0-100>` | Compression for `jpeg`/`webp` |
| `--background <opaque|transparent|auto>` | Background mode |
| `--moderation <auto|low>` | Moderation level |
| `--n <count>` | Number of images to save |
| `--json` | Print JSON summary |
| `--help`, `-h` | Show usage |

## Notes

- Default model: `gpt-image-2`
- If the user explicitly wants ChatGPT-consistent output, use `--model chatgpt-image-latest`
- Plain generation uses `/v1/images/generations`
- Reference-image editing uses `/v1/images/edits`
- Output files are written locally; when `--n > 1`, the script writes `name-1.ext`, `name-2.ext`, ...

## Environment Variables

| Variable | Description |
| --- | --- |
| `OPENAI_API_KEY` | Required API key |
| `OPENAI_BASE_URL` | Optional custom base URL |
| `OPENAI_IMAGE_MODEL` | Default model override |
