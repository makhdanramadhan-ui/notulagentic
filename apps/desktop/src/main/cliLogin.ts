import { spawn } from "node:child_process";
import type { CliAgent } from "@notulagentic/shared";

const LOGIN_COMMANDS: Record<CliAgent, string> = {
  codex: "codex login",
  claude: "claude auth login",
  antigravity: "agy"
};

function launch(command: string, args: string[]): void {
  const child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: false });
  child.on("error", () => undefined);
  child.unref();
}

export function openLoginTerminal(agent: CliAgent): void {
  const command = LOGIN_COMMANDS[agent];
  if (process.platform === "win32") {
    launch("cmd.exe", ["/c", "start", "NotulAgentic login", "cmd.exe", "/k", command]);
    return;
  }
  if (process.platform === "darwin") {
    launch("osascript", [
      "-e",
      `tell application "Terminal" to do script "${command}"`,
      "-e",
      'tell application "Terminal" to activate'
    ]);
    return;
  }
  launch("x-terminal-emulator", ["-e", "sh", "-c", `${command}; exec sh`]);
}
