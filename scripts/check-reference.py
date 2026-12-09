import glob
import os
import re
import subprocess
import sys

import yaml

problems = []


class UniqueKeyLoader(yaml.SafeLoader):
    pass


def unique_mapping(loader, node, deep=False):
    keys = [loader.construct_object(key, deep=deep) for key, _ in node.value]
    duplicated = sorted({key for key in keys if keys.count(key) > 1}, key=str)
    if duplicated:
        raise yaml.constructor.ConstructorError(None, None, f"duplicate keys {duplicated} (line {node.start_mark.line + 1}); one fact has one place", node.start_mark)
    return loader.construct_mapping(node, deep)


UniqueKeyLoader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, unique_mapping)


def load_unique(path):
    try:
        return yaml.load(open(path, encoding="utf-8"), Loader=UniqueKeyLoader), None
    except yaml.YAMLError as error:
        return None, f"{path}: {str(error).splitlines()[0] if str(error) else error}"


def frontmatter(path):
    text = open(path, encoding="utf-8").read()
    if not text.startswith("---\n"):
        return None, "no frontmatter"
    end = text.find("\n---\n", 4)
    if end < 0:
        return None, "unterminated frontmatter"
    try:
        return yaml.safe_load(text[4:end]), None
    except yaml.YAMLError as error:
        return None, f"invalid YAML: {str(error).splitlines()[0]} (quote the value)"


manifest, error = load_unique("harness.manifest.yml")
if error:
    print(f"✗ harness reference:\n  {error}")
    sys.exit(1)
STACK = manifest.get("stack") or ""
if not STACK or not os.path.isfile(f"{STACK}/pack.json"):
    problems.append("harness.manifest.yml: stack must name the stack pack folder, with a pack.json")
version = str(manifest.get("version") or "")
if not re.fullmatch(r"\d+\.\d+\.\d+", version):
    problems.append("harness.manifest.yml: version must be <major>.<minor>.<patch>; the release tag is v<version>")

for path in sorted(glob.glob(f"{STACK}/instructions/*.md")):
    data, error = frontmatter(path)
    if error or not isinstance(data, dict) or not data.get("applyTo"):
        problems.append(f"{path}: needs frontmatter with applyTo, or Copilot never applies it ({error or 'applyTo missing'})")
    elif "/_." in data["applyTo"]:
        problems.append(f"{path}: applyTo has '_.' where a markdown formatter replaced '*.'")

PRESET = ".harness/presets/harness-slice"
if not os.path.isfile(f"{PRESET}/preset.yml"):
    problems.append(f"{PRESET}/preset.yml is missing; harness-kit's install copies the spec-kit preset from the reference")
for path in sorted(glob.glob(f"{PRESET}/commands/*.md")):
    data, error = frontmatter(path)
    if error or not isinstance(data, dict) or not data.get("description"):
        problems.append(f"{path}: spec-kit command needs frontmatter with a description ({error or 'description missing'})")

config, error = load_unique(".harness/config.yml")
if error:
    print(f"✗ harness reference:\n  {error}")
    sys.exit(1)
plugin = str(config.get("plugin") or "")
if not re.fullmatch(r"harness-kit@\d+\.\d+\.\d+", plugin):
    problems.append(".harness/config.yml: plugin must be harness-kit@<version>, the plugin version harness-setup last applied here")
if config.get("reference", {}).get("ref") != f"v{version}":
    problems.append(f".harness/config.yml: reference.ref must be v{version} (harness.manifest.yml → version)")

justfile_lines = open("justfile", encoding="utf-8").read().splitlines() if os.path.isfile("justfile") else []
recipes = {match.group(1) for line in justfile_lines if ":=" not in line.split("#")[0] and not re.match(r"(set|export|alias|import|mod)\s", line) and (match := re.match(r"@?([A-Za-z_][\w-]*)\b[^#]*:(\s|$)", line))}
for key, command in (config.get("commands") or {}).items():
    if not isinstance(command, str) or not command.strip():
        continue
    words = command.split()
    missing = [word for word in words[1:] if not word.startswith("-") and word not in recipes]
    if words[0] != "just" or missing:
        problems.append(f".harness/config.yml: commands.{key} must be `just <recipe>...` with every recipe in the justfile (harness-kit runs and reads commands as just recipes){'; missing ' + ', '.join(missing) if missing else ''}")

tracked = subprocess.run(["git", "ls-files"], capture_output=True, text=True, check=True).stdout.splitlines()
markdown = {path: open(path, encoding="utf-8").read() for path in tracked if path.lower().endswith(".md") and os.path.isfile(path)}
for path in markdown:
    if os.path.basename(path).lower() == "readme.md" and "/" in path and not any(path in text for other, text in markdown.items() if other != path):
        problems.append(f"{path}: a README no other document links to; link it where its folder is described, or delete it if it is not about this repository")

if problems:
    print("✗ harness reference:\n  " + "\n  ".join(problems))
    sys.exit(1)
print(f"✓ harness reference {version}: stack pack {STACK}, spec-kit preset, {plugin}")
