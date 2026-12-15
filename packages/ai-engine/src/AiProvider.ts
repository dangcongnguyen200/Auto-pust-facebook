/**
 * AI provider abstraction for AMA Publishing Enterprise.
 *
 * Cung cấp một interface thống nhất cho nhiều provider (OpenAI, OpenAI-compatible,
 * Gemini, Anthropic, mock). Phía ứng dụng (API + worker) chỉ dùng:
 *   - `resolveAiConfigFromEnv()`
 *   - `createAiProvider(config)`
 *   - `AiProvider` (generateText / testConnection)
 *   - `AiProviderRequestError`, `AiNotConfiguredError`
 */

export type SupportedAiProvider =
  | "openai"
  | "openai-compatible"
  | "gemini"
  | "anthropic"
  | "mock";

export interface AiProviderOptions {
  temperature?: number;
  maxTokens?: number;
  model?: string;
}

export interface AiGenerateTextParams {
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  model?: string;
}

export interface AiGenerateTextResult {
  text: string;
  provider: string;
  model: string;
  tokensUsed: number;
  promptTokens?: number;
  completionTokens?: number;
  latencyMs?: number;
  isMock?: boolean;
}

/** Alias dùng ở tầng ứng dụng. */
export type AiGenerateResult = AiGenerateTextResult;

export interface AiGenerateImageResult {
  url: string;
  provider: string;
  model: string;
  size?: string;
  latencyMs?: number;
}

export interface AiGenerateVideoResult {
  url: string;
  provider: string;
  model: string;
  latencyMs?: number;
}

export interface AiImageToVideoResult {
  url: string;
  provider: string;
  model: string;
  latencyMs?: number;
}

export interface AiVideoToImageResult {
  urls: string[];
  provider: string;
  model: string;
  latencyMs?: number;
}

export interface HealthCheckResult {
  ok: boolean;
  latencyMs: number;
  message: string;
}

export interface AiProviderConfig {
  provider: SupportedAiProvider | string;
  apiKey?: string;
  baseUrl?: string;
  /** Timeout cho 1 request (ms). Mặc định 60s. */
  timeout?: number;
  model?: string;
}

/** Provider chưa được cấu hình (thiếu API key / provider không hỗ trợ). */
export class AiNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiNotConfiguredError";
  }
}

/** Chức năng chưa được provider hỗ trợ. */
export class NotImplementedException extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotImplementedException";
  }
}

/** Lỗi trả về từ nhà cung cấp AI (HTTP status, rate limit, response rỗng...). */
export class AiProviderRequestError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "AiProviderRequestError";
    this.status = status;
  }
}

export interface AiProvider {
  readonly name: string;
  generateText(params: AiGenerateTextParams): Promise<AiGenerateTextResult>;
  testConnection(): Promise<HealthCheckResult>;
}

// ---------------------------------------------------------------------------
// Env helpers
// ---------------------------------------------------------------------------

function getEnv(key: string): string | undefined {
  const value = (process.env as Record<string, string | undefined>)[key];
  return value && value.trim() ? value.trim() : undefined;
}

const DEFAULT_ENV_KEYS: Record<string, string> = {
  openai: "OPENAI_API_KEY",
  "openai-compatible": "OPENAI_API_KEY",
  gemini: "GEMINI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
};

const DEFAULT_MODELS: Record<string, string> = {
  openai: "gpt-4o-mini",
  "openai-compatible": "gpt-4o-mini",
  gemini: "gemini-2.0-flash",
  anthropic: "claude-3-5-sonnet-latest",
  mock: "mock",
};

const DEFAULT_BASE_URLS: Record<string, string> = {
  openai: "https://api.openai.com/v1",
};

/** Normalize provider name về dạng canonical đã hỗ trợ. */
export function normalizeProviderName(name?: string): SupportedAiProvider {
  const raw = (name ?? getEnv("AI_PROVIDER") ?? "openai").toLowerCase().trim();
  if (raw === "google" || raw === "gemini") return "gemini";
  if (raw === "claude") return "anthropic";
  if (raw === "openai-compatible") return "openai-compatible";
  if (raw === "anthropic") return "anthropic";
  if (raw === "mock") return "mock";
  return "openai";
}

/**
 * Đọc cấu hình AI từ biến môi trường.
 * Provider được chọn qua `AI_PROVIDER`; key/model/baseUrl lấy theo từng provider.
 */
export function resolveAiConfigFromEnv(): AiProviderConfig {
  const provider = normalizeProviderName();
  const envKey = DEFAULT_ENV_KEYS[provider];
  const apiKey = envKey ? getEnv(envKey) : undefined;

  const baseUrl =
    getEnv("AI_BASE_URL") ??
    (provider === "openai" || provider === "openai-compatible"
      ? getEnv("OPENAI_BASE_URL") ?? DEFAULT_BASE_URLS[provider]
      : undefined);

  const model =
    getEnv("AI_MODEL") ??
    getEnv(`${provider.toUpperCase()}_MODEL`) ??
    DEFAULT_MODELS[provider];

  return {
    provider,
    apiKey,
    baseUrl,
    timeout: 60_000,
    model,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function trimBaseUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

// ---------------------------------------------------------------------------
// OpenAI / OpenAI-compatible
// ---------------------------------------------------------------------------

class OpenAiLikeProvider implements AiProvider {
  readonly name: string;
  protected readonly apiKey: string | undefined;
  protected readonly baseUrl: string;
  protected readonly timeout: number;
  protected readonly defaultModel: string;

  constructor(providerName: string, cfg: AiProviderConfig) {
    this.name = providerName;
    this.apiKey = cfg.apiKey;
    this.baseUrl = trimBaseUrl(cfg.baseUrl ?? DEFAULT_BASE_URLS["openai"]!);
    this.timeout = cfg.timeout ?? 60_000;
    this.defaultModel = cfg.model ?? DEFAULT_MODELS["openai"]!;
  }

  async generateText(params: AiGenerateTextParams): Promise<AiGenerateTextResult> {
    if (!this.apiKey) {
      throw new AiNotConfiguredError(
        `Thiếu API Key cho provider "${this.name}". Vui lòng thêm key trong API Key Pool hoặc .env.`,
      );
    }

    const started = Date.now();
    const model = params.model || this.defaultModel;
    const messages: { role: "system" | "user"; content: string }[] = [];
    if (params.systemPrompt) {
      messages.push({ role: "system", content: params.systemPrompt });
    }
    messages.push({ role: "user", content: params.prompt });

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: params.temperature ?? 0.7,
        max_tokens: params.maxTokens ?? 2000,
      }),
      signal: AbortSignal.timeout(this.timeout),
    });

    const json = (await res.json().catch(() => ({}))) as {
      choices?: { message?: { content?: string } }[];
      usage?: {
        total_tokens?: number;
        prompt_tokens?: number;
        completion_tokens?: number;
      };
      error?: { message?: string };
    };

    if (!res.ok) {
      throw new AiProviderRequestError(
        json.error?.message || `OpenAI HTTP ${res.status}`,
        res.status,
      );
    }

    const text = json.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) {
      throw new AiProviderRequestError("AI provider returned empty response");
    }

    return {
      text,
      provider: this.name,
      model,
      tokensUsed: json.usage?.total_tokens ?? estimateTokens(text),
      promptTokens: json.usage?.prompt_tokens,
      completionTokens: json.usage?.completion_tokens,
      latencyMs: Date.now() - started,
      isMock: false,
    };
  }

  async testConnection(): Promise<HealthCheckResult> {
    if (!this.apiKey) {
      return {
        ok: false,
        latencyMs: 0,
        message: `Chưa cấu hình API Key cho ${this.name}`,
      };
    }

    const started = Date.now();
    try {
      const res = await fetch(`${this.baseUrl}/models`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(15_000),
      });
      const latencyMs = Date.now() - started;
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        return {
          ok: false,
          latencyMs,
          message: body.error?.message || `HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        latencyMs,
        message: `Kết nối ${this.name} thành công (${latencyMs}ms)`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

export class OpenAiProvider extends OpenAiLikeProvider {
  constructor(cfg: AiProviderConfig) {
    super("openai", cfg);
  }
}

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------

class GeminiProviderImpl implements AiProvider {
  readonly name = "gemini";
  private readonly apiKey: string | undefined;
  private readonly timeout: number;
  private readonly defaultModel: string;

  constructor(cfg: AiProviderConfig) {
    this.apiKey = cfg.apiKey;
    this.timeout = cfg.timeout ?? 60_000;
    this.defaultModel = cfg.model ?? DEFAULT_MODELS["gemini"]!;
  }

  async generateText(params: AiGenerateTextParams): Promise<AiGenerateTextResult> {
    if (!this.apiKey) {
      throw new AiNotConfiguredError(
        "Thiếu API Key cho provider \"gemini\". Vui lòng cấu hình trong API Key Pool hoặc .env.",
      );
    }

    const started = Date.now();
    const model = params.model || this.defaultModel;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const body: Record<string, unknown> = {
      contents: [{ role: "user", parts: [{ text: params.prompt }] }],
      generationConfig: {
        temperature: params.temperature ?? 0.7,
        maxOutputTokens: params.maxTokens ?? 2000,
      },
    };
    if (params.systemPrompt) {
      body["systemInstruction"] = { parts: [{ text: params.systemPrompt }] };
    }

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeout),
    });

    const json = (await res.json().catch(() => ({}))) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      usageMetadata?: {
        totalTokenCount?: number;
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
      error?: { message?: string };
    };

    if (!res.ok) {
      throw new AiProviderRequestError(
        json.error?.message || `Gemini HTTP ${res.status}`,
        res.status,
      );
    }

    const text =
      json.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";
    if (!text) {
      throw new AiProviderRequestError("Gemini returned empty response");
    }

    return {
      text,
      provider: "gemini",
      model,
      tokensUsed: json.usageMetadata?.totalTokenCount ?? estimateTokens(text),
      promptTokens: json.usageMetadata?.promptTokenCount,
      completionTokens: json.usageMetadata?.candidatesTokenCount,
      latencyMs: Date.now() - started,
      isMock: false,
    };
  }

  async testConnection(): Promise<HealthCheckResult> {
    if (!this.apiKey) {
      return { ok: false, latencyMs: 0, message: "Chưa cấu hình GEMINI_API_KEY" };
    }

    const started = Date.now();
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
          this.apiKey,
        )}`,
        { signal: AbortSignal.timeout(15_000) },
      );
      const latencyMs = Date.now() - started;
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        return {
          ok: false,
          latencyMs,
          message: json.error?.message || `HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        latencyMs,
        message: `Kết nối Gemini thành công (${latencyMs}ms)`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

export class GoogleProvider extends GeminiProviderImpl {}

// ---------------------------------------------------------------------------
// Anthropic
// ---------------------------------------------------------------------------

export class AnthropicProvider implements AiProvider {
  readonly name = "anthropic";
  private readonly apiKey: string | undefined;
  private readonly timeout: number;
  private readonly defaultModel: string;

  constructor(cfg: AiProviderConfig) {
    this.apiKey = cfg.apiKey;
    this.timeout = cfg.timeout ?? 60_000;
    this.defaultModel = cfg.model ?? DEFAULT_MODELS["anthropic"]!;
  }

  async generateText(params: AiGenerateTextParams): Promise<AiGenerateTextResult> {
    if (!this.apiKey) {
      throw new AiNotConfiguredError('Thiếu API Key cho provider "anthropic".');
    }

    const started = Date.now();
    const model = params.model || this.defaultModel;
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: params.maxTokens ?? 2000,
        temperature: params.temperature ?? 0.7,
        system: params.systemPrompt,
        messages: [{ role: "user", content: params.prompt }],
      }),
      signal: AbortSignal.timeout(this.timeout),
    });

    const json = (await res.json().catch(() => ({}))) as {
      content?: { text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
      error?: { message?: string };
    };

    if (!res.ok) {
      throw new AiProviderRequestError(
        json.error?.message || `Anthropic HTTP ${res.status}`,
        res.status,
      );
    }

    const text =
      json.content
        ?.map((c) => c.text ?? "")
        .join("\n")
        .trim() ?? "";
    if (!text) {
      throw new AiProviderRequestError("Anthropic returned empty response");
    }

    const promptTokens = json.usage?.input_tokens ?? 0;
    const completionTokens = json.usage?.output_tokens ?? 0;
    return {
      text,
      provider: "anthropic",
      model,
      tokensUsed: promptTokens + completionTokens,
      promptTokens,
      completionTokens,
      latencyMs: Date.now() - started,
      isMock: false,
    };
  }

  async testConnection(): Promise<HealthCheckResult> {
    if (!this.apiKey) {
      return {
        ok: false,
        latencyMs: 0,
        message: "Chưa cấu hình ANTHROPIC_API_KEY",
      };
    }
    return {
      ok: true,
      latencyMs: 0,
      message: "Đã cấu hình ANTHROPIC_API_KEY (sẵn sàng gọi Messages API)",
    };
  }
}

// ---------------------------------------------------------------------------
// Mock
// ---------------------------------------------------------------------------

export class MockProvider implements AiProvider {
  readonly name = "mock";

  async generateText(params: AiGenerateTextParams): Promise<AiGenerateTextResult> {
    const text = params.systemPrompt
      ? `[MOCK] ${params.systemPrompt}\n\n${params.prompt}`
      : `[MOCK] ${params.prompt}`;
    return {
      text,
      provider: "mock",
      model: "mock",
      tokensUsed: estimateTokens(text),
      latencyMs: 0,
      isMock: true,
    };
  }

  async testConnection(): Promise<HealthCheckResult> {
    return { ok: true, latencyMs: 0, message: "Mock provider OK" };
  }
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export class AiProviderFactory {
  static create(config: AiProviderConfig): AiProvider {
    const provider = normalizeProviderName(String(config.provider));
    const normalized: AiProviderConfig = { ...config, provider };

    switch (provider) {
      case "openai":
        return new OpenAiProvider(normalized);
      case "openai-compatible": {
        const baseUrl = config.baseUrl ?? getEnv("OPENAI_BASE_URL");
        if (!baseUrl) {
          throw new AiNotConfiguredError(
            'Provider "openai-compatible" cần cấu hình baseUrl (hoặc OPENAI_BASE_URL).',
          );
        }
        return new OpenAiLikeProvider("openai-compatible", { ...normalized, baseUrl });
      }
      case "gemini":
        return new GeminiProviderImpl(normalized);
      case "anthropic":
        return new AnthropicProvider(normalized);
      case "mock":
        return new MockProvider();
      default:
        throw new AiNotConfiguredError(`AI provider "${provider}" không được hỗ trợ.`);
    }
  }

  static listSupportedProviders(): string[] {
    return ["openai", "openai-compatible", "gemini", "anthropic", "mock"];
  }
}

/** Tạo provider theo config. Ném `AiNotConfiguredError` nếu provider không hợp lệ. */
export function createAiProvider(config: AiProviderConfig): AiProvider {
  return AiProviderFactory.create(config);
}

/** Tạo provider từ biến môi trường (tiện cho các script/khởi tạo nhanh). */
export function createAiProviderFromEnv(): AiProvider {
  return createAiProvider(resolveAiConfigFromEnv());
}
