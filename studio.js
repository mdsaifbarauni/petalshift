"use strict";
const $ = (id) => document.getElementById(id);
const paths = {
  screen: "M3 4h18v14H3z M9 21h6 M10 9l5 2.5-5 2.5Z",
  image: "M4 3h16v18H4zM4 17l5-6 5 5 3-3 3 4 M15 8a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
  help: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0 M9 9a3 3 0 1 1 4 2.8q-1 .3-1 2.2 M12 17v.1",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4",
  ratio: "M2 5h20v14H2z",
  down: "m6 9 6 6 6-6",
  expand: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
  shrink: "M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5",
  play: "M7 4v16l12-8z",
  pause: "M6 5h3v14H6zM15 5h3v14h-3z",
  loop: "M4 12V9q0-3 3-3h13m-4-4 4 4-4 4 M20 12v3q0 3-3 3H4m4-4-4 4 4 4",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 15v2",
  plus: "M12 4v16M4 12h16",
  sliders:
    "M3 7h4m4 0h10M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 17h10m4 0h4m-8 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  reset: "M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7",
  motion:
    "M2 7h9a2.5 2.5 0 1 0-2.5-2.5 M2 12h17a3 3 0 1 0-3-3 M4 17h9a2.5 2.5 0 1 1-2.5 2.5",
  type: "M4 8V5h16v3 M12 5v15m-4 0h8",
  pick: "M14 5l5 5M15 6l3-3a2 2 0 0 1 3 3l-3 3m-2-1L5 19l-2 2 1-5L14 6",
};
function icon(n) {
  return (
    '<svg viewBox="0 0 24 24" fill="' +
    (["play", "pause"].includes(n) ? "currentColor" : "none") +
    '" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[n] +
    '"/></svg>'
  );
}
document
  .querySelectorAll("i")
  .forEach((i) => (i.outerHTML = icon(i.textContent)));
function button(name, fn, html = "") {
  const b = document.createElement("button");
  b.title = name;
  b.setAttribute("aria-label", name);
  b.onclick = fn;
  b.innerHTML = html;
  return b;
}
const canvas = $("video"),
  o = { shape: "Rose", theme: "Blush", custom: "#fa65ad" };
let demo,
  photos = [],
  selected = 0,
  pts,
  draw,
  prepared = [],
  pos = 0.365,
  playing = false,
  loop = true,
  loading = true,
  busy = false,
  abort = false,
  first = true,
  timeout;
function tell(s) {
  $("toast").textContent = s;
  $("toast").hidden = false;
  clearTimeout(timeout);
  timeout = setTimeout(() => ($("toast").hidden = true), 3800);
}
const total = () => photos.length * o.speed;
const clock = (n) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
function size(short) {
  const pair = $("ratio").value.split(":").map(Number);
  return pair.map((v) => 2 * Math.round((short * v) / Math.min(...pair) / 2));
}
function fill(e) {
  e.style.setProperty("--v", (e.value / e.max) * 100 + "%");
}
function read() {
  for (const id of ["spread", "glow"]) {
    o[id] = +$(id).value / 100;
    $(id + "Out").textContent = $(id).value + "%";
    fill($(id));
  }
  for (const id of ["motion", "fit", "bg", "caption", "face", "place", "ink"])
    o[id] = $(id).value;
  o.speed = +$("speed").value;
}
function refresh(remesh = false, recolor = false, resize = false) {
  read();
  if (!photos.length) return;
  if (remesh) pts = Bloom.cloud(o.shape, +$("density").value);
  if (recolor || remesh) prepared = photos.map((p) => Bloom.prepare(p, pts, o));
  if (resize)
    [canvas.width, canvas.height] = size(innerWidth <= 600 ? 450 : 648);
  if (resize || remesh) draw = Bloom.renderer(canvas, pts, o);
  $("total").textContent = clock(total());
  paint();
}
function frame(render, at) {
  const i = Math.min(photos.length - 1, Math.floor(at));
  render(prepared[i], prepared[(i + 1) % photos.length], at - i, at * o.speed);
}
function paint() {
  if (!draw) return;
  frame(draw, pos);
  $("seek").value = (pos / photos.length) * 10000;
  fill($("seek"));
  $("elapsed").textContent = clock(pos * o.speed);
  const i = Math.min(photos.length - 1, Math.floor(pos));
  if (i !== selected) {
    selected = i;
    highlight();
  }
}
function highlight() {
  Array.from($("photos").children).forEach((el, i) =>
    el.classList.toggle("active", i === selected),
  );
  $("prev").disabled = !selected;
  $("next").disabled = selected === photos.length - 1;
}
let last = 0,
  request;
function tick(now) {
  if (!playing) return;
  pos += Math.min(0.16, (now - last) / 1000) / o.speed;
  last = now;
  if (pos >= photos.length) {
    if (loop) pos %= photos.length;
    else {
      pos = photos.length;
      pause();
    }
  }
  paint();
  if (playing) request = requestAnimationFrame(tick);
}
function state(active) {
  playing = active;
  const name = active ? "Pause" : "Play";
  $("play").innerHTML = icon(name.toLowerCase());
  $("play").setAttribute("aria-label", name);
  $("play").title = name + " (Space)";
}
function pause() {
  cancelAnimationFrame(request);
  state(false);
}
function toggle() {
  if (!draw || busy || loading) return;
  if (playing) {
    pause();
    return;
  }
  if (first || pos >= photos.length) pos = 0;
  first = false;
  state(true);
  last = performance.now();
  request = requestAnimationFrame(tick);
}
$("play").onclick = canvas.onclick = toggle;
$("loop").onclick = () =>
  $("loop").setAttribute("aria-pressed", (loop = !loop));
$("seek").oninput = () => {
  pause();
  first = false;
  pos = (+$("seek").value / 10000) * photos.length;
  paint();
};
$("expand").onclick = () => {
  const on = $("player").classList.toggle("big");
  $("expand").innerHTML = icon(on ? "shrink" : "expand");
  $("expand").setAttribute(
    "aria-label",
    on ? "Exit expanded preview" : "Expand preview",
  );
};
document.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
  if (e.key === "Escape" && $("player").classList.contains("big"))
    $("expand").click();
  if (
    e.code === "Space" &&
    !e.target.closest("input,button,select,summary,a")
  ) {
    e.preventDefault();
    toggle();
  }
});
$("help").onclick = () => {
  pause();
  $("guide").showModal();
};
$("gotit").onclick = () => $("guide").close();
$("guide").oncancel = (event) => {
  if (window.Review?.sharing()) event.preventDefault();
};
function choices() {
  for (const b of $("shapes").children)
    b.setAttribute("aria-pressed", b.title === o.shape);
  for (const b of $("themes").querySelectorAll("button"))
    b.setAttribute("aria-pressed", b.title === o.theme);
  $("custom").parentNode.classList.toggle("active", o.theme === "Custom");
  $("themeName").textContent = o.theme;
}
function preview() {
  if (!playing && (pos % 1 < 0.24 || pos % 1 > 0.8)) pos = selected + 0.365;
}
function choose(theme) {
  o.theme = theme;
  choices();
  preview();
  refresh(false, true);
}
function setup() {
  Bloom.shapes.forEach((name, i) => {
    const b = button(name, () => {
      o.shape = name;
      choices();
      preview();
      refresh(true);
    });
    const thumb = document.createElement("canvas");
    thumb.width = thumb.height = 170;
    b.append(thumb, name);
    $("shapes").append(b);
    const opts = {
      ...o,
      shape: name,
      theme: ["Blush", "Iris", "Sunset", "Blush", "Lagoon", "Blush"][i],
      glow: 0.78,
    };
    const cloud = Bloom.cloud(name, 10000),
      sample = Bloom.prepare(demo, cloud, opts);
    Bloom.renderer(thumb, cloud, opts)(sample, sample, 0.55, 0, true);
  });
  for (const [name, ramp] of Object.entries(Bloom.palettes)) {
    const b = button(name, () => choose(name));
    b.style.background = ramp.length
      ? "linear-gradient(140deg," + ramp.slice().reverse().join(",") + ")"
      : "conic-gradient(#ff7298,#ffc150,#a0f4ac,#49cbff,#9167ff,#ff7298)";
    if (name === "Photo") b.innerHTML = icon("image");
    $("themes").append(b);
  }
  const label = document.createElement("label");
  label.title = "Custom color";
  label.style.background = "#37343e";
  label.innerHTML =
    icon("pick") +
    '<input id="custom" type="color" aria-label="Custom color" value="#fa65ad">';
  $("themes").append(label);
  $("custom").oninput = (e) => {
    o.custom = e.target.value;
    label.style.background = o.custom;
    choose("Custom");
  };
  choices();
}
for (const id of [
  "glow",
  "spread",
  "speed",
  "motion",
  "density",
  "fit",
  "caption",
  "ink",
  "face",
  "place",
  "bg",
  "ratio",
]) {
  $(id).oninput = () => {
    if (["glow", "spread", "motion", "density"].includes(id)) preview();
    refresh(id === "density", false, id === "ratio");
  };
}
$("reset").onclick = () => {
  if (loading) return;
  pause();
  for (const e of document.querySelectorAll(
    "aside input,aside select,#ratio",
  )) {
    if (e.tagName === "SELECT")
      e.selectedIndex = Math.max(
        0,
        Array.from(e.options).findIndex((a) => a.defaultSelected),
      );
    else e.value = e.defaultValue;
  }
  Object.assign(o, {
    shape: "Rose",
    theme: photos[0] === demo ? "Blush" : "Photo",
    custom: "#fa65ad",
  });
  $("custom").parentNode.style.background = "#37343e";
  pos = selected + 0.365;
  choices();
  refresh(true, true, true);
  tell("Style and timing reset");
};
function strip() {
  window.Review?.reset();
  $("photos").replaceChildren();
  const sample = photos[0] === demo;
  $("count").textContent = sample ? "Sample" : photos.length + " / 8";
  photos.forEach((p, i) => {
    const box = document.createElement("div");
    box.className = "thumb";
    const b = button(
      sample ? "Sample portrait" : "Select photo " + (i + 1),
      () => {
        if (loading) return;
        pause();
        first = false;
        pos = i + 0.365;
        paint();
      },
    );
    const image = document.createElement("img");
    image.src = p.thumbnail || p.img.src;
    image.alt = "";
    const n = document.createElement("b");
    n.textContent = sample ? "Demo" : String(i + 1);
    b.append(image, n);
    box.append(b);
    if (!sample) {
      const remove = button(
        "Remove photo " + (i + 1),
        () => {
          if (loading) return;
          pause();
          photos.splice(i, 1);
          if (!photos.length) {
            photos = [demo];
            o.theme = "Blush";
            choices();
          }
          pos =
            Math.max(
              0,
              Math.min(selected - (i < selected ? 1 : 0), photos.length - 1),
            ) + 0.365;
          refresh(false, true);
          strip();
        },
        "×",
      );
      remove.className = "remove";
      box.append(remove);
    }
    $("photos").append(box);
  });
  $("order").hidden = photos.length < 2;
  $("add").hidden = photos.length >= 8;
  highlight();
}
function move(dir) {
  if (loading) return;
  const b = selected + dir;
  if (b < 0 || b >= photos.length) return;
  pause();
  [photos[b], photos[selected]] = [photos[selected], photos[b]];
  pos = b + 0.365;
  refresh(false, true);
  strip();
  $("photos").children[b].scrollIntoView({
    block: "nearest",
    inline: "nearest",
  });
}
$("prev").onclick = () => move(-1);
$("next").onclick = () => move(1);
async function decode(file) {
  if (
    file.size > 25 * 1024 * 1024 ||
    !/^image\/(jpeg|png|webp|avif)$/.test(file.type)
  )
    throw Error("Unsupported image");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.width || !img.height || img.width * img.height > 64000000)
      throw Error("Image too large");
    const c = document.createElement("canvas"),
      scale = Math.min(1, 1920 / Math.max(img.width, img.height));
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const thumb = document.createElement("canvas");
    thumb.width = thumb.height = 160;
    const side = Math.min(c.width, c.height);
    thumb
      .getContext("2d")
      .drawImage(
        c,
        (c.width - side) / 2,
        (c.height - side) / 2,
        side,
        side,
        0,
        0,
        160,
        160,
      );
    return {
      ...Bloom.readPhoto(c),
      thumbnail: thumb.toDataURL("image/jpeg", 0.88),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
function lock(active) {
  loading = active;
  for (const id of ["play", "export", "add"]) $(id).disabled = active;
}
async function add(files) {
  if (!demo || busy || loading || !files.length) return;
  pause();
  lock(true);
  const sample = photos[0] === demo,
    list = sample ? [] : photos.slice(),
    start = list.length;
  let skipped = 0;
  try {
    for (const file of files) {
      if (list.length >= 8) {
        skipped++;
        continue;
      }
      try {
        list.push(await decode(file));
      } catch {
        skipped++;
      }
    }
    if (list.length > start) {
      photos = list;
      first = sample;
      pos = start + 0.365;
      if (sample && o.theme === "Blush") o.theme = "Photo";
      choices();
      refresh(false, true);
      strip();
      $("photos").children[start].scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
    }
    if (skipped)
      tell(
        skipped +
          " skipped. Up to 8 JPG, PNG, WebP or AVIF images, each under 25 MB and 64 MP.",
      );
  } finally {
    lock(false);
  }
}
$("add").onclick = () => $("files").click();
$("files").onchange = (e) => {
  add([...e.target.files]);
  e.target.value = "";
};
window.ondragover = (e) => {
  e.preventDefault();
  $("media").classList.add("drag");
};
window.ondragleave = (e) => {
  if (!e.relatedTarget) $("media").classList.remove("drag");
};
window.ondrop = (e) => {
  e.preventDefault();
  $("media").classList.remove("drag");
  if (!document.querySelector("dialog[open]")) add([...e.dataTransfer.files]);
};
async function init() {
  lock(true);
  read();
  const img = new Image();
  img.src = "portrait.jpg";
  await img.decode();
  demo = Bloom.readPhoto(img);
  photos = [demo];
  setup();
  strip();
  refresh(true, true, true);
  lock(false);
}
init().catch(() =>
  tell("Unable to open the sample. Reload the site over HTTP or HTTPS."),
);
// WebCodecs uses fixed timestamps, independent of the device's drawing speed.
let url;
const fps = 30;
function stats() {
  const [w, h] = size(+$("quality").value),
    video = $("format").value === "video";
  $("stats").textContent =
    w +
    " × " +
    h +
    " px  ·  " +
    (video ? clock(total()) + "  ·  Silent video" : "PNG image");
  $("render").textContent = video ? "Create video" : "Create PNG";
  $("status").textContent = video
    ? "MP4 where supported, otherwise WebM. Keep this tab visible."
    : "Saves the current preview frame.";
}
$("format").onchange = $("quality").onchange = stats;
$("export").onclick = () => {
  pause();
  $("progress").hidden = $("result").hidden = true;
  $("choices").hidden = $("render").hidden = false;
  if (url) URL.revokeObjectURL(url);
  url = null;
  window.Review?.reset();
  stats();
  $("save").showModal();
};
function cancel() {
  if (window.Review?.sharing()) return;
  if (busy) {
    abort = true;
    $("status").textContent = "Stopping…";
  } else $("save").close();
}
$("cancel").onclick = cancel;
$("save").oncancel = (e) => {
  e.preventDefault();
  cancel();
};
function progress(v) {
  $("progress").value = v;
  $("status").textContent =
    "Rendering " + Math.floor(v * 100) + "% · Keep this tab visible.";
}
const yieldToUI = () => new Promise((resolve) => setTimeout(resolve, 0));
function check() {
  if (abort) throw Error("Cancelled");
}
async function encode(out, drawFrame, config) {
  const target = new Mp4Muxer.ArrayBufferTarget();
  const mux = new Mp4Muxer.Muxer({
    target,
    video: {
      codec: "avc",
      width: out.width,
      height: out.height,
      frameRate: fps,
    },
    fastStart: "in-memory",
  });
  let failure;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        mux.addVideoChunk(chunk, meta);
      } catch (e) {
        failure = e;
      }
    },
    error: (e) => (failure = e),
  });
  try {
    encoder.configure(config);
    const count = total() * fps;
    for (let i = 0; i < count; i++) {
      check();
      if (failure) throw failure;
      frame(drawFrame, i / (fps * o.speed));
      const timestamp = Math.round((1e6 * i) / fps),
        v = new VideoFrame(out, {
          timestamp,
          duration: Math.round((1e6 * (i + 1)) / fps) - timestamp,
        });
      try {
        encoder.encode(v, { keyFrame: i % (fps * 2) === 0 });
      } finally {
        v.close();
      }
      if (i % 3 === 0) {
        progress(i / count);
        await yieldToUI();
      }
      while (encoder.encodeQueueSize > 5 && !failure) {
        check();
        await yieldToUI();
      }
    }
    await encoder.flush();
    if (failure) throw failure;
    mux.finalize();
    return new Blob([target.buffer], { type: "video/mp4" });
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
}
async function record(out, drawFrame, bitrate) {
  const mime =
    window.MediaRecorder &&
    [
      "video/mp4;codecs=avc1.42E02A",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ].find((s) => MediaRecorder.isTypeSupported(s));
  if (!mime || !out.captureStream) throw Error("No recorder");
  frame(drawFrame, 0);
  const stream = out.captureStream(fps);
  let recorder;
  try {
    recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: bitrate,
    });
    const chunks = [];
    let failed = false;
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    const done = new Promise((resolve) => {
      recorder.onstop = resolve;
      recorder.onerror = () => {
        failed = true;
        resolve();
      };
    });
    recorder.start();
    const start = performance.now();
    for (;;) {
      check();
      if (failed || recorder.state === "inactive")
        throw Error("Recording interrupted");
      const t = (performance.now() - start) / 1000;
      if (t >= total()) break;
      frame(drawFrame, t / o.speed);
      progress(t / total());
      await new Promise(requestAnimationFrame);
    }
    recorder.stop();
    await done;
    if (failed || !chunks.length) throw Error("Recording failed");
    return new Blob(chunks, { type: mime.split(";")[0] });
  } finally {
    if (recorder?.state === "recording") recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
  }
}
async function movie(out, drawFrame) {
  const bitrate = out.width * out.height > 1200000 ? 13500000 : 7800000;
  if (window.VideoEncoder && window.VideoFrame && window.Mp4Muxer) {
    const config = {
      codec: "avc1.42002a",
      width: out.width,
      height: out.height,
      bitrate,
      framerate: fps,
      latencyMode: "realtime",
      avc: { format: "avc" },
    };
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported)
        return await encode(out, drawFrame, config);
    } catch (e) {
      check();
      console.warn("Falling back to real-time recording.", e.name);
    }
  }
  check();
  return record(out, drawFrame, bitrate);
}
$("render").onclick = async () => {
  busy = true;
  abort = false;
  $("cancel").textContent = "Cancel";
  $("choices").hidden = $("render").hidden = true;
  $("progress").hidden = false;
  progress(0);
  const out = document.createElement("canvas");
  try {
    await yieldToUI();
    check();
    [out.width, out.height] = size(+$("quality").value);
    const drawFrame = Bloom.renderer(out, pts, o);
    let blob;
    if ($("format").value === "png") {
      frame(drawFrame, pos);
      blob = await new Promise((resolve) => out.toBlob(resolve, "image/png"));
    } else blob = await movie(out, drawFrame);
    check();
    if (!blob?.size) throw Error("Empty export");
    const ext = blob.type.split("/")[1];
    url = URL.createObjectURL(blob);
    const result = $("result");
    result.href = url;
    result.download = "petalshift-" + o.shape.toLowerCase() + "." + ext;
    result.textContent = "Download " + ext.toUpperCase();
    result.hidden = false;
    try { window.Review?.capture(blob, photos, o, pos, drawFrame, out); } catch (e) { console.warn("Optional review unavailable", e.name); }
    $("status").textContent =
      "Ready to save · " + (blob.size / 1048576).toFixed(1) + " MB";
  } catch (e) {
    if (abort) $("save").close();
    else {
      window.Review?.event(o.shape,"failure");
      $("status").textContent =
        "Export failed. Try HD or PNG in a recent browser.";
      $("choices").hidden = $("render").hidden = false;
      console.warn(e);
    }
  } finally {
    out.width = out.height = 1;
    busy = false;
    $("progress").hidden = true;
    $("cancel").textContent = "Close";
  }
};
