import { fetchConversations } from "@/hooks/use-conversations";
import { useQuery } from "@tanstack/react-query";

export interface ConversationHistoryOptions {
	userId: string | null;
	organizationId: string | null;
	open: boolean;
	page: number;
	search: string;
}

export function conversationHistoryQueryKey({
	userId,
	organizationId,
	page,
	search,
}: ConversationHistoryOptions) {
	return [
		"conversations",
		{ page, limit: 20, search: search.trim() },
		{ history: true, userId, organizationId },
	] as const;
}

export function useConversationHistory(options: ConversationHistoryOptions) {
	return useQuery({
		queryKey: conversationHistoryQueryKey(options),
		queryFn: ({ signal }) =>
			fetchConversations(
				options.page,
				20,
				undefined,
				options.search.trim(),
				undefined,
				signal
			),
		enabled: options.open && Boolean(options.userId),
		staleTime: 0,
		retry: false,
	});
}
