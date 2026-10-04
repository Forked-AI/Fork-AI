import nextConfig from '@/next.config.mjs'
import { describe, expect, it } from 'vitest'

describe('retired prelaunch page', () => {
	it('redirects visitors to chat with a permanent status', async () => {
		const redirects = nextConfig.redirects
		if (!redirects) throw new Error('Next redirects are not configured')

		expect(await redirects()).toContainEqual({
			source: '/prelaunch',
			destination: '/chat',
			permanent: true,
		})
	})
})
