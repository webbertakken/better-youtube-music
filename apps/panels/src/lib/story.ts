/** A description folded to about five lines of the Playing now column. */
export const STORY_PREVIEW_CHARS = 360

/** YouTube Music ends a Wikipedia text with its licence notice, which always stays shown. */
const SOURCE = /^From Wikipedia\b/u

export type Story = {
  readonly paragraphs: readonly string[]
  /** The source and licence notice, when the text names one. */
  readonly source: string | null
}

export const toStory = (text: string): Story => {
  const paragraphs = text
    .split(/\n\s*\n/u)
    .map((each) => each.trim())
    .filter((each) => each !== '')
  const last = paragraphs.at(-1)
  return last !== undefined && SOURCE.test(last)
    ? { paragraphs: paragraphs.slice(0, -1), source: last }
    : { paragraphs, source: null }
}

/** The first paragraphs cut at a word boundary within `limit` characters, with an ellipsis; null when all fit. */
export const previewOf = (
  paragraphs: readonly string[],
  limit = STORY_PREVIEW_CHARS,
): string | null => {
  const whole = paragraphs.join('\n\n')
  if (whole.length <= limit) return null
  const cut = whole.slice(0, limit)
  const space = cut.lastIndexOf(' ')
  return `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}…`
}
