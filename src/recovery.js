document.getElementById('retry').addEventListener('click', async () => {
	document.getElementById('status').textContent = 'Connecting…';
	await window.forkDesktop.retry();
	document.getElementById('status').textContent =
		'Still unable to connect. Please try again in a moment.';
});
