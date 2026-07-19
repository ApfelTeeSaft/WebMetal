import { defaultIsa } from '../isa/isaModel'

export const CURRENT_FORMAT_VERSION = 3

export type RawDoc = Record<string, unknown>
export type Migration = (doc: RawDoc) => RawDoc

/** Registered migrations, keyed by the version they migrate FROM. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // v1 -> v2: the `isa: null` placeholder becomes a real (empty) ISA.
  1: (doc) => ({ ...doc, formatVersion: 2, isa: defaultIsa() }),
  // v2 -> v3: `programs` becomes a typed list. v2 always wrote []; any
  // unschema'd content is dropped rather than guessed at.
  2: (doc) => ({ ...doc, formatVersion: 3, programs: [] }),
}

export type MigrateResult =
  { ok: true; doc: RawDoc } | { ok: false; error: string }

/**
 * Pure worker so the chain logic is testable with injected migration maps.
 */
export function runMigrations(
  doc: RawDoc,
  migrations: Readonly<Record<number, Migration>>,
  targetVersion: number,
): MigrateResult {
  const version = doc['formatVersion']
  if (
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    return { ok: false, error: 'missing or invalid formatVersion' }
  }
  if (version > targetVersion) {
    return {
      ok: false,
      error:
        `this project uses format version ${version}, which is newer than ` +
        `this build of WebMetal supports (${targetVersion}) - please update WebMetal`,
    }
  }
  let current = doc
  for (let v = version; v < targetVersion; v++) {
    const step = migrations[v]
    if (!step) {
      return { ok: false, error: `no migration path from format version ${v}` }
    }
    current = step(current)
    if (current['formatVersion'] !== v + 1) {
      return { ok: false, error: `migration from version ${v} misbehaved` }
    }
  }
  return { ok: true, doc: current }
}

export function migrateToCurrent(doc: RawDoc): MigrateResult {
  return runMigrations(doc, MIGRATIONS, CURRENT_FORMAT_VERSION)
}
