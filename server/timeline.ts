import { runTimeline } from "./timelineCommands";

// Entry point of the image tool for the journey (`bun server/timeline.ts <command>`). Folder, CV file and image service
// come only from the server configuration; the exit code shows the result.
process.exitCode = await runTimeline(process.argv.slice(2), process.env, console);
