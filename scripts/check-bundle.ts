import { readFileSync, statSync } from 'node:fs';
const match = readFileSync('dist/sw.js', 'utf8').match(/cache\.addAll\((\[.*?\])\)/);
if (!match) throw new Error('Missing offline shell');
const urls = JSON.parse(match[1]) as string[];
const assets = urls.filter(url => url.startsWith('/assets/'));
const bytes = assets.reduce((sum, url) => sum + statSync('dist' + url).size, 0);
console.log(`Offline shell contains ${assets.length} assets totaling ${bytes} bytes`);
if (!assets.some(url => url.includes('ChatScreen')) || bytes > 4000000) {
  throw new Error('Missing chat or exceeded the 4 MB uncompressed offline budget');
}
