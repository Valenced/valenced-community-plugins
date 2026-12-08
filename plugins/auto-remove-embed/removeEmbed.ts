export interface RemoveEmbedOptions {
  /** Turn the whole plugin on or off. */
  enabled: boolean
  /** Leave known GIF-provider links and direct GIF files alone. */
  keepGifs: boolean
}

export const DEFAULT_OPTIONS: RemoveEmbedOptions = {
  enabled: true,
  keepGifs: true,
}

const MAX_MESSAGE_LENGTH = 2000

// Provider page URLs often do not end in .gif. Discord's current GIF picker
// uses Klipy page links, so recognize the provider domain as well as file URLs.
const GIF_HOSTS = ['tenor.com', 'giphy.com', 'gfycat.com', 'klipy.com']

// Order matters: protected parts (code, already-wrapped links) are matched
// first, so a bare link is only matched when it is not inside one of them.
const TOKEN =
  /```[\s\S]*?```|`[^`\n]+`|<https?:\/\/[^\s<>]+>|https?:\/\/[^\s<>]+/gi

const TRAILING_PUNCTUATION = /[.,!?;:'"*_~|\]}]/

function count(text: string, char: string) {
  let total = 0
  for (const c of text) if (c === char) total++
  return total
}

/** Splits trailing punctuation (and an unbalanced ")") off a matched link. */
function splitTrailing(raw: string): [link: string, trailing: string] {
  let end = raw.length

  while (end > 0) {
    const char = raw[end - 1]

    if (char === ')') {
      const body = raw.slice(0, end)
      if (count(body, ')') > count(body, '(')) {
        end--
        continue
      }
      break
    }

    if (TRAILING_PUNCTUATION.test(char)) {
      end--
      continue
    }

    break
  }

  return [raw.slice(0, end), raw.slice(end)]
}

function isGifLink(link: string) {
  const host = /^https?:\/\/([^/?#:]+)/i.exec(link)?.[1]?.toLowerCase()
  if (host && GIF_HOSTS.some(h => host === h || host.endsWith(`.${h}`))) {
    return true
  }
  return /\.(gif|gifv)(?:[?#]|$)/i.test(link)
}

/**
 * Wraps bare links in <...> so Discord does not create an embed.
 * Links in code, already-wrapped links, and (optionally) GIF-provider links
 * or direct GIF files are left untouched.
 */
export function removeEmbeds(
  content: string,
  options: RemoveEmbedOptions = DEFAULT_OPTIONS,
): string {
  if (!options.enabled) return content

  const result = content.replace(TOKEN, match => {
    if (!/^https?:/i.test(match)) return match

    const [link, trailing] = splitTrailing(match)
    if (!/^https?:\/\/./i.test(link)) return match
    if (options.keepGifs && isGifLink(link)) return match

    return `<${link}>${trailing}`
  })

  // Never push a message over Discord's limit because of the added brackets.
  if (result.length > MAX_MESSAGE_LENGTH && content.length <= MAX_MESSAGE_LENGTH) {
    return content
  }

  return result
}
