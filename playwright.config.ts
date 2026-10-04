import { defineConfig } from "@playwright/test";
import { e2eBaseUrl, e2eEnvironment } from "./tests/e2e/environment";

export default defineConfig({
	testDir: "./tests/e2e",
	globalSetup: "./tests/e2e/global-setup.ts",
	fullyParallel: true,
	workers: 2,
	forbidOnly: Boolean(process.env.CI),
	retries: 0,
	timeout: 45000,
	expect: { timeout: 10000 },
	reporter: [["list"], ["html", { open: "never" }]],
	use: {
		baseURL: e2eBaseUrl,
		extraHTTPHeaders: { Origin: e2eBaseUrl },
		trace: "retain-on-failure",
		screenshot: "only-on-failure",
		reducedMotion: "reduce",
	},
	projects: [
		{
			name: "desktop",
			use: {
				browserName: "chromium",
				viewport: { width: 1440, height: 900 },
			},
		},
		{
			name: "mobile",
			use: {
				browserName: "chromium",
				viewport: { width: 390, height: 844 },
				isMobile: true,
				hasTouch: true,
			},
		},
	],
	webServer: {
		command: `node node_modules/next/dist/bin/next ${process.env.E2E_DEV ? "dev" : "start"} --port ${new URL(e2eBaseUrl).port}`,
		url: e2eBaseUrl,
		reuseExistingServer: false,
		timeout: 120000,
		env: {
			...e2eEnvironment,
			...(process.env.E2E_DEV
				? { NEXT_DIST_DIR: ".next-build-e2e" }
				: {}),
		},
	},
});
