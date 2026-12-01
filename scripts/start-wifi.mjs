import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const port = process.env.PORT || "3000";

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (
        addr.family === "IPv4" &&
        !addr.internal &&
        !name.toLowerCase().includes("wsl") &&
        !name.toLowerCase().includes("vethernet")
      ) {
        return addr.address;
      }
    }
  }
  return "127.0.0.1";
}

const lanIp = getLanIp();
console.log("");
console.log("Table Assiisst — Classic Foods (Local + Same Wi-Fi)");
console.log(`  Computer:     http://localhost:${port}`);
console.log(`  Same Wi-Fi:   http://${lanIp}:${port}`);
console.log(`  Table 1 QR:   http://${lanIp}:${port}/r/classic-foods/t/cf-t01-8k4m9p2x`);
console.log(`  Staff Panel:  http://${lanIp}:${port}/staff`);
console.log(`  QR Cards:     http://${lanIp}:${port}/staff?tab=qr`);
console.log("");

const mode = process.argv.includes("--dev") ? "dev" : "start";
const nextCli = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");

// Binding without `-H 0.0.0.0` lets Next.js listen dual-stack on all IPv4 & IPv6 interfaces
// so both `localhost` (::1 / 127.0.0.1) and the Wi-Fi LAN IP work simultaneously.
const child = spawn(process.execPath, [nextCli, mode, "-p", port], {
  stdio: "inherit",
  env: {
    ...process.env,
    ALLOW_HTTP_COOKIES: "1",
  },
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
