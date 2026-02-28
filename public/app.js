/* ================================
   freeConverter — app.js
   PDF → JPEG converter (client-side)
================================ */

// PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// ── STATE ──
let selectedFiles = [];  // File objects
let results = [];        // { name, blob, url }

// ── DOM ──
const dropzone     = document.getElementById('dropzone');
const fileInput    = document.getElementById('fileInput');
const folderInput  = document.getElementById('folderInput');
const clearBtn     = document.getElementById('clearBtn');
const fileList     = document.getElementById('fileList');
const fileChips    = document.getElementById('fileChips');
const fileCount    = document.getElementById('fileCount');

const stepFormat   = document.getElementById('step-format');
const qualitySlider= document.getElementById('quality');
const qualityVal   = document.getElementById('qualityVal');
const scaleSlider  = document.getElementById('scale');
const scaleVal     = document.getElementById('scaleVal');
const convertBtn   = document.getElementById('convertBtn');
const convertText  = document.getElementById('convertBtnText');

const stepProgress = document.getElementById('step-progress');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const logEl        = document.getElementById('log');

const stepResult   = document.getElementById('step-result');
const resultGrid   = document.getElementById('resultGrid');
const zipBtn       = document.getElementById('zipBtn');
const resetBtn     = document.getElementById('resetBtn');

// ── DRAG & DROP ──
dropzone.addEventListener('dragover', e => {
  e.preventDefault();
  dropzone.classList.add('dragging');
});

dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragging'));

dropzone.addEventListener('drop', e => {
  e.preventDefault();
  dropzone.classList.remove('dragging');
  const files = [...e.dataTransfer.files].filter(f => f.type === 'application/pdf');
  addFiles(files);
});

// ── FILE INPUTS ──
fileInput.addEventListener('change', () => {
  addFiles([...fileInput.files]);
  fileInput.value = '';
});

folderInput.addEventListener('change', () => {
  const pdfs = [...folderInput.files].filter(f => f.type === 'application/pdf');
  addFiles(pdfs);
  folderInput.value = '';
});

clearBtn.addEventListener('click', clearFiles);

// ── SLIDERS ──
qualitySlider.addEventListener('input', () => {
  qualityVal.textContent = Math.round(qualitySlider.value * 100) + '%';
});

scaleSlider.addEventListener('input', () => {
  scaleVal.textContent = scaleSlider.value + '×';
});

// ── FORMAT BUTTONS ──
document.querySelectorAll('.fmt-btn:not(.soon)').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.fmt-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

// ── CONVERT ──
convertBtn.addEventListener('click', startConvert);
zipBtn.addEventListener('click', downloadZip);
resetBtn.addEventListener('click', reset);

// ────────────────────────────────
// FUNCTIONS
// ────────────────────────────────

function addFiles(files) {
  const newFiles = files.filter(f =>
    f.type === 'application/pdf' && !selectedFiles.find(x => x.name === f.name && x.size === f.size)
  );
  selectedFiles.push(...newFiles);
  renderFileList();
}

function renderFileList() {
  fileChips.innerHTML = '';
  selectedFiles.forEach((f, i) => {
    const li = document.createElement('li');
    li.className = 'chip';
    li.innerHTML = `
      <span class="chip-name" title="${f.name}">${f.name}</span>
      <span class="chip-remove" data-i="${i}" title="Xóa">✕</span>
    `;
    fileChips.appendChild(li);
  });

  fileChips.querySelectorAll('.chip-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedFiles.splice(+btn.dataset.i, 1);
      renderFileList();
    });
  });

  const hasFiles = selectedFiles.length > 0;
  fileList.classList.toggle('hidden', !hasFiles);
  fileCount.textContent = `${selectedFiles.length} file PDF được chọn`;
  stepFormat.classList.toggle('hidden', !hasFiles);
}

function clearFiles() {
  selectedFiles = [];
  renderFileList();
}

async function startConvert() {
  if (!selectedFiles.length) return;

  const quality = parseFloat(qualitySlider.value);
  const scale   = parseFloat(scaleSlider.value);

  // Show progress, hide others
  stepFormat.classList.add('hidden');
  stepProgress.classList.remove('hidden');
  results = [];
  logEl.innerHTML = '';
  setProgress(0);

  let totalPages = 0;
  let donePages  = 0;

  // Phase 1: count total pages
  const pdfDocs = [];
  for (const file of selectedFiles) {
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    pdfDocs.push({ file, pdf });
    totalPages += pdf.numPages;
  }

  // Phase 2: render each page
  for (const { file, pdf } of pdfDocs) {
    const baseName = file.name.replace(/\.pdf$/i, '');
    const isPadded = pdf.numPages > 1;

    for (let p = 1; p <= pdf.numPages; p++) {
      try {
        const page     = await pdf.getPage(p);
        const viewport = page.getViewport({ scale });
        const canvas   = document.createElement('canvas');
        canvas.width   = viewport.width;
        canvas.height  = viewport.height;

        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

        const blob = await canvasToBlob(canvas, quality);
        const suffix = isPadded ? `_p${String(p).padStart(3, '0')}` : '';
        const name   = `${baseName}${suffix}.jpg`;
        const url    = URL.createObjectURL(blob);
        results.push({ name, blob, url });

        donePages++;
        setProgress(Math.round((donePages / totalPages) * 100));
        addLog(`✓ ${name}`, 'ok');
      } catch (err) {
        addLog(`✗ Trang ${p} của ${file.name}: ${err.message}`, 'err');
        donePages++;
      }
    }
  }

  setProgress(100);
  addLog(`Hoàn tất — ${results.length} ảnh`, 'ok');
  setTimeout(showResults, 600);
}

function canvasToBlob(canvas, quality) {
  return new Promise(res => canvas.toBlob(res, 'image/jpeg', quality));
}

function setProgress(pct) {
  progressFill.style.width = pct + '%';
  progressText.textContent = pct + '%';
}

function addLog(msg, cls = '') {
  const span = document.createElement('span');
  if (cls) span.className = cls;
  span.textContent = msg;
  logEl.appendChild(span);
  logEl.scrollTop = logEl.scrollHeight;
}

function showResults() {
  stepResult.classList.remove('hidden');
  resultGrid.innerHTML = '';

  results.forEach(r => {
    const card = document.createElement('div');
    card.className = 'result-card';
    card.innerHTML = `
      <img src="${r.url}" alt="${r.name}" loading="lazy" />
      <div class="card-footer">
        <span class="card-name" title="${r.name}">${r.name}</span>
        <button class="card-dl" data-name="${r.name}" data-url="${r.url}">⬇</button>
      </div>
    `;
    resultGrid.appendChild(card);
  });

  resultGrid.querySelectorAll('.card-dl').forEach(btn => {
    btn.addEventListener('click', () => downloadFile(btn.dataset.url, btn.dataset.name));
  });
}

function downloadFile(url, name) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
}

async function downloadZip() {
  if (!results.length) return;
  zipBtn.textContent = '⏳ Đang nén...';
  zipBtn.disabled = true;

  const zip = new JSZip();
  for (const r of results) {
    const buf = await r.blob.arrayBuffer();
    zip.file(r.name, buf);
  }

  const content = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  downloadFile(URL.createObjectURL(content), 'freeConverter_output.zip');

  zipBtn.textContent = '⬇ Tải tất cả (.zip)';
  zipBtn.disabled = false;
}

function reset() {
  // Revoke object URLs to free memory
  results.forEach(r => URL.revokeObjectURL(r.url));
  results = [];
  selectedFiles = [];
  renderFileList();

  stepProgress.classList.add('hidden');
  stepResult.classList.add('hidden');
  logEl.innerHTML = '';
  setProgress(0);
}
