import { describe, it, expect } from "vitest";
import { compressPrompt, countTokens } from "../src/optimizer.js";
import { ResponseCache } from "../src/cache.js";

describe("Dwindle Token Optimizer", () => {
  it("counts tokens accurately", () => {
    expect(countTokens("")).toBe(0);
    expect(countTokens("Hello world")).toBeGreaterThan(0);
  });

  it("compresses filler words from user prompt", () => {
    const input = "Hello write me a java code for palindrome";
    const result = compressPrompt(input, "aggressive");

    expect(result.optimizedTokens).toBeLessThan(result.originalTokens);
    expect(result.tokensSaved).toBeGreaterThan(0);
    expect(result.savingsPercent).toBeGreaterThan(0);
    expect(result.optimizedPrompt.toLowerCase()).toContain("palindrome");
  });

  it("caches normalized prompts", () => {
    const cache = new ResponseCache();
    cache.set("java palindrome code", "class Palindrome {}", 5);

    const hit = cache.get("Java Palindrome Code!");
    expect(hit).not.toBeNull();
    expect(hit?.response).toBe("class Palindrome {}");
  });
});
