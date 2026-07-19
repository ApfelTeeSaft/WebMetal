/** Application-wide constants and small helpers around app identity. */

export const APP_NAME = 'WebMetal'

export const APP_TAGLINE =
  'Design custom CPU architectures visually, in your browser.'

/** Human-readable title string, e.g. "WebMetal v0.1.0". */
export function appTitle(version: string): string {
  return `${APP_NAME} v${version}`
}
