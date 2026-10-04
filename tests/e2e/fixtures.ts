import { Pool } from "pg";
import { createHmac, randomUUID } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";
import {
	assertDisposableDatabase,
	e2eDatabaseUrl,
	e2eSecret,
	e2eBaseUrl,
} from "./environment";

assertDisposableDatabase();
const pool = new Pool({ connectionString: e2eDatabaseUrl });

type AccountFixture = {
	userId: string;
	conversationId: string;
	rootId: string;
	firstId: string;
	secondId: string;
	organizationId: string;
	otherOrganizationId: string;
	outsiderConversationId: string;
};

export const test = base.extend<{ account: AccountFixture }>({
	account: async ({ context }, provide) => {
		const prefix = `e2e-${randomUUID()}`;
		const userId = `${prefix}-user`;
		const outsiderId = `${prefix}-outsider`;
		const organizationId = `${prefix}-org-a`;
		const otherOrganizationId = `${prefix}-org-b`;
		const conversationId = `${prefix}-conversation`;
		const outsiderConversationId = `${prefix}-private`;
		const rootId = `${prefix}-root`,
			firstId = `${prefix}-first`,
			secondId = `${prefix}-second`;
		const token = randomUUID();
		try {
			for (const id of [userId, outsiderId])
				await pool.query(
					'INSERT INTO "user" (id,name,email,"emailVerified","updatedAt") VALUES ($1,$2,$3,true,now())',
					[id, "Release Tester", id + "@example.invalid"]
				);
			for (const id of [organizationId, otherOrganizationId]) {
				await pool.query(
					'INSERT INTO organization (id,name,slug,"updatedAt") VALUES ($1,$1,$1,now())',
					[id]
				);
				await pool.query(
					'INSERT INTO member (id,"organizationId","userId",role) VALUES ($1,$2,$3,$4)',
					[randomUUID(), id, userId, "owner"]
				);
			}
			await pool.query(
				'INSERT INTO session (id,"userId",token,"expiresAt","updatedAt") VALUES ($1,$2,$3,$4,now())',
				[
					prefix + "-session",
					userId,
					token,
					new Date(Date.now() + 3600000),
				]
			);
			await pool.query(
				'INSERT INTO conversation (id,"userId",title,"isPinned","activeMessageIds","updatedAt") VALUES ($1,$2,$3,true,$4,now())',
				[
					conversationId,
					userId,
					"Release roadmap",
					JSON.stringify([rootId, firstId]),
				]
			);
			await pool.query(
				'INSERT INTO message (id,"conversationId",role,content,"createdAt") VALUES ($1,$2,$3,$4,$5)',
				[
					rootId,
					conversationId,
					"user",
					"Plan our launch",
					new Date(Date.now() - 3000),
				]
			);
			for (const [id, content, offset] of [
				[firstId, "Saved first branch", 2000],
				[secondId, "Alternative second branch", 1000],
			] as const)
				await pool.query(
					'INSERT INTO message (id,"conversationId",role,content,parent_message_id,"createdAt") VALUES ($1,$2,$3,$4,$5,$6)',
					[
						id,
						conversationId,
						"assistant",
						content,
						rootId,
						new Date(Date.now() - offset),
					]
				);
			for (let index = 0; index < 22; index++)
				await pool.query(
					'INSERT INTO conversation (id,"userId",title,"updatedAt") VALUES ($1,$2,$3,$4)',
					[
						prefix + "-history-" + index,
						userId,
						"Archive " + String(index).padStart(2, "0"),
						new Date(Date.now() - (index + 1) * 86400000),
					]
				);
			await pool.query(
				'INSERT INTO conversation (id,"userId",title,"updatedAt") VALUES ($1,$2,$3,now())',
				[
					outsiderConversationId,
					outsiderId,
					"Other user's private conversation",
				]
			);
			for (const [id, title] of [
				[organizationId, "Workspace A only"],
				[otherOrganizationId, "Workspace B only"],
			])
				await pool.query(
					'INSERT INTO conversation (id,"userId","organizationId",title,"updatedAt") VALUES ($1,$2,$3,$4,now())',
					[id + "-conversation", userId, id, title]
				);
			const signature = createHmac("sha256", e2eSecret)
				.update(token)
				.digest("base64");
			await context.addCookies([
				{
					name: "better-auth.session_token",
					value: encodeURIComponent(`${token}.${signature}`),
					url: e2eBaseUrl,
					httpOnly: true,
					sameSite: "Lax",
				},
			]);
			await provide({
				userId,
				conversationId,
				rootId,
				firstId,
				secondId,
				organizationId,
				otherOrganizationId,
				outsiderConversationId,
			});
		} finally {
			await pool.query('DELETE FROM "user" WHERE id = ANY($1::text[])', [
				[userId, outsiderId],
			]);
			await pool.query(
				"DELETE FROM organization WHERE id = ANY($1::text[])",
				[[organizationId, otherOrganizationId]]
			);
		}
	},
});

export { expect };

export async function openHistory(page: Page) {
	const opener = page.getByRole("button", { name: "Open navigation" });
	if (await opener.isVisible()) await opener.click();
	await page.getByRole("button", { name: "History", exact: true }).click();
	return page.getByRole("dialog", { name: "History", exact: true });
}
