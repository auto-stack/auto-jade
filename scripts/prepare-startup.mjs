// Compile the initial screen and common editor actions with an empty profile.
// Reopen from only the portable store files before embedding anything.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function prepareStartup(exe, parent) {
  const root = mkdtempSync(join(parent, "jade-av-"));
  const cache = join(root, "cache");
  const portable = join(root, "program");
  const sample = "Jade portable startup probe";
  const edit = sample + " saved";
  for (const pass of ["compile", "verify"]) {
    const home = join(root, pass);
    const notes = join(home, "notes");
    mkdirSync(notes, { recursive: true });
    const file = join(notes, "startup.ad");
    writeFileSync(file, sample);
    const env = {};
    for (const key of ["SystemRoot", "WINDIR", "COMSPEC", "SystemDrive", "PATH",
      "DISPLAY", "WAYLAND_DISPLAY", "XDG_RUNTIME_DIR", "XAUTHORITY"]) {
      if (process.env[key]) env[key] = process.env[key];
    }
    for (const key of ["TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
      "XDG_DATA_HOME", "XDG_CACHE_HOME", "XDG_STATE_HOME", "XDG_CONFIG_HOME"]) {
      env[key] = join(home, key);
      mkdirSync(env[key]);
    }
    const evidence = join(home, "events.json");
    Object.assign(env, {
      AUTO_JADE_WORKSPACE: notes, AUTO_AV_CACHE: "1", AUTO_AV_CACHE_DIAG: "1",
      AUTO_AV_CACHE_DIR: pass === "compile" ? cache : join(root, "verify-cache"),
      AUTO_UI_EVIDENCE_PATH: evidence, AUTO_UI_HOLD_MS: "180000",
      AUTO_UI_SCRIPT: "6:send:0:OpenFile:startup.ad,24:await-type:0:SrcEdit:" + edit + ",48:await-click:0:ActSave",
    });
    const result = spawnSync(exe, [], { cwd: home, env, windowsHide: true, encoding: "utf8",
      timeout: 300000, maxBuffer: 32 * 1024 * 1024 });
    const log = result.stderr || "";
    writeFileSync(join(home, "startup.log"), log);
    if (result.error) throw result.error;
    if (result.status !== 0 || !existsSync(evidence) || readFileSync(file, "utf8").trim() !== edit) {
      throw Error("Jade startup " + pass + " failed in " + home + "\n" + log.slice(-1200));
    }
    const state = JSON.parse(readFileSync(evidence, "utf8"));
    if (state.errors.length || state.package_events.some(e => e.terminal !== "Ok")) {
      throw Error("Jade startup event verification failed in " + home);
    }
    if (pass === "verify") {
      if (!log.includes("[ace-cache] HIT") || log.includes("[ace-lazy] COMPILE")) {
        throw Error("Jade program was not restored in " + home + "\n" + log.slice(-1200));
      }
      continue;
    }
    if (!log.includes("[ace-cache] MISS") || log.includes("cache save warning")) {
      throw Error("Jade could not store its compiled program in " + home + "\n" + log.slice(-1200));
    }
    const chunks = "blocks/blobs/ch";
    const files = readdirSync(join(cache, chunks)).sort().map(name => {
      if (!/^chk[0-9a-f]{64}$/.test(name)) throw Error("Unexpected program block");
      return chunks + "/" + name;
    });
    for (const target of [portable, join(root, "verify-cache")]) {
      mkdirSync(join(target, chunks), { recursive: true });
      for (const name of ["AC783-STORE.marker", "journal.db", ...files]) {
        const data = readFileSync(join(cache, name));
        if (data.includes(root) || data.includes(sample) || /[a-z]:[\\/](?:Users|autostack)[\\/]/i.test(data.toString("latin1"))) {
          throw Error("Non-portable data in " + name);
        }
        writeFileSync(join(target, name), data);
      }
    }
  }
  return portable;
}
