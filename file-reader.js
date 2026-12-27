/* 사진, PDF, 워드, 텍스트 파일에서 글자를 읽습니다. 모두 브라우저 안에서 처리하고 파일을 서버로 보내지 않습니다.
   사진과 스캔한 PDF는 ocr/worker.js가 읽고, 글자가 들어 있는 PDF와 문서는 글자를 그대로 꺼냅니다. */
(() => {
  const PDF = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/";
  const DOCX = "https://cdn.jsdelivr.net/npm/mammoth@1.13.1/mammoth.browser.min.js";
  const MB = 1024 * 1024, MAX_PAGES = 20, MAX_SCANS = 10;
  const here = document.currentScript.src;
  const accept = "image/*,.pdf,.docx,.txt,.csv,.tsv,.md";

  /* ---------- 사진 ---------- */
  let worker, jobs = new Map(), number = 0;
  function recognize(canvas, onProgress) {
    if (!worker) {
      worker = new Worker(new URL("ocr/worker.js", here));
      worker.onmessage = ({ data }) => {
        const job = jobs.get(data.id);
        if (!job) return;
        if (data.progress !== undefined) return job.onProgress(data.progress);
        jobs.delete(data.id);
        if (data.error) {
          console.error(data.error);
          job.reject(new Error("글자 인식 도구를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요."));
        } else job.resolve(data.lines);
      };
      worker.onerror = event => {
        console.error(event.message);
        worker.terminate(); worker = null;
        jobs.forEach(job => job.reject(new Error("이 브라우저에서는 글자 인식을 쓸 수 없어요. 브라우저를 업데이트해 주세요.")));
        jobs.clear();
      };
    }
    const image = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => {
      jobs.set(++number, { resolve, reject, onProgress });
      worker.postMessage({ id: number, image: { data: image.data, width: image.width, height: image.height } }, [image.data.buffer]);
    });
  }
  async function readPhoto(file, say) {
    const bitmap = await createImageBitmap(await GStudyImages.toJpeg(file, 2600, .95));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    canvas.getContext("2d", { willReadFrequently: true }).drawImage(bitmap, 0, 0);
    bitmap.close();
    say("인식 준비 중이에요. 처음 한 번은 조금 걸려요...");
    return [layout((await recognize(canvas, part => say("글자를 읽고 있어요...", part))).map(tidy))];
  }
  /* 인식 결과는 문장부호 뒤 띄어쓰기가 자주 빠집니다. 3.14나 1,000 같은 숫자는 건드리지 않습니다. */
  const tidy = line => ({ ...line, text: line.text.replace(/([,;!?])(?=[\p{L}~])/gu, "$1 ").replace(/([\p{L}])\.(?=[가-힣]|[A-Z][a-z])/gu, "$1. ") });

  /* ---------- 글자 위치 → 줄과 문단 ---------- */
  const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1] || 0;
  function layout(items) {
    if (!items.length) return { rows: [], text: "" };
    /* 사진이 기울었으면 줄이 수평이 되도록 좌표를 돌립니다. */
    const long = [...items].sort((a, b) => b.w - a.w).slice(0, Math.ceil(items.length / 2));
    const angle = middle(long.map(item => item.angle || 0)), c = Math.cos(angle), s = Math.sin(angle);
    const parts = items.map(item => {
      const x = item.cx * c + item.cy * s, y = item.cy * c - item.cx * s;
      return { text: item.text, x0: x - item.w / 2, x1: x + item.w / 2, y, h: item.h };
    }).sort((a, b) => a.y - b.y);
    const rows = [];
    for (const part of parts) {
      const row = rows.slice(-4).find(row => Math.abs(row.y - part.y) < Math.min(row.h, part.h) * .5);
      if (row) { row.parts.push(part); row.y = row.parts.reduce((sum, p) => sum + p.y, 0) / row.parts.length; }
      else rows.push({ y: part.y, h: part.h, parts: [part] });
    }
    rows.sort((a, b) => a.y - b.y);
    for (const row of rows) {
      row.cells = [];
      for (const part of row.parts.sort((a, b) => a.x0 - b.x0)) {
        const cell = row.cells.at(-1), gap = cell ? part.x0 - cell.x1 : 0;
        if (cell && gap < part.h * .9) {
          cell.text += (gap > part.h * .12 && !/\s$/.test(cell.text) ? " " : "") + part.text;
          cell.x1 = Math.max(cell.x1, part.x1);
        } else row.cells.push({ ...part });
      }
      row.cells = row.cells.map(cell => ({ ...cell, y: row.y, text: cell.text.replace(/\s+/g, " ").trim() })).filter(cell => cell.text);
    }
    return { rows: rows.filter(row => row.cells.length).map(row => row.cells.map(cell => cell.text)), text: paragraphs(rows.flatMap(row => row.cells)) };
  }
  function paragraphs(cells) {
    if (!cells.length) return "";
    const left = Math.min(...cells.map(cell => cell.x0)), right = Math.max(...cells.map(cell => cell.x1)), width = right - left;
    /* 두 단으로 된 쪽은 왼쪽 단을 다 읽고 오른쪽 단을 읽습니다. */
    for (let x = left + width * .35; x < left + width * .65; x += width * .01) {
      const a = cells.filter(cell => cell.x1 <= x), b = cells.filter(cell => cell.x0 >= x);
      const wide = side => side.length > 3 && middle(side.map(cell => cell.x1 - cell.x0)) > width * .28;
      if (a.length + b.length >= cells.length * .93 && wide(a) && wide(b)) {
        const top = Math.min(...a.map(cell => cell.y), ...b.map(cell => cell.y)), rest = cells.filter(cell => !a.includes(cell) && !b.includes(cell));
        return [paragraphs(rest.filter(cell => cell.y < top)), paragraphs(a), paragraphs(b), paragraphs(rest.filter(cell => cell.y >= top))].filter(Boolean).join("\n\n");
      }
    }
    const lines = [];
    for (const cell of cells) {
      const line = lines.at(-1);
      if (line && line.y === cell.y) { line.text += "  " + cell.text; line.x1 = cell.x1; }
      else lines.push({ ...cell });
    }
    const step = middle(lines.slice(1).map((line, i) => line.y - lines[i].y));
    let text = lines[0].text;
    lines.slice(1).forEach((line, i) => {
      const before = lines[i];
      if (line.y - before.y > step * 1.6 || before.x1 < right - width * .2) text += "\n" + line.text;
      else if (/[a-z]-$/.test(text) && /^[a-z]/.test(line.text)) text = text.slice(0, -1) + line.text;
      else text += " " + line.text;
    });
    return text;
  }

  /* ---------- PDF ---------- */
  let pdf;
  async function readPdf(file, say, notes) {
    say("PDF를 여는 중이에요...");
    try {
      pdf ||= await import(PDF + "legacy/build/pdf.min.mjs");
    } catch { throw new Error("PDF 도구를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요."); }
    pdf.GlobalWorkerOptions.workerSrc = PDF + "legacy/build/pdf.worker.min.mjs";
    const task = pdf.getDocument({ data: await file.arrayBuffer(), cMapUrl: PDF + "cmaps/", standardFontDataUrl: PDF + "standard_fonts/", wasmUrl: PDF + "wasm/" });
    let book;
    try { book = await task.promise; }
    catch (error) {
      throw new Error(error?.name === "PasswordException" ? "비밀번호가 걸린 PDF는 읽을 수 없어요." : "이 PDF를 열지 못했어요. 파일이 깨지지 않았는지 확인해 주세요.");
    }
    try {
      const pages = [], count = Math.min(book.numPages, MAX_PAGES);
      let scans = 0, skipped = 0;
      if (book.numPages > count) notes.push(`앞의 ${count}쪽만 읽었어요 (전체 ${book.numPages}쪽).`);
      for (let n = 1; n <= count; n++) {
        const label = `PDF ${n}/${count}쪽을 읽고 있어요...`;
        say(label, (n - 1) / count);
        const page = await book.getPage(n), view = page.getViewport({ scale: 1 });
        const items = (await page.getTextContent()).items.filter(item => item.str?.trim()).map(item => {
          const [a, b, , , x, y] = pdf.Util.transform(view.transform, item.transform), h = item.height || Math.hypot(a, b);
          return { text: item.str, cx: x + item.width / 2, cy: y - h * .35, w: item.width, h };
        });
        if (items.reduce((sum, item) => sum + item.text.trim().length, 0) >= 20) pages.push(layout(items));
        else if (scans >= MAX_SCANS) skipped++;
        else {
          scans++;
          const viewport = page.getViewport({ scale: 2200 / Math.max(view.width, view.height) });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width; canvas.height = viewport.height;
          await page.render({ canvas, viewport, background: "#fff" }).promise;
          pages.push(layout((await recognize(canvas, part => say(label, (n - 1 + part) / count))).map(tidy)));
          canvas.width = 0;
        }
        page.cleanup();
      }
      if (skipped) notes.push(`스캔한 쪽은 ${MAX_SCANS}쪽까지만 읽어요. ${skipped}쪽을 건너뛰었어요.`);
      return pages;
    } finally { task.destroy(); }
  }

  /* ---------- 워드와 텍스트 ---------- */
  let docx;
  const script = src => new Promise((resolve, reject) => {
    const node = document.createElement("script");
    node.src = src; node.onload = resolve;
    node.onerror = () => { node.remove(); reject(new Error("문서 도구를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.")); };
    document.head.append(node);
  });
  async function readDocx(file, say) {
    say("문서를 여는 중이에요...");
    await (docx ||= script(DOCX).catch(error => { docx = null; throw error; }));
    let html;
    try { html = (await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) })).value; }
    catch { throw new Error("이 워드 파일을 열지 못했어요. 파일이 깨지지 않았는지 확인해 주세요."); }
    const page = new DOMParser().parseFromString(html, "text/html"), lines = [];
    page.querySelectorAll("br").forEach(br => br.replaceWith("\n"));
    page.querySelectorAll("tr, p, li, h1, h2, h3, h4, h5, h6").forEach(node => {
      if (node.matches("tr")) lines.push([...node.cells].map(cell => cell.textContent.replace(/\s+/g, " ").trim()).join("\t"));
      else if (!node.closest("tr") && !node.querySelector("p, li")) lines.push(...node.textContent.split("\n"));
    });
    return [plain(lines.join("\n"))];
  }
  async function readText(file) {
    const bytes = await file.arrayBuffer();
    let text;
    /* 메모장 등에서 예전 한글 방식으로 저장한 파일도 읽습니다. */
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { text = new TextDecoder("euc-kr").decode(bytes); }
    if (/\.csv$/i.test(file.name)) text = text.split(/\r?\n/).map(csv).join("\n");
    return [plain(text)];
  }
  const csv = line => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m => (m[1] ?? m[2]).replace(/""/g, '"')).join("\t");
  function plain(text) {
    const lines = text.replace(/\r\n?/g, "\n").replace(/[\0\uFEFF]/g, "").split("\n").map(line => line.trimEnd());
    return { rows: lines.map(line => line.split(/\t+|\s{3,}/).map(cell => cell.trim()).filter(Boolean)).filter(row => row.length),
      text: lines.map(line => line.replace(/\t/g, " ")).join("\n").replace(/\n{3,}/g, "\n\n").trim() };
  }

  /* ---------- 줄 → 단어와 뜻 ---------- */
  const HAN = /[가-힣]/, LATIN = /[A-Za-z]/;
  const clean = text => text.replace(/^\s*(?:[(\[]?\d{1,3}[.)\]]\s*|[①-⑳•·▪■□◦○●*✓☐-]\s*)+/u, "").trim();
  const noise = text => /^\d{0,4}[.)]?$/.test(text) || /^[\[/].*[\]/]$/.test(text) || /^\(?(?:n|v|a|ad|adj|adv|prep|conj|pron|phr|vt|vi|명|동|형|부|전|접|대)\)?\.?$/i.test(text) || !/[\p{L}\p{N}]/u.test(text);
  const wordOnly = text => text.replace(/\s*\[[^\]]*\]/g, "").replace(/\s*[ⓐⓝⓥ]\s*$/, "").replace(/\s+\(?(?:n|v|a|ad|adj|adv|prep|conj|pron|phr|vt|vi)\.\)?\s*$/i, "").replace(/[\s:：=→,;–—-]+$/, "").trim();
  function split(text) {
    const first = text.search(HAN), start = text.search(/[A-Za-z가-힣]/);
    /* apple - 사과, apple 사과, take care of ~을 돌보다 */
    if (first > 0 && LATIN.test(text[start])) {
      const lead = text.slice(0, first).match(/[~～(\[<〈\s…]*$/)[0].trim();
      const word = wordOnly(text.slice(0, first).slice(0, text.slice(0, first).length - text.slice(0, first).match(/[~～(\[<〈\s…]*$/)[0].length));
      if (word) return { word, meaning: lead + text.slice(first).trim() };
    }
    /* 광합성: 빛으로 양분을 만드는 과정 */
    const cut = text.match(/^(.*?[^\d\s])\s*(?:[:：=→]|\s[-–—]\s?|\s?[-–—]\s|(?<=[가-힣])[-–—](?=[가-힣]))\s*(\S.*)$/u);
    return cut && cut[1].length <= 100 ? { word: wordOnly(cut[1]) || cut[1], meaning: cut[2] } : null;
  }
  function toCards(rows) {
    const cards = [], left = [];
    let waiting = "";
    const flush = () => { if (waiting) left.push(waiting); waiting = ""; };
    /* '1 abandon'처럼 점 없이 번호가 붙은 단어장이면 번호를 뗍니다. 한두 줄뿐이면 '7 days' 같은 내용일 수 있어 둡니다. */
    const bare = /^\d{1,3}\s+(?=[\p{L}~])/u, numbered = rows.flat().filter(cell => bare.test(cell)).length > 2;
    for (const row of rows) {
      const cells = row.map(cell => numbered ? cell.replace(bare, "") : cell).map(clean).filter(cell => !noise(cell)), found = [];
      if (!cells.length) continue;
      let open = null;
      for (const cell of cells) {
        const pair = split(cell);
        if (pair) { if (open) left.push(open.word); open = null; found.push(pair); }
        else if (!open) open = { word: cell };
        else if (open.meaning && LATIN.test(cell) && !HAN.test(cell)) { found.push(open); open = { word: cell }; }
        else open.meaning = open.meaning ? open.meaning + ", " + cell : cell;
      }
      if (open?.meaning) { found.push({ word: wordOnly(open.word) || open.word, meaning: open.meaning }); open = null; }
      if (found.length) { flush(); found.forEach((card, i) => cards.push({ ...card, turn: i })); if (open) left.push(open.word); continue; }
      /* 단어 줄 바로 아래에 뜻 줄이 오는 경우 */
      const line = open.word;
      if (waiting && HAN.test(line) && !LATIN.test(line)) { cards.push({ word: wordOnly(waiting) || waiting, meaning: line, turn: 0 }); waiting = ""; }
      else { flush(); if (LATIN.test(line) && !HAN.test(line)) waiting = line; else left.push(line); }
    }
    flush();
    /* 표 첫 줄의 '단어 / 뜻' 같은 제목은 뺍니다. */
    const title = card => /^(단어|영단어|영어|용어|word|words|vocabulary)$/i.test(card.word) && /^(뜻|의미|설명|한글|한국어|우리말|meaning)$/i.test(card.meaning);
    /* 좌우 두 묶음으로 된 단어장은 왼쪽 묶음부터 담습니다. */
    return { left, cards: cards.filter(card => !title(card)).sort((a, b) => a.turn - b.turn)
      .map(({ word, meaning }) => ({ word: word.slice(0, 100).trim(), meaning: meaning.slice(0, 200).trim() })) };
  }

  /* files를 차례로 읽어 { rows, text, notes }를 돌려줍니다. */
  async function read(files, say = () => {}) {
    const pages = [], notes = [];
    for (const [i, file] of [...files].entries()) {
      const tell = (text, part) => say(files.length > 1 ? `[${i + 1}/${files.length}] ${text}` : text, part);
      const name = file.name.toLowerCase();
      if (!file.size) throw new Error(`'${file.name}' 파일이 비어 있어요.`);
      if (file.size > 30 * MB) throw new Error("파일은 30MB 이하로 선택해 주세요.");
      if (/\.pdf$/.test(name) || file.type === "application/pdf") pages.push(...await readPdf(file, tell, notes));
      else if (/\.docx$/.test(name)) pages.push(...await readDocx(file, tell));
      else if (/\.(txt|csv|tsv|md)$/.test(name) || file.type === "text/plain") pages.push(...await readText(file));
      else if (/\.(hwpx?|doc|pptx?|xlsx?)$/.test(name)) throw new Error("이 형식은 바로 읽을 수 없어요. PDF로 저장한 뒤 다시 넣어 주세요.");
      else if (file.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/.test(name)) pages.push(...await readPhoto(file, tell));
      else throw new Error("사진, PDF, 워드(.docx), 텍스트 파일만 넣을 수 있어요.");
    }
    const text = pages.map(page => page.text).filter(Boolean).join("\n\n");
    if (!text) throw new Error("글자를 찾지 못했어요. 밝은 곳에서 글자가 크게 보이도록 다시 찍어 주세요.");
    return { rows: pages.flatMap(page => page.rows), text, notes };
  }
  window.GStudyReader = { accept, read, toCards };
})();
