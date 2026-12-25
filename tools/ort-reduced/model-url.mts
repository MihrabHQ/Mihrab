/** The recitation model the app pins (src/quran/recite/reciteSource.ts): its address, or `sha`. */
import fs from 'node:fs';
import path from 'node:path';

const source = fs.readFileSync(path.join(import.meta.dirname, '../../src/quran/recite/reciteSource.ts'), 'utf8');
const sha = /[0-9a-f]{64}/.exec(source.slice(source.indexOf('model.int8.onnx')))![0];
const tag = /data-recite-v\d+/.exec(source)![0];
console.log(process.argv[2] === 'sha' ? sha : `https://github.com/MihrabHQ/Mihrab/releases/download/${tag}/model.int8.onnx`);
