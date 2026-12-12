export type SupportedAiProvider =
  | 'openai'
  | 'openai-compatible'
  | 'gemini'
  | 'anthropic'
  | 'mock';

export interface AiGenerateParams {
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  model?: string;
  maxTokens?: number;
}

export interface AiGenerateResult {
  text: string;
  provider: string;
  model: string;
  tokensUsed: number;
  promptTokens?: number;
  completionTokens?: number;
  latencyMs?: number;
  isMock: boolean;
}

export interface AiProviderConfig {
  provider: SupportedAiProvider | string;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  hasExplicitApiKey?: boolean;
}

export class AiNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiNotConfiguredError';
  }
}

export class AiProviderRequestError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'AiProviderRequestError';
    this.status = status;
  }
}

export interface AiProvider {
  readonly name: string;
  generateText(params: AiGenerateParams): Promise<AiGenerateResult>;
  testConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }>;
}

function getEnv(key: string): string | undefined {
  return (process.env as Record<string, string | undefined>)[key];
}

export function resolveAiConfigFromEnv(): AiProviderConfig {
  const provider = (getEnv('AI_PROVIDER') ?? '').toLowerCase() || 'mock';
  const model =
    getEnv('OPENAI_MODEL') ||
    getEnv('AI_MODEL') ||
    (provider === 'gemini'
      ? 'gemini-2.0-flash'
      : provider === 'anthropic'
        ? 'claude-3-5-sonnet-latest'
        : 'gpt-4o-mini');
  const apiKeyFromEnv =
    provider === 'gemini'
      ? getEnv('GEMINI_API_KEY') ?? getEnv('OPENAI_API_KEY')
      : provider === 'anthropic'
        ? getEnv('ANTHROPIC_API_KEY') ?? getEnv('OPENAI_API_KEY')
        : getEnv('OPENAI_API_KEY');
  const baseUrl = getEnv('OPENAI_BASE_URL') ?? getEnv('AI_BASE_URL');
  const hasExplicitApiKey = Boolean(apiKeyFromEnv);
  return { provider, apiKey: apiKeyFromEnv, model, baseUrl, hasExplicitApiKey };
}

export function createAiProvider(override?: Partial<AiProviderConfig>): AiProvider {
  const envCfg = resolveAiConfigFromEnv();
  const cfg: AiProviderConfig = {
    provider: (override?.provider ?? envCfg.provider).toLowerCase(),
    apiKey: override?.apiKey ?? envCfg.apiKey,
    model: override?.model ?? envCfg.model,
    baseUrl: override?.baseUrl ?? envCfg.baseUrl,
    timeoutMs: override?.timeoutMs ?? 60_000,
  };

  if (cfg.provider === 'mock') {
    return {
      name: 'mock',
      async generateText(params) {
        const started = Date.now();
        const text = `[MOCK MODE - CHƯA CẤU HÌNH AI PROVIDER THỰC TẾ]\nPrompt: "${params.prompt}"`;
        return {
          text,
          provider: 'mock',
          model: params.model ?? cfg.model ?? 'mock',
          tokensUsed: Math.ceil(text.length / 4),
          latencyMs: Date.now() - started,
          isMock: true,
        };
      },
      async testConnection() {
        return {
          ok: false,
          latencyMs: 0,
          message:
            'AI đang ở chế độ mock. Vui lòng cấu hình API Key thực tế trong API Management hoặc .env.',
        };
      },
    };
  }

  if (cfg.provider === 'openai' || cfg.provider === 'openai-compatible') {
    const baseUrl = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const defaultModel = cfg.model || 'gpt-4o-mini';
    return {
      name: cfg.provider,
      async generateText(params) {
        if (!cfg.apiKey) {
          throw new AiNotConfiguredError(
            `Thiếu API Key cho provider "${cfg.provider}". Vui lòng thêm key trong API Key Pool hoặc .env.`,
          );
        }
        const started = Date.now();
        const model = params.model || defaultModel;
        const messages: { role: 'system' | 'user'; content: string }[] = [];
        if (params.systemPrompt) {
          messages.push({ role: 'system', content: params.systemPrompt });
        }
        messages.push({ role: 'user', content: params.prompt });

        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cfg.apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages,
            temperature: params.temperature ?? 0.7,
            max_tokens: params.maxTokens ?? 2000,
          }),
          signal: AbortSignal.timeout(cfg.timeoutMs ?? 60_000),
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

        const text = json.choices?.[0]?.message?.content?.trim() ?? '';
        if (!text) {
          throw new AiProviderRequestError('AI provider returned empty response');
        }

        return {
          text,
          provider: cfg.provider,
          model,
          tokensUsed: json.usage?.total_tokens ?? Math.ceil(text.length / 4),
          promptTokens: json.usage?.prompt_tokens,
          completionTokens: json.usage?.completion_tokens,
          latencyMs: Date.now() - started,
          isMock: false,
        };
      },
      async testConnection() {
        if (!cfg.apiKey) {
          return {
            ok: false,
            latencyMs: 0,
            message: `Chưa cấu hình API Key cho ${cfg.provider}`,
          };
        }
        const started = Date.now();
        try {
          const res = await fetch(`${baseUrl}/models`, {
            headers: { Authorization: `Bearer ${cfg.apiKey}` },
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
            message: `Kết nối ${cfg.provider} thành công (${latencyMs}ms)`,
          };
        } catch (err) {
          return {
            ok: false,
            latencyMs: Date.now() - started,
            message: err instanceof Error ? err.message : String(err),
          };
        }
      },
    };
  }

  if (cfg.provider === 'gemini') {
    const defaultModel = cfg.model || 'gemini-2.0-flash';
    return {
      name: 'gemini',
      async generateText(params) {
        if (!cfg.apiKey) {
          throw new AiNotConfiguredError(
            'Thiếu API Key cho provider "gemini". Vui lòng cấu hình trong API Key Pool hoặc .env.',
          );
        }
        const started = Date.now();
        const model = params.model || defaultModel;
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
        const body: Record<string, unknown> = {
          contents: [{ role: 'user', parts: [{ text: params.prompt }] }],
          generationConfig: {
            temperature: params.temperature ?? 0.7,
            maxOutputTokens: params.maxTokens ?? 2000,
          },
        };
        if (params.systemPrompt) {
          body['systemInstruction'] = {
            parts: [{ text: params.systemPrompt }],
          };
        }

        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(cfg.timeoutMs ?? 60_000),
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
            ?.map((p) => p.text ?? '')
            .join('')
            .trim() ?? '';
        if (!text) {
          throw new AiProviderRequestError('Gemini returned empty response');
        }
        return {
          text,
          provider: 'gemini',
          model,
          tokensUsed:
            json.usageMetadata?.totalTokenCount ?? Math.ceil(text.length / 4),
          promptTokens: json.usageMetadata?.promptTokenCount,
          completionTokens: json.usageMetadata?.candidatesTokenCount,
          latencyMs: Date.now() - started,
          isMock: false,
        };
      },
      async testConnection() {
        if (!cfg.apiKey) {
          return { ok: false, latencyMs: 0, message: 'Chưa cấu hình GEMINI_API_KEY' };
        }
        const started = Date.now();
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cfg.apiKey)}`,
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
      },
    };
  }

  if (cfg.provider === 'anthropic') {
    const defaultModel = cfg.model || 'claude-3-5-sonnet-latest';
    return {
      name: 'anthropic',
      async generateText(params) {
        if (!cfg.apiKey) {
          throw new AiNotConfiguredError(
            'Thiếu API Key cho provider "anthropic".',
          );
        }
        const started = Date.now();
        const model = params.model || defaultModel;
        const res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': cfg.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model,
            max_tokens: params.maxTokens ?? 2000,
            temperature: params.temperature ?? 0.7,
            system: params.systemPrompt,
            messages: [{ role: 'user', content: params.prompt }],
          }),
          signal: AbortSignal.timeout(cfg.timeoutMs ?? 60_000),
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
            ?.map((c) => c.text ?? '')
            .join('\n')
            .trim() ?? '';
        if (!text) {
          throw new AiProviderRequestError('Anthropic returned empty response');
        }
        const promptTokens = json.usage?.input_tokens ?? 0;
        const completionTokens = json.usage?.output_tokens ?? 0;
        return {
          text,
          provider: 'anthropic',
          model,
          tokensUsed: promptTokens + completionTokens,
          promptTokens,
          completionTokens,
          latencyMs: Date.now() - started,
          isMock: false,
        };
      },
      async testConnection() {
        if (!cfg.apiKey) {
          return {
            ok: false,
            latencyMs: 0,
            message: 'Chưa cấu hình ANTHROPIC_API_KEY',
          };
        }
        return {
          ok: true,
          latencyMs: 0,
          message: 'Đã cấu hình ANTHROPIC_API_KEY (sẵn sàng gọi Messages API)',
        };
      },
    };
  }

  throw new AiNotConfiguredError(`AI provider "${cfg.provider}" không được hỗ trợ`);
}
