#!/usr/bin/env node
// Build a relocatable AV/Iced editor and the Rust library checked by that exact EXE.
// Node and the Auto SDK are build tools only. Always use a fresh --output-dir.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { prepareStartup } from "./prepare-startup.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { values } = parseArgs({
  options: {
    "autostack-root": { type: "string" },
    "output-dir": { type: "string" },
    "build-dir": { type: "string" },
    "host-lockfile": { type: "string" },
    "backend-lockfile": { type: "string" },
  },
});
if (!["linux", "win32"].includes(process.platform)) throw Error("Use a Windows or Linux build host");

const output = resolve(values["output-dir"] || join(root, "target", "portable"));
if (existsSync(output)) throw Error("Refusing to mix release inputs with an existing directory");
const sdk = resolve(values["autostack-root"] ?? join(root, ".."));
const build = values["build-dir"] ? resolve(values["build-dir"]) : mkdtempSync(join(tmpdir(), "auto-jade-build-"));
const env = { ...process.env };
for (const name of ["lang", "ui", "web", "down", "parser", "man"]) {
  env["AUTO_" + name.toUpperCase() + "_ROOT"] = join(sdk, "auto-" + name);
}
env.CARGO_TARGET_DIR = resolve(env.CARGO_TARGET_DIR || join(build, "target"));
env.RUST_MIN_STACK ||= "33554432";
const run = (exe, args, cwd, extra = {}) => {
  const result = spawnSync(exe, args, {
    cwd, env: { ...env, ...extra }, windowsHide: true, stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(exe + " failed with status " + result.status);
};

// Allow an isolated product worktree alongside a separate SDK checkout.
const host = join(build, "launcher");
mkdirSync(host, { recursive: true });
for (const file of ["src/main.rs", "src/startup.rs", "build.rs", "auto-jade.ico", "native_app.at", "native_store.at"]) {
  cpSync(join(root, "launcher", file), join(host, file));
}
for (const dir of ["src/front", "src/back", "vendor/themes"]) {
  cpSync(join(root, dir), join(build, dir), { recursive: true });
}
const cargo = readFileSync(join(root, "launcher/Cargo.toml"), "utf8")
  .replaceAll("../../auto-", sdk.replaceAll("\\", "/") + "/auto-");
const version = /^version = "([^"]+)"/m.exec(cargo)?.[1];
if (!version || version !== /^version: "([^"]+)"/m.exec(readFileSync(join(root, "pac.at"), "utf8"))?.[1]) {
  throw Error("launcher/Cargo.toml and pac.at versions must agree");
}
writeFileSync(join(host, "Cargo.toml"), cargo);
const hostLock = values["host-lockfile"] || join(sdk, "auto-ui", "Cargo.lock");
if (existsSync(hostLock)) cpSync(hostLock, join(host, "Cargo.lock"));
const exeName = "auto-jade" + (process.platform === "win32" ? ".exe" : "");
const exe = join(output, exeName);
const project = join(build, "native");
const bundle = join(output, "native");
const bootstrap = mkdtempSync(join(build, "bootstrap-"));
const tool = join(bootstrap, exeName);
const built = join(env.CARGO_TARGET_DIR, "release", exeName);
run("cargo", ["build", "--release"], host, { AUTO_JADE_PROGRAM_DIR: "" });
cpSync(built, tool);
if (values["backend-lockfile"]) {
  mkdirSync(join(project, "rust-workspace"), { recursive: true });
  cpSync(values["backend-lockfile"], join(project, "rust-workspace", "Cargo.lock"));
}
run(tool, ["--prepare-rq-backend", project, join(bootstrap, "native")], build, { AUTO_JADE_BUILD_BACKEND: "1" });
const program = prepareStartup(tool, build);
run("cargo", ["build", "--release"], host, { AUTO_JADE_PROGRAM_DIR: program });
mkdirSync(output, { recursive: true });
cpSync(built, exe);
// Bind the backend to the final executable, never to the build helper.
run(exe, ["--prepare-rq-backend", project, bundle], build, { AUTO_JADE_BUILD_BACKEND: "1" });
run(exe, ["--self-check"], output);
console.log(JSON.stringify({ inputDir: output, entrypoint: exeName, version }));
