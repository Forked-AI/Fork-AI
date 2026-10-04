import { test, expect, openHistory } from "./fixtures";
import { installProviderFixture } from "./provider-fixture";

test("landing entry, guest History and legacy redirect query preservation", async ({
	page,
	context,
}, testInfo) => {
	await context.clearCookies();
	await page.goto("/");
	await expect(
		page.getByRole("link", { name: "Start Chat", exact: true }).first()
	).toBeVisible();
	await page.screenshot({
		path: testInfo.outputPath("landing.png"),
		fullPage: false,
	});
	await page
		.getByRole("link", { name: "Start Chat", exact: true })
		.first()
		.click();
	await expect(page).toHaveURL(/\/chat$/);
	const history = await openHistory(page);
	await expect(
		history.getByRole("link", { name: "Sign in", exact: true })
	).toBeVisible();
	await history.getByRole("button", { name: "Close", exact: true }).click();
	const redirect = await page.request.get("/prelaunch?source=legacy", {
		maxRedirects: 0,
	});
	expect(redirect.status()).toBe(308);
	expect(redirect.headers().location).toContain("/chat?source=legacy");
	const robots = await page.request.get("/robots.txt");
	expect(await robots.text()).toContain("Disallow: /chat");
});

test("History browsing, search, pagination, focus and saved branch reload", async ({
	page,
	account,
}, testInfo) => {
	await page.goto("/chat");
	const history = await openHistory(page);
	await expect(
		history.getByRole("button", { name: /Release roadmap/ })
	).toBeVisible();
	await expect(history.getByText("Page 1 of 2")).toBeVisible();
	await page.screenshot({ path: testInfo.outputPath("history.png") });
	const bounds = await history.boundingBox();
	expect(bounds?.width).toBeLessThanOrEqual(
		testInfo.project.use.viewport!.width
	);
	await page.keyboard.press("Tab");
	expect(
		await history.evaluate((dialog) =>
			dialog.contains(document.activeElement)
		)
	).toBe(true);
	await history.getByRole("button", { name: "Next", exact: true }).click();
	await expect(history.getByText("Page 2 of 2")).toBeVisible();
	await history
		.getByRole("textbox", { name: "Search history" })
		.fill("launch");
	await expect(history.getByText("Page 1 of 1")).toBeVisible();
	await history.getByRole("button", { name: /Release roadmap/ }).click();
	await expect(page).toHaveURL(new RegExp(`c=${account.conversationId}`));
	await expect(
		page.getByText("Saved first branch", { exact: true }).first()
	).toBeVisible();
	await expect(
		page.getByText("Alternative second branch", { exact: true })
	).toHaveCount(0);
	await page.getByTitle("Next version", { exact: true }).click();
	await expect(
		page.getByText("Alternative second branch", { exact: true }).first()
	).toBeVisible();
	await expect
		.poll(
			async () =>
				(
					await (
						await page.request.get(
							`/api/conversations/${account.conversationId}`
						)
					).json()
				).conversation.activeMessageIds
		)
		.toBe(JSON.stringify([account.rootId, account.secondId]));
	await page.reload();
	await expect(
		page.getByText("Alternative second branch", { exact: true }).first()
	).toBeVisible();
	await page.screenshot({ path: testInfo.outputPath("chat.png") });
	for (const control of [
		page.getByLabel("Send message", { exact: true }),
		page.getByTitle("Retry generation", { exact: true }).last(),
	]) {
		const box = await control.boundingBox();
		expect(box).not.toBeNull();
		expect(box!.x).toBeGreaterThanOrEqual(0);
		expect(box!.x + box!.width).toBeLessThanOrEqual(
			testInfo.project.use.viewport!.width
		);
	}
	expect(
		await page.evaluate(
			() => getComputedStyle(document.body, "::after").animationName
		)
	).toBe("none");
});

test("real API tenant isolation, branch validation and account export", async ({
	page,
	account,
}) => {
	const session = await page.request.get("/api/auth/get-session");
	expect((await session.json()).user.id).toBe(account.userId);
	expect(
		(
			await page.request.get(
				`/api/conversations/${account.outsiderConversationId}`
			)
		).status()
	).toBe(404);
	expect(
		(
			await page.request.patch(
				`/api/conversations/${account.conversationId}`,
				{
					data: {
						activeMessageIds: [account.rootId, "foreign-message"],
					},
				}
			)
		).status()
	).toBe(400);
	expect(
		(
			await page.request.patch(
				`/api/conversations/${account.conversationId}`,
				{
					data: {
						activeMessageIds: [account.secondId, account.rootId],
					},
				}
			)
		).status()
	).toBe(400);
	const exportResponse = await page.request.get(
		"/api/account/export?format=json"
	);
	expect(exportResponse.status()).toBe(200);
	const exported = await exportResponse.json();
	expect(exported.profile.id).toBe(account.userId);
	expect(
		exported.conversations.every(
			(conversation: { userId: string }) =>
				conversation.userId === account.userId
		)
	).toBe(true);
	const switchWorkspace = await page.request.post(
		"/api/auth/organization/set-active",
		{ data: { organizationId: account.organizationId } }
	);
	expect(switchWorkspace.status()).toBe(200);
	const workspaceA = await (
		await page.request.get("/api/conversations")
	).json();
	expect(
		workspaceA.conversations.map(
			(conversation: { title: string }) => conversation.title
		)
	).toEqual(["Workspace A only"]);
	expect(
		(
			await page.request.get(
				`/api/conversations/${account.conversationId}`
			)
		).status()
	).toBe(404);
	await page.request.post("/api/auth/organization/set-active", {
		data: { organizationId: account.otherOrganizationId },
	});
	const workspaceB = await (
		await page.request.get("/api/conversations")
	).json();
	expect(
		workspaceB.conversations.map(
			(conversation: { title: string }) => conversation.title
		)
	).toEqual(["Workspace B only"]);
});

test("History displays loading, error, Retry and no results", async ({
	page,
	account,
}) => {
	void account;
	await page.goto("/chat");
	let fail = true;
	await page.route("**/api/conversations?*", async (route) => {
		if (new URL(route.request().url()).searchParams.get("limit") !== "20")
			return route.continue();
		if (fail)
			await route.fulfill({
				status: 503,
				json: { error: "Fixture unavailable" },
			});
		else await route.continue();
	});
	const history = await openHistory(page);
	await expect(history.getByRole("alert")).toBeVisible();
	fail = false;
	await history.getByRole("button", { name: "Retry" }).click();
	await expect(
		history.getByRole("button", { name: /Release roadmap/ })
	).toBeVisible();
	await history.getByRole("textbox").fill("a-query-with-no-matches");
	await expect(history.getByRole("status")).toContainText(
		"No conversations match your search."
	);
	await page.keyboard.press("Escape");
	await expect(history).toBeHidden();
});

test("History scrolls and keeps keyboard focus inside the dialog", async ({
	page,
	account,
}) => {
	void account;
	await page.goto("/chat");
	const history = await openHistory(page);
	await expect(history.getByText("Page 1 of 2")).toBeVisible();
	await history.locator("li button").last().scrollIntoViewIfNeeded();
	expect(
		await history
			.locator("[aria-busy]")
			.evaluate((element) => element.scrollTop)
	).toBeGreaterThan(0);
	for (let index = 0; index < 25; index++) {
		await page.keyboard.press("Tab");
		expect(
			await history.evaluate((dialog) =>
				dialog.contains(document.activeElement)
			)
		).toBe(true);
	}
	await page.keyboard.press("Escape");
	await expect(history).toBeHidden();
	await expect(
		page.getByRole("button", { name: "History", exact: true })
	).toBeFocused();
});

test("deterministic streaming, stop, error and retry", async ({
	page,
	account,
}, testInfo) => {
	const cleanup = await installProviderFixture(page, account.conversationId);
	try {
		await page.goto(`/chat?c=${account.conversationId}`);
		await expect(
			page.getByText("Saved first branch", { exact: true }).first()
		).toBeVisible();
		const input = page.getByPlaceholder("Ask anything...");
		await input.fill("Hold fixture");
		await page
			.getByRole("button", { name: "Send message", exact: true })
			.click();
		await expect(
			page.getByText("Partial fixture reply", { exact: true }).first()
		).toBeVisible();
		await expect(
			page.getByLabel("Stop generating", { exact: true })
		).toBeVisible();
		await page.getByLabel("Stop generating", { exact: true }).click();
		await expect(
			page.getByLabel("Stop generating", { exact: true })
		).toHaveCount(0);
		await input.fill("Fail fixture");
		await page
			.getByRole("button", { name: "Send message", exact: true })
			.click();
		await expect(
			page
				.getByText("Fixture provider unavailable", { exact: true })
				.first()
		).toBeVisible();
		await page.screenshot({
			path: testInfo.outputPath("provider-error.png"),
		});
		await page
			.getByTitle("Retry generation", { exact: true })
			.last()
			.click();
		await expect(
			page.getByText("Fixture complete reply", { exact: false }).first()
		).toBeVisible();
		await expect(
			page.getByLabel("Stop generating", { exact: true })
		).toHaveCount(0);
	} finally {
		await cleanup();
	}
});

test("selective sharing publishes only the chosen branch", async ({
	page,
	account,
}, testInfo) => {
	await page.goto(`/chat?c=${account.conversationId}`);
	await expect(
		page.getByText("Saved first branch", { exact: true }).first()
	).toBeVisible();
	await page.getByRole("button", { name: "Share conversation" }).click();
	const dialog = page.getByRole("dialog", {
		name: "Share Selected Messages",
	});
	await expect(dialog).toBeVisible();
	await expect(
		dialog.getByTestId(`share-preview-card-${account.firstId}`)
	).toBeVisible();
	await expect(
		dialog.getByTestId(`share-preview-card-${account.secondId}`)
	).toHaveCount(0);
	await page.screenshot({ path: testInfo.outputPath("selective-share.png") });
	await dialog.getByRole("button", { name: "Publish Share Link" }).click();
	await expect(
		dialog.getByText("Share link created", { exact: true })
	).toBeVisible();
	const exportResponse = await page.request.get(
		"/api/account/export?format=json"
	);
	expect(exportResponse.status()).toBe(200);
	const exported = await exportResponse.json();
	expect(exported.shares).toHaveLength(1);
});
