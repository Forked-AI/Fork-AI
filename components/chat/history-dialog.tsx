'use client'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/auth-context'
import { useConversationHistory } from '@/hooks/use-conversation-history'
import {
	conversationHistoryPreview,
	groupConversationHistory,
} from '@/lib/conversation-history'
import { Loader2, MessageSquare, Pin, Search } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

interface HistoryDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
}

export function HistoryDialog(props: HistoryDialogProps) {
	const { user, session, isLoading } = useAuth()
	const organizationId =
		(
			session as { activeOrganizationId?: string | null } | null
		)?.activeOrganizationId?.trim() || null
	return (
		<HistoryContent
			key={`${user?.id ?? 'guest'}:${organizationId ?? 'personal'}`}
			{...props}
			userId={user?.id ?? null}
			organizationId={organizationId}
			authLoading={isLoading}
		/>
	)
}

function HistoryContent({
	open,
	onOpenChange,
	userId,
	organizationId,
	authLoading,
}: HistoryDialogProps & {
	userId: string | null
	organizationId: string | null
	authLoading: boolean
}) {
	const router = useRouter()
	const returnFocusRef = useRef<HTMLElement | null>(null)
	const [search, setSearch] = useState('')
	const [debouncedSearch, setDebouncedSearch] = useState('')
	const [page, setPage] = useState(1)
	useEffect(() => {
		const timer = setTimeout(() => {
			setDebouncedSearch(search.trim())
			setPage(1)
		}, 300)
		return () => clearTimeout(timer)
	}, [search])
	const query = useConversationHistory({
		userId,
		organizationId,
		open: open && !authLoading,
		page,
		search: debouncedSearch,
	})
	const pagination = query.data?.pagination
	const groups = groupConversationHistory(query.data?.conversations ?? [])
	const waitingForSearch = search.trim() !== debouncedSearch
	const isBusy = query.isFetching || waitingForSearch

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				onOpenAutoFocus={() => {
					returnFocusRef.current =
						document.activeElement instanceof HTMLElement
							? document.activeElement
							: null
				}}
				onCloseAutoFocus={(event) => {
					if (returnFocusRef.current?.isConnected) {
						event.preventDefault()
						returnFocusRef.current.focus()
					}
				}}
				className="flex max-h-[85dvh] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
			>
				<DialogHeader className="border-b border-border px-6 py-5 text-left">
					<DialogTitle>History</DialogTitle>
					<DialogDescription>
						Find and reopen your saved conversations.
					</DialogDescription>
				</DialogHeader>
				{authLoading ? (
					<p role="status" className="p-6 text-muted-foreground">
						Loading account…
					</p>
				) : !userId ? (
					<div className="space-y-4 p-6">
						<p>Sign in to browse your saved conversations.</p>
						<Button asChild>
							<Link href="/login">Sign in</Link>
						</Button>
					</div>
				) : (
					<>
						<div className="relative mx-6 my-4">
							<Search
								className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
								aria-hidden="true"
							/>
							<Input
								aria-label="Search history"
								placeholder="Search titles and messages…"
								value={search}
								onChange={(event) => setSearch(event.target.value)}
								className="pl-9"
							/>
						</div>
						<div
							className="min-h-0 flex-1 overflow-y-auto px-6 pb-4"
							aria-busy={isBusy}
						>
							{query.isPending || waitingForSearch ? (
								<p
									role="status"
									className="flex items-center gap-2 py-8 text-muted-foreground"
								>
									<Loader2
										className="h-4 w-4 animate-spin"
										aria-hidden="true"
									/>
									Loading conversations…
								</p>
							) : query.isError ? (
								<div role="alert" className="space-y-3 py-8">
									<p>Could not load your history. Please try again.</p>
									<Button
										variant="outline"
										onClick={() => void query.refetch()}
										disabled={query.isFetching}
									>
										Retry
									</Button>
								</div>
							) : groups.length === 0 ? (
								<p role="status" className="py-8 text-muted-foreground">
									{debouncedSearch
										? 'No conversations match your search.'
										: 'No saved conversations yet.'}
								</p>
							) : (
								groups.map(([label, conversations]) => (
									<section key={label} aria-label={label} className="mb-5">
										<h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
											{label}
										</h3>
										<ul className="space-y-1">
											{conversations.map((conversation) => (
												<li key={conversation.id}>
													<button
														type="button"
														className="flex w-full items-start gap-3 rounded-lg p-3 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
														onClick={() => {
															router.replace(
																`/chat?c=${encodeURIComponent(conversation.id)}`,
																{ scroll: false }
															)
															onOpenChange(false)
														}}
													>
														<MessageSquare
															className="mt-1 h-4 w-4 shrink-0 text-muted-foreground"
															aria-hidden="true"
														/>
														<span className="min-w-0 flex-1">
															<span className="flex items-center gap-2">
																<span className="truncate font-medium">
																	{conversation.title}
																</span>
																{conversation.isPinned && (
																	<Pin
																		className="h-3 w-3 shrink-0"
																		aria-label="Pinned"
																	/>
																)}
															</span>
															<span className="mt-1 block truncate text-sm text-muted-foreground">
																{conversationHistoryPreview(
																	conversation.lastMessage?.content
																)}
															</span>
															<span className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
																{conversation.collection && (
																	<span>{conversation.collection.name}</span>
																)}
																<time dateTime={conversation.updatedAt}>
																	{new Date(
																		conversation.updatedAt
																	).toLocaleString()}
																</time>
															</span>
														</span>
													</button>
												</li>
											))}
										</ul>
									</section>
								))
							)}
						</div>
						{pagination && pagination.totalPages > 0 && (
							<div className="flex items-center justify-between gap-2 border-t border-border px-6 py-4">
								<Button
									variant="outline"
									size="sm"
									disabled={page <= 1 || isBusy}
									onClick={() => setPage((current) => current - 1)}
								>
									Previous
								</Button>
								<span
									aria-live="polite"
									className="text-sm text-muted-foreground"
								>
									Page {pagination.page} of {pagination.totalPages}
								</span>
								<Button
									variant="outline"
									size="sm"
									disabled={!pagination.hasMore || isBusy}
									onClick={() => setPage((current) => current + 1)}
								>
									Next
								</Button>
							</div>
						)}
					</>
				)}
			</DialogContent>
		</Dialog>
	)
}
