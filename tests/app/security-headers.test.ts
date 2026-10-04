import nextConfig from "@/next.config.mjs";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("Next.js security headers", () => {
	it("sets core hardening headers for all routes", async () => {
		if (!nextConfig.headers)
			throw new Error("Security headers are not configured");
		const headers = await nextConfig.headers();

		expect(headers[0]).toMatchObject({ source: "/(.*)" });
		const headerMap = new Map(
			headers[0].headers.map((header) => [header.key, header.value])
		);

		expect(headerMap.get("Content-Security-Policy")).toContain(
			"frame-ancestors 'none'"
		);
		expect(headerMap.get("X-Frame-Options")).toBe("DENY");
		expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
		expect(headerMap.get("Referrer-Policy")).toBe(
			"strict-origin-when-cross-origin"
		);
		expect(headerMap.get("Permissions-Policy")).toContain("camera=()");
		expect(headerMap.get("Strict-Transport-Security")).toContain(
			"max-age="
		);
	});
});

async function getContentSecurityPolicy() {
	if (!nextConfig.headers)
		throw new Error("Security headers are not configured");
	const headers = await nextConfig.headers();
	const policy = headers
		.find((rule) => rule.source === "/(.*)")
		?.headers.find((header) => header.key === "Content-Security-Policy");
	if (!policy) throw new Error("Content security policy is not configured");
	return policy.value;
}

describe("analytics security policy", () => {
	afterEach(() => vi.unstubAllEnvs());

	it("allows Vercel debug scripts during development", async () => {
		vi.stubEnv("NODE_ENV", "development");
		vi.stubEnv("NEXT_PUBLIC_GA_ID", "");

		const policy = await getContentSecurityPolicy();
		const scriptSources = policy
			.split("; ")
			.find((rule) => rule.startsWith("script-src "));
		expect(scriptSources).toContain("https://va.vercel-scripts.com");
	});

	it("uses same-origin Vercel scripts without development permissions in production", async () => {
		vi.stubEnv("NODE_ENV", "production");
		vi.stubEnv("NEXT_PUBLIC_GA_ID", "");

		const policy = await getContentSecurityPolicy();
		expect(policy).toContain("script-src 'self' 'unsafe-inline';");
		expect(policy).not.toMatch(
			/unsafe-eval|unpkg|vercel-scripts|googletagmanager/
		);
	});

	it("allows the optional Google Analytics script when configured", async () => {
		vi.stubEnv("NODE_ENV", "production");
		vi.stubEnv("NEXT_PUBLIC_GA_ID", " G-TEST123 ");

		const policy = await getContentSecurityPolicy();
		expect(policy).toContain(
			"script-src 'self' 'unsafe-inline' https://www.googletagmanager.com;"
		);
	});
});
