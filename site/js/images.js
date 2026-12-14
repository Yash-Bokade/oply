import { $, esc, download, fmt, copyButton, clamp, io, pane } from "./common.js";
const imgcompress = {
  id: "imgcompress",
  name: "Image compressor & resizer",
  desc: "Resize, compress, or convert an image in your browser.",
  category: "Images",
  icon: "▧",
  render(root) {
    root.innerHTML = `<div class="stack"><div class="field"><label for="img-file">Choose an image</label><input id="img-file" type="file" accept="image/*"></div><div class="grid-three"><div class="field"><label for="img-format">Output format</label><select id="img-format"><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select></div><div class="field"><label for="img-maxw">Maximum width (px)</label><input id="img-maxw" type="number" min="1" placeholder="Original"></div><div class="field"><label for="img-maxh">Maximum height (px)</label><input id="img-maxh" type="number" min="1" placeholder="Original"></div></div><div class="field"><label for="img-quality">Quality: <span id="img-quality-value">85%</span></label><input id="img-quality" type="range" min="1" max="100" value="85"><span class="hint">Quality applies to JPEG and WebP. Aspect ratio is preserved.</span></div><div id="img-info" class="notice">Choose an image to see its preview and size.</div><div><img id="img-preview" class="preview-image" alt="Converted image preview" hidden></div><div><button id="img-download" class="button primary" disabled>Download image</button></div><div id="img-error" class="error" role="status"></div></div>`;
    let bitmap = null,
      file = null,
      blob = null,
      url = "",
      token = 0;
    async function convert() {
      if (!bitmap) return;
      const turn = ++token;
      try {
        let mw = Number($(root, "#img-maxw").value) || bitmap.width,
          mh = Number($(root, "#img-maxh").value) || bitmap.height,
          scale = Math.min(1, mw / bitmap.width, mh / bitmap.height);
        let c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(bitmap.width * scale));
        c.height = Math.max(1, Math.round(bitmap.height * scale));
        let ctx = c.getContext("2d");
        if ($(root, "#img-format").value === "image/jpeg") {
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, c.width, c.height);
        }
        ctx.drawImage(bitmap, 0, 0, c.width, c.height);
        let type = $(root, "#img-format").value;
        let result = await new Promise((resolve) =>
          c.toBlob(resolve, type, Number($(root, "#img-quality").value) / 100),
        );
        if (!result) throw Error("Could not create image");
        if (turn !== token) return;
        blob = result;
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        let preview = $(root, "#img-preview");
        preview.src = url;
        preview.hidden = false;
        $(root, "#img-info").textContent =
          `${bitmap.width} × ${bitmap.height} · ${fmt(file.size)} before → ${c.width} × ${c.height} · ${fmt(blob.size)} after`;
        $(root, "#img-download").disabled = false;
        $(root, "#img-error").textContent = "";
      } catch (e) {
        $(root, "#img-error").textContent = "Could not convert this image.";
      }
    }
    $(root, "#img-file").onchange = async (e) => {
      file = e.target.files[0];
      if (bitmap) bitmap.close();
      bitmap = null;
      blob = null;
      $(root, "#img-download").disabled = true;
      $(root, "#img-preview").hidden = true;
      if (!file) return;
      try {
        bitmap = await createImageBitmap(file);
        convert();
      } catch (err) {
        $(root, "#img-error").textContent = "Please choose a supported image.";
      }
    };
    ["#img-format", "#img-maxw", "#img-maxh", "#img-quality"].forEach((sel) =>
      $(root, sel).addEventListener("input", () => {
        $(root, "#img-quality-value").textContent =
          $(root, "#img-quality").value + "%";
        convert();
      }),
    );
    $(root, "#img-download").onclick = () => {
      if (blob) {
        let ext =
          { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[
            blob.type
          ] || "png";
        download(blob, `${file.name.replace(/\.[^.]+$/, "")}-oply.${ext}`);
      }
    };
    return () => {
      if (bitmap) bitmap.close();
      if (url) URL.revokeObjectURL(url);
    };
  },
};
const imgcrop = {
  id: "imgcrop",
  name: "Crop, rotate & flip image",
  desc: "Trim a photo, turn it 90° or mirror it on your device.",
  category: "Images",
  icon: "⤢",
  render(root) {
    const coords = { x: "X", y: "Y", w: "Width", h: "Height" };
    const ratios = ["1:1", "4:3", "16:9", "3:2", "3:4", "9:16", "2:3"];
    root.innerHTML = io(
      pane("in", {
        title: "Image",
        tools: '<span class="hint" id="imgcrop-size"></span>',
        body: `<div class="field"><label for="imgcrop-file">Choose an image</label><input id="imgcrop-file" type="file" accept="image/*"></div>
          <div class="redact-stage stack">
            <span id="imgcrop-empty" class="hint">Your image will appear here.</span>
            <canvas id="imgcrop-canvas" tabindex="0" aria-label="Crop selection" aria-describedby="imgcrop-help imgcrop-status" style="max-block-size: 400px" hidden></canvas>
          </div>
          <p id="imgcrop-help" class="hint">Drag to select an area. Drag inside to move it or pull a corner to resize. Arrow keys move the selection by 1 pixel, or 10 with Shift.</p>`,
        foot: `<button class="button small" id="imgcrop-left">Rotate left</button>
          <button class="button small" id="imgcrop-right">Rotate right</button>
          <button class="button small" id="imgcrop-horizontal">Flip horizontal</button>
          <button class="button small" id="imgcrop-vertical">Flip vertical</button>`,
      }),
      pane("out", {
        title: "Crop settings",
        tools: '<button class="button small quiet" id="imgcrop-reset">Reset crop</button>',
        body: `<div class="field"><label for="imgcrop-aspect">Aspect ratio</label><select id="imgcrop-aspect"><option value="free">Free</option>${ratios.map((r) => `<option>${r}</option>`).join("")}</select></div>
          <div class="grid-two">${Object.entries(coords).map(([key, label]) =>
            `<div class="field"><label for="imgcrop-${key}">${label} (px)</label><input type="number" id="imgcrop-${key}" min="${key === "x" || key === "y" ? 0 : 1}"></div>`
          ).join("")}</div>
          <div class="field"><label for="imgcrop-format">Output format</label><select id="imgcrop-format"><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select></div>
          <p class="hint">The download leaves out the original EXIF and GPS data.</p>
          <div id="imgcrop-error" class="error" role="alert"></div>`,
        foot: `<button id="imgcrop-download" class="button primary">Download image</button>
          <span id="imgcrop-status" class="status" role="status"></span>`,
      }),
    );
    const panel = $(root, ".io");
    const field = (id) => $(panel, "#imgcrop-" + id);
    const canvas = field("canvas"), ctx = canvas.getContext("2d");
    const aspect = field("aspect"), save = field("download"), error = field("error");
    const controls = panel.querySelectorAll("button, select, input[type=number]");
    let image, width, height, matrix, box, drag, version = 0;

    // Keep the crop in oriented image pixels. Only the preview is scaled.
    function draw() {
      const sx = canvas.width / width, sy = canvas.height / height;
      const x = box.x * sx, y = box.y * sy, w = box.w * sx, h = box.h * sy;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.setTransform(new DOMMatrix().scale(sx, sy).multiply(matrix));
      ctx.drawImage(image, 0, 0);
      ctx.restore();
      ctx.beginPath();
      ctx.rect(0, 0, canvas.width, canvas.height);
      ctx.rect(x, y, w, h);
      ctx.fillStyle = "rgba(0,0,0,.55)";
      ctx.fill("evenodd");
      const unit = canvas.width / canvas.getBoundingClientRect().width;
      ctx.lineWidth = unit;
      ctx.strokeStyle = "rgba(255,255,255,.6)";
      ctx.beginPath();
      for (const t of [1 / 3, 2 / 3]) {
        ctx.moveTo(x + w * t, y); ctx.lineTo(x + w * t, y + h);
        ctx.moveTo(x, y + h * t); ctx.lineTo(x + w, y + h * t);
      }
      ctx.stroke();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3 * unit;
      ctx.strokeRect(x, y, w, h);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5 * unit;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "#111";
      const grip = 9 * unit;
      for (const cx of [x, x + w]) for (const cy of [y, y + h]) {
        ctx.fillRect(cx - grip / 2, cy - grip / 2, grip, grip);
        ctx.strokeRect(cx - grip / 2, cy - grip / 2, grip, grip);
      }
    }
    function sync(editing) {
      box.x = clamp(box.x, 0, width - box.w);
      box.y = clamp(box.y, 0, height - box.h);
      for (const key of Object.keys(coords)) {
        if (key !== editing) field(key).value = box[key];
      }
      field("status").textContent = `${box.w} × ${box.h} px at ${box.x}, ${box.y}`;
      draw();
    }
    // Use whole multiples of each ratio so the exported pixels match it exactly.
    function fit(w, h) {
      if (aspect.value === "free") return { w: Math.max(1, w), h: Math.max(1, h) };
      const [a, b] = aspect.value.split(":").map(Number);
      const n = Math.max(1, Math.floor(Math.min(w / a, h / b)));
      return { w: n * a, h: n * b };
    }
    function setRatio() {
      const [a, b] = aspect.value === "free" ? [1, 1] : aspect.value.split(":").map(Number);
      field("w").min = field("w").step = a;
      field("h").min = field("h").step = b;
    }
    function center() {
      setRatio();
      const { w, h } = fit(width, height);
      box = { x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), w, h };
      sync();
    }
    aspect.onchange = () => aspect.value === "free" ? setRatio() : center();
    field("reset").onclick = () => { aspect.value = "free"; center(); };
    for (const key of Object.keys(coords)) {
      const input = field(key);
      input.oninput = () => {
        const n = Math.round(input.valueAsNumber);
        if (!Number.isFinite(n)) return;
        if (key === "x" || key === "y") {
          box[key] = Math.max(0, n);
          Object.assign(box, fit(Math.min(box.w, width - box.x), Math.min(box.h, height - box.y)));
        } else if (aspect.value === "free") {
          box[key] = clamp(n, 1, key === "w" ? width : height);
        } else {
          const w = key === "w" ? Math.min(width, n) : width;
          const h = key === "h" ? Math.min(height, n) : height;
          Object.assign(box, fit(w, h));
        }
        sync(key);
      };
      input.onblur = () => { if (image) sync(); };
    }
    function resizePreview() {
      const scale = 1400 / Math.max(width, height);
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      field("size").textContent = `${width} × ${height} px`;
      for (const option of aspect.options) {
        if (option.value === "free") continue;
        const [a, b] = option.value.split(":").map(Number);
        option.disabled = a > width || b > height;
      }
    }
    function transform(values, turn = false) {
      const change = new DOMMatrix(values);
      matrix = change.multiply(matrix);
      const p = change.transformPoint(box);
      const q = change.transformPoint({ x: box.x + box.w, y: box.y + box.h });
      box.x = Math.min(p.x, q.x);
      box.y = Math.min(p.y, q.y);
      if (turn) {
        [width, height] = [height, width];
        [box.w, box.h] = [box.h, box.w];
        aspect.value = aspect.value.split(":").reverse().join(":");
        setRatio();
        resizePreview();
      }
      sync();
    }
    field("left").onclick = () => transform([0, -1, 1, 0, 0, width], true);
    field("right").onclick = () => transform([0, 1, -1, 0, height, 0], true);
    field("horizontal").onclick = () => transform([-1, 0, 0, 1, width, 0]);
    field("vertical").onclick = () => transform([1, 0, 0, -1, 0, height]);
    function point(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: clamp(Math.round((e.clientX - rect.left) * width / rect.width), 0, width),
        y: clamp(Math.round((e.clientY - rect.top) * height / rect.height), 0, height),
      };
    }
    canvas.onpointerdown = (e) => {
      if (!image || e.button !== 0 || drag) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      const p = point(e);
      const radius = 14 * width / canvas.getBoundingClientRect().width;
      const right = box.x + box.w, bottom = box.y + box.h;
      const cornerX = p.x < box.x + box.w / 2 ? box.x : right;
      const cornerY = p.y < box.y + box.h / 2 ? box.y : bottom;
      const corner = Math.abs(p.x - cornerX) <= radius && Math.abs(p.y - cornerY) <= radius;
      const inside = p.x >= box.x && p.x <= right && p.y >= box.y && p.y <= bottom;
      const move = inside && !corner && (box.w < width || box.h < height);
      // Corner drags resize about the opposite corner. Outside drags start a new crop.
      drag = {
        id: e.pointerId, move, original: { ...box },
        x: corner ? box.x + right - cornerX : p.x,
        y: corner ? box.y + bottom - cornerY : p.y,
      };
    };
    canvas.onpointermove = (e) => {
      if (drag?.id !== e.pointerId) return;
      const p = point(e), dx = p.x - drag.x, dy = p.y - drag.y;
      if (drag.move) {
        box.x = drag.original.x + dx;
        box.y = drag.original.y + dy;
      } else {
        const { w, h } = fit(Math.abs(dx), Math.abs(dy));
        box = { x: drag.x - (dx < 0 ? w : 0), y: drag.y - (dy < 0 ? h : 0), w, h };
      }
      sync();
    };
    canvas.onpointercancel = (e) => {
      if (drag?.id === e.pointerId) { box = drag.original; drag = null; sync(); }
    };
    canvas.onpointerup = canvas.onlostpointercapture = (e) => {
      if (drag?.id === e.pointerId) drag = null;
    };
    canvas.onkeydown = (e) => {
      const step = e.shiftKey ? 10 : 1;
      const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!delta || !image) return;
      e.preventDefault();
      box.x += delta[0];
      box.y += delta[1];
      sync();
    };

    function clear() {
      version++;
      image?.close();
      image = drag = null;
      controls.forEach((control) => { control.disabled = true; });
      canvas.hidden = true;
      field("empty").hidden = false;
      field("size").textContent = field("status").textContent = error.textContent = "";
      for (const key of Object.keys(coords)) field(key).value = "";
    }
    clear();
    field("file").onchange = async (e) => {
      clear();
      const file = e.target.files[0], current = version;
      if (!file) return;
      try {
        const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
        if (current !== version) { bitmap.close(); return; }
        image = bitmap;
        width = bitmap.width;
        height = bitmap.height;
        matrix = new DOMMatrix();
        controls.forEach((control) => { control.disabled = false; });
        field("empty").hidden = true;
        canvas.hidden = false;
        aspect.value = "free";
        resizePreview();
        center();
      } catch {
        if (current === version) { clear(); error.textContent = "Choose a valid image supported by your browser."; }
      }
    };
    save.onclick = async () => {
      const current = version, type = field("format").value;
      const name = field("file").files[0].name.replace(/\.[^.]+$/, "");
      save.disabled = true;
      error.textContent = "";
      try {
        const out = document.createElement("canvas");
        out.width = box.w;
        out.height = box.h;
        const target = out.getContext("2d");
        if (type === "image/jpeg") {
          target.fillStyle = "#fff";
          target.fillRect(0, 0, out.width, out.height);
        }
        target.setTransform(new DOMMatrix().translate(-box.x, -box.y).multiply(matrix));
        target.drawImage(image, 0, 0);
        const blob = await new Promise((resolve) => out.toBlob(resolve, type, 0.92));
        if (current !== version) return;
        if (blob?.type !== type) throw Error("Export failed");
        const ext = type === "image/jpeg" ? "jpg" : type.split("/")[1];
        download(blob, `${name}-cropped.${ext}`, type);
      } catch {
        if (current === version) error.textContent = "Could not save this crop. Try a smaller area or another format.";
      } finally {
        if (current === version) save.disabled = false;
      }
    };
    return clear;
  },
};
const whiteboard = {
  id: "whiteboard",
  name: "Simple whiteboard",
  desc: "Sketch, erase, and save a little space for ideas.",
  category: "Images",
  icon: "✎",
  render(root) {
    root.innerHTML = `<div class="stack"><div class="row"><div class="button-group"><button id="wb-pen" class="button primary" aria-pressed="true">Pen</button><button id="wb-eraser" class="button" aria-pressed="false">Eraser</button></div><div class="field"><label for="wb-color">Color</label><input type="color" id="wb-color" value="#1e5948"></div><div class="field grow"><label for="wb-size">Size: <span id="wb-size-value">4</span> px</label><input type="range" id="wb-size" min="1" max="50" value="4"></div></div><div class="canvas-wrap"><canvas id="wb-canvas" class="drawing-canvas" width="1000" height="600" aria-label="Whiteboard drawing area"></canvas></div><div class="button-group"><button id="wb-undo" class="button">Undo</button><button id="wb-clear" class="button">Clear</button><button id="wb-export" class="button primary">Export PNG</button></div><p class="hint">Draw with a mouse, stylus, or touch. Undo restores the previous stroke.</p></div>`;
    let canvas = $(root, "#wb-canvas"),
      ctx = canvas.getContext("2d", { willReadFrequently: true }),
      history = [],
      drawing = false,
      erase = false;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    function saveState() {
      history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (history.length > 25) history.shift();
    }
    function pos(e) {
      let rect = canvas.getBoundingClientRect();
      return [
        ((e.clientX - rect.left) * canvas.width) / rect.width,
        ((e.clientY - rect.top) * canvas.height) / rect.height,
      ];
    }
    canvas.onpointerdown = (e) => {
      e.preventDefault();
      saveState();
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      let [x, y] = pos(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.01, y + 0.01);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth =
        (Number($(root, "#wb-size").value) * canvas.width) /
        canvas.getBoundingClientRect().width;
      ctx.strokeStyle = erase ? "#ffffff" : $(root, "#wb-color").value;
      ctx.stroke();
    };
    canvas.onpointermove = (e) => {
      if (!drawing) return;
      let [x, y] = pos(e);
      ctx.lineTo(x, y);
      ctx.stroke();
    };
    canvas.onpointerup = canvas.onpointercancel = () => {
      drawing = false;
      ctx.closePath();
    };
    function mode(v) {
      erase = v;
      $(root, "#wb-pen").classList.toggle("primary", !v);
      $(root, "#wb-eraser").classList.toggle("primary", v);
      $(root, "#wb-pen").setAttribute("aria-pressed", String(!v));
      $(root, "#wb-eraser").setAttribute("aria-pressed", String(v));
    }
    $(root, "#wb-pen").onclick = () => mode(false);
    $(root, "#wb-eraser").onclick = () => mode(true);
    $(root, "#wb-size").oninput = (e) =>
      ($(root, "#wb-size-value").textContent = e.target.value);
    $(root, "#wb-undo").onclick = () => {
      let last = history.pop();
      if (last) ctx.putImageData(last, 0, 0);
    };
    $(root, "#wb-clear").onclick = () => {
      saveState();
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    };
    $(root, "#wb-export").onclick = () =>
      canvas.toBlob((b) => download(b, "oply-whiteboard.png"), "image/png");
  },
};
function rgbToHsl([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  let max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min,
    l = (max + min) / 2,
    h = 0,
    s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, s * 100, l * 100];
}
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = clamp(s / 100, 0, 1);
  l = clamp(l / 100, 0, 1);
  let c = (1 - Math.abs(2 * l - 1)) * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = l - c / 2;
  let [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return [r, g, b].map((v) => Math.round((v + m) * 255));
}
function hsvToRgb(h, s, v) {
  h = ((h % 360) + 360) % 360;
  s = clamp(s / 100, 0, 1);
  v = clamp(v / 100, 0, 1);
  let c = v * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = v - c;
  let a =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return a.map((n) => Math.round((n + m) * 255));
}
const colorpicker = {
  id: "colorpicker",
  name: "Color picker & converter",
  desc: "Explore color values, contrast, and matching shades.",
  category: "Images",
  icon: "◒",
  render(root) {
    root.innerHTML = `<div class="stack"><div class="row"><div class="field"><label for="color-native">Pick a color</label><input id="color-native" type="color" value="#3a8067"></div><button id="color-eye" class="button" hidden>Pick from screen</button></div><div class="grid-two">${["hex", "rgb", "hsl", "hsv", "cmyk"].map((n) => `<div class="field"><div class="output-head"><label for="color-${n}">${n.toUpperCase()}</label>${copyButton("color-" + n)}</div><input id="color-${n}" class="mono" spellcheck="false"></div>`).join("")}</div><div id="color-error" class="error" role="status"></div><div><h2 class="sub">Contrast ratio</h2><div id="color-contrast" class="metric-grid"></div></div><div><h2 class="sub">Shade palette</h2><div id="color-shades" class="swatch-row"></div></div><p class="hint">Edit any value to convert it. Contrast is measured against white and black.</p></div>`;
    let eye = $(root, "#color-eye");
    eye.hidden = !("EyeDropper" in window);
    eye.onclick = async () => {
      try {
        let result = await new EyeDropper().open();
        apply(parseHex(result.sRGBHex));
      } catch (e) {}
    };
    function parseHex(s) {
      s = s.trim().replace(/^#/, "");
      if (/^[a-f\d]{3}$/i.test(s))
        s = s
          .split("")
          .map((x) => x + x)
          .join("");
      return /^[a-f\d]{6}$/i.test(s)
        ? s.match(/../g).map((x) => parseInt(x, 16))
        : null;
    }
    function values(s) {
      return (s.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    }
    function apply(rgb, skip = "") {
      if (!rgb) return;
      rgb = rgb.map((x) => Math.round(clamp(x, 0, 255)));
      let hex = "#" + rgb.map((x) => x.toString(16).padStart(2, "0")).join(""),
        [h, s, l] = rgbToHsl(rgb),
        max = Math.max(...rgb) / 255,
        min = Math.min(...rgb) / 255,
        v = max,
        sv = max ? (max - min) / max : 0,
        k = 1 - max,
        c = k === 1 ? 0 : (1 - rgb[0] / 255 - k) / (1 - k),
        m = k === 1 ? 0 : (1 - rgb[1] / 255 - k) / (1 - k),
        y = k === 1 ? 0 : (1 - rgb[2] / 255 - k) / (1 - k);
      let vals = {
        hex,
        rgb: `rgb(${rgb.join(", ")})`,
        hsl: `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`,
        hsv: `hsv(${Math.round(h)}, ${Math.round(sv * 100)}%, ${Math.round(v * 100)}%)`,
        cmyk: `cmyk(${Math.round(c * 100)}%, ${Math.round(m * 100)}%, ${Math.round(y * 100)}%, ${Math.round(k * 100)}%)`,
      };
      for (let key in vals)
        if (key !== skip) $(root, "#color-" + key).value = vals[key];
      $(root, "#color-native").value = hex;
      let lum = rgb
        .map((x) => {
          x /= 255;
          return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        })
        .reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
      $(root, "#color-contrast").innerHTML =
        `<div class="metric"><span>Against white</span><strong>${(1.05 / (lum + 0.05)).toFixed(2)} : 1</strong></div><div class="metric"><span>Against black</span><strong>${((lum + 0.05) / 0.05).toFixed(2)} : 1</strong></div>`;
      $(root, "#color-shades").innerHTML = [15, 25, 35, 45, 55, 65, 75, 85, 95]
        .map((light) => {
          let shade = hslToRgb(h, s, light),
            code =
              "#" + shade.map((x) => x.toString(16).padStart(2, "0")).join("");
          // Label in whichever of white or black reads better on this shade.
          const shadeLum = shade
            .map((x) => {
              x /= 255;
              return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
            })
            .reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
          const ink =
            1.05 / (shadeLum + 0.05) >= (shadeLum + 0.05) / 0.05 ? "#fff" : "#000";
          return `<div class="swatch" style="background:${code};color:${ink}">${code}</div>`;
        })
        .join("");
      $(root, "#color-error").textContent = "";
    }
    $(root, "#color-native").oninput = (e) => apply(parseHex(e.target.value));
    ["hex", "rgb", "hsl", "hsv", "cmyk"].forEach((key) =>
      $(root, "#color-" + key).addEventListener("input", (e) => {
        let a = values(e.target.value),
          rgb = null;
        if (key === "hex") rgb = parseHex(e.target.value);
        if (key === "rgb" && a.length === 3) rgb = a;
        if (key === "hsl" && a.length === 3) rgb = hslToRgb(...a);
        if (key === "hsv" && a.length === 3) rgb = hsvToRgb(...a);
        if (key === "cmyk" && a.length === 4)
          rgb = a
            .slice(0, 3)
            .map(
              (x) =>
                255 *
                (1 - clamp(x, 0, 100) / 100) *
                (1 - clamp(a[3], 0, 100) / 100),
            );
        if (rgb) apply(rgb, key);
        else
          $(root, "#color-error").textContent = "Enter a complete color value.";
      }),
    );
    apply([58, 128, 103]);
  },
};
export const imageTools = [imgcompress, imgcrop, whiteboard, colorpicker];
