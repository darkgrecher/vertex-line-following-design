import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const bundleOptions = {bundle:true,write:false,minify:true,format:'iife',target:'es2020',legalComments:'inline'};
const worker = await build({...bundleOptions,entryPoints:[fileURLToPath(new URL('./sketch/worker-entry.js',import.meta.url))]});
const result = await build({...bundleOptions,entryPoints:[fileURLToPath(new URL('./model.js',import.meta.url))],
  loader:{'.png':'dataurl','.ino':'text'},
  define:{SKETCH_WORKER_SOURCE:JSON.stringify(worker.outputFiles[0].text)}});
const template = await readFile(new URL('./shell.html',import.meta.url),'utf8');
const [arenaCSS, arenaHTML, projectLicense, threeLicense] = await Promise.all([
  readFile(new URL('./arena.css', import.meta.url), 'utf8'),
  readFile(new URL('./arena.html', import.meta.url), 'utf8'),
  readFile(new URL('../LICENSE', import.meta.url), 'utf8'),
  readFile(new URL('../LICENSE', import.meta.resolve('three')), 'utf8'),
]);
const notices = `/*! LineMavericks source code\n${projectLicense.trim()}\n\nEmbedded reference images and artwork are outside the scope of this license.\n\nBundled Three.js\n${threeLicense.trim()}\n*/\n`;
const script = `${notices}${result.outputFiles[0].text}`.replace(/<\/script/gi,'<\\/script');
await writeFile(new URL('../line-following-car-3d.html',import.meta.url),template.replace('/* ARENA_STYLES */',()=>arenaCSS).replace('<!-- ARENA_SECTION -->',()=>arenaHTML).replace('/* BUNDLED_MODEL */',()=>script));
console.log('Built standalone HTML. All scripts and textures are embedded.');
