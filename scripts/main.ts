import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

type OutputFormat = "png" | "jpeg" | "webp";

type CliArgs = {
  prompt: string | null;
  promptFiles: string[];
  imagePath: string | null;
  referenceImages: string[];
  maskPath: string | null;
  model: string | null;
  size: string | null;
  quality: string | null;
  format: OutputFormat | null;
  compression: number | null;
  background: string | null;
  moderation: string | null;
  n: number;
  json: boolean;
  help: boolean;
};

type ImageDataItem = {
  b64_json?: string;
  url?: string;
};

type SavedFile = {
  index: number;
  path: string;
};

const DEFAULT_MODEL = "gpt-image-2";
const DEFAULT_BASE_URL = "https://api.openai.com";

function printUsage(): void {
  console.log(`Usage:
  bun scripts/main.ts --prompt "A cinematic bookstore interior" --image out.png
  bun scripts/main.ts --promptfiles system.md prompt.md --image out.png
  bun scripts/main.ts --prompt "A hand-drawn recipe card" --model chatgpt-image-latest --image out.png
  bun scripts/main.ts --prompt "Turn this into a product hero shot" --ref source.png --image out.png

Options:
  -p, --prompt <text>           Prompt text
  --promptfiles <files...>      Read prompt from files (concatenated)
  --image <path>                Output image path
  --ref <files...>              Reference images for edits
  --mask <path>                 Optional mask image for edits
  -m, --model <id>              Model ID (default: gpt-image-2)
  --size <value>                Image size (for example 1024x1024 or auto)
  --quality <value>             Quality (for example low, medium, high, auto)
  --format <png|jpeg|webp>      Output format
  --compression <0-100>         Compression for jpeg/webp
  --background <value>          Background mode (opaque, transparent, auto)
  --moderation <value>          Moderation level (auto, low)
  --n <count>                   Number of images to save (default: 1)
  --json                        Print JSON summary
  -h, --help                    Show help

Environment variables:
  OPENAI_API_KEY                Required API key
  OPENAI_BASE_URL               Optional custom base URL
  OPENAI_IMAGE_MODEL            Default model override`);
}

function parseArgs(argv: string[]): CliArgs {
  const out: CliArgs = {
    prompt: null,
    promptFiles: [],
    imagePath: null,
    referenceImages: [],
    maskPath: null,
    model: null,
    size: null,
    quality: null,
    format: null,
    compression: null,
    background: null,
    moderation: null,
    n: 1,
    json: false,
    help: false,
  };

  const positional: string[] = [];

  const takeMany = (index: number): { values: string[]; next: number } => {
    const values: string[] = [];
    let next = index + 1;
    while (next < argv.length) {
      const candidate = argv[next]!;
      if (candidate.startsWith("-")) break;
      values.push(candidate);
      next += 1;
    }
    return { values, next: next - 1 };
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;

    if (arg === "--help" || arg === "-h") {
      out.help = true;
      continue;
    }

    if (arg === "--json") {
      out.json = true;
      continue;
    }

    if (arg === "--prompt" || arg === "-p") {
      const value = argv[++i];
      if (!value) throw new Error(`Missing value for ${arg}`);
      out.prompt = value;
      continue;
    }

    if (arg === "--promptfiles") {
      const { values, next } = takeMany(i);
      if (values.length === 0) throw new Error("Missing value for --promptfiles");
      out.promptFiles.push(...values);
      i = next;
      continue;
    }

    if (arg === "--image") {
      const value = argv[++i];
      if (!value) throw new Error("Missing value for --image");
      out.imagePath = value;
      continue;
    }

    if (arg === "--ref") {
      const { values, next } = takeMany(i);
      if (values.length === 0) throw new Error("Missing value for --ref");
      out.referenceImages.push(...values);
      i = next;
      continue;
    }

    if (arg === "--mask") {
      const value = argv[++i];
      if (!value) throw new Error("Missing value for --mask");
      out.maskPath = value;
      continue;
    }

    if (arg === "--model" || arg === "-m") {
      const value = argv[++i];
      if (!value) throw new Error(`Missing value for ${arg}`);
      out.model = value;
      continue;
    }

    if (arg === "--size") {
      const value = argv[++i];
      if (!value) throw new Error("Missing value for --size");
      out.size = value;
      continue;
    }

    if (arg === "--quality") {
      const value = argv[++i];
      if (!value) throw new Error("Missing value for --quality");
      out.quality = value;
      continue;
    }

    if (arg === "--format") {
      const value = argv[++i] as OutputFormat | undefined;
      if (!value) throw new Error("Missing value for --format");
      if (value !== "png" && value !== "jpeg" && value !== "webp") {
        throw new Error(`Unsupported --format value: ${value}`);
      }
      out.format = value;
      continue;
    }

    if (arg === "--compression") {
      const value = Number.parseInt(argv[++i] ?? "", 10);
      if (!Number.isInteger(value) || value < 0 || value > 100) {
        throw new Error("--compression must be an integer between 0 and 100");
      }
      out.compression = value;
      continue;
    }

    if (arg === "--background") {
      const value = argv[++i];
      if (!value) throw new Error("Missing value for --background");
      out.background = value;
      continue;
    }

    if (arg === "--moderation") {
      const value = argv[++i];
      if (!value) throw new Error("Missing value for --moderation");
      out.moderation = value;
      continue;
    }

    if (arg === "--n") {
      const value = Number.parseInt(argv[++i] ?? "", 10);
      if (!Number.isInteger(value) || value < 1) {
        throw new Error("--n must be a positive integer");
      }
      out.n = value;
      continue;
    }

    if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }

    positional.push(arg);
  }

  if (!out.prompt && positional.length > 0) {
    out.prompt = positional.join(" ");
  }

  return out;
}

async function loadPrompt(args: CliArgs): Promise<string> {
  const parts: string[] = [];

  if (args.prompt) {
    parts.push(args.prompt.trim());
  }

  for (const filePath of args.promptFiles) {
    const content = await readFile(path.resolve(process.cwd(), filePath), "utf8");
    parts.push(content.trim());
  }

  const prompt = parts.filter(Boolean).join("\n\n").trim();
  if (!prompt) {
    throw new Error("Prompt is required. Use --prompt or --promptfiles.");
  }

  return prompt;
}

function inferFormat(imagePath: string, explicitFormat: OutputFormat | null): OutputFormat {
  if (explicitFormat) return explicitFormat;

  const ext = path.extname(imagePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "jpeg";
  if (ext === ".webp") return "webp";
  return "png";
}

function ensureSinglePath(imagePath: string, format: OutputFormat): string {
  const ext = path.extname(imagePath);
  if (ext) return imagePath;
  return `${imagePath}.${format === "jpeg" ? "jpg" : format}`;
}

function buildIndexedPath(basePath: string, format: OutputFormat, index: number, total: number): string {
  const resolved = ensureSinglePath(basePath, format);
  if (total === 1) return resolved;

  const parsed = path.parse(resolved);
  return path.join(parsed.dir, `${parsed.name}-${index}${parsed.ext}`);
}

function decodeBase64(base64Value: string): Uint8Array {
  return Uint8Array.from(Buffer.from(base64Value, "base64"));
}

function sanitizeBaseUrl(input: string | undefined): string {
  return (input?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function buildCommonRequestFields(args: CliArgs, format: OutputFormat, model: string): Record<string, string | number> {
  const fields: Record<string, string | number> = {
    model,
    n: args.n,
    output_format: format,
  };

  if (args.size) fields.size = args.size;
  if (args.quality) fields.quality = args.quality;
  if (args.background) fields.background = args.background;
  if (args.moderation) fields.moderation = args.moderation;
  if (args.compression !== null && format !== "png") {
    fields.output_compression = args.compression;
  }

  return fields;
}

async function generateImages(baseUrl: string, apiKey: string, prompt: string, args: CliArgs, format: OutputFormat, model: string): Promise<ImageDataItem[]> {
  const response = await fetch(`${baseUrl}/v1/images/generations`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt,
      ...buildCommonRequestFields(args, format, model),
    }),
  });

  return parseImageResponse(response);
}

async function editImages(baseUrl: string, apiKey: string, prompt: string, args: CliArgs, format: OutputFormat, model: string): Promise<ImageDataItem[]> {
  const form = new FormData();
  form.set("prompt", prompt);

  for (const [key, value] of Object.entries(buildCommonRequestFields(args, format, model))) {
    form.set(key, String(value));
  }

  for (const inputPath of args.referenceImages) {
    const filePath = path.resolve(process.cwd(), inputPath);
    const bytes = await readFile(filePath);
    form.append("image[]", new File([bytes], path.basename(filePath)));
  }

  if (args.maskPath) {
    const maskPath = path.resolve(process.cwd(), args.maskPath);
    const bytes = await readFile(maskPath);
    form.set("mask", new File([bytes], path.basename(maskPath)));
  }

  const response = await fetch(`${baseUrl}/v1/images/edits`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });

  return parseImageResponse(response);
}

async function parseImageResponse(response: Response): Promise<ImageDataItem[]> {
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      (payload &&
        typeof payload === "object" &&
        payload !== null &&
        "error" in payload &&
        payload.error &&
        typeof payload.error === "object" &&
        "message" in payload.error &&
        typeof payload.error.message === "string" &&
        payload.error.message) ||
      `OpenAI request failed with HTTP ${response.status}`;

    throw new Error(message);
  }

  if (!payload || typeof payload !== "object" || !("data" in payload) || !Array.isArray(payload.data)) {
    throw new Error("OpenAI image response did not include a data array");
  }

  return payload.data as ImageDataItem[];
}

async function materializeImage(item: ImageDataItem, apiKey: string): Promise<Uint8Array> {
  if (typeof item.b64_json === "string" && item.b64_json.length > 0) {
    return decodeBase64(item.b64_json);
  }

  if (typeof item.url === "string" && item.url.length > 0) {
    const response = await fetch(item.url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });
    if (!response.ok) {
      throw new Error(`Failed to download generated image: HTTP ${response.status}`);
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  throw new Error("OpenAI image response item contained neither b64_json nor url");
}

async function saveOutputs(items: ImageDataItem[], apiKey: string, imagePath: string, format: OutputFormat): Promise<SavedFile[]> {
  const saved: SavedFile[] = [];

  for (let index = 0; index < items.length; index += 1) {
    const outputPath = path.resolve(process.cwd(), buildIndexedPath(imagePath, format, index + 1, items.length));
    await mkdir(path.dirname(outputPath), { recursive: true });
    const bytes = await materializeImage(items[index]!, apiKey);
    await writeFile(outputPath, bytes);
    saved.push({ index: index + 1, path: outputPath });
  }

  return saved;
}

function validateArgs(args: CliArgs, _model: string): void {
  if (!args.imagePath) {
    throw new Error("--image is required");
  }

  if (!args.prompt && args.promptFiles.length === 0) {
    throw new Error("Prompt is required");
  }

}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    return;
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set");
  }

  const model = args.model || process.env.OPENAI_IMAGE_MODEL?.trim() || DEFAULT_MODEL;
  validateArgs(args, model);

  const prompt = await loadPrompt(args);
  const format = inferFormat(args.imagePath!, args.format);
  const baseUrl = sanitizeBaseUrl(process.env.OPENAI_BASE_URL);
  const items =
    args.referenceImages.length > 0 || args.maskPath
      ? await editImages(baseUrl, apiKey, prompt, args, format, model)
      : await generateImages(baseUrl, apiKey, prompt, args, format, model);

  if (items.length === 0) {
    throw new Error("OpenAI returned zero images");
  }

  const savedFiles = await saveOutputs(items, apiKey, args.imagePath!, format);
  const summary = {
    ok: true,
    model,
    format,
    count: savedFiles.length,
    files: savedFiles.map((item) => item.path),
  };

  if (args.json) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  if (savedFiles.length === 1) {
    console.log(`Saved image to ${savedFiles[0]!.path}`);
    return;
  }

  console.log(`Saved ${savedFiles.length} images:`);
  for (const item of savedFiles) {
    console.log(`- ${item.path}`);
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Error: ${message}`);
  process.exitCode = 1;
});
