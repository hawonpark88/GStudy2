/* 사진 속 글자를 읽는 작업자입니다. 화면이 멈추지 않도록 별도 스레드에서 돌고, 사진을 서버로 보내지 않습니다.
   1) find.onnx로 글자가 있는 줄을 찾고 2) 한 줄씩 반듯하게 펴서 3) read.onnx로 읽습니다. 모델 출처는 README.md에 있습니다. */
const RUNTIME = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";
const LONG = 960, HEIGHT = 48;

/* 글자 영역 지도(map)에서 이어진 덩어리를 찾아 기울어진 사각형으로 만듭니다. */
function findBoxes(map, w, h) {
  const seen = new Uint8Array(w * h), stack = new Int32Array(w * h), boxes = [];
  for (let start = 0; start < map.length; start++) {
    if (seen[start] || map[start] <= 0.3) continue;
    let top = 0, n = 0, sum = 0;
    const rowMin = new Map(), rowMax = new Map();
    stack[top++] = start; seen[start] = 1;
    while (top) {
      const p = stack[--top], x = p % w, y = (p - x) / w;
      n++; sum += map[p];
      if (!(rowMin.get(y) <= x)) rowMin.set(y, x);
      if (!(rowMax.get(y) >= x)) rowMax.set(y, x);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const a = x + dx, b = y + dy, q = b * w + a;
        if (a < 0 || b < 0 || a >= w || b >= h || seen[q] || map[q] <= 0.3) continue;
        seen[q] = 1; stack[top++] = q;
      }
    }
    if (n < 12 || sum / n < 0.5) continue;
    const points = [];
    for (const [y, x] of rowMin) points.push([x, y], [x, y + 1]);
    for (const [y, x] of rowMax) points.push([x + 1, y], [x + 1, y + 1]);
    const box = smallestRect(hull(points));
    if (box.h < 3) continue;
    /* 모델은 글자보다 조금 좁게 찾으므로 바깥으로 넓힙니다. */
    const grow = box.w * box.h * 1.6 / (2 * (box.w + box.h));
    box.w += grow * 2; box.h += grow * 2;
    boxes.push(box);
  }
  return boxes;
}
function hull(points) {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const side = list => {
    const out = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...side(points), ...side([...points].reverse())];
}
function smallestRect(points) {
  let best = null;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    let angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
    /* 가로에 가까운 방향으로 맞춥니다. */
    angle -= Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
    const c = Math.cos(angle), s = Math.sin(angle);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of points) {
      const u = x * c + y * s, v = y * c - x * s;
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
    }
    const w = x1 - x0, h = y1 - y0;
    if (!best || w * h < best.w * best.h) {
      const u = (x0 + x1) / 2, v = (y0 + y1) / 2;
      best = { cx: u * c - v * s, cy: u * s + v * c, w, h, angle };
    }
  });
  return best;
}

/* 사진을 원하는 크기로 줄이거나, 기울어진 한 줄을 반듯하게 잘라 모델 입력으로 만듭니다. */
function sample(image, out, plane, offset, width, height, stride, box, mean, std) {
  const { data, width: W, height: H } = image;
  const c = Math.cos(box.angle), s = Math.sin(box.angle);
  const sx = box.w / width, sy = box.h / height;
  /* 많이 줄일 때는 여러 점을 평균 내야 글자가 깨지지 않습니다. */
  const nx = Math.min(4, Math.max(1, Math.round(sx))), ny = Math.min(4, Math.max(1, Math.round(sy)));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const u = (x + (i + .5) / nx) * sx - box.w / 2, v = (y + (j + .5) / ny) * sy - box.h / 2;
      const px = Math.min(W - 1, Math.max(0, box.cx + u * c - v * s - .5)), py = Math.min(H - 1, Math.max(0, box.cy + u * s + v * c - .5));
      const x0 = px | 0, y0 = py | 0, fx = px - x0, fy = py - y0;
      const p = (y0 * W + x0) * 4, right = x0 + 1 < W ? 4 : 0, down = y0 + 1 < H ? W * 4 : 0;
      const k00 = (1 - fx) * (1 - fy), k10 = fx * (1 - fy), k01 = (1 - fx) * fy, k11 = fx * fy;
      r += data[p] * k00 + data[p + right] * k10 + data[p + down] * k01 + data[p + down + right] * k11;
      g += data[p + 1] * k00 + data[p + right + 1] * k10 + data[p + down + 1] * k01 + data[p + down + right + 1] * k11;
      b += data[p + 2] * k00 + data[p + right + 2] * k10 + data[p + down + 2] * k01 + data[p + down + right + 2] * k11;
    }
    const n = nx * ny * 255, q = offset + y * stride + x;
    out[q] = (b / n - mean[0]) / std[0];
    out[q + plane] = (g / n - mean[1]) / std[1];
    out[q + plane * 2] = (r / n - mean[2]) / std[2];
  }
}

/* 모델이 낸 글자별 점수를 문장으로 바꿉니다. 0번은 '글자 없음'입니다. */
function decode(data, start, steps, classes, chars) {
  let text = "", last = 0, total = 0, count = 0;
  for (let t = 0; t < steps; t++) {
    let best = 0, score = -Infinity;
    const base = start + t * classes;
    for (let k = 0; k < classes; k++) if (data[base + k] > score) { score = data[base + k]; best = k; }
    if (best && best !== last) { text += best > chars.length ? " " : chars[best - 1]; total += score; count++; }
    last = best;
  }
  return { text: text.trim(), score: count ? total / count : 0 };
}

/* 옆으로 누운 사진은 두 방향으로 돌려 보고 더 잘 읽히는 쪽을 씁니다. */
function turn(image, clockwise) {
  const { width: W, height: H } = image, from = new Uint32Array(image.data.buffer, image.data.byteOffset, W * H), to = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) to[clockwise ? x * H + H - 1 - y : (W - 1 - x) * H + y] = from[y * W + x];
  return { data: new Uint8ClampedArray(to.buffer), width: H, height: W };
}
async function readImage(ort, models, image, progress = () => {}, turned = false) {
  const scale = LONG / Math.max(image.width, image.height);
  const w = Math.max(32, Math.round(image.width * scale / 32) * 32), h = Math.max(32, Math.round(image.height * scale / 32) * 32);
  const input = new Float32Array(3 * w * h);
  sample(image, input, w * h, 0, w, h, w, { cx: image.width / 2, cy: image.height / 2, w: image.width, h: image.height, angle: 0 }, [.485, .456, .406], [.229, .224, .225]);
  const { find, read, chars } = models;
  const map = (await find.run({ [find.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, h, w]) }))[find.outputNames[0]].data;
  const kx = image.width / w, ky = image.height / h;
  const boxes = findBoxes(map, w, h).map(b => ({ cx: b.cx * kx, cy: b.cy * ky, w: b.w * kx, h: b.h * ky, angle: Math.atan2(Math.sin(b.angle) * ky, Math.cos(b.angle) * kx) }));
  if (!turned && boxes.length > 2 && boxes.filter(b => b.h > b.w * 1.5).length > boxes.length * .6) {
    const tries = [];
    for (const side of [true, false]) tries.push(await readImage(ort, models, turn(image, side), part => progress((tries.length + part) / 2), true));
    const total = lines => lines.reduce((sum, line) => sum + (line.score - .6) * line.text.length, 0);
    return total(tries[0]) >= total(tries[1]) ? tries[0] : tries[1];
  }
  const lines = [];
  for (const [i, box] of boxes.entries()) {
    progress(i / boxes.length);
    const width = Math.min(2400, Math.max(48, Math.ceil(HEIGHT * box.w / box.h / 8) * 8));
    const strip = new Float32Array(3 * HEIGHT * width);
    sample(image, strip, HEIGHT * width, 0, width, HEIGHT, width, box, [.5, .5, .5], [.5, .5, .5]);
    const result = (await read.run({ [read.inputNames[0]]: new ort.Tensor("float32", strip, [1, 3, HEIGHT, width]) }))[read.outputNames[0]];
    const line = decode(result.data, 0, result.dims[1], result.dims[2], chars);
    if (line.text && line.score > .5) lines.push({ ...line, cx: box.cx, cy: box.cy, w: box.w, h: box.h, angle: box.angle });
  }
  return lines;
}

if (typeof importScripts === "function") {
  let ready;
  async function fetchFile(name) {
    const response = await fetch(name);
    if (!response.ok) throw new Error("download");
    return response;
  }
  const load = () => ready ||= (async () => {
    importScripts(RUNTIME + "ort.wasm.min.js");
    ort.env.logLevel = "error";
    ort.env.wasm.wasmPaths = RUNTIME;
    ort.env.wasm.numThreads = 1;
    const [a, b, chars] = await Promise.all([fetchFile("find.onnx").then(r => r.arrayBuffer()), fetchFile("read.onnx").then(r => r.arrayBuffer()), fetchFile("chars.json").then(r => r.json())]);
    const find = await ort.InferenceSession.create(new Uint8Array(a), { logSeverityLevel: 3 });
    return { find, read: await ort.InferenceSession.create(new Uint8Array(b), { logSeverityLevel: 3 }), chars };
  })().catch(error => { ready = null; throw error; });
  let queue = Promise.resolve();
  onmessage = ({ data: { id, image } }) => {
    queue = queue.then(async () => {
      try {
        const models = await load();
        postMessage({ id, progress: 0 });
        postMessage({ id, lines: await readImage(ort, models, image, progress => postMessage({ id, progress })) });
      } catch (error) {
        postMessage({ id, error: String(error?.message || error) });
      }
    });
  };
} else if (typeof module !== "undefined") module.exports = { readImage };
