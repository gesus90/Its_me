// Placeholder media of the fictional sample projects. They are built in the code instead of shipped as image or video
// files, so the template carries no binary media of its own and a build adds no further files (only the page, its
// bundles and fonts and hashed copies of approved images may be part of a release). Every image is a 16 : 10 SVG with
// the label "Platzhalter"; nothing is loaded from another server.

/** Address of an SVG as a `data:` URL; it loads nothing over the network. */
function svgAddress(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const GRADIENT = '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4285f4"/><stop offset="1" stop-color="#9b72cb"/></linearGradient></defs>';

/** Window frame of a placeholder screenshot: three dots, an address bar and the yellow label in the visible language. */
function frame(label: string, content: string): string {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">',
    GRADIENT,
    '<rect width="640" height="400" fill="#17181d"/>',
    '<rect width="640" height="36" fill="#1d1f25"/>',
    '<circle cx="20" cy="18" r="5" fill="#3c4048"/><circle cx="38" cy="18" r="5" fill="#3c4048"/><circle cx="56" cy="18" r="5" fill="#3c4048"/>',
    '<rect x="84" y="13" width="200" height="10" rx="5" fill="#2b2d34"/>',
    `<text x="624" y="23" text-anchor="end" font-family="ui-monospace, monospace" font-size="12" font-weight="600" letter-spacing="1" fill="#fbbf24">${label.toUpperCase()}</text>`,
    '<rect y="36" width="640" height="1" fill="#2b2d34"/>',
    content,
    "</svg>",
  ].join("");
}

/** Map with two markers and a side bar, as in a screenshot of a map tool. `motion` adds the animation of the GIF. */
function map(label: string, motion: boolean): string {
  const moving = motion ? '<animate attributeName="cx" values="300;420;300" dur="3s" repeatCount="indefinite"/>' : "";
  const growing = motion ? '<animate attributeName="width" values="40;400;40" dur="3s" repeatCount="indefinite"/>' : "";
  return frame(
    label,
    [
      '<rect x="168" y="37" width="6" height="363" fill="#1f2a3d"/>',
      '<rect y="250" width="470" height="6" fill="#1f2a3d"/>',
      '<rect x="40" y="80" width="110" height="80" rx="10" fill="#1f2633"/>',
      '<rect x="200" y="70" width="200" height="110" rx="10" fill="#1f2633"/>',
      '<rect x="50" y="285" width="150" height="85" rx="10" fill="#1f2633"/>',
      '<rect x="240" y="295" width="120" height="70" rx="10" fill="#1f2633"/>',
      '<circle cx="118" cy="140" r="14" fill="#4285f4" fill-opacity="0.25"/><circle cx="118" cy="140" r="7" fill="#4285f4"/>',
      `<circle cx="300" cy="122" r="14" fill="#4285f4" fill-opacity="0.25">${moving}</circle><circle cx="300" cy="122" r="7" fill="#4285f4">${moving}</circle>`,
      '<rect x="470" y="37" width="1" height="363" fill="#2b2d34"/>',
      '<rect x="490" y="62" width="130" height="10" rx="5" fill="#2b2d34"/>',
      '<rect x="490" y="86" width="130" height="10" rx="5" fill="#2b2d34"/>',
      '<rect x="490" y="134" width="130" height="10" rx="5" fill="none" stroke="#4285f4" stroke-width="2"/>',
      '<rect x="490" y="158" width="130" height="10" rx="5" fill="#2b2d34"/>',
      motion ? `<rect x="35" y="385" width="40" height="6" rx="3" fill="url(#g)">${growing}</rect>` : "",
    ].join(""),
  );
}

/** Bar chart with three key figures, as in the first frame of the sample video. */
function dashboard(label: string): string {
  const heights = [0.35, 0.6 + 0.22 * Math.sin(0.9), 0.48 + 0.22 * Math.sin(1.8), 0.72 + 0.22 * Math.sin(2.7), 0.55 + 0.22 * Math.sin(3.6), 0.9 + 0.22 * Math.sin(4.5), 0.7 + 0.22 * Math.sin(5.4)];
  const width = (592 - 16 * 6) / 7;
  const bars = heights
    .map((share, index) => {
      const height = Math.round(240 * Math.max(0.15, Math.min(1, share)));
      return `<rect x="${Math.round(24 + index * (width + 16))}" y="${380 - height}" width="${Math.round(width)}" height="${height}" fill="url(#g)"/>`;
    })
    .join("");
  return frame(label, `<rect x="24" y="56" width="188" height="52" rx="8" fill="none" stroke="#2b2d34" stroke-width="2"/><rect x="226" y="56" width="188" height="52" rx="8" fill="none" stroke="#2b2d34" stroke-width="2"/><rect x="428" y="56" width="188" height="52" rx="8" fill="none" stroke="#2b2d34" stroke-width="2"/>${bars}`);
}

/** Screenshot of the fictional map tool. */
export function mapImage(label: string): string {
  return svgAddress(map(label, false));
}

/** Animated stand-in for a GIF of the map tool: an animated SVG, so the template carries no binary image. */
export function mapAnimation(label: string): string {
  return svgAddress(map(label, true));
}

/** First frame of the animation; the list and reduced motion show it instead of the animation. */
export function mapAnimationStill(label: string): string {
  return svgAddress(map(label, false));
}

/** Poster of the sample video, its first frame. */
export function dashboardPoster(label: string): string {
  return svgAddress(dashboard(label));
}

/** Captions of the sample video as a WebVTT `data:` URL. */
export function captionsAddress(cues: readonly string[]): string {
  // Two seconds per cue, as minutes and seconds ("00:02.000").
  const time = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}.000`;
  const body = cues.map((cue, index) => `${index + 1}\n${time(index * 2)} --> ${time(index * 2 + 2)}\n${cue}`).join("\n\n");
  return `data:text/vtt;charset=utf-8,${encodeURIComponent(`WEBVTT\n\n${body}\n`)}`;
}

/**
 * Fictional sample video: four seconds of rising and falling bars, 320 × 200 px, VP9 in WebM without sound, about
 * 4.6 KB. It is embedded as a `data:` URL so that it plays without a file of its own and without a request.
 */
export const SAMPLE_VIDEO = "data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAABH7EU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEoTbuMU6uEHFO7a1OsghHl7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuMS4xMDBXQYxMYXZmNjEuMS4xMDBEiYhAr0AAAAAAABZUrmvNrgEAAAAAAABE14EBc8WImNpLg5wj29ScgQAitZyDdW5kiIEAhoVWX1ZQOYOBASPjg4QF9eEA4JWwggFAuoHImoECVbCIVbeBAlW4gQISVMNn/nNzn2PAgGfImUWjh0VOQ09ERVJEh4xMYXZmNjEuMS4xMDBzc9ljwItjxYiY2kuDnCPb1GfIpEWjh0VOQ09ERVJEh5dMYXZjNjEuMy4xMDAgbGlidnB4LXZwOWfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDQuMDAwMDAwMDAwAB9DtnVQNOeBAKNF8IEAAICCSYNCABPwDHYCOCQcGIwAA9B/1fm+f8ri39fp/E/JxV+gK+/w+x16KccPgJcTcA1f2ZEsvhjqEocRT3dd7fknh8by2FmN7/hQC4gFMAAAfdc/0Fh+60VHxzPfmumpNtlW4t2uYQ+7XsZyRTxGS8xSc51q/xlPEG6uV9qP627twBnABEy2w+E6MUYDeoRQvGZDWIjSaiJhgku/XMeakneGnJT74Fso0wzmhaFI+3iCcowUp/MvSPfvqTSc8G0f/+Nt9YvpnYb347AMePaTFMfN95IELUbQ6yCx90fQWGIK/13AKB8TfcgpE5Zi2eRDwgJ6cuyLXXit/AXlolEKRJ+YlVpAE9sgmAgUPV8ylm+nXyLMBTEjojsTnqUKBTa+IaLpuBLn/2IzuW7A2bSBpw/UCnnLMPy365Xy81lN/RX1lZflTGStf0LVAnAlSwF/KOdW0giKNMecBnUKzwZNkaVQaAh2DwP3nfk9VfW7qe0HUnG5CGwoTMxLuPdGIegLaiLKowgqjDSB+tEQCUF14CIr//n7Dj6LCEfDafiiz3tOlNYfMa6oH/1gv3yDRqChGS04KUEqT/E5oyZqAAvcOMKQYrTzEqk6OFJHhIM+QF17yy8t4S4Xf1TD0lzqi1mW94t0wCGENPyZ2Xy9fUTZ6K51DoxFHxmWs/opEOt/Jt5xpdnm5uMA5D1b1gJzFQWUCgs7wnDjGGNOCNvPfVHM0ZtccxZdPjwFbHmRRvH0U6fk/BIHUx2Q1B+nojX85kI7+vYmtf9+8txCMKrIRSAP+C8/8PWgHI7+RdAsjrnpK91lBa9jvL9q1RY4HbNR/tIA66fcgXE7bKXltGSEUEEE0i8IBI6h+FQVvP49OMl5TDEWtukboJo7bwV11DDxWeNBukygh7aJeEhiP/Dw//VBdSLnoWPmm4+YuBjVw0QYvMYHQGgvETPTtpVYwJUDLL8qVEwqdeHYX2Uywvl8e3X214hWBS0r4nycbI0pn/Bn4vuBjg4654Xi27IcrrNRMx1JIsgIt/+jHf0O8IJUj4K56OqYwlEedw2kBPlvxH89fjKkmc+bdIWGqwA6JQu5KGyKAyCmDaqpJ4ebtfWOQ9uYD22U+gzyrp9ldjoYb8J9ZcRTlyBQB3RCmyxPZs7bgyE4/TD0tBnO5b3mkAHVcHfWFpMue1QGx/wqlhg6EL6Cixw28v77k/3zekrZ2nqr346rUeFQ6qkH9x9CUa5+0PLTABl7z4V/me8rkOKiSoXCb2dqywnRf5ysyFqVvfWe0wwCQ46w8u1PHHkO91RxtD/NslyS42bE2SwvTFObN2X8ek+J6TeC4/3MCwdBeOZ2jKFDQMONloxX3Pj1F50oytNWc7df+q2UcREcfCwVbYf905Yr4A0KSgoCVybf4TD5EZ0jROp34JaBWwMfovyqWv2b8sbDlbk7/qnAgJ/+6nKvJXmEk8rY9x0PiYMJuiWF1gxHh4wmOGTvssse4ZqWMngusuA6rDjRHG2ehnho/meGtzDeTiMqEBeCAWdS+R4qyqFW7uhRePdSXjKkHaPLSMRTdAcoWVCqjMSGEyBncgG7BTONtfXRsjWO3DA+p7KC7d2ffAT9XOE29pzKoLluHs5eCXvtUHkTCGPMYnDZSYuoYg3Cq3BQnUvgHHLJOTPMc8MfhfF32fSUitRf+SApmxbJSJELAztlae2AKBf21vgpHukTwLQqbECjHESVTRdiA1VB3dtoPH+Quiu73OS5krbf29p10Ocab6vD6Ypw84399j3H2X9UXubDYxPUnVeU+oUdQdNxe6ynDi6GrTCCgjsG5twa/Tb0RS0osClLCzsFwnE7vtSPdz5+7XvE9w/OffbmFvUZLf2H1J+MLcTPQTeDFoohgjNcVH3c81YPSxS640ansALvGQ6UpCbis9A/WJkPyickfnvw4T4e1E37JHKVoGKC2hHVI2OIuSos4gQy8kmR87NTzuiDEsgxXmeZzeT6G/AN7WjkcAMcFgvO/MEzqj4DOUAWJTF3aMv2GWlAo7SBAGQAhgBAkvEBUAAAGGD1BB0gAFexyOXHv6aPKnvNz/33ZjnHOiYHFXIzPYK0vbjEAnyQo7yBAMgAhgBAkpwwUuAAAyAAAFo27VpRFQ7kG3pAwSNs0jfhpt7A0gz5sxtsbZ2Ts8ihICFe5GvceSsGk+CjuIEBLACGAECSnEBUAAADYAAAWjbqB2LRz2R3s35oSPfRaLUZYlcRM84gpTvRd/3YPwr5tr5ZHl0wo7qBAZAAhgBAkpxEUYAAA2AAAFo25T6c1GEOORtMorzRzVyY2E/MLObvZCOfGtJT3gvsJjd5zgtar0gAo7SBAfQAhgBAkpw0VAAAA2AAAFo29o+OKcAjXclj/0WltytBXWkvEy8ivT64jDFzrO28cLOWo7KBAlgAhgBAkpxAUuAAA2AAAFo4TUSmpOcTiOwlzSsib9tFi37bRrwGiMVBVRWgbHEhmKO8gQK8AIYAQJKcWFQAAAZgGb/4yABaOFFot7ppzaYfcIbtmFrP35KziKI4OHo1NRTgml6wGMBOlYzoGUwAo0CBgQMgAIYAQJLxsTyAABhwI8BCgABX8W3FIcBCEcahdf/DopdkBDQNufT6aARFsi/w87rBQRJuj2zHsCh5IML1zd9oOU95/QtS/b9+dJvSyDEnvsIbxSl2wWMbEi+wGvet1SdO88Je9DCa/0INTPviPNAelI0j1Rg9qtvNLVkq4cAAo6uBA4QAhgBAkpwIVAAABCElSABaOEGPevd5MZ/z4Llg2xtBtYDPFcIYM8mgo9CBA+gAhgDAkvBhPIAAFGAe3AAAV7JaIHgwHWuQM9KELUU8abOtStABwj9wQUJxRXFa533fXzGo9CmG9wwmdvMAGYqBp4qB7IVrThzW9ccTuKO5gQRMAIYAQJKcIFQAAANgAABaOEHyAL6+AclNbEvqzVW109RIIXHQfbgSXzvJ+1Yffz2Sa0A13E5so+CBBLAAhgBAkvDBRgAADHAAAFeyVFPrqFZfI3TJECfQ0X4f3byqqn0XNDrzBZ3Ak5l/RFrmCzuAiAHGVbNbl1UL2Pln3ko+hBnJvDRzbFXZ15jvVzqdSdhNzX7R/uRzXgCju4EFFACGAECSnERUAAAEYCJIAFo4QfrBPi8G7rF5pBoHHObPUN2Ozkm33eiCWfw1EmCQrqPAQo+Si8AAo76BBXgAhgBAkpxYUuAAAyAAAFo4QgHJdmKS///iJpDbU+EnyzsWXPqfy7dUGUWyiu/rzD4b07wRpdd1G7PjgKPJgQXcAIYAQJKcQFQAAAMAAABaOEKY1w9goB2WgA9IxPTfSMT0QAXOCS0NiVgbVsD0QwQritCC8zOCM8HwJH0WIl0Bcv5IC37GAKPzgQZAAIYAQJKcME8gAAVwycAAAFcy7HBqZL8udWkZ/JQ21Vx5cuRfu/DFKP8AKADkw+wSIAXD05Ga9+ANJ+ioVT6FRXahBWxit6omIihbeQVblY5w/MFgcPL3PcxCw9+2WGVpkBzD5tUbuAVNkTzMI142iKO+gQakAIYAQJKcQFQAAANgAABW/zzFIjNDrh+Ay3himR2+UymDQY3PezBZNwFa3T3wBf+DokP4hkiLXfYz8QCjuIEHCACGAECSnFRS4AADIAAAVxLSnoLQDcCycsVggt+xf2Sz8KaRCL4Jx64IH/hkcb3SFhpwM8AAo7WBB2wAhgBAkpxAVAAAAyAAAFcS0v8vNGLpWmcEaHji4gvq/M8g//wbdLQDcAa2OBTW7okyQKPpgQfQAIYAwJKcUE8gAANwAABXEuSyiQsMDQBUxJgHwOg+5Lxg8hYbfphi94t7/VtpE5X+k0mSVI/oL3ioKJ3FTNznLsc/zPKUFFbI9G8xEOX7L4wBHbfFq01PUMVzyC0PpZEnbMH73x9wo7KBCDQAhgBAkpwYVAAAAyAAAFcS01ccmF4TsXykk/7dfIX1IFS0FKRogFHM00pfPxfAAKO3gQiYAIYAQJKcGFLgAAMgAABXEtNxnJhVwgGgJu0w3P1g4t8ecYKNFJ3tHpqV7I/F0WEMfGgeAKO1gQj8AIYAQJKcJFQAAANgAABXEtN4FqN55XG4SR5DmBxI/8cKkOL/t2pnssd18D9zz8uwY/ij44EJYACGAECSnCRPIAADYAAAVxLOc7alTJczMkvad+kvWEvn8s2SSjX00/BqzD1U3jQVrXw3apbctrMZcI1cCIh5Cq2QVjeCYb+ro15rr0ajBnjOUwG9rYkgUJxSjry53j82AKO8gQnEAIYAQJKcJFQAAAZhCNhQAABXE3Y7tyF8mpnDquTvYSPqEiwDTLGnVjh6leJ5VOPsiKxOVPbM0bgAo7aBCigAhgBAkvExS4AADCAAAFXlrc3F3ULyMfnBSgE83PEc+92b0cnTUpzwv3VdQJZq8HV0iACjsoEKjACGAECSnERUAAADIAAAVxN0k4qrx7cqSo37T/9lDB+rKQlGhJf/I5r3z3QI7NwAo9mBCvAAhgBAkpxAUYAAA3AAAFcTcj04lmFD46sohpmlLx8/2KFL/AIvH6vh5ri19SRgPCIRStADfzAD4AcewAmkfGdotgPAH3VpIJ1h/AO+O57ovDKVC8AjpqOxgQtUAIYAQJKcMFQAAAMgAABXE3B5OYAyP1YNYWn2lxhLQpATthUHWfzwQNCirHUqoKPggQu4AIYAwJLxMTyAAAxwAABV6qgsaR96JdQmwHc1x6EQG2O4S6/pxYjiQ+T1aAsmUgVJ26vweYJuS3KuMquhRZdlQAcNXUc/P3eU6lZg+iiw51POdQXf4QXn+yEu/IlEo7OBDBwAhgBAkpxAVAAAA2AAAFcZkjZmnkyk6onFGfbaSC5LjrtAPBt2xzjT5R4j/wt+yUCj1YEMgACGAECS8QE8gAAMYAAAVfFRpSCT2YHN1KhDYJ/SKL729WdkVM3GW6QQMCeIeLs75WFLAoKZwxMoy4zvI17q5/s375QppJpwev26HBZtMRAwLRijr4EM5ACGAECS8QFQAAAMIAAAVfFgoIMllBVmZZfI9dSrI/eWhOLAucvIOrkDXpXwo7WBDUgAhgBAkpxMUuAAAyAAAFcmwK4Y2VW7yGkXX7YjQXEzgAElDtMfaG1cbCFbBs4hJvD14KO2gQ2sAIYAQJKcXFQAAAMgAABXLp5cMcOZGAVBpB7DOR6+6pASolau6x9GfdRC1VLJfqGueG9Yo7qBDhAAhgBAkpxIUYAAAyAAAFculELof2PFnQgfdAhAu9Aw1J4R+VlWBwZnEYg0orwgqvwK5ktes2oAo76BDnQAhgBAkpxEVAAABWDKMAAAVya/C2Yb4f0LQROG40ez+Y+g00V/avM9XNyZJQSKu7a2wj0Fyz7WaetMvKO1gQ7YAIYAQJKcRFLgAAQmSQAAVy42jDpJ7MejGtrYDwjQL2heHt9977w0qBwS6nnrjIPqTuCjr4EPPACGAECSnBhUAAADIAAAVzhohvHXL1d4gC4MAUdOBOhbjBhLFxBVByAo5MAAHFO7a5G7j7OBALeK94EB8YIBq/CBAw==";
