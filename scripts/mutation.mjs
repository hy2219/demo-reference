import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { matcher, RULES_FILE } from '../.harness/bin/code-rules.mjs'

export const DEFAULT_BASE = 'origin/main'
export const DEFAULT_THRESHOLD = 70
export const STRYKER_PACKAGES = ['app', 'ui']
export const STRYKER = resolve('node_modules', '.bin', 'stryker')
export const PACKAGE_CONFIG = 'stryker.config.json'
export const CHANGED_CONFIG = join('reports', 'stryker.changed.json')

const SOURCE_FILE = /^([^/]+)\/(src\/.+\.tsx?)$/
const TEST_FILE = /^(.*\/)__tests__\/([^/]+)\.test\.tsx?$/
const NEVER_MUTATED = /(^|\/)(__tests__|__mocks__|node_modules)\/|\.stories\.tsx$|\.d\.ts$/

export const MODES = ['off', 'changed', 'full']
export const CONFIG_FILE = join('.harness', 'config.yml')

export const readSettings = (configText, env = {}) => {
  const block = configText.split(/^mutation:[^\S\n]*(?:#.*)?$/m)[1]?.split(/^\S/m)[0] ?? ''
  const settingOf = (key) => block.match(new RegExp(`^\\s+${key}:\\s*([^#\\s]+)`, 'm'))?.[1]
  const mode = env.HARNESS_MUTATION || settingOf('mode') || 'changed'
  if (!MODES.includes(mode)) throw new Error(`mutation mode must be one of ${MODES.join(', ')}, not "${mode}"`)
  return { mode, threshold: Number(settingOf('threshold') ?? DEFAULT_THRESHOLD) }
}

export const parseArgs = (argv, settings = { mode: 'changed', threshold: DEFAULT_THRESHOLD }) => {
  const flagValue = (flag, fallback) => {
    const index = argv.indexOf(flag)
    return index === -1 ? fallback : argv[index + 1]
  }
  const mode = settings.mode === 'off' ? 'off' : argv.includes('--full') ? 'full' : settings.mode
  return {
    mode,
    base: flagValue('--base', DEFAULT_BASE),
    threshold: Number(flagValue('--threshold', settings.threshold)),
  }
}

const testedSources = (folder, name) =>
  [`${folder}${name}`, `${folder}_components/${name}`].flatMap((stem) => [`${stem}.ts`, `${stem}.tsx`])

const sourceFile = (path, exists) => {
  const match = SOURCE_FILE.exec(path)
  if (!match || !STRYKER_PACKAGES.includes(match[1])) return undefined
  const [, packageName, file] = match
  const test = TEST_FILE.exec(file)
  if (test) {
    const tested = testedSources(test[1], test[2]).find((candidate) => exists(`${packageName}/${candidate}`))
    return tested ? { packageName, file: tested } : undefined
  }
  return NEVER_MUTATED.test(file) ? undefined : { packageName, file }
}

export const selectTargets = (paths, exists, isTestSupport = () => false) => {
  const stryker = new Map()
  for (const path of paths.filter((changed) => !isTestSupport(changed))) {
    const source = sourceFile(path, exists)
    if (source && !isTestSupport(`${source.packageName}/${source.file}`))
      stryker.set(source.packageName, [...(stryker.get(source.packageName) ?? []), source.file])
  }
  return new Map([...stryker].map(([key, values]) => [key, [...new Set(values)]]))
}

export const literalGlob = (file) => file.replace(/[[\]]/g, (bracket) => `[${bracket}]`)

export const changedStrykerConfig = (config, files) => ({
  ...config,
  mutate: [...files.map(literalGlob), ...config.mutate.filter((pattern) => pattern.startsWith('!'))],
  allowEmpty: true,
  thresholds: { ...config.thresholds, break: null },
  htmlReporter: { fileName: 'reports/mutation-changed/index.html' },
  jsonReporter: { fileName: 'reports/mutation-changed/mutation.json' },
})

const STRYKER_DETECTED = new Set(['Killed', 'Timeout'])
const STRYKER_UNDETECTED = new Set(['Survived', 'NoCoverage'])

export const strykerScore = (report) => {
  const statuses = Object.values(report.files).flatMap((file) => file.mutants.map((mutant) => mutant.status))
  return {
    killed: statuses.filter((status) => STRYKER_DETECTED.has(status)).length,
    total: statuses.filter((status) => STRYKER_DETECTED.has(status) || STRYKER_UNDETECTED.has(status)).length,
  }
}

export const verdict = (scores, threshold) =>
  scores.map(({ name, killed, total }) => {
    const percent = total === 0 ? 100 : Math.floor((killed / total) * 100)
    return { name, killed, total, percent, passed: percent >= threshold }
  })

export const SYSTEM = {
  exec: (command, args, cwd) => spawnSync(command, args, { cwd, stdio: 'inherit' }).status,
  gitLines: (args) => execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean),
  gitSucceeds: (args) => spawnSync('git', args).status === 0,
  exists: existsSync,
  read: (path) => readFileSync(path, 'utf8'),
  write: (path, text) => {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
  },
  log: (text) => console.log(text),
}

export const resolveBase = (requested, system = SYSTEM) =>
  [requested, 'main'].find((ref) => system.gitSucceeds(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])) ??
  system.gitLines(['rev-list', '--max-parents=0', 'HEAD'])[0]

export const changedFiles = (requested, system = SYSTEM) => {
  const mergeBase = system.gitLines(['merge-base', resolveBase(requested, system), 'HEAD'])[0]
  return [
    ...new Set([
      ...system.gitLines(['diff', '--name-only', '--diff-filter=AMR', mergeBase]),
      ...system.gitLines(['ls-files', '--others', '--exclude-standard']),
    ]),
  ]
}

export const runOrFail = (command, args, cwd, system = SYSTEM) => {
  if (system.exec(command, args, cwd) !== 0) throw new Error(`${command} ${args.join(' ')} failed in ${cwd}`)
}

export const runStryker = (stryker, system = SYSTEM) =>
  [...stryker].map(([packageName, files]) => {
    const config = JSON.parse(system.read(join(packageName, PACKAGE_CONFIG)))
    system.write(join(packageName, CHANGED_CONFIG), JSON.stringify(changedStrykerConfig(config, files), null, 2))
    runOrFail(STRYKER, ['run', CHANGED_CONFIG], packageName, system)
    const report = JSON.parse(system.read(join(packageName, 'reports', 'mutation-changed', 'mutation.json')))
    return { name: packageName, ...strykerScore(report) }
  })

export const runFull = (system = SYSTEM) => {
  for (const packageName of STRYKER_PACKAGES) runOrFail(STRYKER, ['run', PACKAGE_CONFIG], packageName, system)
  system.log('✓ full mutation run: every package is at or above its floor')
  return 0
}

export const run = (argv, env = process.env, system = SYSTEM) => {
  const settings = readSettings(system.exists(CONFIG_FILE) ? system.read(CONFIG_FILE) : '', env)
  const { mode, base, threshold } = parseArgs(argv, settings)
  if (mode === 'off') {
    system.log(
      `mutation: off (${env.HARNESS_MUTATION ? 'HARNESS_MUTATION' : CONFIG_FILE}). Say so in the verify-done evidence, with the reason.`,
    )
    return 0
  }
  if (mode === 'full') return runFull(system)
  const rules = system.exists(RULES_FILE) ? JSON.parse(system.read(RULES_FILE)) : {}
  const stryker = selectTargets(changedFiles(base, system), system.exists, matcher(rules.test_support))
  if (stryker.size === 0) {
    system.log(`✓ no mutation-tested source changed since ${base}`)
    return 0
  }
  const results = verdict(runStryker(stryker, system), threshold)
  for (const { name, killed, total, percent, passed } of results) {
    system.log(
      `${passed ? '✓' : '✗'} ${name}: ${percent}% (${killed}/${total} mutants killed, threshold ${threshold}%)`,
    )
  }
  return results.every((result) => result.passed) ? 0 : 1
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(run(process.argv.slice(2)))
