import {
	groupConversationHistory,
	conversationHistoryPreview,
} from "@/lib/conversation-history";
import type { ConversationPreview } from "@/hooks/use-conversations";
import { describe, expect, it } from "vitest";
describe("history dates", () => {
	it("groups by browser local calendar days and keeps pinned conversations chronological", () => {
		const now = new Date(2026, 9, 5, 13);
		const conversations = [5, 4, 1, 27].map(
			(day, index) =>
				({
					id: String(index),
					isPinned: index === 2,
					updatedAt: new Date(
						2026,
						day === 27 ? 8 : 9,
						day,
						1
					).toISOString(),
				}) as ConversationPreview
		);
		expect(
			groupConversationHistory(conversations, now).map(
				([label, items]) => [label, items.map((item) => item.id)]
			)
		).toEqual([
			["Today", ["0"]],
			["Yesterday", ["1"]],
			["Last 7 Days", ["2"]],
			["Older", ["3"]],
		]);
	});
	it("normalizes whitespace without rendering raw HTML", () => {
		expect(conversationHistoryPreview(" hello\nworld ")).toBe(
			"hello world"
		);
		expect(conversationHistoryPreview(null)).toBe("No messages yet");
	});
});
