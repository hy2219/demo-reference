import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { isAbsolute, posix } from 'node:path'
import {
  CONFIG_FILE,
  ENV_FILE,
  FRAGMENT_KINDS,
  fragmentConflicts,
  fragmentEntries,
  missingEntries,
  parseManifestCapabilities,
  presentEntries,
  RULES_FILE,
  SETUP_FILE,
  yamlEntries,
} from '../.harness/bin/code-rules.mjs'
import { parseYaml } from '../.harness/bin/config.mjs'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isStringList = (value) => Array.isArray(value) && value.every((member) => typeof member === 'string')
const text = readFileSync('harness.manifest.yml', 'utf8')
const manifest = parseYaml(text)
const practices = isObject(manifest.practices) ? manifest.practices : {}
const practiceIds = Object.keys(practices)
const practiceFiles = (practice) =>
  isObject(practice) && typeof practice.what === 'string' && practice.what.trim() && isStringList(practice.files)
    ? practice.files
    : null
const files = practiceIds.flatMap((id) => practiceFiles(practices[id]) ?? [])
const unreadable = [
  ...(isObject(manifest.practices) ? [] : ['harness.manifest.yml: practices must map ids to { what, files }']),
  ...practiceIds
    .filter((id) => !practiceFiles(practices[id])?.length)
    .map((id) => `practice ${id}: needs what: <text> and files: [paths]`),
]

const CONFIG_KEYS = ['product', 'commands', 'paths', 'human_gates', 'parallel']
const LIST_KEYS = ['practices', 'instructions']
const INTERVIEW_KEYS = ['ask', 'default', 'skeleton']
const ALWAYS = ['always', 'backend']
const stack = typeof manifest.stack === 'string' ? manifest.stack : ''
const PACK = `${stack}/pack.json`
const RENDERED_INSTRUCTIONS = '.github/instructions'
const PLUGIN_INSTRUCTIONS = `${RENDERED_INSTRUCTIONS} (from the plugin)`
const STACK_INSTRUCTIONS = `${stack}/instructions`
const markdownNames = (folder) =>
  existsSync(folder)
    ? readdirSync(folder)
        .filter((name) => name.endsWith('.md'))
        .map((name) => name.slice(0, -'.md'.length))
    : []
const stackInstructions = markdownNames(STACK_INSTRUCTIONS)
const pluginInstructions = existsSync(RENDERED_INSTRUCTIONS)
  ? readdirSync(RENDERED_INSTRUCTIONS)
      .filter((name) => name.endsWith('.instructions.md'))
      .map((name) => name.slice(0, -'.instructions.md'.length))
      .filter((name) => !stackInstructions.includes(name))
  : []
const instructionNames = [...pluginInstructions, ...stackInstructions]
const instructionFile = (name) =>
  pluginInstructions.includes(name)
    ? `${RENDERED_INSTRUCTIONS}/${name}.instructions.md`
    : `${STACK_INSTRUCTIONS}/${name}.md`
const CODE_RULES_KEYS = [
  'implementation',
  'no_comments',
  'test_support',
  'domain_free',
  'companions',
  'pyramid',
  'language',
]
const PACK_KEYS = ['files', 'env', 'setup_steps', 'config', 'code_rules', 'gitleaks_allow']
const PACK_DESTINATIONS = [
  '.devcontainer/devcontainer.json',
  '.harness/toolchain.yml',
  '.harness/bin/bootstrap-tools.sh',
  'scripts/agent-hooks/quick-check.sh',
]
const GITLEAKS_FILE = '.gitleaks.toml'

const shapeProblems = (id, capability) => {
  const problems = []
  if (!isStringList(capability.practices) || capability.practices.length === 0)
    problems.push(`capability ${id} needs practices: [ids]`)
  for (const key of Object.keys(capability).filter(
    (key) => !LIST_KEYS.includes(key) && !FRAGMENT_KINDS.includes(key) && !INTERVIEW_KEYS.includes(key),
  )) {
    problems.push(
      `capability ${id}: unknown key ${key} (allowed: ${[...LIST_KEYS, ...FRAGMENT_KINDS, ...INTERVIEW_KEYS].join(', ')})`,
    )
  }
  for (const key of INTERVIEW_KEYS.filter(
    (key) => key in capability && (typeof capability[key] !== 'string' || !capability[key].trim()),
  )) {
    problems.push(`capability ${id}: ${key} must be a non-empty JSON string`)
  }
  if (!ALWAYS.includes(id)) {
    for (const key of ['ask', 'default'].filter((key) => !(key in capability))) {
      problems.push(`capability ${id} needs ${key}: harness-start asks it in the interview`)
    }
  }
  for (const name of (capability.instructions ?? []).filter((name) => !instructionNames.includes(name))) {
    problems.push(
      `capability ${id}: instructions names ${name}, which is neither ${PLUGIN_INSTRUCTIONS}/${name}.md nor ${STACK_INSTRUCTIONS}/${name}.md`,
    )
  }
  if ('env' in capability && !isStringList(capability.env))
    problems.push(`capability ${id}: env must be a list of strings`)
  problems.push(...stepProblems(`capability ${id}`, capability.setup_steps))
  for (const [key, allowed] of [
    ['config', CONFIG_KEYS],
    ['code_rules', CODE_RULES_KEYS],
  ]) {
    if (!(key in capability)) continue
    if (!isObject(capability[key])) {
      problems.push(`capability ${id}: ${key} must be an object`)
      continue
    }
    for (const unknown of Object.keys(capability[key]).filter((name) => !allowed.includes(name))) {
      problems.push(`capability ${id}: ${key}.${unknown} is not a key it may add (allowed: ${allowed.join(', ')})`)
    }
  }
  return problems
}

const stepProblems = (owner, steps = []) =>
  steps.flatMap((step, index) => {
    const problems = []
    if (
      !isObject(step) ||
      typeof step.if !== 'string' ||
      !/\bhashFiles\(/.test(step.if) ||
      [step.run, step.uses].filter(Boolean).length !== 1
    ) {
      problems.push(
        `${owner}: setup_steps[${index}] needs if: hashFiles('<a file it needs>') != '' and one of run or uses`,
      )
    }
    if (isObject(step) && typeof step.uses === 'string' && !/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/.test(step.uses)) {
      problems.push(
        `${owner}: setup_steps[${index}].uses must be owner/repo@<40-character commit sha> and nothing else; a "# version" note in the value becomes part of the ref when it is written to YAML`,
      )
    }
    return problems
  })

const optional = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '')
const config = optional(CONFIG_FILE)
const present = presentEntries(JSON.parse(readFileSync(RULES_FILE, 'utf8')), {
  config,
  env: optional(ENV_FILE),
  setup: optional(SETUP_FILE),
})
const LOCATIONS = { env: ENV_FILE, setup_steps: SETUP_FILE, config: CONFIG_FILE, code_rules: RULES_FILE }

const presenceProblems = (id, capability) =>
  Object.entries(fragmentEntries(capability)).flatMap(([kind, markers]) =>
    missingEntries(markers, present[kind]).map(
      (marker) =>
        `capability ${id} adds ${marker.path ? `${marker.path} → ` : ''}"${marker.value}", but ${LOCATIONS[kind]} here does not have it`,
    ),
  )

const regexProblems = (where, sources) =>
  sources.flatMap((source) => {
    try {
      new RegExp(source)
      return []
    } catch (error) {
      return [`${where}: ${JSON.stringify(source)} is not a regular expression (${error.message})`]
    }
  })

const languageProblems = (language = {}) => {
  const where = `${PACK} → code_rules.language`
  return [
    ...regexProblems(`${where}.compile_failures`, language.compile_failures ?? []),
    ...regexProblems(`${where}.progress_lines`, language.progress_lines ?? []),
    ...regexProblems(`${where}.placeholders`, language.placeholders ?? []),
    ...regexProblems(`${where}.branch_operators`, Object.values(language.branch_operators ?? {}).flat()),
    ...regexProblems(`${where}.behaviour`, Object.values(language.behaviour ?? {}).flat()),
    ...regexProblems(
      `${where}.packages`,
      (language.packages ?? []).flatMap((entry) => [entry.declaration, entry.import]),
    ),
    ...regexProblems(
      `${where}.relative_imports`,
      (language.relative_imports ?? []).map((entry) => entry.pattern),
    ),
    ...regexProblems(
      `${where}.modules`,
      language.modules ? [language.modules.dependency, language.modules.test_configuration] : [],
    ),
  ]
}

const packProblems = () => {
  if (!stack) return [['harness.manifest.yml: stack names no stack pack folder'], null]
  if (!existsSync(PACK)) return [[`harness.manifest.yml: stack is ${stack}, but ${PACK} does not exist`], null]
  let pack
  try {
    pack = JSON.parse(readFileSync(PACK, 'utf8'))
  } catch (error) {
    return [[`${PACK}: ${error.message}`], null]
  }
  const problems = Object.keys(pack)
    .filter((key) => !PACK_KEYS.includes(key))
    .map((key) => `${PACK}: unknown key ${key} (allowed: ${PACK_KEYS.join(', ')})`)
  const files = isObject(pack.files) ? pack.files : {}
  if (!isObject(pack.files)) problems.push(`${PACK}: files must map pack files to repository paths`)
  const unsafe = (path) => isAbsolute(path) || /^[A-Za-z]:/.test(path) || path.split(/[\\/]/).includes('..')
  for (const [source, destination] of Object.entries(files)) {
    if (unsafe(source))
      problems.push(`${PACK}: files source ${source} must stay inside ${stack}/ (no .., not absolute)`)
    if (
      typeof destination === 'string' &&
      (unsafe(destination) || /^\.git(\/|$)/.test(posix.normalize(destination.replaceAll('\\', '/'))))
    )
      problems.push(`${PACK}: files → ${destination} must be a relative repository path without .. and outside .git/`)
    if (!existsSync(`${stack}/${source}`))
      problems.push(`${PACK}: files names ${stack}/${source}, which does not exist`)
    if (typeof destination !== 'string' || !destination)
      problems.push(`${PACK}: files → ${source} needs a repository path`)
    else if (existsSync(`${stack}/${source}`) && !readFileSync(`${stack}/${source}`).equals(readFileSync(destination)))
      problems.push(`${destination} differs from ${stack}/${source}; edit the pack source and copy it`)
  }
  for (const destination of PACK_DESTINATIONS.filter((path) => !Object.values(files).includes(path))) {
    problems.push(`${PACK}: files must provide ${destination}; the plugin's templates and hooks run it`)
  }
  for (const key of ['env', 'gitleaks_allow']) {
    if (key in pack && !isStringList(pack[key])) problems.push(`${PACK}: ${key} must be a list of strings`)
  }
  problems.push(...stepProblems(PACK, pack.setup_steps))
  for (const [key, allowed] of [
    ['config', CONFIG_KEYS],
    ['code_rules', CODE_RULES_KEYS],
  ]) {
    if (!(key in pack)) continue
    if (!isObject(pack[key])) {
      problems.push(`${PACK}: ${key} must be an object`)
      continue
    }
    for (const unknown of Object.keys(pack[key]).filter((name) => !allowed.includes(name))) {
      problems.push(`${PACK}: ${key}.${unknown} is not a key it may add (allowed: ${allowed.join(', ')})`)
    }
  }
  problems.push(...languageProblems(pack.code_rules?.language))
  return [problems, pack]
}

const packPresenceProblems = (pack) => {
  if (!pack) return []
  const problems = Object.entries(
    fragmentEntries({ config: pack.config, code_rules: pack.code_rules ?? {}, env: pack.env }),
  ).flatMap(([kind, markers]) =>
    missingEntries(markers, present[kind]).map(
      (marker) =>
        `${PACK} adds ${marker.path ? `${marker.path} → ` : ''}"${marker.value}", but ${LOCATIONS[kind]} here does not have it`,
    ),
  )
  const setup = optional(SETUP_FILE)
  for (const step of (pack.setup_steps ?? []).filter(isObject)) {
    const value = step.run ?? step.uses
    const found = step.run
      ? missingEntries([{ path: '', value }], present.setup_steps).length === 0
      : setup.includes(value)
    if (!found) problems.push(`${PACK} adds the setup step "${value}", but ${SETUP_FILE} here does not have it`)
  }
  const gitleaks = optional(GITLEAKS_FILE)
  for (const path of (pack.gitleaks_allow ?? []).filter((entry) => !gitleaks.includes(`'''${entry}'''`))) {
    problems.push(`${PACK} adds the allowlist path ${path}, but ${GITLEAKS_FILE} here does not have it`)
  }
  return problems
}

let capabilities = {}
const problems = [...unreadable]
const [stackProblems, pack] = packProblems()
problems.push(...stackProblems)
try {
  capabilities = parseManifestCapabilities(text)
} catch (error) {
  problems.push(error.message)
}
const chosen = Object.values(capabilities).flatMap((capability) => capability.practices ?? [])
const optionalIds = Object.entries(capabilities)
  .filter(([, capability]) => FRAGMENT_KINDS.some((kind) => kind in capability))
  .map(([id]) => id)
const listed = yamlEntries(config)
  .filter((entry) => entry.path === 'capabilities')
  .map((entry) => entry.value)

problems.push(
  ...files.filter((path) => !existsSync(path)).map((path) => `practice file does not exist: ${path}`),
  ...chosen.filter((id) => !practiceIds.includes(id)).map((id) => `capability names an unknown practice: ${id}`),
  ...practiceIds.filter((id) => !chosen.includes(id)).map((id) => `practice no capability uses: ${id}`),
  ...Object.entries(capabilities).flatMap(([id, capability]) => [
    ...shapeProblems(id, capability),
    ...presenceProblems(id, capability),
  ]),
  ...fragmentConflicts({
    ...(pack ? { stack: { config: pack.config ?? {}, code_rules: pack.code_rules ?? {} } } : {}),
    ...capabilities,
  }),
  ...packPresenceProblems(pack),
  ...pluginInstructions
    .filter((name) => stackInstructions.includes(name))
    .map((name) => `${STACK_INSTRUCTIONS}/${name}.md: ${PLUGIN_INSTRUCTIONS}/${name}.md has the same name; keep one`),
  ...instructionNames
    .filter((name) => !Object.values(capabilities).some((capability) => (capability.instructions ?? []).includes(name)))
    .map(
      (name) =>
        `${instructionFile(name)}: no capability lists it under instructions, so harness-start cannot tell which repositories need it`,
    ),
  ...optionalIds
    .filter((id) => !listed.includes(id))
    .map((id) => `${CONFIG_FILE}: capabilities must list ${id}; the reference shows every capability`),
  ...listed
    .filter((id) => !optionalIds.includes(id))
    .map((id) => `${CONFIG_FILE}: capabilities lists ${id}, which harness.manifest.yml adds nothing for`),
)
if (problems.length > 0) {
  console.error(`✗ harness.manifest.yml:\n  ${problems.join('\n  ')}`)
  process.exit(1)
}
console.log(
  `✓ harness.manifest.yml: ${practiceIds.length} practices, ${files.length} files exist, ${optionalIds.length} capability fragments and the stack pack ${stack} present here, ${instructionNames.length} instruction files mapped`,
)
