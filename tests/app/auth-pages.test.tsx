import LoginPage from '@/app/login/page'
import SignupPage from '@/app/signup/page'
import ForgotPasswordPage from '@/app/forgot-password/page'
import ResetPasswordPage from '@/app/reset-password/page'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const EMAIL_TAKEN_MESSAGE =
	'This email is already registered. Use another email or sign in.'

const mockSearchParams = vi.hoisted(() => ({
	value: new URLSearchParams(),
}))

const authClientMocks = vi.hoisted(() => ({
	signInEmail: vi.fn(),
	signInSocial: vi.fn(),
	signUpEmail: vi.fn(),
	requestPasswordReset: vi.fn(),
	resetPassword: vi.fn(),
}))

vi.mock('next/navigation', () => ({
	useSearchParams: () => mockSearchParams.value,
}))

vi.mock('next/link', () => ({
	default: ({
		href,
		children,
		prefetch: _prefetch,
		...props
	}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
		href: string
		prefetch?: boolean
	}) => (
		<a href={href} {...props}>
			{children}
		</a>
	),
}))

vi.mock('@/lib/auth-client', () => ({
	authClient: {
		requestPasswordReset: authClientMocks.requestPasswordReset,
		resetPassword: authClientMocks.resetPassword,
		signIn: {
			email: authClientMocks.signInEmail,
			social: authClientMocks.signInSocial,
		},
		signUp: {
			email: authClientMocks.signUpEmail,
		},
	},
}))

vi.mock('@/components/ui/aurora-background', () => ({
	AuroraBackground: ({
		children,
		className,
	}: {
		children: React.ReactNode
		className?: string
	}) => <div className={className}>{children}</div>,
}))

vi.mock('@/components/ui/button', () => ({
	Button: ({
		children,
		...props
	}: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
		<button {...props}>{children}</button>
	),
}))

vi.mock('@/components/ui/input', () => ({
	Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => (
		<input {...props} />
	),
}))

vi.mock('@/components/ui/label', () => ({
	Label: ({
		children,
		...props
	}: React.LabelHTMLAttributes<HTMLLabelElement>) => (
		<label {...props}>{children}</label>
	),
}))

vi.mock('@/components/ui/alert', () => ({
	Alert: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
		<div {...props}>{children}</div>
	),
	AlertTitle: ({
		children,
		...props
	}: React.HTMLAttributes<HTMLDivElement>) => <div {...props}>{children}</div>,
	AlertDescription: ({
		children,
		...props
	}: React.HTMLAttributes<HTMLDivElement>) => <div {...props}>{children}</div>,
}))

vi.mock('framer-motion', () => {
	function createMotionElement(tag: string) {
		return function MotionElement({
			children,
			variants: _variants,
			initial: _initial,
			animate: _animate,
			transition: _transition,
			whileHover: _whileHover,
			whileTap: _whileTap,
			...props
		}: Record<string, unknown> & { children?: React.ReactNode }) {
			return React.createElement(tag, props, children)
		}
	}

	return {
		motion: new Proxy(
			{},
			{
				get: (_target, property) => createMotionElement(String(property)),
			}
		),
	}
})

function createJsonResponse(status: number, body: unknown) {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			'Content-Type': 'application/json',
		},
	})
}

async function wait(ms: number) {
	await new Promise((resolve) => setTimeout(resolve, ms))
}

describe('Auth entry pages', () => {
	it('QA-006 opens stable legal sections without losing the signup form', () => {
		render(<SignupPage />)
		expect(
			screen.getByRole('link', { name: 'Terms of Service' })
		).toHaveAttribute('href', '/policy#terms')
		expect(
			screen.getByRole('link', { name: 'Privacy Policy' })
		).toHaveAttribute('href', '/policy#privacy')
		expect(
			screen.getByRole('link', { name: 'Terms of Service' })
		).toHaveAttribute('target', '_blank')
	})
	it.each([
		['login', LoginPage],
		['signup', SignupPage],
	] as const)(
		'QA-009 makes unavailable GitHub explicit on %s',
		(_name, Page) => {
			render(<Page />)
			expect(
				screen.getByRole('button', { name: 'GitHub (unavailable)' })
			).toBeDisabled()
			expect(
				screen.getByRole('button', { name: 'GitHub (unavailable)' })
			).toHaveAttribute('title', expect.stringContaining('Use Google or email'))
		}
	)
	beforeEach(() => {
		mockSearchParams.value = new URLSearchParams()
		authClientMocks.signInEmail.mockReset()
		authClientMocks.signInSocial.mockReset()
		authClientMocks.signUpEmail.mockReset()
		authClientMocks.requestPasswordReset.mockReset()
		authClientMocks.resetPassword.mockReset()
		authClientMocks.requestPasswordReset.mockResolvedValue({
			data: { status: true },
			error: null,
		})
		authClientMocks.resetPassword.mockResolvedValue({
			data: { status: true },
			error: null,
		})
		authClientMocks.signInEmail.mockResolvedValue({})
		authClientMocks.signInSocial.mockResolvedValue({})
		authClientMocks.signUpEmail.mockResolvedValue({
			data: {
				user: {
					id: 'user-1',
				},
			},
			error: null,
		})

		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(createJsonResponse(200, { available: true }))
		)
	})

	afterEach(() => {
		delete window.forkDesktop
		vi.unstubAllGlobals()
		vi.useRealTimers()
	})

	it.each([
		['login', LoginPage],
		['signup', SignupPage],
	] as const)(
		'uses the system browser for Google on desktop %s',
		async (_name, Page) => {
			const signInWithGoogle = vi.fn().mockResolvedValue(undefined)
			window.forkDesktop = { signInWithGoogle, retry: vi.fn() }
			render(<Page />)
			await userEvent
				.setup()
				.click(screen.getByRole('button', { name: 'Google' }))
			expect(signInWithGoogle).toHaveBeenCalledOnce()
			expect(authClientMocks.signInSocial).not.toHaveBeenCalled()
		}
	)

	it('passes next through login email and social sign-in, and preserves it on the signup link', async () => {
		mockSearchParams.value = new URLSearchParams({
			next: '/share/token-1?openInChat=1',
		})
		const user = userEvent.setup()

		render(<LoginPage />)

		fireEvent.change(screen.getByLabelText('Email'), {
			target: { value: 'owner@example.com' },
		})
		fireEvent.change(screen.getByLabelText('Password'), {
			target: { value: 'password123' },
		})
		const loginForm = screen
			.getByRole('button', { name: 'Sign in' })
			.closest('form')
		expect(loginForm).not.toBeNull()
		fireEvent.submit(loginForm!)

		await waitFor(() => {
			expect(authClientMocks.signInEmail).toHaveBeenCalledWith({
				email: 'owner@example.com',
				password: 'password123',
				rememberMe: false,
				callbackURL: '/share/token-1?openInChat=1',
			})
		})

		await user.click(screen.getByRole('button', { name: 'Google' }))

		expect(authClientMocks.signInSocial).toHaveBeenCalledWith({
			provider: 'google',
			callbackURL: '/share/token-1?openInChat=1',
		})
		expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute(
			'href',
			'/signup?next=%2Fshare%2Ftoken-1%3FopenInChat%3D1'
		)
	})

	it.each([
		[
			'INVALID_EMAIL_OR_PASSWORD',
			'Invalid email or password',
			'Invalid email or password. If you signed up with Google, continue with Google or use Forgot password to set a password.',
		],
		[
			'EMAIL_NOT_VERIFIED',
			'Email not verified',
			'Please verify your email before signing in. Check your inbox for a verification link.',
		],
		[
			'FAILED_TO_CREATE_SESSION',
			'Failed to create session',
			'Failed to create session',
		],
	])(
		'shows returned login errors for %s and normalizes email',
		async (code, message, expected) => {
			authClientMocks.signInEmail.mockResolvedValue({
				data: null,
				error: { code, message },
			})
			render(<LoginPage />)
			fireEvent.change(screen.getByLabelText('Email'), {
				target: { value: ' Owner@Example.com ' },
			})
			fireEvent.change(screen.getByLabelText('Password'), {
				target: { value: 'password123' },
			})
			fireEvent.submit(
				screen.getByRole('button', { name: 'Sign in' }).closest('form')!
			)
			expect(await screen.findByRole('alert')).toHaveTextContent(expected)
			expect(authClientMocks.signInEmail).toHaveBeenCalledWith(
				expect.objectContaining({ email: 'owner@example.com' })
			)
			expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
		}
	)

	it('links to password recovery and preserves the destination', () => {
		mockSearchParams.value = new URLSearchParams({
			next: '/desktop/auth?client_id=forkai',
		})
		render(<LoginPage />)
		expect(
			screen.getByRole('link', { name: 'Forgot password?' })
		).toHaveAttribute(
			'href',
			'/forgot-password?next=%2Fdesktop%2Fauth%3Fclient_id%3Dforkai'
		)
	})

	it('requests a reset link on the current origin and shows a generic confirmation', async () => {
		mockSearchParams.value = new URLSearchParams({ next: '/chat' })
		render(<ForgotPasswordPage />)
		fireEvent.change(screen.getByLabelText('Email'), {
			target: { value: ' Owner@Example.com ' },
		})
		fireEvent.submit(
			screen.getByRole('button', { name: 'Send reset link' }).closest('form')!
		)
		expect(await screen.findByRole('status')).toHaveTextContent(
			'If an account exists for this email'
		)
		expect(authClientMocks.requestPasswordReset).toHaveBeenCalledWith({
			email: 'owner@example.com',
			redirectTo: `${window.location.origin}/reset-password?next=%2Fchat`,
		})
	})

	it('shows a failed reset request instead of claiming email was sent', async () => {
		authClientMocks.requestPasswordReset.mockResolvedValue({
			error: { message: 'Failed to send email' },
		})
		render(<ForgotPasswordPage />)
		fireEvent.change(screen.getByLabelText('Email'), {
			target: { value: 'owner@example.com' },
		})
		fireEvent.submit(
			screen.getByRole('button', { name: 'Send reset link' }).closest('form')!
		)
		expect(await screen.findByRole('alert')).toHaveTextContent(
			'Failed to send email'
		)
		expect(screen.queryByRole('status')).not.toBeInTheDocument()
	})

	it.each(['', 'error=INVALID_TOKEN', 'token=expired&error=INVALID_TOKEN'])(
		'blocks reset forms for invalid links: %s',
		(query) => {
			mockSearchParams.value = new URLSearchParams(query)
			render(<ResetPasswordPage />)
			expect(screen.getByRole('alert')).toHaveTextContent(
				'invalid or has expired'
			)
			expect(
				screen.queryByRole('button', { name: 'Reset password' })
			).not.toBeInTheDocument()
			expect(authClientMocks.resetPassword).not.toHaveBeenCalled()
		}
	)

	it('validates matching passwords, submits the reset token, and preserves next', async () => {
		mockSearchParams.value = new URLSearchParams({
			token: 'test-reset-token',
			next: '/chat',
		})
		render(<ResetPasswordPage />)
		fireEvent.change(screen.getByLabelText('New password'), {
			target: { value: 'new-password123' },
		})
		fireEvent.change(screen.getByLabelText('Confirm password'), {
			target: { value: 'different-password' },
		})
		fireEvent.submit(
			screen.getByRole('button', { name: 'Reset password' }).closest('form')!
		)
		expect(screen.getByRole('alert')).toHaveTextContent(
			'Passwords do not match'
		)
		expect(authClientMocks.resetPassword).not.toHaveBeenCalled()
		fireEvent.change(screen.getByLabelText('Confirm password'), {
			target: { value: 'new-password123' },
		})
		fireEvent.submit(
			screen.getByRole('button', { name: 'Reset password' }).closest('form')!
		)
		expect(await screen.findByRole('status')).toHaveTextContent(
			'Your password has been reset'
		)
		expect(authClientMocks.resetPassword).toHaveBeenCalledWith({
			newPassword: 'new-password123',
			token: 'test-reset-token',
		})
		expect(
			screen.getByRole('link', { name: 'Back to sign in' })
		).toHaveAttribute('href', '/login?next=%2Fchat')
	})

	it('reports tokens rejected by the reset endpoint', async () => {
		mockSearchParams.value = new URLSearchParams({ token: 'expired-token' })
		authClientMocks.resetPassword.mockResolvedValue({
			error: { code: 'INVALID_TOKEN', message: 'Invalid token' },
		})
		render(<ResetPasswordPage />)
		fireEvent.change(screen.getByLabelText('New password'), {
			target: { value: 'new-password123' },
		})
		fireEvent.change(screen.getByLabelText('Confirm password'), {
			target: { value: 'new-password123' },
		})
		fireEvent.submit(
			screen.getByRole('button', { name: 'Reset password' }).closest('form')!
		)
		expect(await screen.findByRole('alert')).toHaveTextContent(
			'invalid or has expired'
		)
		expect(screen.queryByRole('status')).not.toBeInTheDocument()
	})

	it('passes next through signup email and social sign-up, normalizes email, and preserves it on the login link', async () => {
		mockSearchParams.value = new URLSearchParams({
			next: '/share/token-2?openInChat=1',
		})
		const user = userEvent.setup()

		render(<SignupPage />)

		await user.click(screen.getByRole('button', { name: 'Google' }))

		expect(authClientMocks.signInSocial).toHaveBeenCalledWith({
			provider: 'google',
			callbackURL: '/share/token-2?openInChat=1',
		})

		fireEvent.change(screen.getByLabelText('Full Name'), {
			target: { value: ' Viewer User ' },
		})
		fireEvent.change(screen.getByLabelText('Email'), {
			target: { value: ' Viewer@Example.com ' },
		})
		fireEvent.change(screen.getByLabelText('Password'), {
			target: { value: 'password123' },
		})
		fireEvent.change(screen.getByLabelText('Confirm Password'), {
			target: { value: 'password123' },
		})

		const signupForm = screen
			.getByRole('button', { name: 'Create account' })
			.closest('form')
		expect(signupForm).not.toBeNull()
		fireEvent.submit(signupForm!)

		await waitFor(() => {
			expect(authClientMocks.signUpEmail).toHaveBeenCalledWith({
				name: 'Viewer User',
				email: 'viewer@example.com',
				password: 'password123',
				callbackURL: '/share/token-2?openInChat=1',
			})
		})

		expect(
			screen.getByText(
				'Account created. Check viewer@example.com for a verification email before signing in.'
			)
		).toBeInTheDocument()
		expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
			'href',
			'/login?next=%2Fshare%2Ftoken-2%3FopenInChat%3D1'
		)
	})

	it('blocks submit and shows an inline error when passwords do not match', () => {
		render(<SignupPage />)

		fireEvent.change(screen.getByLabelText('Full Name'), {
			target: { value: 'Viewer User' },
		})
		fireEvent.change(screen.getByLabelText('Email'), {
			target: { value: 'viewer@example.com' },
		})
		fireEvent.change(screen.getByLabelText('Password'), {
			target: { value: 'password123' },
		})
		fireEvent.change(screen.getByLabelText('Confirm Password'), {
			target: { value: 'password456' },
		})

		const signupForm = screen
			.getByRole('button', { name: 'Create account' })
			.closest('form')
		expect(signupForm).not.toBeNull()
		fireEvent.submit(signupForm!)

		expect(screen.getByText('Passwords do not match.')).toBeInTheDocument()
		expect(authClientMocks.signUpEmail).not.toHaveBeenCalled()
	})

	it('shows live email-format validation before submit', () => {
		render(<SignupPage />)

		fireEvent.change(screen.getByLabelText('Email'), {
			target: { value: 'not-an-email' },
		})

		expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
		expect(global.fetch).not.toHaveBeenCalled()
	})

	it('debounces availability checks and renders available and taken states', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(createJsonResponse(200, { available: true }))
			.mockResolvedValueOnce(
				createJsonResponse(409, {
					available: false,
					error: EMAIL_TAKEN_MESSAGE,
				})
			)
		vi.stubGlobal('fetch', fetchMock)

		render(<SignupPage />)

		const emailInput = screen.getByLabelText('Email')

		fireEvent.change(emailInput, {
			target: { value: 'viewer@example.com' },
		})

		expect(fetchMock).not.toHaveBeenCalled()
		await wait(200)
		expect(fetchMock).not.toHaveBeenCalled()

		await waitFor(() => {
			expect(fetchMock).toHaveBeenCalledTimes(1)
		})
		expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/signup/availability')
		expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
			email: 'viewer@example.com',
		})
		expect(screen.getByText('Email is available.')).toBeInTheDocument()

		fireEvent.change(screen.getByLabelText('Email'), {
			target: { value: 'taken@example.com' },
		})

		await waitFor(() => {
			expect(fetchMock).toHaveBeenCalledTimes(2)
		})
		await waitFor(() => {
			expect(screen.getByText(EMAIL_TAKEN_MESSAGE)).toBeInTheDocument()
		})
	})

	it('prevents signup when availability says the email is taken', async () => {
		vi.useFakeTimers()

		const fetchMock = vi.fn().mockResolvedValue(
			createJsonResponse(409, {
				available: false,
				error: EMAIL_TAKEN_MESSAGE,
			})
		)
		vi.stubGlobal('fetch', fetchMock)

		render(<SignupPage />)

		fireEvent.change(screen.getByLabelText('Full Name'), {
			target: { value: 'Viewer User' },
		})
		await act(async () => {
			fireEvent.change(screen.getByLabelText('Email'), {
				target: { value: 'viewer@example.com' },
			})
			await Promise.resolve()
		})
		fireEvent.change(screen.getByLabelText('Password'), {
			target: { value: 'password123' },
		})
		fireEvent.change(screen.getByLabelText('Confirm Password'), {
			target: { value: 'password123' },
		})

		await act(async () => {
			await vi.advanceTimersByTimeAsync(350)
			await Promise.resolve()
		})

		expect(screen.getByText(EMAIL_TAKEN_MESSAGE)).toBeInTheDocument()

		const signupForm = screen
			.getByRole('button', { name: 'Create account' })
			.closest('form')
		expect(signupForm).not.toBeNull()
		fireEvent.submit(signupForm!)

		expect(authClientMocks.signUpEmail).not.toHaveBeenCalled()
		expect(fetchMock).toHaveBeenCalledTimes(1)
	})

	it('renders Better Auth submit errors from { error } responses', async () => {
		authClientMocks.signUpEmail.mockResolvedValue({
			data: null,
			error: {
				message: 'User already exists. Use another email.',
			},
		})

		render(<SignupPage />)

		fireEvent.change(screen.getByLabelText('Full Name'), {
			target: { value: 'Viewer User' },
		})
		fireEvent.change(screen.getByLabelText('Email'), {
			target: { value: 'viewer@example.com' },
		})
		fireEvent.change(screen.getByLabelText('Password'), {
			target: { value: 'password123' },
		})
		fireEvent.change(screen.getByLabelText('Confirm Password'), {
			target: { value: 'password123' },
		})

		const signupForm = screen
			.getByRole('button', { name: 'Create account' })
			.closest('form')
		expect(signupForm).not.toBeNull()
		fireEvent.submit(signupForm!)

		await waitFor(() => {
			expect(screen.getByText(EMAIL_TAKEN_MESSAGE)).toBeInTheDocument()
		})
	})

	it('renders the post-signup success state from { data } responses', async () => {
		render(<SignupPage />)

		fireEvent.change(screen.getByLabelText('Full Name'), {
			target: { value: 'Viewer User' },
		})
		fireEvent.change(screen.getByLabelText('Email'), {
			target: { value: 'viewer@example.com' },
		})
		fireEvent.change(screen.getByLabelText('Password'), {
			target: { value: 'password123' },
		})
		fireEvent.change(screen.getByLabelText('Confirm Password'), {
			target: { value: 'password123' },
		})

		const signupForm = screen
			.getByRole('button', { name: 'Create account' })
			.closest('form')
		expect(signupForm).not.toBeNull()
		fireEvent.submit(signupForm!)

		await waitFor(() => {
			expect(
				screen.getByText(
					'Account created. Check viewer@example.com for a verification email before signing in.'
				)
			).toBeInTheDocument()
		})

		expect(
			screen.queryByRole('button', { name: 'Create account' })
		).not.toBeInTheDocument()
		expect(
			screen.queryByRole('button', { name: 'Google' })
		).not.toBeInTheDocument()
	})
})
