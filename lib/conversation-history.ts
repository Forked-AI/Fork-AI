import type { ConversationPreview } from "@/hooks/use-conversations";

export function groupConversationHistory(
	conversations: ConversationPreview[],
	now = new Date()
) {
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const yesterday = new Date(today);
	yesterday.setDate(today.getDate() - 1);
	const week = new Date(today);
	week.setDate(today.getDate() - 7);
	const groups = new Map<string, ConversationPreview[]>([
		["Today", []],
		["Yesterday", []],
		["Last 7 Days", []],
		["Older", []],
	]);
	for (const conversation of conversations) {
		const date = new Date(conversation.updatedAt);
		const label =
			date >= today
				? "Today"
				: date >= yesterday
					? "Yesterday"
					: date >= week
						? "Last 7 Days"
						: "Older";
		groups.get(label)?.push(conversation);
	}
	return [...groups].filter(([, items]) => items.length > 0);
}

export function conversationHistoryPreview(content: string | null | undefined) {
	return (
		content
			?.replace(/<[^>]*>/g, " ")
			.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
			.replace(/^\s{0,3}(?:#{1,6}\s|>\s|[-+]\s)/gm, "")
			.replace(/[`*_~]/g, "")
			.replace(/\s+/g, " ")
			.trim()
			.slice(0, 160) || "No messages yet"
	);
}
