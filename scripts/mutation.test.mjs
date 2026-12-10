import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  changedFiles,
  changedStrykerConfig,
  literalGlob,
  parseArgs,
  readSettings,
  resolveBase,
  run,
  runOrFail,
  runStryker,
  STRYKER,
  selectTargets,
  strykerScore,
  verdict,
} from './mutation.mjs'

const existsIn = (contents) => (path) => path in contents

describe('readSettings', () => {
  const config =
    'limits:\n  review_rounds: 2\n\nmutation:\n  mode: changed # off | changed | full\n  threshold: 75\n\ncompanions:\n  x: y\n'

  it('reads the mode and threshold from the one switch in .harness/config.yml', () => {
    const actual = readSettings(config)

    assert.deepEqual(actual, { mode: 'changed', threshold: 75 })
  })

  it('lets HARNESS_MUTATION turn it off for one run without editing the config', () => {
    const actual = readSettings(config, { HARNESS_MUTATION: 'off' })

    assert.equal(actual.mode, 'off')
  })

  it('defaults to changed files at 70 percent when the config has no mutation block', () => {
    const actual = readSettings('limits:\n  review_rounds: 2\n')

    assert.deepEqual(actual, { mode: 'changed', threshold: 70 })
  })

  it('rejects an unknown mode instead of silently skipping mutation testing', () => {
    const actual = () => readSettings(config, { HARNESS_MUTATION: 'sometimes' })

    assert.throws(actual, /must be one of off, changed, full/)
  })
})

describe('parseArgs', () => {
  it('defaults to origin/main and the configured threshold', () => {
    const actual = parseArgs([], { mode: 'changed', threshold: 75 })

    assert.deepEqual(actual, { mode: 'changed', base: 'origin/main', threshold: 75 })
  })

  it('reads the base and the threshold from flags', () => {
    const actual = parseArgs(['--base', 'HEAD~1', '--threshold', '80'])

    assert.deepEqual(actual, { mode: 'changed', base: 'HEAD~1', threshold: 80 })
  })

  it('runs everything for --full, unless the switch is off', () => {
    const actual = [parseArgs(['--full']).mode, parseArgs(['--full'], { mode: 'off', threshold: 70 }).mode]

    assert.deepEqual(actual, ['full', 'off'])
  })
})

describe('selectTargets', () => {
  it('maps changed app sources to their path inside the package', () => {
    const paths = ['app/src/lib/authorization.ts', 'app/src/features/discussions/api/get-discussions.ts']

    const actual = selectTargets(paths, existsIn({}))

    assert.deepEqual(actual.get('app'), ['src/lib/authorization.ts', 'src/features/discussions/api/get-discussions.ts'])
  })

  it('maps a changed test to the source beside its __tests__ folder, or to the screen in _components', () => {
    const paths = ['app/src/hooks/__tests__/use-disclosure.test.ts', 'app/src/app/app/discussions/__tests__/discussions.test.tsx']
    const exists = existsIn({ 'app/src/hooks/use-disclosure.ts': '', 'app/src/app/app/discussions/_components/discussions.tsx': '' })

    const actual = selectTargets(paths, exists)

    assert.deepEqual(actual.get('app'), ['src/hooks/use-disclosure.ts', 'src/app/app/discussions/_components/discussions.tsx'])
  })

  it('never mutates test support listed in code-rules.json, because no test checks the test helpers themselves', () => {
    const paths = ['app/src/testing/mocks/db.ts', 'app/mock-server.ts']
    const isTestSupport = (path) => path.startsWith('app/src/testing/') || path === 'app/mock-server.ts'

    const actual = selectTargets(paths, existsIn({}), isTestSupport)

    assert.equal(actual.size, 0)
  })

  it('skips stories, declarations, files outside src, tests without a source and packages without mutation testing', () => {
    const paths = [
      'ui/src/components/button/button.stories.tsx',
      'app/next-env.d.ts',
      'app/vitest.config.ts',
      'app/e2e/tests/smoke.spec.ts',
      'app/src/features/auth/components/__tests__/missing.test.tsx',
      'scripts/mutation.mjs',
    ]

    const actual = selectTargets(paths, existsIn({}))

    assert.equal(actual.size, 0)
  })

  it('lists a file once when both it and its test changed', () => {
    const paths = ['app/src/hooks/use-disclosure.ts', 'app/src/hooks/__tests__/use-disclosure.test.ts']

    const actual = selectTargets(paths, existsIn({ 'app/src/hooks/use-disclosure.ts': '' }))

    assert.deepEqual(actual.get('app'), ['src/hooks/use-disclosure.ts'])
  })
})

describe('literalGlob', () => {
  it('keeps the brackets of a dynamic route folder from being read as a character class', () => {
    const actual = literalGlob('src/app/app/discussions/[discussionId]/_components/discussion.tsx')

    assert.equal(actual, 'src/app/app/discussions/[[]discussionId[]]/_components/discussion.tsx')
  })
})

describe('changedStrykerConfig', () => {
  it('mutates only the changed files, keeps the exclusions and leaves the threshold to this script', () => {
    const config = { mutate: ['src/**/*.ts', '!src/testing/**'], thresholds: { high: 90, low: 70, break: 45 } }

    const actual = changedStrykerConfig(config, ['src/lib/authorization.ts'])

    assert.deepEqual(actual.mutate, ['src/lib/authorization.ts', '!src/testing/**'])
    assert.equal(actual.thresholds.break, null)
    assert.equal(actual.allowEmpty, true)
    assert.equal(actual.jsonReporter.fileName, 'reports/mutation-changed/mutation.json')
  })
})

describe('strykerScore', () => {
  it('counts killed and timed-out mutants and leaves out errors', () => {
    const report = {
      files: {
        'a.ts': { mutants: [{ status: 'Killed' }, { status: 'Survived' }, { status: 'RuntimeError' }] },
        'b.ts': { mutants: [{ status: 'Timeout' }, { status: 'NoCoverage' }, { status: 'Ignored' }] },
      },
    }

    const actual = strykerScore(report)

    assert.deepEqual(actual, { killed: 2, total: 4 })
  })
})

describe('verdict', () => {
  it('fails a package below the threshold and passes one with nothing to mutate', () => {
    const actual = verdict(
      [
        { name: 'app', killed: 6, total: 10 },
        { name: 'other', killed: 0, total: 0 },
      ],
      70,
    )

    assert.deepEqual(
      actual.map(({ name, percent, passed }) => ({ name, percent, passed })),
      [
        { name: 'app', percent: 60, passed: false },
        { name: 'other', percent: 100, passed: true },
      ],
    )
  })
})

const fakeSystem = ({ files = {}, refs = ['origin/main'], git = {}, failing = [] } = {}) => {
  const calls = []
  const logs = []
  const written = {}
  return {
    calls,
    logs,
    written,
    exec: (command, args, cwd) => {
      calls.push([command, ...args, `@${cwd}`].join(' '))
      return failing.some((pattern) => pattern.test(`${command} ${args.join(' ')}`)) ? 1 : 0
    },
    gitLines: (args) => git[args.join(' ')] ?? [],
    gitSucceeds: (args) => refs.some((ref) => args.join(' ') === `rev-parse --verify --quiet ${ref}^{commit}`),
    exists: (path) => path in files || path in written,
    read: (path) => written[path] ?? files[path] ?? '',
    write: (path, text) => {
      written[path] = text
    },
    log: (text) => logs.push(text),
  }
}

describe('resolveBase', () => {
  it('uses the requested base when it exists', () => {
    const actual = resolveBase('origin/main', fakeSystem({ refs: ['origin/main', 'main'] }))

    assert.equal(actual, 'origin/main')
  })

  it('falls back to main in a repository without a remote, as a new project starts', () => {
    const actual = resolveBase('origin/main', fakeSystem({ refs: ['main'] }))

    assert.equal(actual, 'main')
  })

  it('falls back to the first commit when neither exists', () => {
    const actual = resolveBase(
      'origin/main',
      fakeSystem({ refs: [], git: { 'rev-list --max-parents=0 HEAD': ['c0ffee'] } }),
    )

    assert.equal(actual, 'c0ffee')
  })
})

describe('changedFiles', () => {
  it('lists files changed since the merge base and new untracked files, each once', () => {
    const system = fakeSystem({
      git: {
        'merge-base origin/main HEAD': ['b45e'],
        'diff --name-only --diff-filter=AMR b45e': ['app/src/lib/auth.tsx', 'scripts/mutation.mjs'],
        'ls-files --others --exclude-standard': ['scripts/mutation.mjs', 'scripts/new.mjs'],
      },
    })

    const actual = changedFiles('origin/main', system)

    assert.deepEqual(actual, ['app/src/lib/auth.tsx', 'scripts/mutation.mjs', 'scripts/new.mjs'])
  })
})

describe('runOrFail', () => {
  it('runs the command in its folder and fails with the command when it exits non-zero', () => {
    const system = fakeSystem({ failing: [/run broken\.json$/] })

    runOrFail('stryker', ['run', 'ok.json'], 'app', system)
    const actual = () => runOrFail('stryker', ['run', 'broken.json'], 'app', system)

    assert.throws(actual, /^Error: stryker run broken\.json failed in app$/)
    assert.deepEqual(system.calls, ['stryker run ok.json @app', 'stryker run broken.json @app'])
  })
})

describe('runStryker', () => {
  it('writes a changed-files config next to the package config, runs it there and scores its report', () => {
    const config = { mutate: ['**/*.ts', '!**/*.test.ts'], thresholds: { break: 70 } }
    const report = { files: { 'src/lib/authorization.ts': { mutants: [{ status: 'Killed' }, { status: 'Survived' }] } } }
    const system = fakeSystem({
      files: {
        'app/stryker.config.json': JSON.stringify(config),
        'app/reports/mutation-changed/mutation.json': JSON.stringify(report),
      },
    })

    const actual = runStryker(new Map([['app', ['src/lib/authorization.ts']]]), system)

    assert.deepEqual(JSON.parse(system.written['app/reports/stryker.changed.json']).mutate, ['src/lib/authorization.ts', '!**/*.test.ts'])
    assert.deepEqual(system.calls, [`${STRYKER} run reports/stryker.changed.json @app`])
    assert.deepEqual(actual, [{ name: 'app', killed: 1, total: 2 }])
  })
})

describe('run', () => {
  const CONFIG = 'mutation:\n  mode: changed\n  threshold: 50\n'
  const report = (statuses) => JSON.stringify({ files: { x: { mutants: statuses.map((status) => ({ status })) } } })

  it('says how to report it when mutation is off, and runs nothing', () => {
    const system = fakeSystem({ files: { '.harness/config.yml': 'mutation:\n  mode: off\n' } })

    const fromConfig = run([], {}, system)
    const fromEnv = run([], { HARNESS_MUTATION: 'off' }, system)

    assert.deepEqual([fromConfig, fromEnv], [0, 0])
    assert.deepEqual(system.logs, [
      'mutation: off (.harness/config.yml). Say so in the verify-done evidence, with the reason.',
      'mutation: off (HARNESS_MUTATION). Say so in the verify-done evidence, with the reason.',
    ])
    assert.deepEqual(system.calls, [])
  })

  it('runs every package against its floor in full mode', () => {
    const system = fakeSystem()

    const actual = run(['--full'], {}, system)

    assert.equal(actual, 0)
    assert.deepEqual(system.calls, [`${STRYKER} run stryker.config.json @app`, `${STRYKER} run stryker.config.json @ui`])
    assert.deepEqual(system.logs, ['✓ full mutation run: every package is at or above its floor'])
  })

  it('passes without running anything when no mutation-tested source changed', () => {
    const system = fakeSystem({
      files: { '.harness/config.yml': CONFIG },
      git: { 'merge-base origin/main HEAD': ['b45e'], 'diff --name-only --diff-filter=AMR b45e': ['README.md'] },
    })

    const actual = run([], {}, system)

    assert.equal(actual, 0)
    assert.deepEqual(system.logs, ['✓ no mutation-tested source changed since origin/main'])
    assert.deepEqual(system.calls, [])
  })

  it('scores the changed files against the configured threshold and fails below it, skipping test support', () => {
    const system = fakeSystem({
      files: {
        '.harness/config.yml': CONFIG,
        '.harness/code-rules.json': JSON.stringify({ test_support: ['app/src/testing/**'] }),
        'app/stryker.config.json': '{"mutate":[]}',
        'app/reports/mutation-changed/mutation.json': report(['Killed', 'Survived', 'Survived']),
      },
      git: {
        'merge-base origin/main HEAD': ['b45e'],
        'diff --name-only --diff-filter=AMR b45e': ['app/src/lib/authorization.ts', 'app/src/testing/test-utils.tsx'],
      },
    })

    const actual = run([], {}, system)

    assert.equal(actual, 1)
    assert.deepEqual(JSON.parse(system.written['app/reports/stryker.changed.json']).mutate, ['src/lib/authorization.ts'])
    assert.deepEqual(system.logs, ['✗ app: 33% (1/3 mutants killed, threshold 50%)'])
  })

  it('passes when the package reaches the threshold given on the command line', () => {
    const system = fakeSystem({
      files: {
        'app/stryker.config.json': '{"mutate":[]}',
        'app/reports/mutation-changed/mutation.json': report(['Killed', 'Survived']),
      },
      refs: ['main'],
      git: { 'merge-base main HEAD': ['b45e'], 'diff --name-only --diff-filter=AMR b45e': ['app/src/lib/authorization.ts'] },
    })

    const actual = run(['--base', 'main', '--threshold', '50'], {}, system)

    assert.equal(actual, 0)
    assert.deepEqual(system.logs, ['✓ app: 50% (1/2 mutants killed, threshold 50%)'])
  })
})
