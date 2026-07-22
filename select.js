let imageUrls = [];
let activeTags = new Set();

const FORMAT_QUALITY = {
  // 'svg': 100,
  'png': 90,
  'avif': 80,
  'webp': 70,
  'jpeg': 60,
  'jpg': 60,
  // 'gif': 50,
  'bmp': 40,
  'ico': 30
};

document.addEventListener('DOMContentLoaded', async () => {
  const data = await chrome.storage.local.get(['pendingImages', 'downloadPrefix']);
  imageUrls = data.pendingImages || [];
  
  const fileNameInput = document.getElementById('fileNameInput');
  const folderInput = document.getElementById('folderInput');
  const startIndexInput = document.getElementById('startIndexInput');
  const qualitySwitch = document.getElementById('qualityFilterSwitch');

  // 1. 自動產生以日期時間命名的「預設新資料夾名稱」 (例: download_20260722_123816)
  const defaultFolderName = generateTimestampFolderName();
  folderInput.value = defaultFolderName;

  // 2. 資料夾名稱變更時，自動連動設定檔案前綴
  if (data.downloadPrefix && data.downloadPrefix !== 'image' && data.downloadPrefix !== 'download_image') {
    fileNameInput.value = data.downloadPrefix;
  } else {
    // 預設將前綴設為與資料夾相同
    fileNameInput.value = defaultFolderName;
  }

  initTags();
  renderImages();
  updateCountAndNames();

  document.getElementById('selectAllBtn').addEventListener('click', () => toggleAllVisible(true));
  document.getElementById('deselectAllBtn').addEventListener('click', () => toggleAllVisible(false));
  document.getElementById('confirmDownloadBtn').addEventListener('click', startDownload);
  
  // 資料夾名稱連動檔案前綴
  folderInput.addEventListener('input', () => {
    const folderValue = folderInput.value.trim();
    const folderNameOnly = folderValue.split('/').pop().trim();
    fileNameInput.value = folderNameOnly !== '' ? folderNameOnly : 'download_image';
    updateCountAndNames();
  });

  fileNameInput.addEventListener('input', updateCountAndNames);
  startIndexInput.addEventListener('input', updateCountAndNames);

  qualitySwitch.addEventListener('change', filterImages);
});

// 自動產生基於日期時間的資料夾名稱 (例: download_20260722_153025)
function generateTimestampFolderName() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');

  return `download_${year}${month}${day}_${hours}${minutes}${seconds}`;
}

function getExtFromUrl(url) {
  const cleanUrl = url.split('?')[0].split('#')[0];
  if (cleanUrl.includes('.')) {
    const ext = cleanUrl.split('.').pop().toLowerCase();
    if (ext.length >= 1 && ext.length <= 5) return ext;
  }
  return 'png';
}

function getBaseFilename(url) {
  const cleanUrl = url.split('?')[0].split('#')[0];
  const filenameWithExt = cleanUrl.split('/').pop();
  if (filenameWithExt.includes('.')) {
    return filenameWithExt.substring(0, filenameWithExt.lastIndexOf('.')).toLowerCase();
  }
  return filenameWithExt.toLowerCase();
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
      filterImages();
    });

    tagContainer.appendChild(tagEl);
  });
}

function filterImages() {
  const cards = document.querySelectorAll('.card');
  const isQualityFilterOn = document.getElementById('qualityFilterSwitch').checked;

  const bestCardsMap = new Map();

  if (isQualityFilterOn) {
    cards.forEach(card => {
      const ext = card.dataset.ext;
      if (activeTags.has(ext)) {
        const url = card.dataset.url;
        const baseName = getBaseFilename(url);
        const qualityScore = FORMAT_QUALITY[ext] || 0;

        if (!bestCardsMap.has(baseName)) {
          bestCardsMap.set(baseName, { card, score: qualityScore });
        } else {
          if (qualityScore > bestCardsMap.get(baseName).score) {
            bestCardsMap.set(baseName, { card, score: qualityScore });
          }
        }
      }
    });
  }

  cards.forEach(card => {
    const ext = card.dataset.ext;
    const url = card.dataset.url;
    const baseName = getBaseFilename(url);

    const isTagActive = activeTags.has(ext);

    let isBestQuality = true;
    if (isQualityFilterOn && isTagActive) {
      const winner = bestCardsMap.get(baseName);
      if (winner && winner.card !== card) {
        isBestQuality = false;
      }
    }

    if (isTagActive && isBestQuality) {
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
    card.dataset.url = url;
    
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

function updateCountAndNames() {
  const cards = document.querySelectorAll('.card');
  const prefix = document.getElementById('fileNameInput').value.trim() || 'image';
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

// 靜默下載（已移除 alert）
function startDownload() {
  const visibleCheckedBoxes = document.querySelectorAll('.card:not(.hidden) .img-checkbox:checked');
  
  if (visibleCheckedBoxes.length === 0) {
    return;
  }

  const currentPrefix = document.getElementById('fileNameInput').value.trim() || 'image';
  const currentFolder = document.getElementById('folderInput').value.trim().replace(/^\/+|\/+$/g, '');
  const startInputVal = parseInt(document.getElementById('startIndexInput').value, 10);
  const startIndex = isNaN(startInputVal) ? 0 : startInputVal;
  const overwrite = document.getElementById('overwriteSwitch').checked;

  const selectedUrls = Array.from(visibleCheckedBoxes).map(cb => cb.dataset.url);

  chrome.runtime.sendMessage({
    action: 'download_images',
    urls: selectedUrls,
    prefix: currentPrefix,
    folder: currentFolder,
    startIndex: startIndex,
    overwrite: overwrite
  });
}