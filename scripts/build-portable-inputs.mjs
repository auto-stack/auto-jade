#!/usr/bin/env node
// Cross-platform builder for AutoJade portable bundle inputs.
// Builds:
//   1. launcher/target/release/auto-jade[.exe]
//   2. @autodown/engine/dist (if missing in <autostack-root>/auto-down/autodown/packages/engine)
//   3. gen/front/vue/dist/ (via scripts/regen-vue.mjs, applying mandatory vm-natives + client bridges)
//   4. rust-workspace/target/release/auto-jade-*-back[.exe] (with nested-worktree path repair)
//
// Usage:
//   node scripts/build-portable-inputs.mjs [--autostack-root <dir>] [--auto-cli <path>] [--auto-ui-tool <path>]
//     [--skip-gen] [--skip-launcher] [--skip-vue] [--skip-backend]

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const isWin = process.platform === "win32";
const exeExt = isWin ? ".exe" : "";

function toForward(p) {
  return p.replaceAll("\\", "/");
}

function run(command, args, options = {}) {
  const res = spawnSync(command, args, {
    stdio: "inherit",
    ...options,
  });
  if (res.error) {
    throw new Error(`failed to execute ${command}: ${res.error.message}`);
  }
  if (res.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with exit code ${res.status}`);
  }
}

function whichFirst(candidates) {
  for (const c of candidates) {
    if (!c) continue;
    if (c.includes("/") || c.includes("\\")) {
      if (existsSync(c)) return resolve(c);
      continue;
    }
    const probe = spawnSync(isWin ? "where.exe" : "which", [c], { encoding: "utf8" });
    if (probe.status === 0 && probe.stdout) {
      const first = probe.stdout.split(/\r?\n/u).find((l) => l.trim().length > 0);
      if (first) return first.trim();
    }
  }
  return null;
}

function inferAutostackRoot(explicit) {
  if (explicit) return resolve(explicit);
  const envRoot = process.env.AUTOSTACK_ROOT;
  if (envRoot && existsSync(envRoot)) return resolve(envRoot);
  for (const candidate of [resolve(repoRoot, ".."), resolve(repoRoot, "..", ".."), resolve(repoRoot, "..", "..", "..")]) {
    if (existsSync(join(candidate, "auto-lang")) && existsSync(join(candidate, "auto-ui"))) {
      return candidate;
    }
  }
  return resolve(repoRoot, "..");
}

function ensureEngineBuilt(engineRoot, buildEnv) {
  if (existsSync(join(engineRoot, "dist", "index.js"))) {
    return;
  }
  if (!existsSync(join(engineRoot, "package.json"))) {
    throw new Error(`@autodown/engine not found at ${engineRoot}`);
  }
  process.stdout.write(`[build-inputs] building @autodown/engine in ${engineRoot}...\n`);
  const pnpmCmd = isWin ? "pnpm.cmd" : "pnpm";
  const pnpmOpts = { cwd: engineRoot, env: buildEnv, shell: isWin };
  if (!existsSync(join(engineRoot, "node_modules", ".bin", isWin ? "vite.cmd" : "vite"))) {
    const frozen = spawnSync(pnpmCmd, ["install", "--frozen-lockfile"], { stdio: "inherit", ...pnpmOpts });
    if (frozen.status !== 0) {
      const plain = spawnSync(pnpmCmd, ["install"], { stdio: "inherit", ...pnpmOpts });
      if (plain.status !== 0) {
        run(pnpmCmd, ["install", "--prefer-offline", "--no-frozen-lockfile", "--registry=https://registry.npmmirror.com"], pnpmOpts);
      }
    }
  }
  run(pnpmCmd, ["build"], pnpmOpts);
}

function withPatchedPacForWorktree(autostackRoot, engineRoot, fn) {
  const pacPath = join(repoRoot, "pac.at");
  const origPac = readFileSync(pacPath, "utf8");
  const bpsDefault = resolve(repoRoot, "..", "auto-lang", "packages", "blueprints");
  const engineDefaultFromVue = resolve(repoRoot, "gen", "front", "vue", "..", "..", "..", "..", "auto-down", "autodown", "packages", "engine");

  let patched = origPac;
  if (!existsSync(bpsDefault)) {
    const bpsTarget = join(autostackRoot, "auto-lang", "packages", "blueprints");
    if (!existsSync(bpsTarget)) {
      throw new Error(`cannot locate auto-lang blueprints at ${bpsTarget}`);
    }
    patched = patched.replace(
      /(dep\s+bps\s*\{\s*path\s*:\s*)"[^"]+"/,
      `$1"${toForward(bpsTarget)}"`,
    );
  }
  if (resolve(engineDefaultFromVue) !== resolve(engineRoot)) {
    const relFromVue = toForward(relative(join(repoRoot, "gen", "front", "vue"), engineRoot));
    patched = patched.replace(
      /("@autodown\/engine"\s*:\s*)"link:[^"]+"/,
      `$1"link:${relFromVue}"`,
    );
  }

  if (patched === origPac) {
    return fn();
  }
  process.stdout.write("[build-inputs] temporarily resolving worktree dep paths in pac.at...\n");
  writeFileSync(pacPath, patched, "utf8");
  try {
    return fn();
  } finally {
    writeFileSync(pacPath, origPac, "utf8");
  }
}

function repairNestedWorktreeCargoPaths(rustWsDir, autostackRoot) {
  const cargoTomlPath = join(rustWsDir, "Cargo.toml");
  const configTomlPath = join(rustWsDir, ".cargo", "config.toml");

  if (existsSync(cargoTomlPath)) {
    const orig = readFileSync(cargoTomlPath, "utf8");
    const updated = orig.replace(/^(\s*path\s*=\s*)"((?:\.\.\/)+)(auto-[^"\/]+\/[^"]+)"/gmu, (full, prefix, dots, rest) => {
      const currentTarget = resolve(rustWsDir, `${dots}${rest}`);
      if (existsSync(currentTarget)) return full;
      const fixedTarget = join(autostackRoot, rest);
      if (existsSync(fixedTarget)) {
        return `${prefix}"${toForward(fixedTarget)}"`;
      }
      return full;
    });
    if (updated !== orig) {
      writeFileSync(cargoTomlPath, updated, "utf8");
      process.stdout.write("[build-inputs] repaired nested-worktree dependency paths in rust-workspace/Cargo.toml\n");
    }
  }

  let effectiveTargetDir = join(rustWsDir, "target");
  if (existsSync(configTomlPath)) {
    const orig = readFileSync(configTomlPath, "utf8");
    const updated = orig.replace(/^(\s*target-dir\s*=\s*)"([^"]+)"/gmu, (full, prefix, rawTarget) => {
      const resolvedCurrent = isAbsolute(rawTarget) ? rawTarget : resolve(rustWsDir, rawTarget);
      const match = /^(?:\.\.\/)+(auto-[^"\/]+\/.+)$/u.exec(rawTarget.replaceAll("\\", "/"));
      if (match) {
        const fixedTarget = join(autostackRoot, match[1]);
        effectiveTargetDir = fixedTarget;
        if (toForward(resolvedCurrent) !== toForward(fixedTarget)) {
          return `${prefix}"${toForward(fixedTarget)}"`;
        }
      } else {
        effectiveTargetDir = resolvedCurrent;
      }
      return full;
    });
    if (updated !== orig) {
      writeFileSync(configTomlPath, updated, "utf8");
      process.stdout.write("[build-inputs] repaired nested-worktree target-dir in rust-workspace/.cargo/config.toml\n");
    }
  }
  return effectiveTargetDir;
}

function findBackendInDir(releaseDir) {
  if (!existsSync(releaseDir)) return null;
  for (const name of readdirSync(releaseDir)) {
    if (name.startsWith("auto-jade-") && name.endsWith(`-back${exeExt}`) && !name.endsWith(".d")) {
      const full = join(releaseDir, name);
      if (lstatSync(full).isFile()) return { name, path: full };
    }
  }
  return null;
}

function main() {
  const { values } = parseArgs({
    options: {
      "autostack-root": { type: "string" },
      "auto-cli": { type: "string" },
      "auto-ui-tool": { type: "string" },
      "skip-gen": { type: "boolean", default: false },
      "skip-launcher": { type: "boolean", default: false },
      "skip-vue": { type: "boolean", default: false },
      "skip-backend": { type: "boolean", default: false },
    },
  });

  const startMs = Date.now();
  const autostackRoot = inferAutostackRoot(values["autostack-root"]);
  const engineRoot = process.env.AUTO_JADE_ENGINE_ROOT
    ? resolve(process.env.AUTO_JADE_ENGINE_ROOT)
    : join(autostackRoot, "auto-down", "autodown", "packages", "engine");

  const autoCli = whichFirst([
    values["auto-cli"],
    process.env.AUTO_CLI,
    process.env.PACS_AUTO_EXE,
    join(autostackRoot, "auto-man", "target", "debug", `auto${exeExt}`),
    join(autostackRoot, "auto-man", "target", "release", `auto${exeExt}`),
    "auto",
  ]);
  const autoUiTool = whichFirst([
    values["auto-ui-tool"],
    process.env.AUTO_UI_TOOL_BIN,
    process.env.PACS_AUTO_UI_TOOL,
    join(autostackRoot, "plan-artifacts", "plan-117", "baseline", `auto-ui-tool${exeExt}`),
    join(repoRoot, "..", "auto-ui", "target", "debug", `auto-ui-tool${exeExt}`),
    join(repoRoot, "..", "auto-ui", "target", "release", `auto-ui-tool${exeExt}`),
    join(autostackRoot, "auto-ui", "target", "debug", `auto-ui-tool${exeExt}`),
    join(autostackRoot, "auto-ui", "target", "release", `auto-ui-tool${exeExt}`),
    "auto-ui-tool",
  ]);

  const buildEnv = { ...process.env, AUTO_JADE_ENGINE_ROOT: engineRoot };
  const stdlibManifestDir = join(autostackRoot, "auto-lang", "crates", "auto-lang");
  if (!buildEnv.CARGO_MANIFEST_DIR && existsSync(join(autostackRoot, "auto-lang", "stdlib", "auto"))) {
    buildEnv.CARGO_MANIFEST_DIR = stdlibManifestDir;
  }
  const autoWebRoot = join(autostackRoot, "auto-web");
  if (!buildEnv.AUTO_WEB_ROOT && existsSync(join(autoWebRoot, "crates", "auto-web", "Cargo.toml"))) {
    buildEnv.AUTO_WEB_ROOT = autoWebRoot;
  }
  const autoLangRoot = join(autostackRoot, "auto-lang");
  if (!buildEnv.AUTO_LANG_ROOT && existsSync(join(autoLangRoot, "crates", "auto-lang", "Cargo.toml"))) {
    buildEnv.AUTO_LANG_ROOT = autoLangRoot;
  }
  if (autoCli) buildEnv.AUTO_EXE = autoCli;
  if (autoUiTool) buildEnv.AUTO_UI_TOOL_BIN = autoUiTool;

  // 1. Portable launcher (release)
  if (!values["skip-launcher"]) {
    process.stdout.write("[build-inputs] 1/4 building release launcher...\n");
    run("cargo", ["build", "--release", "--manifest-path", join(repoRoot, "launcher", "Cargo.toml")], {
      cwd: repoRoot,
      env: buildEnv,
    });
  }
  const launcherBin = join(repoRoot, "launcher", "target", "release", `auto-jade${exeExt}`);
  if (!existsSync(launcherBin)) {
    throw new Error(`launcher release binary missing: ${launcherBin}`);
  }

  // 2 & 3. Codegen + Vue production bundle (via regen-vue.mjs)
  const vueDir = join(repoRoot, "gen", "front", "vue");
  if (!values["skip-gen"] || !values["skip-vue"]) {
    ensureEngineBuilt(engineRoot, buildEnv);
  }
  if (!values["skip-gen"]) {
    process.stdout.write("[build-inputs] 2/4 running scripts/regen-vue.mjs (gen + patches + vue build)...\n");
    if (!autoUiTool && !autoCli) {
      throw new Error("neither `auto-ui-tool` nor `auto` CLI found; pass --auto-ui-tool or --auto-cli");
    }
    const regenEnv = {
      ...buildEnv,
      AUTO_JADE_REGEN_SKIP_BUILD: values["skip-vue"] ? "1" : "0",
    };
    withPatchedPacForWorktree(autostackRoot, engineRoot, () => {
      run(process.execPath, [join(repoRoot, "scripts", "regen-vue.mjs")], {
        cwd: repoRoot,
        env: regenEnv,
      });
    });
  } else if (!values["skip-vue"]) {
    process.stdout.write("[build-inputs] 3/4 building Vue production bundle...\n");
    const pnpmCmd = isWin ? "pnpm.cmd" : "pnpm";
    run(pnpmCmd, ["build"], { cwd: vueDir, env: buildEnv, shell: isWin });
  }

  const webDistDir = join(vueDir, "dist");
  if (!values["skip-vue"] && !existsSync(join(webDistDir, "index.html"))) {
    throw new Error(`missing built Vue bundle: ${join(webDistDir, "index.html")}`);
  }

  const rustWsDir = join(repoRoot, "rust-workspace");
  const effectiveTargetDir = repairNestedWorktreeCargoPaths(rustWsDir, autostackRoot);

  // 4. Rust backend (release)
  let backend = null;
  if (!values["skip-backend"]) {
    process.stdout.write("[build-inputs] 4/4 building release Rust backend...\n");
    if (!existsSync(join(rustWsDir, "Cargo.toml"))) {
      throw new Error(`missing generated backend workspace: ${join(rustWsDir, "Cargo.toml")}`);
    }
    run("cargo", ["build", "--release", "--manifest-path", join(rustWsDir, "Cargo.toml")], {
      cwd: repoRoot,
      env: buildEnv,
    });
    const localReleaseDir = join(rustWsDir, "target", "release");
    const effectiveReleaseDir = join(effectiveTargetDir, "release");
    const envTargetReleaseDir = buildEnv.CARGO_TARGET_DIR
      ? join(resolve(buildEnv.CARGO_TARGET_DIR), "release")
      : null;
    backend =
      (envTargetReleaseDir ? findBackendInDir(envTargetReleaseDir) : null) ||
      findBackendInDir(effectiveReleaseDir) ||
      findBackendInDir(localReleaseDir);
    if (!backend) {
      const searched = [envTargetReleaseDir, effectiveReleaseDir, localReleaseDir].filter(Boolean).join(", ");
      throw new Error(`cannot find built auto-jade-*-back${exeExt} in ${searched}`);
    }
    if (resolve(dirname(backend.path)) !== resolve(localReleaseDir)) {
      mkdirSync(localReleaseDir, { recursive: true });
      const dst = join(localReleaseDir, backend.name);
      cpSync(backend.path, dst);
      backend = { name: backend.name, path: dst };
    }
  } else {
    const localReleaseDir = join(rustWsDir, "target", "release");
    const effectiveReleaseDir = join(effectiveTargetDir, "release");
    backend = findBackendInDir(effectiveReleaseDir) || findBackendInDir(localReleaseDir);
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        ok: true,
        autostack_root: autostackRoot,
        engine_root: engineRoot,
        launcher: launcherBin,
        backend: backend ? backend.path : null,
        web_dist: webDistDir,
        elapsed_ms: Date.now() - startMs,
      },
      null,
      2,
    )}\n`,
  );
}

main();
