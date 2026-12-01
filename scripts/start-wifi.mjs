import os from "node:os";
import { spawn } from "node:child_process";

const port = process.env.PORT || "3000";
const host = "0.0.0.0";

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === "IPv4" && !addr.internal && !name.toLowerCase().includes("wsl")) {
        return addr.address;
      }
    }
  }
  return "127.0.0.1";
}

const lanIp = getLanIp();
console.log("");
console.log("Table Assiisst — Classic Foods (Same Wi-Fi Mode)");
console.log(`  Local:        http://localhost:${port}`);
console.log(`  Same Wi-Fi:   http://${lanIp}:${port}`);
console.log(`  Table 1 QR:   http://${lanIp}:${port}/r/classic-foods/t/cf-t01-8k4m9p2x`);
console.log(`  Staff Panel:  http://${lanIp}:${port}/staff`);
console.log(`  QR Cards:     http://${lanIp}:${port}/staff?tab=qr`);
console.log("");

const mode = process.argv.includes("--dev") ? "dev" : "start";
const nextBin = process.platform === "win32" ? "npx.cmd" : "npx";
const child = spawn(nextBin, ["next", mode, "-H", host, "-p", port], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    ALLOW_HTTP_COOKIES: "1",
  },
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
