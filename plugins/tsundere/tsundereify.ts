// Phrase collections are stored separately in phrases.json for easier maintenance.

import phrases from './phrases.json'
import type { TsundereOptions } from './types'


const replyRules: [RegExp, string[]][] = [
  [/^(i love you|love you|ily|i like you)\\b/, phrases.loveReplies],
  [/^(hi|hello|hey|yo|sup|good (morning|evening|afternoon))\\b/, phrases.greetingReplies],
  [/^(bye|goodbye|good night|goodnight|gn|cya|see you|ttyl)\\b/, phrases.farewellReplies],
  [/^(yes|yeah|yep|yup|ok|okay)\\b/, phrases.yesReplies],
  [/^(no|nope|nah)\\b/, phrases.noReplies],
  [/^(thanks|thank you|thx)\\b/, phrases.thanksReplies],
  [/^(sorry|i'm sorry|im sorry)\\b/, phrases.sorryReplies],
]

// Preserve Discord formatting, links, mentions, channels, and custom emoji.
const PROTECTED = /(```[\s\S]*?```|`[^`\n]*`|https?:\/\/\S+|<(?:@[!&]?\d+|#\d+|a?:\w+:\d+|\/[\w-]+:\d+|t:\d+(?::[tTdDfFR])?)>|:\w+:)/
const MAX_LENGTH = 2000

const previousPicks = new WeakMap<object, number>()

const pick = <T>(list: T[], random: () => number): T => {
  let index = Math.floor(random() * list.length)
  const previous = previousPicks.get(list)

  if (list.length > 1 && index === previous) {
    index = (index + 1) % list.length
  }

  previousPicks.set(list, index)
  return list[index]
}

export const DEFAULT_OPTIONS: TsundereOptions = {
  stutter: true,
  openings: true,
  asides: true,
  endings: true,
  reactions: true,
}

function tsundereText(
  text: string,
  random: () => number,
  options: TsundereOptions,
): string {
  let result = text

  if (options.stutter) {
    result = result
      .replace(/\bplease\b/gi, match =>
        match[0] === match[0].toUpperCase() ? 'P-please' : 'p-please',
      )
      .replace(/(^|[.?]\s+)([A-Za-z])([A-Za-z]{2,})/g, (match, prefix, first, rest) =>
        random() < 0.5 ? `${prefix}${first}-${first.toLowerCase()}${rest}` : match,
      )
      .replace(
        /(?<![-'’])\b(you|what|why|how|that|this|just|not|don't|don’t|stop|shut|idiot)\b/gi,
        match => random() < 0.3 ? `${match[0]}-${match.toLowerCase()}` : match,
      )
      .replace(/!+/g, () => pick(phrases.bursts, random))
  }

  return result
}

export function tsundereify(
  text: string,
  random: () => number = Math.random,
  options: Partial<TsundereOptions> = {},
): string {
  const settings = { ...DEFAULT_OPTIONS, ...options }
  const trimmed = text.trim()
  if (
    !trimmed ||
    trimmed.startsWith('/') ||
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('```') ||
    text.length > 1600
  ) return text

  const parts = text.split(PROTECTED)
  if (!parts.some((part, index) => index % 2 === 0 && /\p{L}/u.test(part))) {
    return text
  }

  const marker = /^(?:(?:>>>|>|###|##|#|-#)(?:[ \t]+)?|- |\* |\d+\. )/.exec(text)?.[0] ?? ''
  const body = parts
    .map((part, index) => (
      index % 2 ? part : tsundereText(part, random, settings)
    ))
    .join('')
  const bodyAfterMarker = marker && body.startsWith(marker)
    ? body.slice(marker.length)
    : body
  const prefix = (value: string) => marker ? `${marker}${marker.endsWith(' ') ? '' : ' '}${value}` : value

  const lower = trimmed.toLowerCase().replace(/’/g, "'")
  const words = lower.match(/\p{L}+(?:['’]\p{L}+)*/gu) ?? []
  const rule = settings.reactions && words.length <= 4
    ? replyRules.find(([pattern]) => {
        const match = pattern.exec(lower)
        return !!match && /^[\s\p{P}]*$/u.test(lower.slice(match[0].length))
      })
    : undefined
  let result: string

  if (rule) {
    result = `${prefix(`${pick(rule[1], random)} `)}${bodyAfterMarker}`
  } else {
    const opening = settings.openings && random() < 0.75
      ? `${pick(phrases.openings, random)} `
      : ''
    const aside = settings.asides && random() < 0.3
      ? pick(phrases.asides, random)
      : ''
    const ending = settings.endings
      ? /[?？]$/.test(trimmed)
        ? pick(phrases.questionEndings, random)
        : random() < 0.6
          ? pick(phrases.endings, random)
          : ''
      : ''
    result = `${prefix(opening)}${bodyAfterMarker}${aside}${ending}`
  }

  return result.length <= MAX_LENGTH ? result : text
}
