import os from "node:os";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";

const adapters = Object.entries(os.networkInterfaces()).flatMap(([name, items]) =>
  (items ?? [])
    .filter((item) => item.family === "IPv4" && !item.internal)
    .map((item) => ({ name, address: item.address })),
);
const preferredAdapter = adapters.find(({ name }) => /wi-?fi|wlan/i.test(name))
  ?? adapters.find(({ name }) => !/virtual|vpn|docker|wsl|hyper-v|vmware/i.test(name))
  ?? adapters[0];
const privateAddress = preferredAdapter?.address ?? "";
const vitePath = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url));
const probe = createServer();
await new Promise((resolve, reject) => {
  probe.once("error", reject);
  probe.listen(0, "0.0.0.0", resolve);
});
const port = probe.address().port;
await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
const server = spawn(process.execPath, [vitePath, "--host", "0.0.0.0", "--port", String(port), "--strictPort"], {
  stdio: "inherit",
  env: { ...process.env, VITE_DEV_NETWORK_URL: privateAddress ? `http://${privateAddress}:${port}` : "" },
});

server.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});
