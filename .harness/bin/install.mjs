#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { adaptFile, readCapabilities, readRoots } from './adapt-roots.mjs'
import { CODESPACE_BUILD, runsAsCli } from './config.mjs'
import { loadReference, PRESET, REFERENCE, referenceProblems } from './reference-contract.mjs'

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..')
const TEMPLATES = 'skills/harness-setup/templates'
const PLUGIN_INSTRUCTIONS = 'skills/reference/references'
const CONFIG = '.harness/config.yml'
const GITLEAKS = '.gitleaks.toml'
const RULES = '.harness/code-rules.json'
const EVERY_REPOSITORY = ['always', 'backend']
const DEVCONTAINER = '.devcontainer/devcontainer.json'
const REPOSITORY_OWNED = new Set([CONFIG, RULES, '.env.template', GITLEAKS, '.github/pull_request_template.md', '.github/workflows/copilot-setup-steps.yml', DEVCONTAINER])
const ADAPTED = /^\.github\/(instructions|agents)\//
const PLUGIN_OWNED = /^(\.harness\/(bin|presets)\/|\.github\/(agents|instructions)\/|scripts\/agent-hooks\/)/
const TEMPLATE_OWNED = new Set(['AGENTS.md', '.gitignore', '.githooks/pre-commit', '.github/copilot-instructions.md', '.github/copilot/settings.json', '.github/hooks/harness.json', '.github/workflows/harness-guard.yml', '.github/workflows/harness-question.yml', '.harness/pack-files'])
const EXECUTABLE = /^(scripts\/agent-hooks\/[^/]+\.sh|\.githooks\/pre-commit|\.harness\/bin\/[^/]+\.sh)$/
const SCRATCH_IGNORES = ['.scratch/*', '!.scratch/domain/', '.harness/reference/']
const USAGE = 'usage: node <plugin>/bin/install.mjs install|update [<capability id>...]   copies the plugin\'s files, the reference\'s spec-kit preset and the stack pack\'s files into this repository\n       node <plugin>/bin/install.mjs codespace <owner/name>@<tag>   before the first Codespace: writes the stack pack\'s Codespace definition from .scratch/reference and keeps .scratch out of git, so the install changes nothing it is built from'
const SCRATCH_REFERENCE = '.scratch/reference'

const read = (root, file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : null)
const filesUnder = (folder, prefix = '') =>
  readdirSync(folder).flatMap((name) => (statSync(join(folder, name)).isDirectory() ? filesUnder(join(folder, name), `${prefix}${name}/`) : [`${prefix}${name}`]))

const chosenCapabilities = (manifest, configText, ids) => {
  const capabilities = manifest.capabilities && typeof manifest.capabilities === 'object' ? manifest.capabilities : {}
  const known = Object.keys(capabilities)
  const unknown = ids.filter((id) => !known.includes(id))
  if (unknown.length) return { problems: [`unknown capability ${unknown.join(', ')} (the manifest has: ${known.join(', ')})`] }
  const wanted = [...EVERY_REPOSITORY, ...(configText ? readCapabilities(configText) : []), ...ids]
  return { problems: [], capabilities, chosen: known.filter((id) => wanted.includes(id)) }
}

const RELAY = new Set(['codespace.mjs', 'gh.mjs', 'in-codespace.sh', 'handback-pr.sh', 'usage.mjs'])

const sources = (root, plugin, { stack, pack, capabilities, chosen }) => {
  const problems = []
  const entries = []
  const add = (path, file) => entries.push({ path, text: readFileSync(file, 'utf8') })
  for (const path of filesUnder(join(plugin, TEMPLATES))) add(path, join(plugin, TEMPLATES, path))
  for (const name of readdirSync(join(plugin, 'bin')).filter((name) => !name.endsWith('.test.mjs') && !RELAY.has(name))) add(`.harness/bin/${name}`, join(plugin, 'bin', name))
  for (const name of readdirSync(join(plugin, 'agents')).filter((name) => name.endsWith('.agent.md'))) add(`.github/agents/${name}`, join(plugin, 'agents', name))
  const preset = join(root, REFERENCE, PRESET)
  for (const path of filesUnder(preset)) add(`${PRESET}/${path}`, join(preset, path))
  for (const [from, to] of Object.entries(pack.files ?? {})) add(to, join(root, REFERENCE, stack, from))
  const names = [...new Set(chosen.flatMap((id) => capabilities[id]?.instructions ?? []))]
  for (const name of names) {
    const file = [join(plugin, PLUGIN_INSTRUCTIONS, `${name}.md`), join(root, REFERENCE, stack, 'instructions', `${name}.md`)].find(existsSync)
    if (file) add(`.github/instructions/${name}.instructions.md`, file)
    else problems.push(`instruction ${name} is neither ${PLUGIN_INSTRUCTIONS}/${name}.md in the plugin nor ${stack}/instructions/${name}.md in the stack pack`)
  }
  return { problems, entries }
}

const withGitleaksAllow = (text, allow) => {
  const lines = text.split('\n')
  const at = lines.findIndex((line, index) => /^paths\s*=\s*\[.*\]\s*$/.test(line) && lines.slice(0, index).some((above) => above.trim() === '[allowlist]'))
  if (at < 0) return { text, missing: allow }
  const added = allow.filter((path) => !lines[at].includes(`'''${path}'''`))
  lines[at] = added.reduce((line, path) => line.replace(/\]\s*$/, () => `, '''${path}''']`), lines[at])
  return { text: lines.join('\n'), added, missing: [] }
}

const withDomainWords = (text, words) => (Array.isArray(words) && words.length ? `${JSON.stringify({ ...JSON.parse(text), foreign_domain_words: words }, null, 2)}\n` : text)

const PACK_FILES = '.harness/pack-files'

const packDestinations = (root) => {
  const recorded = read(root, PACK_FILES)
  if (recorded !== null) return recorded.split('\n').filter(Boolean)
  const reference = loadReference(join(root, REFERENCE))
  return reference.problems.length ? [] : Object.values(reference.pack.files ?? {})
}

export const writtenByInstall = (root) => {
  const pack = packDestinations(root)
  return (path) => PLUGIN_OWNED.test(path) || TEMPLATE_OWNED.has(path) || REPOSITORY_OWNED.has(path) || pack.includes(path)
}

const ownerOf = (repo) => repo.split('/')[0].toLowerCase()

const originRepository = (root) => spawnSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' }).stdout?.match(/github\.com[:/](.+?)(?:\.git)?\s*$/)?.[1] ?? null

const ANONYMOUS_GIT = ['PATH', 'HTTPS_PROXY', 'https_proxy', 'NO_PROXY', 'no_proxy', 'SSL_CERT_FILE']

export const readableByAnyone = (reference) =>
  spawnSync('git', ['ls-remote', '--exit-code', `https://github.com/${reference}.git`, 'HEAD'], {
    cwd: tmpdir(),
    timeout: 15000,
    stdio: 'ignore',
    env: { ...Object.fromEntries(ANONYMOUS_GIT.filter((name) => process.env[name]).map((name) => [name, process.env[name]])), HOME: tmpdir(), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: 'true' },
  }).status === 0

export const withReferenceAccess = (text, reference, repository, anyoneReads = readableByAnyone) => {
  if (!reference || !repository || ownerOf(reference) !== ownerOf(repository)) return { text }
  let data
  try {
    data = JSON.parse(text)
  } catch {
    return { text, note: `${DEVCONTAINER} is not plain JSON: add read access to ${reference} under customizations.codespaces.repositories by hand` }
  }
  const repositories = ((data.customizations ??= {}).codespaces ??= {}).repositories ??= {}
  if (repositories[reference] || anyoneReads(reference)) return { text }
  repositories[reference] = { permissions: { contents: 'read' } }
  return { text: `${JSON.stringify(data, null, 2)}\n`, added: reference }
}

const withReferenceEnv = (text, wanted) => {
  try {
    const data = JSON.parse(text)
    data.containerEnv = { ...data.containerEnv, HARNESS_REFERENCE: wanted }
    return { text: `${JSON.stringify(data, null, 2)}\n` }
  } catch {
    return { text, note: `${DEVCONTAINER} is not plain JSON: add HARNESS_REFERENCE=${wanted} under containerEnv by hand` }
  }
}

const buildsTheCodespace = (path) => CODESPACE_BUILD.some((input) => path === input || path.startsWith(`${input}/`))

export const codespaceFiles = (root, wanted, anyoneReads = readableByAnyone) => {
  const [repo, tag] = String(wanted ?? '').split('@')
  if (!repo || !tag) return { problems: [USAGE] }
  const reference = loadReference(join(root, SCRATCH_REFERENCE), SCRATCH_REFERENCE)
  if (reference.problems.length) return reference
  if (read(root, DEVCONTAINER) !== null) return { problems: [], actions: [{ verb: 'kept', path: DEVCONTAINER }, ...ignoreScratch(root)], notes: ['this repository has its own Codespace definition: the install only adds read access to the reference'] }
  const actions = []
  const notes = []
  for (const [from, path] of Object.entries(reference.pack.files ?? {}).filter(([, path]) => buildsTheCodespace(path))) {
    let next = readFileSync(join(root, SCRATCH_REFERENCE, reference.stack, from), 'utf8')
    if (path === DEVCONTAINER) {
      const access = withReferenceAccess(next, repo, originRepository(root), anyoneReads)
      const env = withReferenceEnv(access.text, `${repo}@${tag}`)
      next = env.text
      notes.push(...[access.note, env.note].filter(Boolean))
    }
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), next)
    if (EXECUTABLE.test(path)) chmodSync(join(root, path), 0o755)
    actions.push({ verb: 'wrote', path })
  }
  actions.push(...ignoreScratch(root))
  return { problems: [], actions, notes }
}

const ignoreScratch = (root) => {
  const ignore = read(root, '.gitignore') ?? ''
  const ignored = SCRATCH_IGNORES.filter((line) => !ignore.split('\n').includes(line))
  if (!ignored.length) return []
  writeFileSync(join(root, '.gitignore'), `${ignore}${ignore && !ignore.endsWith('\n') ? '\n' : ''}${ignored.join('\n')}\n`)
  return [{ verb: 'merged', path: '.gitignore', detail: ignored.join(', ') }]
}

const isGitRepository = (root) => spawnSync('git', ['rev-parse', '--git-dir'], { cwd: root, encoding: 'utf8' }).status === 0

export const install = (root, { mode, ids = [], plugin = PLUGIN, anyoneReads = readableByAnyone }) => {
  if (!['install', 'update'].includes(mode)) return { problems: [USAGE] }
  if (!existsSync(join(plugin, TEMPLATES))) return { problems: [`${plugin} is not the plugin; run install.mjs from the plugin's bin/, never from .harness/bin`] }
  const configText = read(root, CONFIG)
  if (mode === 'update' && configText === null) return { problems: [`${CONFIG} is missing; this repository has no harness yet, so run install`] }
  const reference = referenceProblems(join(root, REFERENCE), REFERENCE)
  if (reference.problems.length) return reference
  const selection = chosenCapabilities(reference.manifest, configText, ids)
  if (selection.problems.length) return selection
  const { problems, entries } = sources(root, plugin, { ...reference, ...selection })
  if (problems.length) return { problems }
  entries.push({ path: PACK_FILES, text: `${Object.values(reference.pack.files ?? {}).join('\n')}\n` })

  const roots = readRoots(configText ?? '')
  const adaptedChosen = readCapabilities(configText ?? '')
  const actions = []
  for (const [path, text] of new Map(entries.map(({ path, text }) => [path, text]))) {
    const target = join(root, path)
    const have = read(root, path)
    const next = ADAPTED.test(path) ? adaptFile(path, text, roots, adaptedChosen) : path === RULES ? withDomainWords(text, reference.manifest.domain_words) : text
    if (have !== null && REPOSITORY_OWNED.has(path)) actions.push({ verb: 'kept', path })
    else if (have === next) actions.push({ verb: 'unchanged', path })
    else {
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, next)
      actions.push({ verb: have === null ? 'wrote' : 'replaced', path })
    }
    if (EXECUTABLE.test(path)) chmodSync(target, 0o755)
  }

  const notes = []
  const gitleaks = withGitleaksAllow(read(root, GITLEAKS), reference.pack.gitleaks_allow ?? [])
  if (gitleaks.added?.length) {
    writeFileSync(join(root, GITLEAKS), gitleaks.text)
    actions.push({ verb: 'merged', path: GITLEAKS, detail: `gitleaks_allow ${gitleaks.added.join(', ')}` })
  }
  if (gitleaks.missing.length) notes.push(`${GITLEAKS} has no [allowlist] paths line; add ${gitleaks.missing.join(', ')} by hand`)
  const devcontainer = read(root, DEVCONTAINER)
  const access = devcontainer === null ? { text: null } : withReferenceAccess(devcontainer, read(root, `${REFERENCE}/.harness-ref`)?.trim().split('@')[0], originRepository(root), anyoneReads)
  if (access.added) {
    writeFileSync(join(root, DEVCONTAINER), access.text)
    actions.push({ verb: 'merged', path: DEVCONTAINER, detail: `read access to ${access.added}, approved once when a Codespace is created` })
  }
  if (access.note) notes.push(access.note)
  actions.push(...ignoreScratch(root))
  if (!isGitRepository(root)) notes.push('not a git repository: run bash .harness/bin/commit-hook.sh once it is')
  else {
    const hook = spawnSync('bash', ['.harness/bin/commit-hook.sh'], { cwd: root, encoding: 'utf8' })
    notes.push(hook.status === 0 ? 'commit hook enabled (core.hooksPath .githooks)' : `commit hook not enabled: ${(hook.stderr || hook.stdout).trim()}`)
  }
  const extra = selection.chosen.filter((id) => !EVERY_REPOSITORY.includes(id))
  notes.push(`next: node .harness/bin/capabilities.mjs apply${extra.length ? ` ${extra.join(' ')}` : ''}`)
  return { problems: [], actions, notes, chosen: selection.chosen }
}

if (runsAsCli(import.meta.url)) {
  const [mode, ...ids] = process.argv.slice(2)
  const { problems, actions = [], notes = [], chosen = [] } = mode === 'codespace' ? codespaceFiles('.', ids[0]) : install('.', { mode, ids })
  if (problems.length) {
    console.error(`✗ nothing written:\n  ${problems.join('\n  ')}`)
    process.exit(['install', 'update', 'codespace'].includes(mode) ? 1 : 2)
  }
  const count = (verb) => actions.filter((action) => action.verb === verb).length
  if (mode === 'codespace') console.log(`✓ the Codespace definition: ${actions.map(({ verb, path }) => `${verb} ${path}`).join(', ')}`)
  else console.log(`✓ harness-kit ${mode} [${chosen.join(', ')}]: ${count('wrote')} written, ${count('replaced')} replaced, ${count('kept')} kept, ${count('unchanged')} unchanged`)
  for (const { verb, path, detail } of actions.filter((action) => action.verb !== 'unchanged')) {
    const why = verb === 'kept' ? ' (repository-owned: a CHANGELOG migration changes it)' : verb === 'replaced' ? ' (git diff shows the change)' : detail ? ` (${detail})` : ''
    console.log(`  ${verb.padEnd(8)} ${path}${why}`)
  }
  for (const note of notes) console.log(`  ${note}`)
}
