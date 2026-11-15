import { build } from '../../tmp/robot3d-build/node_modules/esbuild/lib/main.js';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const result = await build({entryPoints:[fileURLToPath(new URL('./model.js',import.meta.url))],bundle:true,write:false,minify:true,format:'iife',target:'es2020',loader:{'.png':'dataurl'},nodePaths:[fileURLToPath(new URL('../../tmp/robot3d-build/node_modules',import.meta.url))],legalComments:'inline'});
const template = await readFile(new URL('./shell.html',import.meta.url),'utf8');
const [arenaCSS,arenaHTML]=await Promise.all([readFile(new URL('./arena.css',import.meta.url),'utf8'),readFile(new URL('./arena.html',import.meta.url),'utf8')]);
const script = result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
await writeFile(new URL('../line-following-car-3d.html',import.meta.url),template.replace('/* ARENA_STYLES */',()=>arenaCSS).replace('<!-- ARENA_SECTION -->',()=>arenaHTML).replace('/* BUNDLED_MODEL */',()=>script));
console.log('Built standalone HTML. All scripts and textures are embedded.');
