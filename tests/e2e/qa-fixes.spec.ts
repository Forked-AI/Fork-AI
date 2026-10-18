import { test, expect, type Page, type Locator } from "@playwright/test";
async function settled(locator: Locator) {
	await expect
		.poll(() =>
			locator.evaluate((element) => {
				for (
					let node: Element | null = element;
					node;
					node = node.parentElement
				) {
					if (Number(getComputedStyle(node).opacity) < 0.99)
						return false;
				}
				return true;
			})
		)
		.toBe(true);
}
const browserErrors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
	const errors: string[] = [];
	browserErrors.set(page, errors);
	page.on("pageerror", (error) => errors.push(error.message));
});
test.afterEach(async ({ page }, info) => {
	if (browserErrors.get(page)?.length) {
		await info.attach("inline-scripts", {
			body: JSON.stringify(
				await page.locator("script:not([src])").evaluateAll((scripts) =>
					scripts.map((script) => ({
						type: script.getAttribute("type"),
						text: script.textContent,
					}))
				)
			),
			contentType: "application/json",
		});
	}
	await info.attach("browser-errors", {
		body: JSON.stringify(browserErrors.get(page)),
		contentType: "application/json",
	});
	expect(browserErrors.get(page)).toEqual([]);
});
const models = [
	["mistral-large", "Mistral Large 3"],
	["mistral-small", "Mistral Small 4"],
	["ministral-8b", "Ministral 3 8B"],
	["devstral", "Devstral 2"],
	["codestral", "Codestral"],
].map(([id, name]) => ({
	id,
	name,
	resolvedId: `${id}-latest`,
	provider: "Mistral",
	description: "Browser service fixture",
	contextWindow: "128K",
	isFavorite: true,
	capabilities: {
		supportsText: true,
		supportsImages: true,
		supportsStreaming: true,
		supportsDocumentAttachments: true,
	},
}));

const user = {
	id: "qa-user",
	name: "QA Test",
	email: "qa@example.invalid",
	emailVerified: true,
	createdAt: new Date().toISOString(),
	updatedAt: new Date().toISOString(),
};
const messages = [
	{
		id: "qa-prompt",
		role: "user",
		content: "QA prompt",
		createdAt: new Date().toISOString(),
	},
	{
		id: "qa-reply",
		role: "assistant",
		content: "QA reply",
		parentMessageId: "qa-prompt",
		promptTokens: 255,
		completionTokens: 9,
		status: "completed",
		createdAt: new Date().toISOString(),
	},
];
async function fixture(page: Page, signedIn = false) {
	// Keep the development-only external inspector outside these app regressions.
	await page.route("**/unpkg.com/**", (route) =>
		route.fulfill({ contentType: "application/javascript", body: "" })
	);
	await page.route("**/api/**", async (route) => {
		const url = new URL(route.request().url());
		let json: unknown = {};
		if (url.pathname === "/api/auth/get-session")
			json = signedIn
				? {
						user,
						session: {
							id: "qa-session",
							userId: user.id,
							expiresAt: "2099-01-01T00:00:00Z",
						},
					}
				: null;
		else if (url.pathname === "/api/chat/models") json = { models };
		else if (url.pathname === "/api/conversations")
			json = {
				conversations: [],
				pagination: { page: 1, totalPages: 1, total: 0 },
			};
		else if (url.pathname.endsWith("/tree"))
			json = {
				messages,
				tree: { null: ["qa-prompt"], "qa-prompt": ["qa-reply"] },
			};
		else if (url.pathname === "/api/conversations/qa-new")
			json = {
				conversation: { id: "qa-new", title: "QA new chat", messages },
			};
		else if (url.pathname === "/api/collections")
			json = { collections: [] };
		else if (url.pathname.includes("/skills"))
			json = { bindings: [], skills: [], installedSkills: [] };
		else if (url.pathname === "/api/auth/sign-in/email")
			return route.fulfill({
				status: 401,
				json: {
					code: "INVALID_EMAIL_OR_PASSWORD",
					message: "Invalid email or password",
				},
			});
		else if (url.pathname === "/api/chat/stream")
			return route.fulfill({
				contentType: "text/event-stream",
				body: [
					{ type: "conversation", conversationId: "qa-new" },
					{
						type: "messageId",
						userMessageId: "qa-prompt",
						assistantMessageId: "qa-reply",
					},
					{ type: "content", content: "QA reply" },
					{
						type: "done",
						assistantMessageId: "qa-reply",
						promptTokens: 255,
						completionTokens: 9,
					},
				]
					.map((data) => `data: ${JSON.stringify(data)}\n\n`)
					.join(""),
			});
		return route.fulfill({ json });
	});
}
async function openChat(page: Page, path = "/chat") {
	await Promise.race([
		page.waitForEvent("pageerror").then((error) => {
			throw error;
		}),
		Promise.all([
			page.waitForResponse((response) =>
				response.url().endsWith("/api/chat/models")
			),
			page.goto(path),
		]),
	]);
}
for (const width of [360, 390, 430, 1440]) {
	test(`QA-001 controls fit at ${width}px including long model labels and navigation`, async ({
		page,
	}, info) => {
		await page.setViewportSize({ width, height: 844 });
		await fixture(page);
		await openChat(page);
		const input = page.getByPlaceholder("Ask anything...");
		await expect(input).toHaveCount(1);
		await input.fill("Reply exactly MOBILE_QA_OK");
		await expect(
			page.getByRole("button", { name: "Send message", exact: true })
		).toBeEnabled();
		await page.getByRole("button", { name: "Select model: Auto" }).click();
		await page
			.getByRole("menuitem")
			.filter({ hasText: "Mistral Large 3" })
			.click();
		for (const control of [
			page.getByRole("button", { name: "Send message", exact: true }),
			page.getByRole("button", {
				name: "Select model: Mistral Large 3",
				exact: true,
			}),
			page.getByRole("button", { name: "Share conversation" }),
		]) {
			await expect(control).toBeVisible();
			const box = await control.boundingBox();
			expect(box!.x).toBeGreaterThanOrEqual(0);
			expect(box!.x + box!.width).toBeLessThanOrEqual(width);
		}
		if (width < 768) {
			await page.getByRole("button", { name: "Open navigation" }).click();
			await expect(
				page.getByRole("dialog", { name: "Navigation", exact: true })
			).toBeVisible();
			await page.screenshot({ path: info.outputPath("navigation.png") });
			await page
				.getByRole("dialog", { name: "Navigation", exact: true })
				.getByRole("button", { name: "Close", exact: true })
				.click();
			await expect(
				page.getByRole("dialog", { name: "Navigation", exact: true })
			).toBeHidden();
		}
		await page.screenshot({ path: info.outputPath(`chat-${width}.png`) });
	});
}

test("QA-004/005/006/009 invalid login alert, recovery navigation and signup legal destinations", async ({
	page,
}, info) => {
	await fixture(page);
	await page.goto("/login");
	await page
		.getByLabel("Email", { exact: true })
		.fill("qa-nonexistent@example.invalid");
	await page
		.getByLabel("Password", { exact: true })
		.fill("InvalidPassword123");
	await page.getByRole("button", { name: "Sign in", exact: true }).click();
	await expect(
		page.getByRole("alert").filter({ hasText: "Invalid email or password" })
	).toContainText("Invalid email or password");
	await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
		"qa-nonexistent@example.invalid"
	);
	await expect(
		page.getByRole("button", { name: "GitHub (unavailable)" })
	).toBeDisabled();
	await settled(
		page.getByRole("alert").filter({ hasText: "Invalid email or password" })
	);
	await page.screenshot({ path: info.outputPath("login-error.png") });
	await page.getByRole("link", { name: "Forgot password?" }).click();
	await expect(page).toHaveURL(/forgot-password/);
	await expect(
		page.getByRole("button", { name: "Send reset link" })
	).toBeVisible();
	await page.goto("/signup");
	await expect(
		page.getByRole("link", { name: "Terms of Service" })
	).toHaveAttribute("href", "/policy#terms");
	const popup = page.waitForEvent("popup");
	await page.getByRole("link", { name: "Terms of Service" }).click();
	const policy = await popup;
	await expect(
		policy.getByRole("heading", { name: "Acceptance of Terms" })
	).toBeVisible();
	await settled(policy.getByRole("heading", { name: "Acceptance of Terms" }));
	await policy.screenshot({ path: info.outputPath("legal-terms.png") });
});

test("QA-007/008 new conversation opens Branches without reload and History is available", async ({
	page,
}, info) => {
	await fixture(page, true);
	await openChat(page);
	await page.getByPlaceholder("Ask anything...").fill("QA prompt");
	await page
		.getByRole("button", { name: "Send message", exact: true })
		.click();
	await expect(page).toHaveURL(/c=qa-new/);
	await expect(
		page.getByText("QA reply", { exact: true }).first()
	).toBeVisible();
	await page.getByRole("button", { name: "Branches", exact: true }).click();
	await expect(
		page.getByRole("dialog", { name: "Fork Playground" })
	).toBeVisible();
	await expect(page.getByText("No active conversation")).toHaveCount(0);
	await page.screenshot({ path: info.outputPath("new-chat-branches.png") });
	await page
		.getByRole("dialog", { name: "Fork Playground" })
		.getByRole("button", { name: "Close", exact: true })
		.first()
		.click();
	await page.getByRole("button", { name: "History", exact: true }).click();
	await expect(
		page.getByRole("dialog", { name: "History", exact: true })
	).toContainText("Find and reopen");
	await expect(page.getByText("Coming Soon")).toHaveCount(0);
	await page.screenshot({ path: info.outputPath("history.png") });
});

test("QA-015 favorites stay within the cap and can be replaced", async ({
	page,
}, info) => {
	await fixture(page);
	await openChat(page);
	await page.getByRole("button", { name: "Select model: Auto" }).click();
	await page.getByRole("menuitem", { name: "More models..." }).click();
	const dialog = page.getByRole("dialog", { name: "All Models" });
	await expect(dialog.getByText("4/4", { exact: true })).toBeVisible();
	await dialog
		.getByText("Mistral Large 3", { exact: true })
		.click({ button: "right" });
	await page
		.getByRole("menuitem", { name: "Unfavorite", exact: true })
		.click();
	await expect(dialog.getByText("3/4", { exact: true })).toBeVisible();
	await dialog
		.getByText("Codestral", { exact: true })
		.click({ button: "right" });
	await page.getByRole("menuitem", { name: "Favorite", exact: true }).click();
	await expect(dialog.getByText("4/4", { exact: true })).toBeVisible();
	await expect(dialog.getByText("GPT-5.1", { exact: true })).toHaveCount(0);
	await page.screenshot({ path: info.outputPath("favorites.png") });
});

test("QA-010 failed indexing explains recovery, blocks sending, and retry becomes ready", async ({
	page,
}, info) => {
	await fixture(page, true);
	const attachment = {
		id: "qa-file",
		fileObjectId: "qa-file",
		filename: "qa-attachment.txt",
		kind: "document",
		fileKind: "text",
		purpose: "rag_document",
		mimeType: "text/plain",
		sizeBytes: 20,
		status: "failed",
		errorCode: "FILE_PROCESSING_FAILED",
	};
	await page.route("**/api/attachments", (route) =>
		route.fulfill({ status: 202, json: { attachment } })
	);
	await page.route("**/api/attachments/qa-file", (route) =>
		route.fulfill({
			status: 202,
			json: {
				attachment: { ...attachment, status: "ready", errorCode: null },
			},
		})
	);
	await openChat(page);
	await page.locator("input[type=file]").setInputFiles({
		name: "qa-attachment.txt",
		mimeType: "text/plain",
		buffer: Buffer.from("FILE_QA_731"),
	});
	await expect(
		page.getByRole("button", { name: "Retry qa-attachment.txt" })
	).toBeVisible();
	await page.getByPlaceholder("Ask anything...").fill("Read FILE_QA_731");
	await expect(
		page.getByRole("button", { name: "Send message", exact: true })
	).toBeDisabled();
	await page.getByPlaceholder("Ask anything...").press("Enter");
	await expect(page.getByPlaceholder("Ask anything...")).toHaveValue(
		"Read FILE_QA_731"
	);
	await page.screenshot({ path: info.outputPath("attachment-failed.png") });
	await page.getByRole("button", { name: "Retry qa-attachment.txt" }).click();
	await expect(page.getByText("Ready", { exact: true })).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Send message", exact: true })
	).toBeEnabled();
	await page.screenshot({ path: info.outputPath("attachment-retried.png") });
});

test("QA-011 preference switches update existing messages", async ({
	page,
}, info) => {
	await fixture(page, true);
	await openChat(page, "/chat?c=qa-new");
	await expect(
		page.getByText("QA reply", { exact: true }).first()
	).toBeVisible();
	await page
		.getByRole("button", { name: "Preferences", exact: true })
		.click();
	await page.getByRole("switch", { name: "Show Timestamps" }).click();
	await page.getByRole("switch", { name: "Show Token Count" }).click();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Close", exact: true })
		.click();
	await expect(
		page.locator("time").filter({ hasText: /\d/ }).first()
	).toBeVisible();
	await expect(
		page.getByText("255 → 9 tokens", { exact: true })
	).toBeVisible();
	await page.screenshot({ path: info.outputPath("metadata-on.png") });
	await page
		.getByRole("button", { name: "Preferences", exact: true })
		.click();
	await page.getByRole("switch", { name: "Show Token Count" }).click();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Close", exact: true })
		.click();
	await expect(page.getByText("255 → 9 tokens", { exact: true })).toHaveCount(
		0
	);
});
