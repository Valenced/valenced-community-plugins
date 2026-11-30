// The phrase lists and transformation rules are adapted from Tsundere Mode by
// hirotakammi-dotcom (https://github.com/hirotakammi-dotcom), with additional
// variations and protected-content handling from Tsundereify by dxckie
// (https://github.com/dxckie-cell).

const openings = [
  'H-hey, listen!', 'D-don’t get the wrong idea!', 'W-well, obviously!',
  'I-I just thought you should know!', 'N-not that it matters to me, but',
  'Ugh, you’re so troublesome...', 'I-it’s not a big deal!', 'F-fine, I’ll say it!',
  'Don’t make me repeat myself!', 'Y-you really are something else...',
  'I happened to notice, that’s all!', 'It’s not like I planned this!', 'Hmph! Anyway,',
  'O-oh, whatever!', 'I’m only saying this because', 'D-don’t misunderstand!',
  'You’d better appreciate this!', 'I guess I can tell you...',
  'N-not that I was thinking about it!', 'This is just a little reminder, okay?',
  'W-wait, hear me out!', 'I’m not doing this for you or anything!',
  'Honestly, what am I supposed to do with you?', 'Fine, since you insist...',
  'Ugh, fine, listen up!', 'D-don’t look at me like that!',
  'I-it’s not like I’m doing this for you, but', 'Hmph, I only have a second, so',
  'Tch, you’re hopeless...', 'L-look, I’m only going to say this once!',
  'S-shut up and listen!', 'I’m not nervous, okay?!',
  'Geez, do I have to explain everything?', 'W-whatever, it’s not important, but',
  'D-don’t laugh, but', 'B-baka, pay attention!',
]

const asides = [
  ' (a-and don’t read too much into it)', ' (I’m definitely not embarrassed)', ' (hmph!)',
  ' (n-not that I care)', ' (you didn’t hear that from me)', ' (geez...)', ' (d-dummy)',
  ' (I said what I said!)', ' (this is totally normal)', ' (don’t make it weird)',
  ' (I’m not blushing, okay?)', ' (whatever makes you happy...)', ' (I guess...)',
  ' (not that I was waiting)', ' (seriously!)', ' (keep this between us)', ' (I-it’s fine!)',
  ' (you’re welcome... probably)', ' (d-don’t stare at me like that)',
  ' (it’s not like I’m smiling)', ' (tch...)', ' (you’re such an idiot)',
  ' (I-I didn’t mean it like that!)', ' (my face isn’t red, shut up!)',
  ' (don’t get a big head, okay?)', ' (hmph, as if I’d admit it)',
  ' (I-it’s just a coincidence!)', ' (don’t say anything!)',
]

const endings = [
  ' N-not that I care or anything!', ' So don’t get the wrong idea, okay?',
  ' Hmph! That’s all I wanted to say.', ' I-it’s not like I’m worried about you!',
  ' D-don’t make me say it twice!', ' ...There. Happy now?', ' A-anyway, forget I said that!',
  ' It’s your problem if you misunderstand!', ' I guess that’s good enough. Hmph!',
  ' N-now stop staring!', ' ...Not that this means anything!',
  ' Don’t expect me to do it again!', ' I’m only being honest, got it?',
  ' T-there’s no hidden meaning!', ' Just take the advice, dummy!', ' And that’s final!',
  ' W-well, whatever!', ' I’ll pretend I didn’t say that.', ' You’d better remember it!',
  ' ...I’m done talking about this!', ' It’s not like I wanted your attention!',
  ' Hmph. Don’t make me regret this.', ' Anyway! Moving on!', ' D-don’t laugh!',
  ' B-baka! I didn’t mean anything by it!', ' Tch, I can’t believe I said that out loud.',
  ' I-it’s not like I was hoping you’d notice!', ' D-don’t read into it, idiot!',
  ' Now go away... n-not that I want you to!', ' Hmph! You’re impossible.',
  ' ...F-forget it, I didn’t say anything!',
  ' I’m only telling you because you’d be lost otherwise!',
  ' D-don’t you dare tell anyone I said that!', ' That’s all! Don’t make this weird!',
]

const thanksReplies = [
  'D-don’t thank me! It was nothing!', 'Hmph, you don’t owe me anything!',
  'I just did what anyone would do, okay?', 'W-well... you’re welcome, I guess!',
  'Don’t get used to it, dummy!', 'I-it’s not like I wanted praise!',
  'You can repay me by not making a fuss!', 'Hmph! Just accept the help!',
  'I-it’s not like I did it for you, baka!', 'Tch, stop making a big deal out of it!',
  'D-don’t say it so seriously, it’s embarrassing!', 'Hmph! Just... you’re welcome, okay?!',
  'Y-you don’t have to thank me! Idiot!',
]

const sorryReplies = [
  'H-hey, it’s fine! Don’t look so worried!', 'I-I’m not upset, okay? Probably.',
  'Forget it! Everyone makes mistakes!', 'D-don’t think about it too much!',
  'Well... I forgive you. Just this once!', 'It’s okay! N-not that I was worried!',
  'Hmph. Just be more careful next time!', 'Y-you don’t have to apologize a hundred times!',
  'Tch, stop apologizing, it’s annoying! ...It’s fine.',
  'I-I wasn’t even mad! Don’t be weird about it!', 'Hmph, just don’t do it again, okay?',
  'D-don’t make that face! I forgave you already!',
  'Geez, you worry too much. It’s fine, baka.',
]

const questionEndings = [
  ' N-not that I’m curious or anything!', ' I-I just happened to wonder!',
  ' You can answer if you want! It’s whatever!', ' Hmph, it’s just a question!',
  ' D-don’t make a big deal out of it!', ' I’m only asking so I know, okay?',
  ' ...You don’t have to answer. Unless you want to!',
  ' W-well? I’m waiting! Not impatiently, though!',
  ' D-don’t get the wrong idea, I’m just asking!',
  ' Answer already, baka! I’m not nervous!',
  ' It’s not like I’ve been thinking about it all day!', ' Hmph! Don’t keep me waiting!',
  ' ...I-I’m only asking to be polite!',
]

const loveReplies = [
  'I-IDIOT! W-what are you saying all of a sudden?!',
  'W-wha—! D-don’t just say that out of nowhere, baka!',
  'Y-you can’t just say stuff like that! My heart— I mean, shut up!',
  'T-that’s embarrassing! ...M-me too, maybe. A little!',
  'Hmph! D-do you say that to everyone?!',
]

const greetingReplies = [
  'H-hmph! It’s not like I was waiting for you to show up!',
  'Oh, it’s you. N-not that I’m happy about it!',
  'Finally! I-I mean, whatever, hi.',
  'Don’t just say hi like that, you startled me!',
  'Tch, you’re late. N-not that I was counting!',
]

const farewellReplies = [
  'F-fine, go! It’s not like I’ll miss you!',
  'Hmph, don’t stay away too long! ...I mean, do whatever!',
  'Good riddance! ...Sleep well, baka.',
  'I-it’s not like I wanted you to stay or anything!',
  'Bye! Don’t you dare forget about me! ...N-not that I care!',
]

const yesReplies = [
  'F-fine, since you’re asking so nicely...', 'W-well, obviously!',
  'Tch, I guess that’s right.', 'I-it’s not like I’m happy to agree, but',
]

const noReplies = [
  'N-no! Obviously not, baka!', 'As if! Don’t be ridiculous!',
  'Hmph! Absolutely not!', 'D-don’t ask me weird things!',
]

const replyRules: [RegExp, string[]][] = [
  [/^(i love you|love you|ily|i like you)\b/, loveReplies],
  [/^(hi|hello|hey|yo|sup|good (morning|evening|afternoon))\b/, greetingReplies],
  [/^(bye|goodbye|good night|goodnight|gn|cya|see you|ttyl)\b/, farewellReplies],
  [/^(yes|yeah|yep|yup|ok|okay)\b/, yesReplies],
  [/^(no|nope|nah)\b/, noReplies],
  [/^(thanks|thank you|thx)\b/, thanksReplies],
  [/^(sorry|i'm sorry|im sorry)\b/, sorryReplies],
]

// Preserve Discord formatting, links, mentions, channels, and custom emoji.
const PROTECTED = /(```[\s\S]*?```|`[^`\n]*`|https?:\/\/\S+|<(?:@[!&]?\d+|#\d+|a?:\w+:\d+|\/[\w-]+:\d+|t:\d+(?::[tTdDfFR])?)>|:\w+:)/
const BURSTS = [' B-baka!', ' Hmph!', " It’s not like I wanted to!", " D-don’t get excited!"]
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

export interface TsundereOptions {
  stutter: boolean
  openings: boolean
  asides: boolean
  endings: boolean
  reactions: boolean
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
      .replace(/!+/g, () => pick(BURSTS, random))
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
      ? `${pick(openings, random)} `
      : ''
    const aside = settings.asides && random() < 0.3
      ? pick(asides, random)
      : ''
    const ending = settings.endings
      ? /[?？]$/.test(trimmed)
        ? pick(questionEndings, random)
        : random() < 0.6
          ? pick(endings, random)
          : ''
      : ''
    result = `${prefix(opening)}${bodyAfterMarker}${aside}${ending}`
  }

  return result.length <= MAX_LENGTH ? result : text
}
