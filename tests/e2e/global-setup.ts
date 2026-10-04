import { execFileSync } from "node:child_process";
import { assertDisposableDatabase, e2eEnvironment } from "./environment";

export default function globalSetup() {
	assertDisposableDatabase();
	execFileSync(
		process.execPath,
		["node_modules/prisma/build/index.js", "db", "push"],
		{
			env: { ...process.env, ...e2eEnvironment },
			stdio: "inherit",
		}
	);
}
