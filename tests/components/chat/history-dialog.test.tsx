import { HistoryDialog } from '@/components/chat/history-dialog'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
	user: { id: 'alice' } as { id: string } | null,
	organizationId: null as string | null,
	replace: vi.fn(),
}))
vi.mock('@/contexts/auth-context', () => ({
	useAuth: () => ({
		user: state.user,
		session: { activeOrganizationId: state.organizationId },
		isLoading: false,
	}),
}))
vi.mock('next/navigation', () => ({
	useRouter: () => ({ replace: state.replace }),
}))
const fixture = (id = 'one', title = 'Roadmap') => ({
	id,
	title,
	isPinned: true,
	pinnedAt: null,
	lastMessage: {
		id: 'm',
		role: 'user',
		content: 'Planning the launch',
		createdAt: new Date().toISOString(),
	},
	collection: { id: 'collection', name: 'Work', color: '#ffffff' },
	messageCount: 1,
	createdAt: new Date().toISOString(),
	updatedAt: new Date().toISOString(),
})
function response(conversations = [fixture()], page = 1, totalPages = 2) {
	return {
		conversations,
		pagination: {
			page,
			totalPages,
			total: 21,
			limit: 20,
			hasMore: page < totalPages,
		},
	}
}
function setup(open = true) {
	const onOpenChange = vi.fn()
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	})
	const view = render(
		<QueryClientProvider client={client}>
			<HistoryDialog open={open} onOpenChange={onOpenChange} />
		</QueryClientProvider>
	)
	return {
		...view,
		onOpenChange,
		client,
		change: (nextOpen: boolean) =>
			view.rerender(
				<QueryClientProvider client={client}>
					<HistoryDialog open={nextOpen} onOpenChange={onOpenChange} />
				</QueryClientProvider>
			),
	}
}
beforeEach(() => {
	state.user = { id: 'alice' }
	state.organizationId = null
	state.replace.mockReset()
	vi.stubGlobal(
		'fetch',
		vi.fn().mockResolvedValue({ ok: true, json: async () => response() })
	)
})
afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
})
describe('History', () => {
	it('fetches only while open and authenticated; guests receive a sign-in prompt', async () => {
		const view = setup(false)
		expect(fetch).not.toHaveBeenCalled()
		state.user = null
		view.change(true)
		expect(
			screen.getByText('Sign in to browse your saved conversations.')
		).toBeInTheDocument()
		expect(fetch).not.toHaveBeenCalled()
	})
	it('shows activity, preview and collection, then reopens through the loader route', async () => {
		const view = setup()
		const row = await screen.findByRole('button', { name: /Roadmap/ })
		expect(screen.getByRole('region', { name: 'Today' })).toBeInTheDocument()
		expect(screen.getByText('Work')).toBeInTheDocument()
		expect(screen.getByText('Planning the launch')).toBeInTheDocument()
		fireEvent.click(row)
		expect(state.replace).toHaveBeenCalledWith('/chat?c=one', { scroll: false })
		expect(view.onOpenChange).toHaveBeenCalledWith(false)
	})
	it('paginates and debounces title/content searches for 300 ms, resetting the page', async () => {
		vi.mocked(fetch).mockImplementation(async (input) => {
			const params = new URL(String(input), 'http://localhost').searchParams
			return {
				ok: true,
				json: async () => response([fixture()], Number(params.get('page'))),
			} as Response
		})
		setup()
		await screen.findByText('Page 1 of 2')
		fireEvent.click(screen.getByRole('button', { name: /^Next$/ }))
		await screen.findByText('Page 2 of 2')
		vi.useFakeTimers()
		fireEvent.change(screen.getByRole('textbox', { name: 'Search history' }), {
			target: { value: 'launch' },
		})
		const count = vi.mocked(fetch).mock.calls.length
		await act(async () => {
			vi.advanceTimersByTime(299)
		})
		expect(fetch).toHaveBeenCalledTimes(count)
		await act(async () => {
			vi.advanceTimersByTime(1)
		})
		vi.useRealTimers()
		await waitFor(() =>
			expect(String(vi.mocked(fetch).mock.calls.at(-1)?.[0])).toBe(
				'/api/conversations?page=1&limit=20&search=launch'
			)
		)
	})
	it('has distinct empty, no-results and recoverable error states', async () => {
		vi.mocked(fetch).mockResolvedValueOnce({
			ok: false,
			json: async () => ({ error: 'Unavailable' }),
		} as Response)
		setup()
		await screen.findByRole('alert')
		fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
		await screen.findByText('Roadmap')
		vi.mocked(fetch).mockResolvedValue({
			ok: true,
			json: async () => response([], 1, 0),
		} as Response)
		fireEvent.change(screen.getByRole('textbox'), {
			target: { value: 'unknown' },
		})
		await screen.findByText('No conversations match your search.')
		fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } })
		await screen.findByText('No saved conversations yet.')
	})
	it('resets search/page and never reuses cached rows across users or workspaces', async () => {
		const view = setup()
		await screen.findByText('Roadmap')
		fireEvent.change(screen.getByRole('textbox'), {
			target: { value: 'secret' },
		})
		await waitFor(() =>
			expect(String(vi.mocked(fetch).mock.calls.at(-1)?.[0])).toContain(
				'search=secret'
			)
		)
		vi.mocked(fetch).mockResolvedValue({
			ok: true,
			json: async () => response([fixture('two', 'Workspace B')]),
		} as Response)
		state.organizationId = 'org-b'
		view.change(true)
		expect(screen.getByRole('textbox')).toHaveValue('')
		expect(screen.queryByText('Roadmap')).not.toBeInTheDocument()
		await screen.findByText('Workspace B')
		state.user = { id: 'bob' }
		vi.mocked(fetch).mockResolvedValue({
			ok: true,
			json: async () => response([], 1, 0),
		} as Response)
		view.change(true)
		expect(screen.queryByText('Workspace B')).not.toBeInTheDocument()
		await screen.findByText('No saved conversations yet.')
	})
})
