import { homepageSchema, JsonLd } from '@/components/json-ld'
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const productionUrl = 'https://fork-ai-cfya.vercel.app'

afterEach(() => {
	vi.unstubAllEnvs()
	vi.resetModules()
})

describe('SEO foundation', () => {
	it('publishes only canonical, indexable static routes on the configured site', async () => {
		vi.stubEnv(
			'NEXT_PUBLIC_BASE_URL',
			' https://example.com/path?query=1#section '
		)
		vi.resetModules()
		const { default: sitemap } = await import('@/app/sitemap')
		const urls = sitemap().map((entry) => entry.url)

		expect(urls).toEqual([
			'https://example.com/',
			'https://example.com/branching-ai-chat',
			'https://example.com/policy',
		])
	})

	it.each([undefined, 'not a URL', 'file:///tmp/local'])(
		'falls back to the Vercel production URL for %s',
		async (configuredUrl) => {
			vi.stubEnv('NEXT_PUBLIC_BASE_URL', configuredUrl)
			vi.resetModules()
			const { absoluteSiteUrl } = await import('@/lib/site-config')

			expect(absoluteSiteUrl('/')).toBe(`${productionUrl}/`)
		}
	)

	it('keeps public content crawlable while excluding private application routes', async () => {
		vi.stubEnv('NEXT_PUBLIC_BASE_URL', undefined)
		vi.resetModules()
		const { default: robots } = await import('@/app/robots')
		const result = robots()

		expect(result.sitemap).toBe(`${productionUrl}/sitemap.xml`)
		expect(result.rules).toMatchObject({
			userAgent: '*',
			allow: '/',
			disallow: ['/admin', '/api', '/chat'],
		})
	})

	it('describes the homepage and its multi-provider product positioning', () => {
		const graph = homepageSchema['@graph']
		const types = graph.map((node) => node['@type'])
		const serialized = JSON.stringify(homepageSchema)

		expect(types).toEqual(['Organization', 'WebSite', 'WebApplication'])
		expect(graph.slice(0, 2).map((node) => node.alternateName)).toEqual([
			'Fork AI',
			'Fork AI',
		])
		expect(serialized).toMatch(/ChatGPT.*Claude.*Gemini/)
		expect(serialized).not.toMatch(/AggregateRating/)
	})

	it('escapes markup-breaking characters in JSON-LD', () => {
		const { container } = render(
			<JsonLd
				data={{
					'@context': 'https://schema.org',
					'@type': 'Thing',
					name: '</script><script>alert(1)</script>',
				}}
			/>
		)
		const script = container.querySelector('script')

		expect(script?.innerHTML).toContain('\\u003c/script>')
		expect(script?.innerHTML).not.toContain('</script><script>')
	})
})
