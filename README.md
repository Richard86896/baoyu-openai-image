# baoyu-openai-image

OpenAI image-generation skill for Codex and related local skill runtimes.

This repository contains a single skill:

- `SKILL.md`
- `scripts/main.ts`
- `scripts/package.json`

## What It Does

- Generates images through OpenAI's official image models
- Supports `gpt-image-2` by default
- Supports `chatgpt-image-latest` when explicitly requested
- Supports image edits with `--ref` and `--mask`

## Requirements

- `bun` or `npx -y bun`
- `OPENAI_API_KEY`

## Example

```bash
bun scripts/main.ts --prompt "A cinematic bookstore interior" --image out.png
```

## Install As A Local Skill

Clone this repository into your shared skill directory, for example:

```bash
git clone https://github.com/Richard86896/baoyu-openai-image.git ~/.agents/skills/baoyu-openai-image
ln -s ~/.agents/skills/baoyu-openai-image ~/.codex/skills/baoyu-openai-image
ln -s ~/.agents/skills/baoyu-openai-image ~/.claude/skills/baoyu-openai-image
```
