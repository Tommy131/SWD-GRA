// Kopiert die benötigten Bibliotheken nach public/vendor und das Anforderungsdokument nach public/dokumente, damit der Server rein statisch ausliefern kann.
import { mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  ['node_modules/three/build/three.module.js', 'public/vendor/three/three.module.js'],
  ['node_modules/three/build/three.core.js', 'public/vendor/three/three.core.js'],
  ['node_modules/three/examples/jsm/renderers/CSS2DRenderer.js', 'public/vendor/three/addons/renderers/CSS2DRenderer.js'],
  ['node_modules/three/examples/jsm/objects/Sky.js', 'public/vendor/three/addons/objects/Sky.js'],
  ['node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', 'public/vendor/three/addons/utils/BufferGeometryUtils.js'],
  ['node_modules/three/examples/jsm/utils/SkeletonUtils.js', 'public/vendor/three/addons/utils/SkeletonUtils.js'],
  ['node_modules/three/examples/jsm/loaders/GLTFLoader.js', 'public/vendor/three/addons/loaders/GLTFLoader.js'],
  ['node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js', 'public/vendor/three/addons/geometries/RoundedBoxGeometry.js'],
  ['node_modules/three/LICENSE', 'public/vendor/three/LICENSE'],
  ['node_modules/qrcode-generator/dist/qrcode.mjs', 'public/vendor/qrcode/qrcode.mjs'],
  ['docs/Testat2_SW-Design.pdf', 'public/dokumente/Testat2_SW-Design.pdf'],
];
for (const [from, to] of files) {
  mkdirSync(dirname(join(root, to)), { recursive: true });
  copyFileSync(join(root, from), join(root, to));
}
console.log(`vendor und dokumente: ${files.length} Dateien kopiert`);
