// Deterministic geometry. The same grain travels from a sampled pixel to a
// projected point on the petal, independent of frame rate and resolution.
const Bloom = (() => {
  const { sin, cos, pow, min, max, sqrt, abs } = Math,
    tau = 2 * Math.PI;
  const clamp = (x) => max(0, min(1, x)),
    mix = (a, b, t) => a + (b - a) * t;
  function smooth(a, b, x) {
    const f = clamp((x - a) / (b - a));
    return f * f * (3 - 2 * f);
  }
  function seed(n) {
    return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  const shapes = ["Rose", "Lotus", "Daisy", "Sakura", "Butterfly", "Heart"];
  const palettes = {
    Photo: [],
    Blush: ["#d0088e", "#ff377f", "#ffc1a0"],
    Iris: ["#6850ff", "#c589ff", "#f5dfff"],
    Sunset: ["#ff3049", "#ff8e32", "#fff4a4"],
    Lagoon: ["#2479ff", "#22ebeb", "#caffda"],
    Aurora: ["#7846ff", "#27ffb8", "#f1ff9a"],
  };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  function readPhoto(img) {
    const scan = document.createElement("canvas");
    scan.width = scan.height = 256;
    const c = scan.getContext("2d");
    c.drawImage(img, 0, 0, 256, 256);
    const data = c.getImageData(0, 0, 256, 256).data;
    const bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2],
        m = max(r, g, b),
        d = m - min(r, g, b);
      if (d < 12 || data[i + 3] < 100) continue;
      const h =
        m === r ? (g - b) / d : m === g ? 2 + (b - r) / d : 4 + (r - g) / d;
      const bin = bins[Math.round(h * 2 + 12) % 12],
        w = d * d * m;
      bin[0] += r * w;
      bin[1] += g * w;
      bin[2] += b * w;
      bin[3] += w;
    }
    const top = bins.sort((a, b) => b[3] - a[3])[0];
    const accent = top[3]
      ? top.slice(0, 3).map((v) => (v * 255) / max(...top.slice(0, 3)))
      : [190, 201, 242];
    return { img, data, accent };
  }
  const wings = [
    [
      [0.01, 0, 0.24, -0.64, 0.98, -1, 0.97, -0.72],
      [0.97, -0.72, 1, -0.44, 0.77, -0.04, 0.57, -0.01],
      [0.57, -0.01, 0.42, 0.06, 0.16, 0, 0.01, 0],
    ],
    [
      [0.01, 0, 0.43, -0.14, 0.95, 0.04, 0.67, 0.35],
      [0.67, 0.35, 0.53, 0.63, 0.35, 0.8, 0.2, 0.63],
      [0.2, 0.63, 0.065, 0.53, 0.08, 0.18, 0.01, 0],
    ],
  ];
  function cubic(c, i, t) {
    const s = 1 - t;
    return (
      s * s * s * c[i] +
      3 * s * s * t * c[i + 2] +
      3 * s * t * t * c[i + 4] +
      t * t * t * c[i + 6]
    );
  }
  function surface(name, r) {
    let x,
      y,
      z = 0,
      light = 0.4,
      t = r(),
      u = 2 * r() - 1,
      v = r(),
      a;
    const edge = r() < 0.325;
    if (edge) v = 1 - 0.014 * r();
    if (name === "Rose") {
      const layer = Math.floor(pow(r(), 0.73) * 5),
        n = [3, 4, 5, 6, 7][layer];
      const petal = Math.floor(r() * n),
        q = layer / 4;
      a = ((petal + u * 0.68) * tau) / n + layer * 2.4 + v * 0.38 + 0.2;
      const radius =
        (0.19 + 0.79 * q) *
        (1 - 0.3 * u * u + 0.065 * u + 0.035 * sin(u * 7 + petal)) *
        (0.46 + 0.54 * v);
      x = radius * cos(a);
      y = radius * sin(a) * 0.89;
      z = 0.35 * (1 - q) + 0.32 * v - 0.16 * u * u;
      light =
        (0.12 + 0.51 * v * v + 0.66 * edge) * (0.85 + 0.15 * sin(3 * a + q));
      t = 0.14 + 0.28 * r() + 0.33 * v - 0.22 * q + 0.16 * edge;
    } else if (name === "Lotus") {
      const layer = Math.floor(r() * 2),
        n = layer ? 4 : 5,
        j = Math.floor(r() * n);
      a = (j - (n - 1) * 0.5) * (layer ? 0.88 : 0.52);
      v = r();
      if (r() < 0.39) u = Math.sign(u) * (0.986 + r() * 0.014);
      const len = (layer ? 0.88 : 1.36) * (1 - 0.08 * abs(a)),
        w = pow(sin(v * Math.PI), 0.8) * u * (layer ? 0.237 : 0.223);
      x = (len * v * sin(a) + w * cos(a)) * 1.045;
      y = 0.59 - (len * v * cos(a) - w * sin(a)) - 0.075 * v * abs(a);
      z = 0.23 * layer - 0.145 * u * u;
      light = 0.13 + 0.25 * v + 0.49 * abs(u) ** 5 + 0.19 * (1 - abs(u)) ** 10;
      t = 0.1 + 0.55 * v + 0.21 * abs(u);
    } else if (name === "Daisy" || name === "Sakura") {
      const daisy = name === "Daisy",
        n = daisy ? 15 : 5;
      a = (Math.floor(r() * n) * tau) / n - 0.5 * Math.PI + 0.09;
      if (r() < 0.17) u = Math.sign(u) * (0.98 + r() * 0.02);
      const w = (daisy ? 0.148 : 0.47) * pow(sin(Math.PI * v * 0.83), 0.72) * u;
      const len =
        (daisy ? 0.15 : 0.035) +
        v *
          (daisy ? 0.81 : 0.92) *
          (1 - 0.115 * u * u - (daisy ? 0 : 0.13 * Math.exp(-u * u * 23)));
      x = len * cos(a) - w * sin(a);
      y = len * sin(a) + w * cos(a);
      light =
        0.23 + 0.27 * v + 0.25 * edge + 0.25 * abs(u) ** 4 + 0.1 * sin(17 * u);
      t = 0.19 + 0.66 * v + 0.1 * r();
      z = 0.1 * sin(a * 5) + 0.16 * u * u;
      if (r() < (daisy ? 0.17 : 0.07)) {
        a = r() * tau;
        v = sqrt(r()) * (daisy ? 0.22 : 0.13);
        x = v * cos(a);
        y = v * sin(a);
        t = -1;
        light = 0.45 + 0.5 * r();
        z = 0.25;
      }
    } else if (name === "Butterfly") {
      const s = u < 0 ? -1 : 1;
      u = abs(u);
      const upper = r() < 0.61,
        d = edge ? 1 : sqrt(v);
      if (r() < 0.14) u = Math.round(8 * u) / 8 + r() * 0.004;
      a = u * Math.PI;
      const section = min(2, Math.floor(3 * u)),
        curve = wings[upper ? 0 : 1][section];
      x =
        s *
        (0.027 +
          d *
            (cubic(curve, 0, 3 * u - section) + 0.024 * sin(a * 13) * sin(a)));
      y = (upper ? -0.04 : 0.015) + d * cubic(curve, 1, 3 * u - section);
      z = abs(x) * 0.37;
      light = 0.2 + 0.38 * edge + 0.2 * abs(cos(8 * a)) ** 24 + 0.2 * d ** 9;
      t = 0.09 + 0.46 * d + 0.19 * sin(3 * a) + 0.16 * r();
      if (r() < 0.081) {
        x = s * (r() * 0.024 + 0.16 * max(0, u * 3 - 2) ** 2);
        y = 0.49 - u * 0.99;
        light = 0.78;
        t = 0.89;
      }
    } else {
      a = r() * tau;
      const d = edge ? 1 : pow(r(), 0.34);
      x = d * sin(a) ** 3;
      y =
        (-d *
          (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a) + 2)) /
        17;
      z = 0.45 * sqrt(1 - d * d);
      light = 0.18 + 0.28 * d + 0.33 * edge + 0.15 * sin(d * 36);
      t = 0.16 + 0.45 * d + 0.15 * sin(a * 3);
    }
    return [x, y, z, light, t === -1 ? -1 : clamp(t)];
  }
  function cloud(name, count) {
    const r = seed(6284);
    return Array.from({ length: count }, () => {
      const [x, y, z, l, c] = surface(name, r);
      return {
        x,
        y,
        z,
        l,
        c,
        u: r(),
        v: r(),
        j: r(),
        k: r(),
        w: r(),
        a: r() * tau,
        band: Math.floor(r() * 5) - 2,
      };
    });
  }
  function prepare(photo, pts, o) {
    const { data } = photo,
      accent = o.theme === "Photo" ? photo.accent : rgb(o.custom);
    const pal = palettes[o.theme]?.length
      ? palettes[o.theme].map(rgb)
      : [accent.map((v) => v * 0.64), accent, accent.map((v) => 94 + v * 0.63)];
    const colors = new Float32Array(pts.length * 7);
    let i = 0;
    for (const p of pts) {
      const s = 4 * (((p.u * 256) | 0) + 256 * ((p.v * 256) | 0)),
        lum = (data[s] * 0.3 + data[s + 1] * 0.58 + data[s + 2] * 0.12) / 255;
      const t = p.c * 2,
        key = min(1, max(0, t | 0));
      for (let k = 0; k < 3; k++) {
        const b =
          p.c < 0
            ? [255, 179, 59][k]
            : mix(pal[key][k], pal[key + 1][k], t - key);
        colors[i + k] = data[s + k];
        colors[i + 3 + k] =
          mix(
            b,
            data[s + k] / (0.36 + lum * 0.54),
            o.theme === "Photo" ? 0.52 : o.theme === "Custom" ? 0.1 : 0.19,
          ) *
            (0.82 + 0.47 * lum) +
          7;
      }
      colors[i + 6] = data[s + 3] / 255;
      i += 7;
    }
    return { colors, pal, photo };
  }
  function surfaceCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c.getContext("2d");
  }
  function renderer(canvas, points, o) {
    const ctx = canvas.getContext("2d", { alpha: false }),
      W = canvas.width,
      H = canvas.height,
      S = min(W, H);
    const lc = surfaceCanvas(W, H),
      frame = lc.createImageData(W, H),
      buf = frame.data;
    const hc = surfaceCanvas(Math.ceil(W / 5), Math.ceil(H / 5));
    const mw = Math.round((225 * W) / S),
      mh = Math.round((225 * H) / S),
      mc = surfaceCanvas(mw, mh),
      pixels = mc.createImageData(mw, mh);
    const grain = seed(42),
      noise = Float32Array.from(
        { length: mw * mh },
        (_, i) =>
          (grain() - 0.5) * 0.29 +
          0.041 * sin((i % mw) * 0.16 + sin(((i / mw) | 0) * 0.066) * 3) +
          0.027 * sin(((i / mw) | 0) * 0.24),
      );
    const r = seed(421),
      stars = Array.from({ length: Math.round((470 * W * H) / S / S) }, () => [
        r() * W,
        r() * H,
        r(),
        r() * tau,
      ]);
    function dot(x, y, r, g, b, gain, size) {
      const ix = x | 0,
        iy = y | 0;
      if (ix < 4 || iy < 4 || ix >= W - 4 || iy >= H - 4) return;
      const k = (iy * W + ix) * 4;
      function add(j, f) {
        buf[j] += r * f;
        buf[j + 1] += g * f;
        buf[j + 2] += b * f;
        buf[j + 3] = 255;
      }
      const dx = x - ix,
        dy = y - iy;
      gain *= min(1.6, size);
      add(k, gain * (1 - dx) * (1 - dy));
      add(k + 4, gain * dx * (1 - dy));
      add(k + 4 * W, gain * (1 - dx) * dy);
      add(k + 4 * W + 4, gain * dx * dy);
      if (size > 1.06) {
        const w = gain * min(0.43, (size - 1) * 0.3);
        add(k - 4, w);
        add(k + 8, w);
        add(k - W * 4, w);
        add(k + W * 8, w);
        if (size > 2.1) {
          add(k - 8, w * 0.5);
          add(k + 12, w * 0.5);
          add(k - W * 8, w * 0.5);
          add(k + W * 12, w * 0.5);
        }
      }
    }
    return function render(from, to, f, time, mini = false) {
      const { spread, glow, motion, bg, fit } = o;
      const back = f > 0.6,
        phase = mini
          ? 1
          : back
            ? clamp((0.956 - f) / 0.356)
            : clamp((f - 0.055) / 0.465),
        prog = smooth(0, 1, phase);
      const transition = smooth(0.48, 0.63, f),
        { photo, colors } = back ? to : from;
      const img = photo.img,
        wide = W / H > 1.25,
        tall = H / W > 1.25;
      const scale = (fit === "Fill" ? max : min)(W / img.width, H / img.height),
        iw = img.width * scale,
        ih = img.height * scale;
      const left =
        (W - iw) / 2 -
        (wide
          ? min(0.235 * W, max(0, (W - iw) / 2)) * smooth(0, 0.42, phase)
          : 0);
      const top =
        (H - ih) / 2 -
        (tall ? max(0, H - ih) * 0.3 * smooth(0, 0.5, phase) : 0);
      const landing = smooth(0.63, 1, phase);
      const cx = W * (0.5 + (wide ? 0.225 : 0) * (1 - landing)),
        cy = H * (0.5 + (tall ? 0.19 : 0) * (1 - landing));
      const radius =
        S *
        (mini ? 0.45 : 0.426) *
        (0.88 + 0.12 * prog) *
        (1 + 0.016 * sin(time * 2.3));
      const tint = from.pal[1].map((v, j) => mix(v, to.pal[1][j], transition));
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.fillStyle = mini ? "#000" : bg;
      ctx.fillRect(0, 0, W, H);
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.84);
      grad.addColorStop(
        0,
        "rgba(" + tint.join(",") + "," + (mini ? 0.07 : 0.13 * prog) + ")",
      );
      grad.addColorStop(1, "transparent");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      // Break up the source along an irregular, moving contour.
      const front = 1.34 - 1.54 * smooth(0.35, 1, phase);
      if (!mini && front > -0.15) {
        lc.clearRect(0, 0, W, H);
        lc.drawImage(img, left, top, iw, ih);
        lc.globalCompositeOperation = "destination-in";
        function fade(x, y, x2, y2, a, b) {
          const g = lc.createLinearGradient(x, y, x2, y2);
          for (const [pos, color] of [
            [0, "transparent"],
            [a, "black"],
            [b, "black"],
            [1, "transparent"],
          ])
            g.addColorStop(pos, color);
          lc.fillStyle = g;
          lc.fillRect(0, 0, W, H);
        }
        if (iw < W - 1) fade(left, 0, left + iw, 0, 0.1, 0.8);
        if (ih < H - 1) fade(0, top, 0, top + ih, 0.12, 0.88);
        if (front < 1.28) {
          for (let i = 0; i < noise.length; i++) {
            const axis = tall
              ? ((((i / mw) | 0) * H) / mh - top) / ih
              : (((i % mw) * W) / mw - left) / iw;
            pixels.data[i * 4 + 3] =
              255 * smooth(-0.165, 0.125, front - axis + noise[i]);
          }
          mc.putImageData(pixels, 0, 0);
          lc.imageSmoothingEnabled = false;
          lc.drawImage(mc.canvas, 0, 0, W, H);
          lc.imageSmoothingEnabled = true;
        }
        lc.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1 - smooth(0.75, 0.98, phase);
        ctx.drawImage(lc.canvas, 0, 0);
        ctx.globalAlpha = 1;
      }
      buf.fill(0);
      const angle = 0.18 * sin(time * 1.4),
        tilt = 0.17 * cos(time * 1.25),
        sc = sin(angle),
        cc = cos(angle);
      const px = mini ? 0.86 : S / 580,
        bright = mini
          ? 0.65
          : (0.82 + 0.53 * glow) * sqrt(24000 / points.length);
      if (!mini)
        for (const [x, y, k, a] of stars) {
          const l = (0.3 + 0.7 * k * k) * (0.56 + 0.44 * sin(a + time * 1.7));
          dot(
            x,
            (y + H - (((time * (2 + k * 5) * S) / 600) % H)) % H,
            tint[0],
            tint[1],
            tint[2],
            l * (0.32 + 0.72 * prog),
            px * (k > 0.93 ? 2.1 : 1),
          );
        }
      for (let i = 0; i < points.length && phase > 0; i++) {
        const p = points[i],
          j = i * 7,
          delay = 0.5 * (1 - (tall ? p.v : p.u)) + 0.19 * p.j;
        const t = smooth(delay, delay + 0.31, phase);
        if (!t) continue;
        const path = t * (1 - t) * 4,
          twist = (p.k - 0.5) * 0.25 * path,
          depth = p.z * cc - p.x * sc,
          size = radius * (1 + depth * 0.13);
        let tx = p.x * cc + p.z * sc,
          ty = p.y + depth * tilt;
        if (o.shape === "Butterfly") tx *= 0.86 + 0.14 * cos(time * 5);
        let x = mix(left + iw * p.u, cx + (tx - ty * twist) * size, t),
          y = mix(top + ih * p.v, cy + (ty + tx * twist) * size, t);
        const drift = path * spread * S,
          wave = p.a + time * 1.7;
        if (motion === "Vortex") {
          const a = t * 5.1 + p.band * 0.19 + time * 0.52;
          x += drift * (0.35 + 0.32 * p.w) * cos(a);
          y += drift * (0.35 + 0.32 * p.w) * sin(a);
        } else if (motion === "Stardust") {
          x += drift * cos(p.a) * p.w * 0.65;
          y += drift * sin(p.a) * p.w * 0.65;
        } else if (motion === "Fountain") {
          x += drift * (p.k - 0.5) * 0.48;
          y -= drift * (0.14 + 0.57 * p.w);
        } else {
          x += drift * (0.11 * sin(wave) + 0.07 * p.band);
          y +=
            drift *
            (0.23 * sin(t * 5.4 + p.band * 0.42 + time * 0.86) +
              0.07 * cos(wave) +
              0.22 * (p.w - 0.5));
        }
        const strays = p.w > 0.93 ? (p.w - 0.93) * 3.5 : 0.0018;
        x += cos(wave) * strays * S * t;
        y += sin(wave) * strays * S * t;
        const hue = smooth(0.04, 0.85, t),
          gain =
            bright *
            mix(0.85, p.l, t) *
            (0.73 + 0.27 * sin(wave * 2.3)) *
            (0.56 + 0.55 * p.k) *
            smooth(0, 0.11, t) *
            mix(colors[j + 6], 1, t);
        const emit = p.k > 0.979 ? 2.35 : 1,
          dest = to.colors,
          src = from.colors;
        dot(
          x,
          y,
          mix(colors[j], mix(src[j + 3], dest[j + 3], transition), hue),
          mix(colors[j + 1], mix(src[j + 4], dest[j + 4], transition), hue),
          mix(colors[j + 2], mix(src[j + 5], dest[j + 5], transition), hue),
          gain * emit * (mini ? 0.84 : 1.99),
          px * emit * (0.85 + 0.32 * p.k),
        );
      }
      lc.putImageData(frame, 0, 0);
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(lc.canvas, 0, 0);
      if (glow) {
        hc.clearRect(0, 0, hc.canvas.width, hc.canvas.height);
        hc.imageSmoothingQuality = "medium";
        hc.drawImage(lc.canvas, 0, 0, hc.canvas.width, hc.canvas.height);
        ctx.globalAlpha = glow * 0.76;
        ctx.drawImage(hc.canvas, 0, 0, W, H);
        ctx.globalAlpha = glow * 0.62;
        if ("filter" in ctx) ctx.filter = "blur(" + max(2, S * 0.014) + "px)";
        ctx.drawImage(hc.canvas, 0, 0, W, H);
        ctx.filter = "none";
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = "source-over";
      if (o.caption && !mini) {
        ctx.save();
        ctx.fillStyle = o.ink;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = {
          Serif: "italic 500 SIZE Georgia,serif",
          Modern: "650 SIZE DM,sans-serif",
          Mono: "500 SIZE monospace",
        }[o.face].replace("SIZE", S * 0.065 + "px");
        ctx.shadowColor = "#090916";
        ctx.shadowBlur = 9;
        ctx.fillText(
          o.caption,
          W / 2,
          H * { Bottom: 0.88, Top: 0.11, Center: 0.5 }[o.place],
          W * 0.86,
        );
        ctx.restore();
      }
    };
  }
  return { shapes, palettes, readPhoto, cloud, prepare, renderer };
})();
