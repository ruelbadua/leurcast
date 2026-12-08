import { combineRgb, InstanceBase, InstanceStatus } from '@companion-module/base'
import { CueDeckClient } from './client.js'
import {
	ACTIONS,
	checkConfig,
	choices,
	FEEDBACKS,
	listsKey,
	timerVariables,
	variableValues,
	VARIABLES,
} from './logic.js'

const WHITE = combineRgb(255, 255, 255)
const BLACK = combineRgb(0, 0, 0)
const RED = combineRgb(200, 0, 0)
const AMBER = combineRgb(230, 140, 0)
const GREEN = combineRgb(0, 150, 60)
const BLUE = combineRgb(30, 90, 170)

/**
 * Option fields each action and feedback can use; dropdowns are filled from CueDeck's status.
 * @returns {Record<string, import('@companion-module/base').SomeCompanionActionInputField & import('@companion-module/base').SomeCompanionFeedbackInputField>}
 */
function fields(lists) {
	/** @type {(id: string, label: string, choices: { id: string, label: string }[], def: string, custom?: boolean) => import('@companion-module/base').CompanionInputFieldDropdown} */
	const dropdown = (id, label, choices, def, custom = false) => ({
		type: 'dropdown',
		id,
		label,
		choices,
		default: def,
		...(custom ? { allowCustom: true } : {}),
	})
	const pick = (id, label, list) => dropdown(id, label, list, list[0]?.id ?? '', true)
	/** @type {(id: string, label: string) => import('@companion-module/base').CompanionInputFieldTextInput} */
	const text = (id, label) => ({ type: 'textinput', id, label, default: '' })
	const ops = (id, label, values, def) =>
		dropdown(
			id,
			label,
			values.map((v) => ({ id: v, label: v[0].toUpperCase() + v.slice(1) })),
			def,
		)
	return {
		state: ops('state', 'Turn', ['toggle', 'on', 'off'], 'toggle'),
		what: dropdown(
			'what',
			'Clear',
			[
				{ id: 'text', label: 'Words' },
				{ id: 'background', label: 'Background' },
				{ id: 'all', label: 'Everything' },
			],
			'text',
		),
		macro: pick('macro', 'Macro', lists.macro),
		timer: pick('timer', 'Timer', lists.timer),
		timerOp: ops('timerOp', 'Do', ['start', 'pause', 'reset'], 'start'),
		message: pick('message', 'Message', lists.message),
		messageOp: ops('messageOp', 'Do', ['show', 'hide'], 'show'),
		prop: pick('prop', 'Prop', lists.prop),
		propOp: ops('propOp', 'Do', ['toggle', 'show', 'hide'], 'toggle'),
		layout: pick('layout', 'Stage layout', lists.layout),
		audioOp: dropdown(
			'audioOp',
			'Do',
			[
				{ id: 'resume', label: 'Play' },
				{ id: 'pause', label: 'Pause' },
				{ id: 'next', label: 'Next track' },
				{ id: 'previous', label: 'Previous track' },
				{ id: 'fade-out', label: 'Fade out' },
				{ id: 'stop', label: 'Stop' },
			],
			'pause',
		),
		reference: text('reference', 'Passage (e.g. John 3:16-18)'),
		version: text('version', 'Translation abbreviation (e.g. KJV)'),
		onOff: ops('onOff', 'Do', ['start', 'stop'], 'start'),
	}
}

export default class CueDeckInstance extends InstanceBase {
	/** @type {CueDeckClient | null} */
	client = null
	status = null
	lists = ''
	config = {}

	async init(config, _isFirstInit, secrets) {
		this.config = { ...config, key: secrets?.key ?? config?.key ?? '' }
		this.define()
		this.connect()
	}

	async configUpdated(config, secrets) {
		this.config = { ...config, key: secrets?.key ?? config?.key ?? '' }
		this.connect()
	}

	async destroy() {
		this.client?.stop()
		this.client = null
	}

	/** @returns {import('@companion-module/base').SomeCompanionConfigField[]} */
	getConfigFields() {
		return [
			{
				type: 'static-text',
				id: 'info',
				width: 12,
				label: 'CueDeck',
				value:
					'In CueDeck: Settings › Remote › Phone and OBS › turn on the Control API (Pro). The address, port and key are shown there.',
			},
			{ type: 'textinput', id: 'host', width: 8, label: 'CueDeck computer (IP address or name)', default: '' },
			{ type: 'number', id: 'port', width: 4, label: 'Port', default: 8080, min: 1, max: 65535, asInteger: true },
			{ type: 'secret-text', id: 'key', width: 12, label: 'Control API key', default: '' },
		]
	}

	connect() {
		this.client?.stop()
		this.client = null
		const problem = checkConfig(this.config)
		if (problem) {
			this.updateStatus(InstanceStatus.BadConfig, problem)
			return
		}
		this.client = new CueDeckClient({
			host: String(this.config.host).trim(),
			port: Number(this.config.port),
			key: String(this.config.key).trim(),
			onState: (state, detail) => {
				if (state === 'ok') this.updateStatus(InstanceStatus.Ok)
				else if (state === 'connecting') this.updateStatus(InstanceStatus.Connecting)
				else if (state === 'bad-key')
					this.updateStatus(
						InstanceStatus.AuthenticationFailure,
						detail ?? 'The Control API key was changed in CueDeck.',
					)
				else if (state === 'off')
					this.updateStatus(InstanceStatus.Disconnected, 'The Control API was turned off in CueDeck.')
				else this.updateStatus(InstanceStatus.ConnectionFailure, detail ?? null)
			},
			onStatus: (s) => this.statusChanged(s),
		})
		this.client.start()
	}

	statusChanged(s) {
		this.status = s
		const key = listsKey(s)
		if (key !== this.lists) {
			this.lists = key
			this.define()
		} // new macros, timers…: refresh the dropdowns and variables
		this.setVariableValues(variableValues(s))
		this.checkAllFeedbacks()
	}

	async run(path) {
		if (!path) {
			this.log('warn', 'This button is missing an option (pick a macro, timer, prop…)')
			return
		}
		const r = (await this.client?.do(path)) ?? { ok: false, error: 'not connected' }
		if (!r.ok) this.log('warn', `CueDeck: ${r.error ?? 'could not do that'} (${path})`)
	}

	define() {
		const f = fields(choices(this.status))
		/** @type {import('@companion-module/base').CompanionActionDefinitions} */
		const actions = {}
		for (const [id, a] of Object.entries(ACTIONS)) {
			actions[id] = {
				name: a.name,
				options: (a.options ?? []).map((o) => f[o]),
				callback: async (ev) => this.run(a.path(ev.options)),
			}
		}
		this.setActionDefinitions(actions)

		/** @type {import('@companion-module/base').CompanionFeedbackDefinitions} */
		const feedbacks = {}
		for (const [id, fb] of Object.entries(FEEDBACKS)) {
			feedbacks[id] = {
				type: 'boolean',
				name: fb.name,
				options: (fb.options ?? []).map((o) => f[o]),
				defaultStyle: {
					bgcolor:
						id === 'stream_trouble'
							? AMBER
							: id === 'streaming' || id === 'recording'
								? RED
								: id.startsWith('black')
									? RED
									: GREEN,
					color: WHITE,
				},
				callback: (ev) => fb.test(this.status, ev.options),
			}
		}
		this.setFeedbackDefinitions(feedbacks)

		const vars = {}
		for (const [id, name] of Object.entries(VARIABLES)) vars[id] = { name }
		this.setVariableDefinitions({ ...vars, ...timerVariables(this.status) })
		if (this.status) this.setVariableValues(variableValues(this.status))

		this.definePresets()
	}

	definePresets() {
		/** @returns {import('@companion-module/base').CompanionSimplePresetDefinition} */
		const button = (name, text, actionId, options, feedback, bg = BLACK) => ({
			type: 'simple',
			name,
			style: { text, size: '14', color: WHITE, bgcolor: bg },
			steps: [{ down: [{ actionId, options }], up: [] }],
			feedbacks: feedback
				? [
						{
							feedbackId: feedback,
							options: {},
							style: {
								bgcolor:
									feedback === 'black' ? RED : feedback === 'streaming' || feedback === 'recording' ? RED : GREEN,
								color: WHITE,
							},
						},
					]
				: [],
		})
		/** @type {import('@companion-module/base').CompanionPresetDefinitions} */
		const presets = {
			next: button('Next slide', 'NEXT', 'next', {}, null, BLUE),
			previous: button('Previous slide', 'BACK', 'previous', {}, null, BLUE),
			item_next: button('Next item', 'NEXT\\nITEM', 'item_next', {}),
			item_previous: button('Previous item', 'PREV\\nITEM', 'item_previous', {}),
			black: button('Black screen (lights red while black)', 'BLACK', 'black', { state: 'toggle' }, 'black'),
			freeze: button('Freeze (lights while frozen)', 'FREEZE', 'freeze', { state: 'toggle' }, 'frozen'),
			clear_text: button(
				'Clear words (lights while cleared)',
				'CLEAR\\nWORDS',
				'clear',
				{ what: 'text' },
				'text_cleared',
			),
			hide_overlays: button('Hide overlays', 'HIDE\\nOVERLAYS', 'hide_overlays', {}),
			live_words: {
				...button('What is on screen (press for next)', '$(cuedeck:section)\\n$(cuedeck:position)', 'next', {}, null),
				style: { text: '$(cuedeck:section)\\n$(cuedeck:position)', size: 'auto', color: WHITE, bgcolor: BLACK },
			},
			stream_start: button(
				'Start stream (lights red while live)',
				'STREAM\\nSTART',
				'stream',
				{ onOff: 'start' },
				'streaming',
			),
			stream_stop: button('Stop stream', 'STREAM\\nSTOP', 'stream', { onOff: 'stop' }, 'streaming'),
			record: button('Start recording (lights red while recording)', 'REC', 'record', { onOff: 'start' }, 'recording'),
			audio_pause: button('Pause background audio', 'MUSIC\\nPAUSE', 'audio', { audioOp: 'pause' }, 'audio_playing'),
			audio_fade: button(
				'Fade out background audio',
				'MUSIC\\nFADE',
				'audio',
				{ audioOp: 'fade-out' },
				'audio_playing',
			),
		}
		const c = choices(this.status)
		for (const m of c.macro)
			presets[`macro_${m.id}`] = button(`Macro: ${m.label}`, m.label.slice(0, 24), 'macro', { macro: m.id })
		for (const t of c.timer)
			presets[`timer_${t.id}`] = {
				...button(
					`Timer: ${t.label}`,
					`${t.label.slice(0, 12)}\\n$(cuedeck:timer_${t.id.replace(/[^\w-]/g, '_')})`,
					'timer',
					{ timer: t.id, timerOp: 'start' },
				),
				feedbacks: [{ feedbackId: 'timer_running', options: { timer: t.id }, style: { bgcolor: GREEN, color: WHITE } }],
			}
		for (const p of c.prop)
			presets[`prop_${p.id}`] = {
				...button(`Prop: ${p.label}`, p.label.slice(0, 24), 'prop', { prop: p.id, propOp: 'toggle' }),
				feedbacks: [{ feedbackId: 'prop_showing', options: { prop: p.id }, style: { bgcolor: GREEN, color: WHITE } }],
			}
		for (const l of c.layout)
			presets[`layout_${l.id}`] = {
				...button(`Stage: ${l.label}`, `STAGE\\n${l.label.slice(0, 16)}`, 'stage_layout', { layout: l.id }),
				feedbacks: [
					{ feedbackId: 'stage_layout_active', options: { layout: l.id }, style: { bgcolor: GREEN, color: WHITE } },
				],
			}
		const ids = (prefix) => Object.keys(presets).filter((k) => k.startsWith(prefix))
		/** @type {import('@companion-module/base').CompanionPresetSection[]} */
		const structure = [
			{
				id: 'slides',
				name: 'Slides and screen',
				definitions: [
					'next',
					'previous',
					'item_next',
					'item_previous',
					'live_words',
					'black',
					'freeze',
					'clear_text',
					'hide_overlays',
				],
			},
			{
				id: 'stream',
				name: 'Stream, recording and audio',
				definitions: ['stream_start', 'stream_stop', 'record', 'audio_pause', 'audio_fade'],
			},
			{ id: 'macros', name: 'Macros', definitions: ids('macro_') },
			{
				id: 'timers_props',
				name: 'Timers, props and stage layouts',
				definitions: [...ids('timer_'), ...ids('prop_'), ...ids('layout_')],
			},
		].filter((s) => s.definitions.length)
		this.setPresetDefinitions(structure, presets)
	}
}

export const UpgradeScripts = []
