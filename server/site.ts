import { runSite } from "./siteCommands";

// Entry point of the release tool (`bun server/site.ts <command>`). Data store and hosting directory come only from the
// server configuration; the exit code shows the result.
process.exitCode = await runSite(process.argv.slice(2), process.env, console);
