import { GET } from "@/app/api/chat/models/route";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	session: vi.fn(),
	context: vi.fn(),
	entitlement: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.session } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/organizations/context", () => ({
	resolveWorkspaceContext: mocks.context,
}));
vi.mock("@/lib/subscription", () => ({
	resolveSubscriptionEntitlement: mocks.entitlement,
}));

beforeEach(() => {
	vi.stubEnv("MISTRAL_API_KEY", "fixture");
	vi.stubEnv("OPENAI_API_KEY", "fixture");
	vi.stubEnv("AI_MODEL_ROLLOUT_OVERRIDES", "gpt-5.1=canary");
	mocks.session.mockReset().mockResolvedValue(null);
	mocks.context.mockReset().mockResolvedValue({
		ok: true,
		workspace: { userId: "user-1", organizationId: "workspace-1" },
	});
	mocks.entitlement.mockReset().mockResolvedValue({ tier: "pro" });
});
afterEach(() => vi.unstubAllEnvs());

it("QA-002 returns only guest-entitled models and prevents shared caching", async () => {
	const response = await GET();
	expect(response.status).toBe(200);
	expect(response.headers.get("cache-control")).toBe("private, no-store");
	expect(
		(await response.json()).models.some(
			(m: { id: string }) => m.id === "gpt-5.1"
		)
	).toBe(false);
});
it("QA-002 uses the active workspace entitlement for a signed-in account", async () => {
	mocks.session.mockResolvedValue({ user: { id: "user-1" } });
	const response = await GET();
	expect(mocks.entitlement).toHaveBeenCalledWith({
		userId: "user-1",
		organizationId: "workspace-1",
	});
	expect(
		(await response.json()).models.some(
			(m: { id: string }) => m.id === "gpt-5.1"
		)
	).toBe(true);
});
it("fails closed when session or workspace resolution fails", async () => {
	mocks.session.mockRejectedValue(new Error("offline"));
	expect((await GET()).status).toBe(503);
});
