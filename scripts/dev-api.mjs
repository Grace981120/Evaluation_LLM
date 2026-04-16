#!/usr/bin/env node
/**
 * 从仓库根目录的 scripts/ 启动 backend uvicorn（优先使用 backend/.venv）。
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.join(__dirname, "..", "backend");
const isWin = process.platform === "win32";

function pickPython() {
  const venvPy = isWin
    ? path.join(backendRoot, ".venv", "Scripts", "python.exe")
    : path.join(backendRoot, ".venv", "bin", "python");
  if (fs.existsSync(venvPy)) return venvPy;
  return isWin ? "python" : "python3";
}

const py = pickPython();
const child = spawn(
  py,
  ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
  {
    cwd: backendRoot,
    stdio: "inherit",
    env: { ...process.env },
  },
);

child.on("exit", (code, signal) => {
  if (signal) process.exit(1);
  process.exit(code ?? 0);
});
