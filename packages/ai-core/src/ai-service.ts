import type { AIProvider, ChatMessage, ChatResponse, ChatOptions, AIServiceConfig } from "./types";
import { OpenAIProvider } from "./providers/openai-provider";
import { AnthropicProvider } from "./providers/anthropic-provider";

export class AIService {
  private providers: Map<string, AIProvider> = new Map();
  private defaultProvider: string;

  constructor(config: AIServiceConfig) {
    this.defaultProvider = config.defaultProvider;

    if (config.openai?.apiKey) {
      this.providers.set(
        "openai",
        new OpenAIProvider(config.openai.apiKey, config.openai.defaultModel)
      );
    }

    if (config.anthropic?.apiKey) {
      this.providers.set(
        "anthropic",
        new AnthropicProvider(config.anthropic.apiKey, config.anthropic.defaultModel)
      );
    }
  }

  getProvider(name?: string): AIProvider {
    const providerName = name ?? this.defaultProvider;
    const provider = this.providers.get(providerName);

    if (!provider) {
      const available = Array.from(this.providers.keys()).join(", ");
      throw new Error(
        `Provider "${providerName}" not configured. Available: ${available}`
      );
    }

    return provider;
  }

  async chat(
    messages: ChatMessage[],
    options?: ChatOptions & { provider?: string }
  ): Promise<ChatResponse> {
    const provider = this.getProvider(options?.provider);

    try {
      return await provider.chat(messages, options);
    } catch (error) {
      const fallback = this.getFallbackProvider(options?.provider);
      if (fallback) {
        console.warn(
          `Provider ${provider.name} failed, falling back to ${fallback.name}`
        );
        return fallback.chat(messages, options);
      }
      throw error;
    }
  }

  async *chatStream(
    messages: ChatMessage[],
    options?: ChatOptions & { provider?: string }
  ): AsyncIterable<string> {
    const provider = this.getProvider(options?.provider);
    yield* provider.chatStream(messages, options);
  }

  private getFallbackProvider(currentName?: string): AIProvider | null {
    const name = currentName ?? this.defaultProvider;
    for (const [key, provider] of this.providers) {
      if (key !== name) return provider;
    }
    return null;
  }
}
