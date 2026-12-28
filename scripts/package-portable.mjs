#!/usr/bin/env node
// AutoPacs accepts only the release native editor and its matched library.
import { spawnSync } from "node:child_process";
import { copyFileSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { values } = parseArgs({ options: Object.fromEntries([
  "input-dir", "output-dir", "commit", "tag", "os", "arch", "packager", "pacs-root",
  "products", "approvals", "patch-from-dir", "release-notes",
].map(name => [name, { type: "string" }])) });
const pac = join(repo, "pac.at");
const version = /^version: "([^"]+)"/m.exec(readFileSync(pac, "utf8"))?.[1];
const os = process.platform === "win32" ? "windows" : process.platform;
const arch = { x64: "x86_64", arm64: "aarch64" }[process.arch];
if (!["windows", "linux"].includes(os) || !arch ||
    (values.os && values.os !== os) || (values.arch && values.arch !== arch)) {
  throw Error("Build and verify the native editor on its target platform");
}
if (!values["output-dir"] || !/^[0-9a-f]{40}$/.test(values.commit) || !version || values.tag !== "v" + version) {
  throw Error("Expected --output-dir DIR --commit <40 hex> --tag v" + version);
}
const inputDir = resolve(values["input-dir"] || join(repo, "target", "portable"));
const entrypoint = os === "windows" ? "auto-jade.exe" : "auto-jade";
const library = os === "windows" ? "backend.dll" : "backend.so";
const expected = [entrypoint, join("native", library), join("native", "rq-backend.json")];
const files = readdirSync(inputDir, { recursive: true });
if (files.length !== expected.length + 1 || lstatSync(join(inputDir, "native")).isSymbolicLink() ||
    !expected.every(file => lstatSync(join(inputDir, file)).isFile())) {
  throw Error("Expected only the native executable, backend library and receipt");
}
const exe = join(inputDir, entrypoint);
const check = spawnSync(exe, ["--self-check"], { stdio: "inherit", windowsHide: true });
if (check.status !== 0) throw Error("Native backend binding failed");
const pacsRoot = resolve(values["pacs-root"] || join(repo, "..", "auto-pacs"));
const { packagePayload, verifyPayload } = await import(pathToFileURL(join(pacsRoot, "scripts/package-payload.mjs")).href);
const outputDir = resolve(values["output-dir"]);
const opts = {
  pac, outputDir, os, arch, entrypoint, emitFilemap: true, commit: values.commit, tag: values.tag,
  products: values.products || join(pacsRoot, "catalog", "products.at"),
  approvals: values.approvals || join(pacsRoot, "catalog", "approved-repositories.json"),
  releaseNotes: values["release-notes"], packager: values.packager || process.env.PACS_PACKAGER,
};
const result = packagePayload({ ...opts, inputDir, patchFromDir: values["patch-from-dir"] });
const verified = verifyPayload(opts);
if (!verified.verified) throw Error("Native package verification failed");
const artifact = result.zip + ".artifact.json";
copyFileSync(join(outputDir, "artifact.json"), join(outputDir, artifact));
console.log(JSON.stringify({ ...result, artifact_asset: artifact, verified: true }));
