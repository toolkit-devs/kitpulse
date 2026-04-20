export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatResponse {
  content: string;
  provider: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface AIProvider {
  name: string;
  chat(messages: ChatMessage[], options?: ChatOptions): Promise<ChatResponse>;
  chatStream(
    messages: ChatMessage[],
    options?: ChatOptions
  ): AsyncIterable<string>;
}

export interface ChatOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface AIServiceConfig {
  defaultProvider: "openai" | "anthropic";
  openai?: {
    apiKey: string;
    defaultModel?: string;
  };
  anthropic?: {
    apiKey: string;
    defaultModel?: string;
  };
}
