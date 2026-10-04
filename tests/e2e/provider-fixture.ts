import type { Page } from "@playwright/test";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { e2eDatabaseUrl } from "./environment";

/** Test-side provider substitute. No test switch or fixture endpoint ships in the app. */
export async function installProviderFixture(
	page: Page,
	conversationId: string
) {
	const pool = new Pool({ connectionString: e2eDatabaseUrl });
	await page.exposeFunction(
		"createFixtureTurn",
		async (input: {
			message?: string;
			parentMessageId?: string;
			retryId?: string;
		}) => {
			let userMessageId = randomUUID();
			const assistantMessageId = randomUUID();
			if (input.retryId) {
				const original = await pool.query(
					'SELECT parent_message_id FROM message WHERE id=$1 AND "conversationId"=$2',
					[input.retryId, conversationId]
				);
				if (!original.rows[0])
					throw new Error("Retry fixture message not found");
				userMessageId = original.rows[0].parent_message_id;
			} else {
				await pool.query(
					'INSERT INTO message (id,"conversationId",role,content,parent_message_id) VALUES ($1,$2,$3,$4,$5)',
					[
						userMessageId,
						conversationId,
						"user",
						input.message,
						input.parentMessageId ?? null,
					]
				);
			}
			await pool.query(
				'INSERT INTO message (id,"conversationId",role,content,parent_message_id,status) VALUES ($1,$2,$3,$4,$5,$6)',
				[
					assistantMessageId,
					conversationId,
					"assistant",
					input.message === "Fail fixture"
						? "Partial fixture reply"
						: "Fixture complete reply",
					userMessageId,
					input.message === "Fail fixture" ? "failed" : "completed",
				]
			);
			await pool.query(
				'UPDATE conversation SET "updatedAt"=now() WHERE id=$1',
				[conversationId]
			);
			return { userMessageId, assistantMessageId };
		}
	);
	await page.route("**/api/messages/*/cancel", (route) =>
		route.fulfill({ json: { status: "cancelled" } })
	);
	await page.addInitScript(() => {
		const originalFetch = window.fetch.bind(window);
		window.fetch = async (input, init) => {
			const url = new URL(
				typeof input === "string"
					? input
					: input instanceof URL
						? input.href
						: input.url,
				window.location.origin
			);
			const isSend = url.pathname === "/api/chat/stream";
			const isRetry = /^\/api\/messages\/[^/]+\/retry$/.test(
				url.pathname
			);
			if (!isSend && !isRetry) return originalFetch(input, init);
			const body = JSON.parse(String(init?.body ?? "{}"));
			const bridge = window as unknown as {
				createFixtureTurn: (input: {
					message?: string;
					parentMessageId?: string;
					retryId?: string;
				}) => Promise<{
					userMessageId: string;
					assistantMessageId: string;
				}>;
			};
			const ids = await bridge.createFixtureTurn({
				...body,
				retryId: isRetry ? url.pathname.split("/")[3] : undefined,
			});
			const encoder = new TextEncoder();
			const timers: ReturnType<typeof setTimeout>[] = [];
			const stream = new ReadableStream<Uint8Array>({
				start(controller) {
					const emit = (event: object) =>
						controller.enqueue(
							encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
						);
					emit({ type: "messageId", ...ids });
					timers.push(
						setTimeout(
							() =>
								emit({
									type: "content",
									content: "Partial fixture reply",
								}),
							100
						)
					);
					if (body.message !== "Hold fixture") {
						timers.push(
							setTimeout(() => {
								if (body.message === "Fail fixture")
									emit({
										type: "error",
										error: "Fixture provider unavailable",
										errorCode: "PROVIDER_ERROR",
									});
								else {
									emit({
										type: "content",
										content: "\nFixture complete reply",
									});
									emit({
										type: "done",
										assistantMessageId:
											ids.assistantMessageId,
										usage: {
											promptTokens: 4,
											completionTokens: 6,
										},
									});
								}
								controller.close();
							}, 900)
						);
					}
					init?.signal?.addEventListener(
						"abort",
						() => {
							timers.forEach(clearTimeout);
							controller.error(
								new DOMException(
									"Fixture stopped",
									"AbortError"
								)
							);
						},
						{ once: true }
					);
				},
				cancel() {
					timers.forEach(clearTimeout);
				},
			});
			return new Response(stream, {
				headers: { "Content-Type": "text/event-stream" },
			});
		};
	});
	return () => pool.end();
}
