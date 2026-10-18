'use client'

import { AuroraBackground } from '@/components/ui/aurora-background'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authClient } from '@/lib/auth-client'
import { buildPreservedNextQuery } from '@/lib/auth-redirect'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'

export function PasswordRecoveryForm({ mode }: { mode: 'request' | 'reset' }) {
	const searchParams = useSearchParams()
	const preservedNextQuery = buildPreservedNextQuery(searchParams.get('next'))
	const token = searchParams.get('token')
	const isReset = mode === 'reset'
	const invalidLink = isReset && (!token || Boolean(searchParams.get('error')))
	const [email, setEmail] = useState('')
	const [password, setPassword] = useState('')
	const [confirmPassword, setConfirmPassword] = useState('')
	const [isLoading, setIsLoading] = useState(false)
	const [isSuccess, setIsSuccess] = useState(false)
	const [error, setError] = useState('')

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		setError('')
		if (invalidLink) return
		const normalizedEmail = email.trim().toLowerCase()
		if (!isReset && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
			setError('Enter a valid email address.')
			return
		}
		if (isReset && (password.length < 8 || password.length > 128)) {
			setError('Password must be between 8 and 128 characters.')
			return
		}
		if (isReset && password !== confirmPassword) {
			setError('Passwords do not match.')
			return
		}
		setIsLoading(true)
		try {
			const result = isReset
				? await authClient.resetPassword({
						newPassword: password,
						token: token!,
					})
				: await authClient.requestPasswordReset({
						email: normalizedEmail,
						redirectTo: `${window.location.origin}/reset-password${preservedNextQuery}`,
					})
			if (result.error) {
				setError(
					result.error.code === 'INVALID_TOKEN'
						? 'This reset link is invalid or has expired. Request a new link.'
						: result.error.message ||
								'Unable to reset your password. Please try again.'
				)
				return
			}
			setIsSuccess(true)
			setPassword('')
			setConfirmPassword('')
		} catch {
			setError('Unable to reach the password-reset service. Please try again.')
		} finally {
			setIsLoading(false)
		}
	}

	return (
		<AuroraBackground className="min-h-screen w-full">
			<div className="min-h-screen w-full flex items-center justify-center p-4 pt-20">
				<div className="w-full max-w-md z-10">
					<h1 className="text-4xl font-bold text-white text-center mb-2 tracking-tight">
						{isReset ? 'Reset your password' : 'Forgot your password?'}
					</h1>
					<p className="text-muted-foreground text-center mb-8">
						{isReset
							? 'Choose a new password for your account.'
							: 'Enter your email to receive a password-reset link.'}
					</p>
					<div className="glass rounded-2xl p-8 shadow-2xl border-white/10 backdrop-blur-xl">
						{isSuccess ? (
							<p role="status" className="text-white text-center">
								{isReset
									? 'Your password has been reset. You can now sign in.'
									: 'If an account exists for this email, you will receive a password-reset link. Check your inbox and spam folder.'}
							</p>
						) : invalidLink ? (
							<p role="alert" className="text-red-400 text-center">
								This reset link is invalid or has expired. Request a new link.
							</p>
						) : (
							<form onSubmit={handleSubmit} className="space-y-6">
								{isReset ? (
									<>
										<div className="space-y-2">
											<Label htmlFor="password" className="text-white">
												New password
											</Label>
											<Input
												id="password"
												type="password"
												autoComplete="new-password"
												minLength={8}
												maxLength={128}
												value={password}
												onChange={(event) => setPassword(event.target.value)}
												required
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="confirmPassword" className="text-white">
												Confirm password
											</Label>
											<Input
												id="confirmPassword"
												type="password"
												autoComplete="new-password"
												minLength={8}
												maxLength={128}
												value={confirmPassword}
												onChange={(event) =>
													setConfirmPassword(event.target.value)
												}
												required
											/>
										</div>
									</>
								) : (
									<div className="space-y-2">
										<Label htmlFor="email" className="text-white">
											Email
										</Label>
										<Input
											id="email"
											type="email"
											autoComplete="email"
											value={email}
											onChange={(event) => setEmail(event.target.value)}
											required
										/>
									</div>
								)}
								{error && (
									<p role="alert" className="text-red-400 text-sm">
										{error}
									</p>
								)}
								<Button
									type="submit"
									disabled={isLoading}
									className="w-full bg-white text-black hover:bg-white/90 rounded-xl"
								>
									{isLoading
										? 'Please wait...'
										: isReset
											? 'Reset password'
											: 'Send reset link'}
								</Button>
							</form>
						)}
						{isReset && !isSuccess && (
							<p className="mt-4 text-center">
								<Link
									href={`/forgot-password${preservedNextQuery}`}
									className="text-white hover:underline"
								>
									Request a new reset link
								</Link>
							</p>
						)}
						<p className="mt-6 text-center">
							<Link
								href={`/login${preservedNextQuery}`}
								className="text-white hover:underline"
							>
								Back to sign in
							</Link>
						</p>
					</div>
				</div>
			</div>
		</AuroraBackground>
	)
}
