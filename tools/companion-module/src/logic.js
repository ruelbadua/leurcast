/**
 * What each button does and how it lights up, as plain data and functions (no Companion code), so it can be tested against a
 * real LeurCast web server. src/main.js turns these into Companion actions, feedbacks, variables and presets.
 */

/** Short address for each action, built from its options. Returns null when an option is missing. */
export const ACTIONS = {
	next: { name: 'Next slide', path: () => 'next' },
	previous: { name: 'Previous slide', path: () => 'previous' },
	item_next: { name: 'Next service item', path: () => 'item/next' },
	item_previous: { name: 'Previous service item', path: () => 'item/previous' },
	black: { name: 'Black screen', options: ['state'], path: (o) => `black/${o.state ?? 'toggle'}` },
	freeze: { name: 'Freeze', options: ['state'], path: (o) => `freeze/${o.state ?? 'toggle'}` },
	clear: { name: 'Clear', options: ['what'], path: (o) => `clear/${o.what ?? 'text'}` },
	hide_overlays: { name: 'Hide messages, props and timers', path: () => 'hide-overlays' },
	macro: {
		name: 'Run a macro',
		options: ['macro'],
		path: (o) => (o.macro ? `macro/${encodeURIComponent(o.macro)}` : null),
	},
	timer: {
		name: 'Timer',
		options: ['timer', 'timerOp'],
		path: (o) => (o.timer ? `timer/${encodeURIComponent(o.timer)}/${o.timerOp ?? 'start'}` : null),
	},
	message: {
		name: 'Message',
		options: ['message', 'messageOp'],
		path: (o) => (o.message ? `message/${encodeURIComponent(o.message)}/${o.messageOp ?? 'show'}` : null),
	},
	prop: {
		name: 'Prop',
		options: ['prop', 'propOp'],
		path: (o) => (o.prop ? `prop/${encodeURIComponent(o.prop)}/${o.propOp ?? 'toggle'}` : null),
	},
	stage_layout: {
		name: 'Stage display layout',
		options: ['layout'],
		path: (o) => (o.layout ? `stage-layout/${encodeURIComponent(o.layout)}` : null),
	},
	audio: { name: 'Background audio', options: ['audioOp'], path: (o) => `audio/${o.audioOp ?? 'pause'}` },
	scripture: {
		name: 'Bible passage',
		options: ['reference', 'version'],
		path: (o) =>
			o.reference
				? `scripture?ref=${encodeURIComponent(String(o.reference))}&version=${encodeURIComponent(String(o.version ?? ''))}`
				: null,
	},
	stream: { name: 'Stream', options: ['onOff'], path: (o) => `stream/${o.onOff ?? 'start'}` },
	record: { name: 'Recording', options: ['onOff'], path: (o) => `record/${o.onOff ?? 'start'}` },
	// LeurCast round 144: what the stream shows (the stream, the feed for OBS and vMix and the recording), apart from the audience screen.
	stream_content: {
		name: 'What the stream shows',
		options: ['streamOp'],
		path: (o) => `stream-content/${o.streamOp ?? 'follow'}`,
	},
	// LeurCast round 145: a pre-service scene on the stream (countdown, promo video, announcements, round and round).
	stream_scene: {
		name: 'Play a pre-service scene on the stream',
		options: ['streamScene'],
		path: (o) => (o.streamScene ? `stream-scene/${encodeURIComponent(String(o.streamScene))}` : null),
	},
	// LeurCast round 147: a saved stream layout on the stream (background, the program in a box, logo and words), or the layout off.
	stream_layout: {
		name: 'Use a stream layout',
		options: ['streamLayout'],
		path: (o) => `stream-layout/${o.streamLayout ? encodeURIComponent(String(o.streamLayout)) : 'off'}`,
	},
	// LeurCast 1.x (round 59): vMix and OBS, when LeurCast is linked to them (Phone, OBS and vMix in LeurCast).
	vmix: { name: 'vMix', options: ['vmixOp'], path: (o) => `vmix/${o.vmixOp ?? 'overlay-toggle'}` },
	obs: { name: 'OBS', options: ['obsOp'], path: (o) => `obs/${o.obsOp ?? 'source-toggle'}` },
	obs_scene: {
		name: 'OBS scene',
		options: ['obsScene', 'obsSceneTarget'],
		path: (o) =>
			o.obsScene
				? `obs/${o.obsSceneTarget === 'preview' ? 'preview' : 'scene'}/${encodeURIComponent(String(o.obsScene))}`
				: null,
	},
}

/** Whether a button with this feedback should light up, given LeurCast's status. */
export const FEEDBACKS = {
	black: { name: 'Black screen is on', test: (s) => !!s?.live.black },
	frozen: { name: 'Screen is frozen', test: (s) => !!s?.live.frozen },
	text_cleared: { name: 'Words are cleared', test: (s) => !!s?.live.textCleared },
	live: { name: 'Something is live', test: (s) => !!s?.live.hasLive },
	streaming: { name: 'Stream is live', test: (s) => s?.stream === 'live' },
	stream_trouble: {
		name: 'Stream is reconnecting or failed',
		test: (s) => s?.stream === 'reconnecting' || s?.stream === 'error',
	},
	recording: { name: 'Recording', test: (s) => s?.record === 'recording' },
	timer_running: {
		name: 'Timer is running',
		options: ['timer'],
		test: (s, o) => !!s?.timers.find((t) => t.id === o.timer)?.running,
	},
	message_showing: {
		name: 'Message is showing',
		options: ['message'],
		test: (s, o) => !!s?.messages.find((m) => m.id === o.message)?.showing,
	},
	prop_showing: {
		name: 'Prop is showing',
		options: ['prop'],
		test: (s, o) => !!s?.props.find((p) => p.id === o.prop)?.showing,
	},
	stage_layout_active: {
		name: 'Stage layout is active',
		options: ['layout'],
		test: (s, o) => !!s?.stageLayouts.find((l) => l.id === o.layout)?.active,
	},
	audio_playing: { name: 'Background audio is playing', test: (s) => s?.audio.status === 'playing' },
	stream_follows: {
		name: 'Stream follows the audience screen',
		test: (s) => !!s?.streamContent && s.streamContent.mode === 'follow',
	},
	stream_own: { name: 'Stream shows its own content', test: (s) => s?.streamContent?.mode === 'own' },
	stream_black: { name: 'Stream is black (its own content)', test: (s) => !!s?.streamContent?.black },
	stream_video_playing: {
		name: "Stream's own video is playing",
		test: (s) => !!s?.streamContent?.video?.playing,
	},
	stream_video_loop: { name: "Stream's own video loops", test: (s) => !!s?.streamContent?.video?.loop },
	stream_countdown: { name: 'Stream shows the countdown screen (its own)', test: (s) => !!s?.streamContent?.countdown },
	stream_scene_playing: {
		name: 'A pre-service scene plays on the stream',
		options: ['streamScene'],
		test: (s, o) => !!s?.streamContent?.scene && (!o?.streamScene || s.streamContent.scene.id === o.streamScene),
	},
	stream_layout_on: {
		name: 'A stream layout is on the stream',
		options: ['streamLayout'],
		test: (s, o) => (o?.streamLayout ? s?.streamContent?.layout === o.streamLayout : !!s?.streamContent?.layout),
	},
	vmix_connected: { name: 'vMix is connected', test: (s) => !!s?.vmix?.connected },
	vmix_overlay: { name: 'vMix: LeurCast overlay is on', test: (s) => !!s?.vmix?.overlayOn },
	vmix_program: { name: 'vMix: LeurCast is on program', test: (s) => !!s?.vmix?.onProgram },
	vmix_preview: { name: 'vMix: LeurCast is in preview', test: (s) => !!s?.vmix?.onPreview },
	vmix_fade_to_black: { name: 'vMix: faded to black', test: (s) => !!s?.vmix?.fadeToBlack },
	vmix_streaming: { name: 'vMix is streaming', test: (s) => !!s?.vmix?.streaming },
	vmix_recording: { name: 'vMix is recording', test: (s) => !!s?.vmix?.recording },
	obs_connected: { name: 'OBS is connected', test: (s) => !!s?.obs?.connected },
	obs_source_on: { name: 'OBS: LeurCast source is showing', test: (s) => !!s?.obs?.sourceOn },
	obs_scene_program: {
		name: 'OBS: scene is on program',
		options: ['obsScene'],
		test: (s, o) => !!s?.obs && s.obs.program === o.obsScene,
	},
	obs_scene_preview: {
		name: 'OBS: scene is in preview (Studio Mode)',
		options: ['obsScene'],
		test: (s, o) => !!s?.obs?.studioMode && s.obs.preview === o.obsScene,
	},
	obs_streaming: { name: 'OBS is streaming', test: (s) => !!s?.obs?.streaming },
	obs_recording: { name: 'OBS is recording', test: (s) => !!s?.obs?.recording },
}

/** Companion variables ($(leurcast:title) and so on) and their values from a status. */
export const VARIABLES = {
	title: 'Live item title',
	section: 'Live section (Verse 1, Chorus…)',
	position: 'Slide position (3 / 12)',
	current: 'Words on screen now',
	next: 'Words of the next slide',
	stream: 'Stream state',
	record: 'Recording state',
	audio_track: 'Background audio track',
	stream_content: 'What the stream shows (Follows audience, or its own content)',
	stream_video: "The stream's own video (name)",
	stream_video_time: "The stream's own video: time (0:12 / 3:40)",
	stream_scene: 'The pre-service scene on the stream, and where it is (Welcome 2/5)',
	stream_layout: 'The stream layout in use (Off when none)',
	vmix_program: 'vMix program input',
	vmix_preview: 'vMix preview input',
	obs_program: 'OBS program scene',
	obs_preview: 'OBS preview scene (Studio Mode)',
}

const clock = (ms) => {
	const t = Math.floor((ms ?? 0) / 1000)
	return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

const one = (text, n = 60) => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

export function variableValues(s) {
	const values = {
		title: one(s?.live.title),
		section: one(s?.live.section),
		position: one(s?.live.position),
		current: one(s?.live.current, 120),
		next: one(s?.live.next, 120),
		stream: s?.stream ?? '',
		record: s?.record ?? '',
		audio_track: one(s?.audio.track),
		stream_content: !s?.streamContent
			? ''
			: s.streamContent.mode === 'follow'
				? 'Follows audience'
				: s.streamContent.black
					? 'Black'
					: one(s.streamContent.label),
		stream_video: one(s?.streamContent?.video?.title),
		stream_video_time: s?.streamContent?.video
			? `${clock(s.streamContent.video.positionMs)} / ${s.streamContent.video.durationMs > 0 ? clock(s.streamContent.video.durationMs) : '?'}`
			: '',
		stream_scene: s?.streamContent?.scene ? one(`${s.streamContent.scene.name} ${s.streamContent.scene.step}/${s.streamContent.scene.steps}`) : '',
		stream_layout: !s?.streamContent ? '' : one((s.streamContent.layouts ?? []).find((x) => x.id === s.streamContent.layout)?.name ?? 'Off'),
		vmix_program: one(s?.vmix?.program),
		vmix_preview: one(s?.vmix?.preview),
		obs_program: one(s?.obs?.program),
		obs_preview: one(s?.obs?.preview),
	}
	// One variable per timer, by id: $(leurcast:timer_<id>) shows "4:32".
	for (const t of s?.timers ?? []) values[`timer_${safeId(t.id)}`] = t.text
	return values
}

export function timerVariables(s) {
	const defs = {}
	for (const t of s?.timers ?? []) defs[`timer_${safeId(t.id)}`] = { name: `Timer: ${t.name}` }
	return defs
}

/** Companion variable ids allow letters, digits, - and _. */
export const safeId = (id) =>
	String(id)
		.replace(/[^\w-]/g, '_')
		.slice(0, 60)

/** Dropdown choices for the things a status names, so a button can be set up by picking from a list. */
export function choices(s) {
	const of = (list) => (list ?? []).map((x) => ({ id: x.id, label: x.name || x.id }))
	return {
		macro: of(s?.macros),
		timer: of(s?.timers),
		message: of(s?.messages),
		prop: of(s?.props),
		layout: of(s?.stageLayouts),
		obsScene: (s?.obs?.scenes ?? []).map((n) => ({ id: n, label: n })),
		streamScene: of(s?.streamContent?.scenes),
		streamLayout: of(s?.streamContent?.layouts),
	}
}

/** The ids Companion should see as a change of lists (a new macro, a renamed timer): rebuild the definitions then. */
export function listsKey(s) {
	const c = choices(s)
	// vMix and OBS buttons appear once LeurCast reports them
	return JSON.stringify([c.macro, c.timer, c.message, c.prop, c.layout, c.obsScene, c.streamScene, c.streamLayout, !!s?.vmix, !!s?.obs, !!s?.streamContent])
}

/** A valid host and port, and a 32-character key, or the reason the settings are not usable yet. */
export function checkConfig(cfg) {
	const host = String(cfg?.host ?? '').trim()
	const port = Number(cfg?.port)
	const key = String(cfg?.key ?? '').trim()
	if (!host) return 'Type the address of the LeurCast computer.'
	if (!Number.isInteger(port) || port < 1 || port > 65535)
		return 'The port is a number between 1 and 65535 (LeurCast shows it under Remote › Phone and OBS).'
	if (!/^[0-9a-f]{32}$/i.test(key)) return 'Paste the Control API key from LeurCast (32 letters and digits).'
	return null
}
