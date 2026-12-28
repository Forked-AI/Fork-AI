import { build } from 'esbuild';
import sharp from 'sharp';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { resolveAppOrigin } from '../src/policy.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = path.join(root, 'dist');
const origin = resolveAppOrigin(
	process.env.FORKAI_DESKTOP_URL || 'https://forkai.tech',
	true
);
await mkdir(destination, { recursive: true });
await build({
	entryPoints: [path.join(root, 'src', 'main.mjs')],
	outfile: path.join(destination, 'main.cjs'),
	bundle: true,
	platform: 'node',
	format: 'cjs',
	target: 'node22',
	external: ['electron'],
	define: { __FORKAI_DESKTOP_ORIGIN__: JSON.stringify(origin) },
});
for (const file of ['preload.cjs', 'recovery.html', 'recovery.js']) {
	await copyFile(path.join(root, 'src', file), path.join(destination, file));
}

// Reuse the existing brand asset rather than introducing a second logo.
const svg = await readFile(path.join(root, 'assets', 'icon.svg'), 'utf8');
const embeddedPng = svg.match(/href="data:image\/png;base64,([^"]+)"/);
const source = embeddedPng
	? Buffer.from(embeddedPng[1], 'base64')
	: Buffer.from(svg);
await sharp(source)
	.resize(512, 512, { fit: 'contain', background: '#0c1110' })
	.png()
	.toFile(path.join(destination, 'icon.png'));
// Only deliberately public configuration belongs in the distributable.
await writeFile(
	path.join(destination, 'app-config.json'),
	JSON.stringify({ origin }, null, 2)
);
process.stdout.write(`Desktop app built for ${origin}\n`);
