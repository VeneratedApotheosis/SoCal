const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { parse } = require('jsonc-parser');

const functionsPath = 'supabase/functions/';

function selectFunctions(functionNames, changedPaths) {
  if (changedPaths === null || changedPaths.some((file) =>
    file === 'supabase/config.jsonc' ||
    file.startsWith(`${functionsPath}_shared/`) ||
    (file.startsWith(functionsPath) && !file.slice(functionsPath.length).includes('/'))
  )) return functionNames;

  return functionNames.filter((name) => changedPaths.some((file) => file.startsWith(`${functionsPath}${name}/`)));
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

function deploymentBase(base) {
  if (!base) return null;
  // Earlier frontend-only releases never ran the function deployment step.
  try {
    git(['merge-base', '--is-ancestor', base, 'HEAD']);
    git(['cat-file', '-e', `${base}:scripts/changed-edge-functions.cjs`]);
    return base;
  } catch {
    return null;
  }
}

function main() {
  const errors = [];
  const config = parse(readFileSync('supabase/config.jsonc', 'utf8'), errors, { allowTrailingComma: true });
  if (errors.length) throw new Error('Invalid Supabase configuration');
  const names = readdirSync(functionsPath, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .filter((name) => {
      const settings = config.functions?.[name];
      if (settings?.enabled === false) return false;
      const entrypoint = settings?.entrypoint ? path.join('supabase', settings.entrypoint) : `${functionsPath}${name}/index.ts`;
      return existsSync(entrypoint);
    })
    .sort();

  const base = deploymentBase(process.argv[2]);
  const changed = base ? git(['diff', '--name-only', '--no-renames', '-z', base, 'HEAD']).split('\0').filter(Boolean) : null;
  process.stdout.write(JSON.stringify(selectFunctions(names, changed)));
}

if (require.main === module) main();
module.exports = { selectFunctions };
