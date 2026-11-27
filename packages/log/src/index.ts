/** One line per decision point: `[bridge] <event> key=value …`, so a fingerprint greps cleanly. */
export type Log = (
  event: string,
  fields?: Readonly<Record<string, string | number | boolean>>,
) => void

export const formatLogLine = (
  scope: string,
  event: string,
  fields: Readonly<Record<string, string | number | boolean>> = {},
): string =>
  [
    `[${scope}] ${event}`,
    ...Object.entries(fields).map(([key, value]) => `${key}=${JSON.stringify(value)}`),
  ].join(' ')

export const consoleLog =
  (scope: string): Log =>
  (event, fields) => {
    console.log(formatLogLine(scope, event, fields))
  }
