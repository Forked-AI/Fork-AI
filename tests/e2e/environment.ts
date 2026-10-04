export const e2eDatabaseUrl =
	process.env.E2E_DATABASE_URL ??
	"postgresql://postgres:postgres@localhost:55439/fork_ai_e2e";
export const e2eBaseUrl = process.env.E2E_BASE_URL ?? "http://localhost:3108";
export const e2eSecret = "forkai-disposable-e2e-secret-never-use-in-production";

export function assertDisposableDatabase() {
	const url = new URL(e2eDatabaseUrl);
	if (
		!["localhost", "127.0.0.1"].includes(url.hostname) ||
		!["/fork_ai_e2e", "/fork_ai_ci"].includes(url.pathname)
	) {
		throw new Error(
			"E2E fixtures require a disposable local fork_ai_e2e or fork_ai_ci database"
		);
	}
}

export const e2eEnvironment = {
	DATABASE_URL: e2eDatabaseUrl,
	REDIS_URL: process.env.E2E_REDIS_URL ?? "redis://localhost:16379",
	BETTER_AUTH_SECRET: e2eSecret,
	BETTER_AUTH_URL: e2eBaseUrl,
	NEXT_PUBLIC_BASE_URL: e2eBaseUrl,
	NEXT_PUBLIC_BETTER_AUTH_URL: e2eBaseUrl,
	NEXT_PUBLIC_GA_ID: "",
	MISTRAL_API_KEY: "",
	OPENAI_API_KEY: "",
	STRIPE_SECRET_KEY: "",
	STRIPE_WEBHOOK_SECRET: "",
	STRIPE_PRO_MONTHLY_PRICE_ID: "",
	RAG_EMBEDDING_PROVIDER: "local",
	FILE_STORAGE_PROVIDER: "local",
	AI_LIVE_EVAL_DAILY_BUDGET_USD: "0",
	NEXT_TELEMETRY_DISABLED: "1",
};
