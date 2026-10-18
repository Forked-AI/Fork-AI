import { CHAT_MODELS } from "@/lib/ai/model-catalog";
import { resolveModelRouteDecision } from "@/lib/ai/gateway/registry";
import {
	isModelIncludedInPlan,
	type ModelAccessTier,
} from "@/lib/model-entitlements";

export function getAvailableChatModels(tier: ModelAccessTier) {
	return CHAT_MODELS.filter((model) => {
		const route = resolveModelRouteDecision({ model: model.id });
		const configured =
			model.provider === "Mistral"
				? Boolean(process.env.MISTRAL_API_KEY?.trim())
				: model.provider === "OpenAI" &&
					Boolean(process.env.OPENAI_API_KEY?.trim());
		return (
			route &&
			configured &&
			model.capabilities.supportsText &&
			isModelIncludedInPlan(tier, route.providerModel)
		);
	});
}
