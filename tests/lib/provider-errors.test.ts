import { normalizeProviderStreamError } from "@/lib/ai/errors";
import { describe, expect, it } from "vitest";

describe("QA-003 actionable provider failures", () => {
	it.each([
		[401, "PROVIDER_ACCESS_DENIED"],
		[403, "PROVIDER_ACCESS_DENIED"],
		[404, "PROVIDER_MODEL_UNAVAILABLE"],
		[422, "PROVIDER_REQUEST_REJECTED"],
		[503, "PROVIDER_UNAVAILABLE"],
	] as const)(
		"classifies HTTP %i without exposing the upstream body",
		(statusCode, code) => {
			const error = normalizeProviderStreamError({
				statusCode,
				message: "secret upstream body",
			});
			expect(error.errorCode).toBe(code);
			expect(error.message).not.toContain("secret");
			expect(error.message).toMatch(/another model/);
		}
	);
});
