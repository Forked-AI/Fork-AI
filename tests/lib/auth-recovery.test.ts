// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	database: {
		user: [] as Record<string, any>[],
		session: [] as Record<string, any>[],
		account: [] as Record<string, any>[],
		verification: [] as Record<string, any>[],
	},
	sendMail: vi.fn(),
	createTransport: vi.fn(),
	findUnique: vi.fn(),
}));

vi.mock("better-auth/adapters/prisma", async () => {
	const { memoryAdapter } = await import("better-auth/adapters/memory");
	return { prismaAdapter: () => memoryAdapter(mocks.database) };
});
vi.mock("@/lib/prisma", () => ({
	prisma: { user: { findUnique: mocks.findUnique } },
}));
vi.mock("@/lib/otp-rate-limit", () => ({
	checkOTPRateLimitByType: vi.fn().mockResolvedValue({ allowed: true }),
	recordOTPAttemptByType: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("nodemailer", () => ({
	default: { createTransport: mocks.createTransport },
}));

const baseURL = "https://forkai.tech";
const email = "recovery@example.com";
const oldPassword = "old-password123";
const newPassword = "new-password123";

function lastEmailURL() {
	const message = mocks.sendMail.mock.lastCall?.[0];
	const match = message?.html.match(/href="([^"]+)"/);
	expect(match).not.toBeNull();
	return new URL(match![1]);
}

async function signUp(auth: typeof import("@/lib/auth").auth) {
	return auth.api.signUpEmail({
		body: {
			email,
			password: oldPassword,
			name: "Recovery User",
			callbackURL: "/chat",
		},
		asResponse: true,
	});
}

describe("configured authentication recovery", () => {
	beforeEach(() => {
		vi.resetModules();
		for (const rows of Object.values(mocks.database)) rows.length = 0;
		mocks.sendMail
			.mockReset()
			.mockResolvedValue({ messageId: "test-mail" });
		mocks.createTransport
			.mockReset()
			.mockReturnValue({ sendMail: mocks.sendMail });
		mocks.findUnique.mockReset().mockResolvedValue(null);
		vi.stubEnv("BETTER_AUTH_URL", baseURL);
		vi.stubEnv(
			"BETTER_AUTH_SECRET",
			"auth-recovery-test-secret-at-least-thirty-two-characters"
		);
		vi.stubEnv("SMTP_HOST", "smtp.example.com");
		vi.stubEnv("SMTP_PORT", "587");
		vi.stubEnv("SMTP_FROM", "noreply@forkai.tech");
		vi.stubEnv("STRIPE_SECRET_KEY", "");
		vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
		vi.stubEnv("STRIPE_PRO_MONTHLY_PRICE_ID", "");
		vi.stubEnv("STRIPE_PRO_ANNUAL_PRICE_ID", "");
	});

	afterEach(() => vi.unstubAllEnvs());

	it("sends verification on signup and unverified sign-in, then allows verified login", async () => {
		const { auth } = await import("@/lib/auth");
		expect((await signUp(auth)).status).toBe(200);
		expect(mocks.sendMail.mock.lastCall?.[0].subject).toContain(
			"Verify Your Email"
		);
		const unverified = await auth.api.signInEmail({
			body: { email, password: oldPassword },
			asResponse: true,
		});
		expect(unverified.status).toBe(403);
		expect((await unverified.json()).code).toBe("EMAIL_NOT_VERIFIED");
		expect(mocks.sendMail).toHaveBeenCalledTimes(2);
		const verified = await auth.handler(new Request(lastEmailURL()));
		expect(verified.status).toBe(302);
		expect(mocks.database.user[0].emailVerified).toBe(true);
		const signedIn = await auth.api.signInEmail({
			body: { email, password: oldPassword },
			asResponse: true,
		});
		expect(signedIn.status).toBe(200);
		expect(signedIn.headers.get("set-cookie")).toContain("session_token=");
	}, 15000);

	it("sends a reset link, changes the password, rejects the old password and token replay", async () => {
		const { auth } = await import("@/lib/auth");
		await signUp(auth);
		await auth.handler(new Request(lastEmailURL()));
		const resetRequest = await auth.api.requestPasswordReset({
			body: {
				email,
				redirectTo: `${baseURL}/reset-password?next=%2Fchat`,
			},
			asResponse: true,
		});
		expect(resetRequest.status).toBe(200);
		expect(mocks.sendMail.mock.lastCall?.[0].subject).toBe(
			"Reset Your ForkAI Password"
		);
		const callback = await auth.handler(new Request(lastEmailURL()));
		expect(callback.status).toBe(302);
		const destination = new URL(callback.headers.get("location")!);
		expect(destination.pathname).toBe("/reset-password");
		expect(destination.searchParams.get("next")).toBe("/chat");
		const token = destination.searchParams.get("token")!;
		const reset = await auth.api.resetPassword({
			body: { token, newPassword },
			asResponse: true,
		});
		expect(reset.status).toBe(200);
		expect(
			(
				await auth.api.signInEmail({
					body: { email, password: oldPassword },
					asResponse: true,
				})
			).status
		).toBe(401);
		expect(
			(
				await auth.api.signInEmail({
					body: { email, password: newPassword },
					asResponse: true,
				})
			).status
		).toBe(200);
		expect(
			(
				await auth.api.resetPassword({
					body: { token, newPassword: oldPassword },
					asResponse: true,
				})
			).status
		).toBe(400);
	});

	it("lets a verified Google-only account set its first password through email recovery", async () => {
		const { auth } = await import("@/lib/auth");
		await signUp(auth);
		await auth.handler(new Request(lastEmailURL()));
		// Model an account whose only sign-in method is Google.
		mocks.database.account[0].providerId = "google";
		mocks.database.account[0].password = null;
		const rejected = await auth.api.signInEmail({
			body: { email, password: oldPassword },
			asResponse: true,
		});
		expect(rejected.status).toBe(401);
		expect((await rejected.json()).code).toBe("INVALID_EMAIL_OR_PASSWORD");
		await auth.api.requestPasswordReset({
			body: { email, redirectTo: `${baseURL}/reset-password` },
		});
		const callback = await auth.handler(new Request(lastEmailURL()));
		const token = new URL(
			callback.headers.get("location")!
		).searchParams.get("token")!;
		expect(
			(
				await auth.api.resetPassword({
					body: { token, newPassword },
					asResponse: true,
				})
			).status
		).toBe(200);
		expect(
			mocks.database.account.map((account) => account.providerId)
		).toEqual(["google", "credential"]);
		expect(
			(
				await auth.api.signInEmail({
					body: { email, password: newPassword },
					asResponse: true,
				})
			).status
		).toBe(200);
	});

	it("rejects expired reset links without changing the password", async () => {
		const { auth } = await import("@/lib/auth");
		await signUp(auth);
		await auth.handler(new Request(lastEmailURL()));
		await auth.api.requestPasswordReset({
			body: { email, redirectTo: `${baseURL}/reset-password` },
		});
		const link = lastEmailURL();
		const verification = mocks.database.verification.find((row) =>
			row.identifier.startsWith("reset-password:")
		)!;
		const token = verification.identifier.slice("reset-password:".length);
		verification.expiresAt = new Date(Date.now() - 1000);
		const callback = await auth.handler(new Request(link));
		expect(
			new URL(callback.headers.get("location")!).searchParams.get("error")
		).toBe("INVALID_TOKEN");
		expect(
			(
				await auth.api.resetPassword({
					body: { token, newPassword },
					asResponse: true,
				})
			).status
		).toBe(400);
		expect(
			(
				await auth.api.signInEmail({
					body: { email, password: oldPassword },
					asResponse: true,
				})
			).status
		).toBe(200);
	});

	it("does not disclose missing accounts or send a reset email for them", async () => {
		const { auth } = await import("@/lib/auth");
		const response = await auth.api.requestPasswordReset({
			body: { email, redirectTo: `${baseURL}/reset-password` },
			asResponse: true,
		});
		expect(response.status).toBe(200);
		expect((await response.json()).status).toBe(true);
		expect(mocks.sendMail).not.toHaveBeenCalled();
	});

	it.each(["465", "587"])(
		"uses the expected TLS mode for SMTP port %s",
		async (port) => {
			vi.stubEnv("SMTP_PORT", port);
			const { auth } = await import("@/lib/auth");
			await signUp(auth);
			expect(mocks.createTransport).toHaveBeenCalledWith(
				expect.objectContaining({
					port: Number(port),
					secure: port === "465",
				})
			);
		}
	);
});
