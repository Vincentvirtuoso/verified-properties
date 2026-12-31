import { cpSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "../../shared/styles");
const dest = path.resolve(here, "../styles");

if (!existsSync(src)) {
  console.error(`[sync-styles] Source not found: ${src}`);
  process.exit(1);
}

function sameTree(source, target) {
  if (!existsSync(target) || !statSync(target).isDirectory()) return false;
  const sourceEntries = readdirSync(source).sort();
  const targetEntries = readdirSync(target).sort();
  if (sourceEntries.length !== targetEntries.length) return false;
  return sourceEntries.every((name, index) => {
    if (name !== targetEntries[index]) return false;
    const sourcePath = path.join(source, name);
    const targetPath = path.join(target, name);
    if (statSync(sourcePath).isDirectory()) return sameTree(sourcePath, targetPath);
    return statSync(targetPath).isFile() && readFileSync(sourcePath).equals(readFileSync(targetPath));
  });
}

if (!sameTree(src, dest)) cpSync(src, dest, { recursive: true, force: true });

console.log(`[sync-styles] Copied ${src} -> ${dest}`);
