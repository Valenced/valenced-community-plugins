import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DEFAULT_OPTIONS, removeEmbeds } from './removeEmbed'

describe('removeEmbeds', () => {
  it('wraps a bare link', () => {
    assert.equal(
      removeEmbeds('check https://example.com/a out'),
      'check <https://example.com/a> out',
    )
  })

  it('wraps every link in a message', () => {
    assert.equal(
      removeEmbeds('https://a.com and http://b.com/x?y=1'),
      '<https://a.com> and <http://b.com/x?y=1>',
    )
  })

  it('keeps trailing punctuation outside the brackets', () => {
    assert.equal(removeEmbeds('see https://example.com/a.'), 'see <https://example.com/a>.')
    assert.equal(removeEmbeds('(https://example.com/a)'), '(<https://example.com/a>)')
    assert.equal(removeEmbeds('||https://example.com||'), '||<https://example.com>||')
  })

  it('keeps balanced parentheses inside the link', () => {
    assert.equal(
      removeEmbeds('https://en.wikipedia.org/wiki/Foo_(bar)'),
      '<https://en.wikipedia.org/wiki/Foo_(bar)>',
    )
  })

  it('handles masked links', () => {
    assert.equal(
      removeEmbeds('[site](https://example.com)'),
      '[site](<https://example.com>)',
    )
  })

  it('leaves already wrapped links alone', () => {
    const input = 'look <https://example.com/a>'
    assert.equal(removeEmbeds(input), input)
  })

  it('leaves links in code alone', () => {
    const input = '`https://a.com` and ```\nhttps://b.com\n```'
    assert.equal(removeEmbeds(input), input)
  })

  it('keeps GIF provider pages and direct GIF files by default', () => {
    for (const url of [
      'https://tenor.com/view/cat-123',
      'https://media.tenor.com/abc/cat.gif',
      'https://giphy.com/gifs/cat-123',
      'https://klipy.com/gifs/oh-414',
      'https://www.klipy.com/gifs/oh-414',
      'https://static.klipy.com/ii/example/cat.gif',
      'https://example.com/funny.gif?size=large',
    ]) {
      assert.equal(removeEmbeds(url), url)
    }
  })

  it('wraps GIF provider links when keepGifs is off', () => {
    assert.equal(
      removeEmbeds('https://klipy.com/gifs/oh-414', { ...DEFAULT_OPTIONS, keepGifs: false }),
      '<https://klipy.com/gifs/oh-414>',
    )
  })

  it('does nothing when disabled', () => {
    const input = 'https://example.com'
    assert.equal(removeEmbeds(input, { ...DEFAULT_OPTIONS, enabled: false }), input)
  })

  it('does not push a message over 2000 characters', () => {
    const input = `${'a'.repeat(1985)} https://a.com`
    assert.equal(input.length, 1999)
    assert.equal(removeEmbeds(input), input)
  })
})
