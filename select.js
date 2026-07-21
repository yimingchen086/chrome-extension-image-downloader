let imageUrls = [];
let activeTags = new Set();

// 品質權重設定：數字越大代表品質越高/越優先保留
const FORMAT_QUALITY = {
  // 'svg': 100,
  'png': 90,
  // 'avif': 80,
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

  if (data.downloadPrefix) {
    fileNameInput.value = data.downloadPrefix;
  }

  initTags();
  renderImages();
  updateCountAndNames();

  document.getElementById('selectAllBtn').addEventListener('click', () => toggleAllVisible(true));
  document.getElementById('deselectAllBtn').addEventListener('click', () => toggleAllVisible(false));
  document.getElementById('confirmDownloadBtn').addEventListener('click', startDownload);
  
  // 資料夾連動檔案前綴
  folderInput.addEventListener('input', () => {
    const folderValue = folderInput.value.trim();
    const folderNameOnly = folderValue.split('/').pop().trim();
    fileNameInput.value = folderNameOnly !== '' ? folderNameOnly : 'download_image';
    updateCountAndNames();
  });

  fileNameInput.addEventListener('input', updateCountAndNames);
  startIndexInput.addEventListener('input', updateCountAndNames);

  // 監聽畫質優先開關切換
  qualitySwitch.addEventListener('change', filterImages);
});

function getExtFromUrl(url) {
  const cleanUrl = url.split('?')[0].split('#')[0];
  if (cleanUrl.includes('.')) {
    const ext = cleanUrl.split('.').pop().toLowerCase();
    if (ext.length >= 1 && ext.length <= 5) return ext;
  }
  return 'png';
}

// 提取圖片網址上的「原始主檔名」（去除目錄、副檔名與網址參數）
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

// 綜合過濾邏輯：同時考量「Tag 類型」與「畫質優先 Switch」
function filterImages() {
  const cards = document.querySelectorAll('.card');
  const isQualityFilterOn = document.getElementById('qualityFilterSwitch').checked;

  // 1. 先處理同名圖片品質勝出者對照表
  const bestCardsMap = new Map(); // baseName -> winning card element

  if (isQualityFilterOn) {
    cards.forEach(card => {
      const ext = card.dataset.ext;
      // 只有符合 Tag 勾選的卡片才進入品質比對
      if (activeTags.has(ext)) {
        const url = card.dataset.url;
        const baseName = getBaseFilename(url);
        const qualityScore = FORMAT_QUALITY[ext] || 0;

        if (!bestCardsMap.has(baseName)) {
          bestCardsMap.set(baseName, { card, score: qualityScore });
        } else {
          // 如果發現相同主檔名，比較兩者的品質權重
          if (qualityScore > bestCardsMap.get(baseName).score) {
            bestCardsMap.set(baseName, { card, score: qualityScore });
          }
        }
      }
    });
  }

  // 2. 套用隱藏/顯示邏輯
  cards.forEach(card => {
    const ext = card.dataset.ext;
    const url = card.dataset.url;
    const baseName = getBaseFilename(url);

    // 檢查 1: Tag 是否勾選
    const isTagActive = activeTags.has(ext);

    // 檢查 2: 若開啟畫質過濾，是否為同主檔名中品質最高者
    let isBestQuality = true;
    if (isQualityFilterOn && isTagActive) {
      const winner = bestCardsMap.get(baseName);
      if (winner && winner.card !== card) {
        isBestQuality = false; // 敗北者被標記為 false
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

// startDownload 函式修改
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
  
  // 讀取覆寫 Switch 的勾選狀態
  const overwrite = document.getElementById('overwriteSwitch').checked;

  const selectedUrls = Array.from(visibleCheckedBoxes).map(cb => cb.dataset.url);

  chrome.runtime.sendMessage({
    action: 'download_images',
    urls: selectedUrls,
    prefix: currentPrefix,
    folder: currentFolder,
    startIndex: startIndex,
    overwrite: overwrite // 傳送覆寫參數
  });

}