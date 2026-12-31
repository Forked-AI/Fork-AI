const FALLBACK_SITE_URL = "https://fork-ai-cfya.vercel.app";

function normalizeSiteUrl(value: string | undefined): string {
	const candidate = value?.trim() || FALLBACK_SITE_URL;

	try {
		const url = new URL(candidate);
		if (
			(url.protocol !== "http:" && url.protocol !== "https:") ||
			url.username ||
			url.password
		) {
			return FALLBACK_SITE_URL;
		}
		return url.origin;
	} catch {
		return FALLBACK_SITE_URL;
	}
}

export const SITE_NAME = "ForkAI";
export const SITE_URL = normalizeSiteUrl(process.env.NEXT_PUBLIC_BASE_URL);

export function absoluteSiteUrl(path = "/"): string {
	return new URL(path, `${SITE_URL}/`).toString();
}
