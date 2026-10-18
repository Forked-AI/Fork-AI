import { defineConfig } from "@playwright/test";
import { e2eEnvironment } from "./environment";
const production = process.env.QA_PRODUCTION === "true";
const baseURL = production ? "http://localhost:3108" : "http://localhost:3117";

export default defineConfig({
	testDir: ".",
	testMatch: "qa-fixes.spec.ts",
	workers: 1,
	timeout: 60000,
	reporter: [
		["list"],
		["json", { outputFile: "../../output/qa-fixes/browser-results.json" }],
	],
	outputDir: "../../output/playwright/qa-fixes",
	use: {
		baseURL,
		screenshot: "only-on-failure",
		trace: "retain-on-failure",
		reducedMotion: "reduce",
	},
	webServer: {
		cwd: "../..",
		command: `node node_modules/next/dist/bin/next ${production ? "start" : "dev"} --port ${new URL(baseURL).port}`,
		url: `${baseURL}/chat`,
		timeout: 120000,
		env: {
			...e2eEnvironment,
			NEXT_DIST_DIR:
				process.env.QA_PRODUCTION === "true"
					? ".next-build-qa-production"
					: ".next-build-qa-fixes",
			BETTER_AUTH_URL: baseURL,
			NEXT_PUBLIC_BASE_URL: baseURL,
			NEXT_PUBLIC_BETTER_AUTH_URL: baseURL,
		},
	},
});
