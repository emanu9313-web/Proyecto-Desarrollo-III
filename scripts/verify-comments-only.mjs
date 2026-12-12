#!/usr/bin/env node
/**
 * PROPÓSITO: comprobar que un cambio SOLO agregó o editó comentarios (guía §13.5, Fase 12). Para cada archivo
 *   modificado respecto a un commit base compara el código "sin comentarios" de las dos versiones:
 *     - .ts / .tsx: se transpila con ts.transpileModule y removeComments: true (así el formato no importa);
 *       los .d.ts se reimprimen sin comentarios con el printer de TypeScript;
 *     - .css: se quitan los bloques /* … *\/;
 *     - Dockerfile, .yml, .yaml, .sh: se quitan las líneas que empiezan con # y las líneas vacías.
 *   Si hay una sola diferencia, el script lo dice y termina con código 1 (el cambio se debe revertir).
 *   Los archivos nuevos o borrados también fallan: la Fase 12 no crea ni elimina código.
 * CAPA: verificación (no forma parte de ningún servicio).
 * SE CONECTA CON: git (lee la versión base con `git show`) y el compilador de TypeScript del monorepo.
 * LIBRERÍAS: typescript (transpileModule), node:child_process y node:fs.
 * USO: node scripts/verify-comments-only.mjs <commit-base> [rutas…]
 *      node scripts/verify-comments-only.mjs feature/entrega-2 services/users-service services/api-gateway frontend
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const [base, ...paths] = process.argv.slice(2);
if (!base) {
  console.error('Uso: node scripts/verify-comments-only.mjs <commit-base> [rutas…]');
  process.exit(2);
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
// Cambios del árbol de trabajo (incluye lo no confirmado) contra la base, con su estado: M, A, D, R…
const changes = git('diff', '--name-status', '--no-renames', base, '--', ...paths).trim().split('\n').filter(Boolean)
  .map((line) => { const [status, file] = line.split('\t'); return { status, file }; });

function strip(file, raw) {
  const source = raw.replace(/\r\n/g, '\n'); // Windows (CRLF) y git (LF) deben compararse igual
  if (file.endsWith('.d.ts')) {
    // Los archivos de declaración no se pueden transpilar: se reimprimen sin comentarios.
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.ESNext, false, ts.ScriptKind.TS);
    return ts.createPrinter({ removeComments: true }).printFile(sourceFile).trim();
  }
  if (/\.(ts|tsx|mts|cts)$/.test(file)) {
    return ts.transpileModule(source, {
      fileName: file,
      compilerOptions: { removeComments: true, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve, experimentalDecorators: true, emitDecoratorMetadata: false },
      reportDiagnostics: false,
    }).outputText.trim();
  }
  if (file.endsWith('.css')) return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();
  if (/(^|\/)Dockerfile$|\.(ya?ml|sh)$/.test(file)) {
    return source.split(/\r?\n/).filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#')).join('\n');
  }
  return source; // cualquier otro tipo de archivo se compara tal cual
}

let failures = 0;
for (const { status, file } of changes) {
  if (status !== 'M') {
    console.log(`  ✘ ${file}: ${status === 'A' ? 'archivo nuevo' : status === 'D' ? 'archivo borrado' : `cambio ${status}`} (la Fase 12 solo agrega comentarios)`);
    failures += 1;
    continue;
  }
  const before = strip(file, git('show', `${base}:${file}`));
  const after = strip(file, readFileSync(file, 'utf8'));
  if (before !== after) {
    const lines = [before.split('\n'), after.split('\n')];
    const at = lines[0].findIndex((line, i) => line !== lines[1][i]);
    console.log(`  ✘ ${file}: cambió el código, no solo comentarios (primera diferencia en la línea ${at + 1} sin comentarios)`);
    console.log(`      antes:   ${lines[0][at] ?? '(fin)'}`);
    console.log(`      después: ${lines[1][at] ?? '(fin)'}`);
    failures += 1;
  }
}

if (failures) {
  console.log(`✘ ${failures} de ${changes.length} archivos cambiaron algo más que comentarios.`);
  process.exit(1);
}
console.log(`✔ ${changes.length} archivos modificados: solo cambiaron comentarios (base ${base}).`);
