import { onFluxEventDispatched } from '@valenced/discord/flux'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { before, instead } from '@valenced/patcher'
import SettingsComponent from './settings'
import { DefaultSettings } from './shared'
import type { Settings } from './shared'

interface MessageActionCreators {
	sendMessage(
		channelId: string,
		message: { content?: unknown },
		...rest: unknown[]
	): unknown
	editMessage(
		channelId: string,
		messageId: string,
		message: { content?: unknown },
		...rest: unknown[]
	): unknown
}

// Tracking parameter patterns from ClearURLs Rules (globalRules + referralMarketing)
// Source: https://gitlab.com/ClearURLs/rules/-/blob/master/data.min.json
const TRACKING_PARAMS = [
	'utm(?:_[a-z_]*)?',
	'mtm(?:_[a-z_]*)?',
	'ga_[a-z_]+',
	'yclid',
	'_openstat',
	'fb_action_(?:types|ids)',
	'fb_(?:source|ref)',
	'fbclid',
	'action_(?:object|type|ref)_map',
	'gs_l',
	'mkt_tok',
	'hmb_(?:campaign|medium|source)',
	'gclid',
	'srsltid',
	'otm_[a-z_]*',
	'cmpid',
	'os_ehash',
	'_ga',
	'_gl',
	'__twitter_impression',
	'wt_?z?mc',
	'wtrid',
	'[a-z]?mc',
	'dclid',
	'Echobox',
	'spm',
	'vn(?:_[a-z]*)+',
	'tracking_source',
	'ceneo_spo',
	'itm_(?:campaign|medium|source)',
	'__hsfp',
	'__hssc',
	'__hstc',
	'_hsenc',
	'__s',
	'hsCtaTracking',
	'mc_(?:eid|cid|tc)',
	'ml_subscriber',
	'ml_subscriber_hash',
	'msclkid',
	'oly_anon_id',
	'oly_enc_id',
	'rb_clickid',
	's_cid',
	'vero_conv',
	'vero_id',
	'wickedid',
	'twclid',
	'ref_?',
	'referrer',
]

const TRACKING_RE = new RegExp(`^(?:${TRACKING_PARAMS.join('|')})=`, 'i')

// Share links from these carry the sharer's ID in `si`
const SHARE_ID_URL_RE =
	/^https?:\/\/(?:(?:www\.|m\.|music\.)?youtube\.com|youtu\.be|open\.spotify\.com)\//i

// The query ends at Markdown and quote characters, or a comma before another URL.
// Balanced brackets and a single | are part of it.
const URL_QUERY_RE =
	/(https?:\/\/(?:(?!https?:\/\/)[^\s<>?])*)\?((?:(?!,https?:\/\/)(?:[^\s<>#()[\]`|"]|\([^\s<>#()]*\)|\[[^\s<>#[\]]*\]|\|(?!\|)))+)/gi

function cleanUrls(text: string) {
	return text.replace(URL_QUERY_RE, (url, base, query, offset) => {
		// Punctuation after the URL belongs to the message.
		// Values can end with _, so it only counts if there's one before the URL too.
		const end = query.match(
			text[offset - 1] === '_' ? /[.,!?:;'*~”’_]*$/ : /[.,!?:;'*~”’]*$/,
		)[0]
		const params = query.slice(0, query.length - end.length).split('&')
		const isShareUrl = SHARE_ID_URL_RE.test(url)
		const kept = params.filter(
			(param: string) =>
				!TRACKING_RE.test(param) && !(isShareUrl && param.startsWith('si=')),
		)

		if (kept.length === params.length) return url
		return base + (kept.length ? `?${kept.join('&')}` : '') + end
	})
}

function cleanString(value: unknown) {
	if (typeof value === 'string' && value.includes('http')) {
		return cleanUrls(value)
	}
	return value
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	start({ cleanup, jsonStorage }) {
		cleanup(
			instead(
				Clipboard,
				'setString',
				(args: any[], orig: (...a: any[]) => any) => {
					if (jsonStorage.cache?.enabled && jsonStorage.cache?.cleanOnCopy) {
						args[0] = cleanString(args[0])
					}
					return orig(...args)
				},
			),
		)

		cleanup(
			onFluxEventDispatched('MESSAGE_CREATE', evt => {
				if (!jsonStorage.cache?.enabled || !jsonStorage.cache?.cleanIncoming)
					return evt
				const msg = evt?.message
				if (msg?.content) msg.content = cleanString(msg.content)
				return evt
			}),
		)

		const cleanMessage = (message: { content?: unknown }) =>
			jsonStorage.cache?.enabled &&
			jsonStorage.cache?.cleanOnCopy &&
			message?.content
				? { ...message, content: cleanString(message.content) }
				: message

		cleanup(
			getModules(
				// actions/MessageActionCreators.tsx
				withProps<MessageActionCreators>('sendMessage', 'editMessage'),
				MessageActionCreators => {
					cleanup(
						before(MessageActionCreators, 'sendMessage', args => {
							args[1] = cleanMessage(args[1])
							return args
						}),
						before(MessageActionCreators, 'editMessage', args => {
							args[2] = cleanMessage(args[2])
							return args
						}),
					)
				},
			),
		)
	},
	SettingsComponent,
})
