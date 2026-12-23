/* Authenticode-signs a Windows binary when a PFX certificate is configured.
 *
 * Tauri invokes this through bundle.windows.signCommand while bundling, so the
 * installer bytes are final before Tauri generates the updater .sig file.
 * Without WINDOWS_CERT_PFX_BASE64 it is a no-op and the build stays unsigned.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const target = process.argv[2];
if (!target) {
  console.error("Usage: node scripts/sign-windows.mjs <file>");
  process.exit(1);
}

const encoded = process.env.WINDOWS_CERT_PFX_BASE64;
if (!encoded) {
  console.log(`No Authenticode certificate configured; leaving ${target} unsigned.`);
  process.exit(0);
}

function findSigntool() {
  if (process.env.SIGNTOOL_PATH && existsSync(process.env.SIGNTOOL_PATH)) {
    return process.env.SIGNTOOL_PATH;
  }
  const where = spawnSync("where.exe", ["signtool.exe"], { encoding: "utf8" });
  if (where.status === 0) {
    const first = where.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    if (first) return first;
  }
  for (const root of [
    "C:\\Program Files (x86)\\Windows Kits\\10\\bin",
    "C:\\Program Files\\Windows Kits\\10\\bin",
  ]) {
    if (!existsSync(root)) continue;
    const versions = readdirSync(root).sort().reverse();
    for (const version of versions) {
      const candidate = join(root, version, "x64", "signtool.exe");
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

const signtool = findSigntool();
if (!signtool) {
  console.error("signtool.exe was not found; install the Windows SDK or set SIGNTOOL_PATH.");
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), "snotch-sign-"));
const pfx = join(dir, "certificate.pfx");
try {
  writeFileSync(pfx, Buffer.from(encoded, "base64"));
  const args = [
    "sign",
    "/f",
    pfx,
    "/p",
    process.env.WINDOWS_CERT_PFX_PASSWORD || "",
    "/fd",
    "sha256",
    "/td",
    "sha256",
    "/tr",
    process.env.WINDOWS_TIMESTAMP_URL || "http://timestamp.digicert.com",
    target,
  ];
  const result = spawnSync(signtool, args, { encoding: "utf8" });
  if (result.status !== 0) {
    console.error(result.stdout || "");
    console.error(result.stderr || "");
    console.error(`signtool failed (${result.status ?? "no exit code"}) for ${target}`);
    process.exit(result.status || 1);
  }
  console.log(`Signed ${target}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
