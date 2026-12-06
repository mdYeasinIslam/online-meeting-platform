/** Isolated test-only adapter for the active server factory. No backend edits. */
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import ts from 'typescript';
const backend=fileURLToPath(new URL('../../../online-meeting-platform-server/',import.meta.url));
const require=createRequire(path.join(backend,'package.json'));
let source=await readFile(path.join(backend,'tests/e2e-server.ts'),'utf8');
source=source.replace('import { createApp } from "../src/App.js";', 'import { createAppCopy as createApp } from "../src/updated/AppCopy.js";');
let code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
code=code.replace(/from "([^\"]+)"/g,(all,spec)=>{
 if(spec.startsWith('node:'))return all;
 const resolved=spec.startsWith('../')?path.resolve(backend,'tests',spec).replace(/\.js$/,'.ts'):require.resolve(spec).replace(/connect-mongo\/dist\/index\.cjs$/,'connect-mongo/dist/index.mjs');
 return `from "${resolved}"`;
});
code=code.replace('new URL("../.env", import.meta.url)',JSON.stringify(path.join(backend,'.env')));
const directory=await mkdtemp(path.join(tmpdir(),'phrase-meeting-api-'));
const file=path.join(directory,'server.mjs');await writeFile(file,code,{mode:0o600});await import(pathToFileURL(file).href);
