// PM2 process definition. Used by deploy/deploy.sh.
const path = require("path");

module.exports = {
  apps: [
    {
      name: "dean-shipping",
      cwd: path.resolve(__dirname, ".."),
      script: "node_modules/next/dist/bin/next",
      // Listen on localhost only; Caddy is the public entry point.
      args: "start -p 3000 -H 127.0.0.1",
      env: {
        NODE_ENV: "production",
        PORT: "3000",
      },
      autorestart: true,
      max_memory_restart: "900M",
    },
    {
      // Publishes due ferry schedules and creates their voyages.
      // Runs once at start, then PM2 re-runs it every 15 minutes.
      name: "dean-cron",
      cwd: path.resolve(__dirname, ".."),
      script: "deploy/cron-launch.sh",
      interpreter: "bash",
      cron_restart: "*/15 * * * *",
      autorestart: false,
    },
  ],
};