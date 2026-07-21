let imageUrls = [];
let activeTags = new Set();

document.addEventListener('DOMContentLoaded', async () => {
  const data = await chrome.storage.local.get(['pendingImages', 'downloadPrefix']);
  imageUrls = data.pendingImages || [];
  
  const fileNameInput = document.getElementById('fileNameInput');
  if (data.downloadPrefix) {
    fileNameInput.value = data.downloadPrefix;
  }

  const startIndexInput = document.getElementById('startIndexInput');

  initTags();
  renderImages();
  updateCountAndNames();

  document.getElementById('selectAllBtn').addEventListener('click', () => toggleAllVisible(true));
  document.getElementById('deselectAllBtn').addEventListener('click', () => toggleAllVisible(false));
  document.getElementById('confirmDownloadBtn').addEventListener('click', startDownload);
  
  // 監聽前綴與起始編號輸入改變，即時更新檔名預覽
  fileNameInput.addEventListener('input', updateCountAndNames);
  startIndexInput.addEventListener('input', updateCountAndNames);
});

function getExtFromUrl(url) {
  const cleanUrl = url.split('?')[0].split('#')[0];
  if (cleanUrl.includes('.')) {
    const ext = cleanUrl.split('.').pop().toLowerCase();
    if (ext.length >= 1 && ext.length <= 5) return ext;
  }
  return 'png';
}

function initTags() {
  const tagContainer = document.getElementById('tagContainer');
  tagContainer.innerHTML = '';
  activeTags.clear();

  const extSet = new Set();
  imageUrls.forEach(url => {
    extSet.add(getExtFromUrl(url));
  });

  extSet.forEach(ext => {
    activeTags.add(ext);

    const tagEl = document.createElement('div');
    tagEl.className = 'ext-tag';
    tagEl.innerText = `.${ext.toUpperCase()}`;
    tagEl.dataset.ext = ext;

    tagEl.addEventListener('click', () => {
      if (activeTags.has(ext)) {
        activeTags.delete(ext);
        tagEl.classList.add('inactive');
      } else {
        activeTags.add(ext);
        tagEl.classList.remove('inactive');
      }
      filterImagesByTags();
    });

    tagContainer.appendChild(tagEl);
  });
}

function filterImagesByTags() {
  const cards = document.querySelectorAll('.card');
  cards.forEach(card => {
    const ext = card.dataset.ext;
    if (activeTags.has(ext)) {
      card.classList.remove('hidden');
    } else {
      card.classList.add('hidden');
    }
  });

  updateCountAndNames();
}

function renderImages() {
  const container = document.getElementById('imageContainer');
  container.innerHTML = '';

  imageUrls.forEach((url, index) => {
    const ext = getExtFromUrl(url);
    const card = document.createElement('div');
    card.className = 'card';
    card.dataset.ext = ext;
    
    card.innerHTML = `
      <span class="index-badge">#${index + 1}</span>
      <img src="${url}" alt="image" loading="lazy" decoding="async">
      <div>
        <input type="checkbox" class="img-checkbox" data-url="${url}" checked>
      </div>
      <div class="file-info-zone">
        <div class="file-preview-name" id="preview-${index}"></div>
        <div class="file-size-badge" id="size-${index}">-</div>
      </div>
    `;

    card.addEventListener('click', (e) => {
      if (e.target.tagName !== 'INPUT') {
        const checkbox = card.querySelector('.img-checkbox');
        checkbox.checked = !checkbox.checked;
      }
      updateCountAndNames();
    });

    container.appendChild(card);
  });

  fetchFileSizesInBatches();
}

function toggleAllVisible(checked) {
  document.querySelectorAll('.card:not(.hidden) .img-checkbox').forEach(cb => {
    cb.checked = checked;
  });
  updateCountAndNames();
}

// 動態更新計數與重新編號
function updateCountAndNames() {
  const cards = document.querySelectorAll('.card');
  const prefix = document.getElementById('fileNameInput').value.trim() || 'image';
  
  // 讀取輸入的起始編號，若不合法或未填則預設為 0
  const startInputVal = parseInt(document.getElementById('startIndexInput').value, 10);
  let selectedIndex = isNaN(startInputVal) ? 0 : startInputVal;

  let totalSelected = 0;
  let totalVisible = 0;

  cards.forEach((card) => {
    const isHidden = card.classList.contains('hidden');
    const cb = card.querySelector('.img-checkbox');
    const previewEl = card.querySelector('.file-preview-name');
    const url = cb.dataset.url;
    
    const cleanUrl = url.split('?')[0].split('#')[0];
    const rawFilename = cleanUrl.split('/').pop() || `image`;
    
    if (!isHidden) {
      totalVisible++;
      if (cb.checked) {
        totalSelected++;
        const serialNumber = String(selectedIndex).padStart(3, '0');
        const extension = getExtFromUrl(url);
        
        previewEl.innerText = `${prefix}_${serialNumber}.${extension}`;
        previewEl.style.color = '#007bff';
        previewEl.style.fontWeight = 'bold';
        selectedIndex++;
      } else {
        previewEl.innerText = rawFilename;
        previewEl.style.color = '#888';
        previewEl.style.fontWeight = 'normal';
      }
    }
  });

  document.getElementById('selectedCount').innerText = `已選擇: ${totalSelected} / ${totalVisible} 張`;
}

async function fetchFileSizesInBatches() {
  const batchSize = 5;
  for (let i = 0; i < imageUrls.length; i += batchSize) {
    const batch = imageUrls.slice(i, i + batchSize);
    await Promise.all(batch.map((url, idx) => fetchFileSize(url, i + idx)));
  }
}

async function fetchFileSize(url, index) {
  const sizeEl = document.getElementById(`size-${index}`);
  if (!sizeEl) return;

  try {
    const response = await fetch(url, { method: 'HEAD' });
    const contentLength = response.headers.get('content-length');

    if (contentLength) {
      const bytes = parseInt(contentLength, 10);
      sizeEl.innerText = formatBytes(bytes);
    } else {
      sizeEl.innerText = '大小未知';
    }
  } catch (error) {
    sizeEl.innerText = '-';
  }
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function startDownload() {
  const visibleCheckedBoxes = document.querySelectorAll('.card:not(.hidden) .img-checkbox:checked');
  
  if (visibleCheckedBoxes.length === 0) {
    alert('請至少勾選一張可見的圖片！');
    return;
  }

  const currentPrefix = document.getElementById('fileNameInput').value.trim() || 'image';
  const currentFolder = document.getElementById('folderInput').value.trim().replace(/^\/+|\/+$/g, '');
  const startInputVal = parseInt(document.getElementById('startIndexInput').value, 10);
  const startIndex = isNaN(startInputVal) ? 0 : startInputVal;

  const selectedUrls = Array.from(visibleCheckedBoxes).map(cb => cb.dataset.url);

  // 將 startIndex 一併傳給 background.js
  chrome.runtime.sendMessage({
    action: 'download_images',
    urls: selectedUrls,
    prefix: currentPrefix,
    folder: currentFolder,
    startIndex: startIndex
  });

}