// See WALKTHROUGH.md. Use original product captures, before any camera effects.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const source = process.argv[2];
if (!source) throw new Error("Supply the checkout capture directory.");
const target = fileURLToPath(
  new URL("../public/landing/mission-control", import.meta.url),
);
const inputs = [];
const filters = [];
const editDuration = 21;
const playbackSpeed = 1.4;
const dissolve = 0.3;

// Work in seconds on a 30 fps timeline. Hold short recordings on their last
// frame, so shortening a wait never requires zooming or replaying a click.
function capture(file, start, length, framing, speed = 1) {
  const i = inputs.length;
  inputs.push([
    "-ss",
    String(start),
    "-t",
    String(length * speed),
    "-i",
    join(source, file + ".mp4"),
  ]);
  filters.push(
    `[${i}:v]setpts=(PTS-STARTPTS)/${speed},fps=30,${framing},setsar=1,tpad=stop_mode=clone:stop_duration=${length},trim=duration=${length}[raw${i}]`,
  );
  return `[raw${i}]`;
}

// Keep the original sent message and actual OMAR response at equal scale.
// Omit the intervening repository setup and JSON in the chat.
const request = capture("window/reply", 3, 3.6, "crop=500:104:300:118");
const response = capture("window/proposal", 6.9, 3.6, "crop=500:124:300:340");
filters.push(`${response}fade=in:st=0.35:d=0.3:color=0x100f14[answer]`);
filters.push(`${request}[answer]vstack,pad=600:270:50:20:color=0x100f14[chat]`);

// The running toolbar is eight pixels shorter. Compensate for it so the
// two nodes stay in the same positions throughout approval and execution.
const ready = "crop=1104:496:312:146";
const running = "crop=1104:496:312:138";
const shots = [
  [0, capture("01-type-request", 0, 2.9, "crop=600:270:564:302", 1.3)],
  [2.6, "[chat]"],
  [5.9, capture("06-team", 0, 1.9, ready)],
  [7.5, capture("09-confirm", 0, 1.5, ready, 0.4)],
  [8.7, capture("10-start", 0.5, 1.5, running)],
  [9.9, capture("11-handoff", 1.6, 2.6, running)],
  [12.2, capture("window/handoff", 28.6, 2.1, running)],
  [
    14,
    capture("17-author-session", 11.7, 3.0, "pad=964:434:0:12:color=0x0c090c"),
  ],
  // Show the trace list and detail pane together. The selection moves from
  // the author to the reviewer in the original recording.
  [16.7, capture("window/inspect-step", 2.6, 4.3, "crop=1136:510:304:0")],
];
shots.forEach(([offset, clip], i) => {
  filters.push(
    `${clip}scale=1440:648:flags=lanczos,setsar=1,format=yuv444p,settb=AVTB[shot${i}]`,
  );
  if (i)
    filters.push(
      `[${i === 1 ? "shot0" : "edit" + (i - 1)}][shot${i}]xfade=transition=fade:duration=${dissolve}:offset=${offset}[edit${i}]`,
    );
});
// Retime the assembled edit once, keeping all 630 frames and the original cuts.
filters.push(
  `[edit${shots.length - 1}]trim=duration=${editDuration},setpts=(PTS-STARTPTS)/${playbackSpeed},fps=${30 * playbackSpeed},format=yuv420p[out]`,
);
const encode = (...args) =>
  execFileSync(
    "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-y", ...args],
    { stdio: "inherit" },
  );
encode(
  ...inputs.flat(),
  "-filter_complex",
  filters.join(";"),
  "-map",
  "[out]",
  "-an",
  "-c:v",
  "libx264",
  "-crf",
  "17",
  "-preset",
  "medium",
  "-movflags",
  "+faststart",
  target + ".mp4",
);
encode(
  "-ss",
  String(2.5 / playbackSpeed),
  "-i",
  target + ".mp4",
  "-frames:v",
  "1",
  "-q:v",
  "2",
  target + ".jpg",
);
