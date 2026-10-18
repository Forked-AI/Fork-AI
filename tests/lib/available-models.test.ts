import { getAvailableChatModels } from "@/lib/ai/available-models";
import { resolveModelRouteDecision } from "@/lib/ai/gateway/registry";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllEnvs());
describe("QA-002 deployment and account model availability", () => {
	it("excludes shadow GPT and unconfigured providers", () => {
		vi.stubEnv("MISTRAL_API_KEY", "fixture");
		vi.stubEnv("OPENAI_API_KEY", "fixture");
		vi.stubEnv("AI_MODEL_ROLLOUT_OVERRIDES", "");
		expect(
			getAvailableChatModels("pro").some((m) => m.id === "gpt-5.1")
		).toBe(false);
	});
	it("allows GPT only with both rollout and a configured key on Pro", () => {
		vi.stubEnv("AI_MODEL_ROLLOUT_OVERRIDES", "gpt-5.1=canary");
		vi.stubEnv("OPENAI_API_KEY", "");
		expect(
			getAvailableChatModels("pro").some((m) => m.id === "gpt-5.1")
		).toBe(false);
		vi.stubEnv("OPENAI_API_KEY", "fixture");
		expect(
			getAvailableChatModels("pro").some((m) => m.id === "gpt-5.1")
		).toBe(true);
		expect(
			getAvailableChatModels("free").some((m) => m.id === "gpt-5.1")
		).toBe(false);
	});
	it("never exposes disabled routes or models without text chat", () => {
		vi.stubEnv("MISTRAL_API_KEY", "fixture");
		vi.stubEnv("AI_MODEL_ROLLOUT_OVERRIDES", "mistral-large=disabled");
		const models = getAvailableChatModels("guest");
		expect(models.length).toBeGreaterThan(0);
		expect(models.some((m) => m.id === "mistral-large")).toBe(false);
		for (const model of models)
			expect(
				resolveModelRouteDecision({ model: model.id })
			).not.toBeNull();
	});
});
