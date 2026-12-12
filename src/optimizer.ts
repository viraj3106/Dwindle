import { getEncoding, type Tiktoken } from "js-tiktoken";

let encoder: Tiktoken | null = null;

function getEncoder(): Tiktoken {
  if (!encoder) {
    // cl100k_base is used by GPT-4 / GPT-3.5-turbo and is a reliable baseline
    encoder = getEncoding("cl100k_base");
  }
  return encoder;
}

export function countTokens(text: string): number {
  if (!text) return 0;
  return getEncoder().encode(text).length;
}

export type CompressionMode = "light" | "aggressive";
export type AiProvider = "openai" | "gemini" | "claude" | "grok" | "general";

const PROVIDER_COST_PER_TOKEN_USD: Record<AiProvider, number> = {
  openai: 0.000005,
  gemini: 0.0000035,
  claude: 0.000006,
  grok: 0.000005,
  general: 0.000005,
};

export interface OptimizeResult {
  originalPrompt: string;
  optimizedPrompt: string;
  originalTokens: number;
  optimizedTokens: number;
  tokensSaved: number;
  savingsPercent: number;
  estimatedCostSavedUsd: number;
}

// Common conversational filler phrases that add tokens without semantic value
const FILLER_PATTERNS: RegExp[] = [
  /^(hi|hello|hey|greetings|good\s+(morning|afternoon|evening))[\s,!.]*/i,
  /\b(could you please|would you please|can you please|please|kindly)\b/gi,
  /\b(can you|could you|would you|will you)\b/gi,
  /\b(write me a|give me a|make me a|create me a|show me a|tell me)\b/gi,
  /\b(i want you to|i need you to|i would like you to|i'd like you to)\b/gi,
  /\b(thank you|thanks|thanks in advance|appreciate it)[\s!.]*$/i,
];

const AGGRESSIVE_FILLER_PATTERNS: RegExp[] = [
  /\b(a|an|the)\b/gi,
  /\b(for|of|in|to)\s+(?=(java|python|javascript|typescript|c\+\+|go|rust|sql))/gi,
  /\b(code|program|script)\s+(for|to)\b/gi,
];

// Default blended rate per 1M tokens ($5.00 / 1M = $0.000005 per token)
const DEFAULT_COST_PER_TOKEN_USD = 0.000005;

export function compressPrompt(
  prompt: string,
  mode: CompressionMode = "light",
  conciseOutputHint = false,
  provider: AiProvider = "general"
): OptimizeResult {
  const originalTokens = countTokens(prompt);
  let compressed = prompt.trim();

  for (const pattern of FILLER_PATTERNS) {
    compressed = compressed.replace(pattern, " ");
  }

  if (mode === "aggressive") {
    for (const pattern of AGGRESSIVE_FILLER_PATTERNS) {
      compressed = compressed.replace(pattern, " ");
    }
  }

  // Collapse multiple spaces/newlines and trim punctuation artifacts
  compressed = compressed
    .replace(/\s+/g, " ")
    .replace(/^[,.\s]+|[,.\s]+$/g, "")
    .trim();

  // Fallback if compression stripped everything
  if (!compressed) {
    compressed = prompt.trim();
  }

  if (conciseOutputHint) {
    const withHint = `${compressed} (concise, no fluff)`;
    if (countTokens(withHint) < originalTokens) {
      compressed = withHint;
    }
  }

  const optimizedTokens = countTokens(compressed);
  const tokensSaved = Math.max(0, originalTokens - optimizedTokens);
  const savingsPercent =
    originalTokens > 0
      ? Number(((tokensSaved / originalTokens) * 100).toFixed(1))
      : 0;
  const costPerToken = PROVIDER_COST_PER_TOKEN_USD[provider] ?? DEFAULT_COST_PER_TOKEN_USD;
  const estimatedCostSavedUsd = Number(
    (tokensSaved * costPerToken).toFixed(6)
  );

  return {
    originalPrompt: prompt,
    optimizedPrompt: compressed,
    originalTokens,
    optimizedTokens,
    tokensSaved,
    savingsPercent,
    estimatedCostSavedUsd,
  };
}
