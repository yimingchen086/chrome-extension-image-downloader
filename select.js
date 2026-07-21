let imageUrls = [];

document.addEventListener('DOMContentLoaded', async () => {
  const data = await chrome.storage.local.get(['pendingImages', 'downloadPrefix']);
  imageUrls = data.pendingImages || [];
  
  const fileNameInput = document.getElementById('fileNameInput');
  if (data.downloadPrefix) {
    fileNameInput.value = data.downloadPrefix;
  }

  renderImages();
  updateCountAndNames();

  document.getElementById('selectAllBtn').addEventListener('click', () => toggleAll(true));
  document.getElementById('deselectAllBtn').addEventListener('click', () => toggleAll(false));
  document.getElementById('confirmDownloadBtn').addEventListener('click', startDownload);
  
  fileNameInput.addEventListener('input', updateCountAndNames);
});

function renderImages() {
  const container = document.getElementById('imageContainer');
  container.innerHTML = '';

  imageUrls.forEach((url, index) => {
    const card = document.createElement('div');
    card.className = 'card';
    
    // 使用原生的 loading="lazy" 與 decoding="async" 進行極速延遲載入
    card.innerHTML = `
      <span class="index-badge">#${index + 1}</span>
      <img src="${url}" alt="image" loading="lazy" decoding="async">
      <div>
        <input type="checkbox" class="img-checkbox" data-url="${url}" checked>
      </div>
      <div class="file-info-zone">
        <div class="file-preview-name" id="preview-${index}"></div>
        <div class="file-size-badge" id="size-${index}">計算大小中...</div>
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

    // 非同步獲取原圖大小（不阻塞頁面）
    fetchFileSize(url, index);
  });
}

// 發送 HEAD 請求抓取原圖檔案大小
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
      sizeEl.innerText = '未知大小';
    }
  } catch (error) {
    sizeEl.innerText = '大小不適用';
  }
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function toggleAll(checked) {
  document.querySelectorAll('.img-checkbox').forEach(cb => cb.checked = checked);
  updateCountAndNames();
}

function updateCountAndNames() {
  const checkboxes = document.querySelectorAll('.img-checkbox');
  const prefix = document.getElementById('fileNameInput').value.trim() || 'image';
  
  let selectedIndex = 1;
  let totalSelected = 0;

  checkboxes.forEach((cb, idx) => {
    const previewEl = document.getElementById(`preview-${idx}`);
    const url = cb.dataset.url;
    
    const cleanUrl = url.split('?')[0].split('#')[0];
    const rawFilename = cleanUrl.split('/').pop() || `image_${idx + 1}`;
    
    if (cb.checked) {
      totalSelected++;
      const serialNumber = String(selectedIndex).padStart(3, '0');
      const extension = cleanUrl.includes('.') ? cleanUrl.split('.').pop().toLowerCase() : 'png';
      
      previewEl.innerText = `${prefix}_${serialNumber}.${extension}`;
      previewEl.style.color = '#007bff';
      previewEl.style.fontWeight = 'bold';
      selectedIndex++;
    } else {
      previewEl.innerText = rawFilename;
      previewEl.style.color = '#888';
      previewEl.style.fontWeight = 'normal';
    }
  });

  document.getElementById('selectedCount').innerText = `已選擇: ${totalSelected} / ${imageUrls.length} 張`;
}

function startDownload() {
  const checkboxes = document.querySelectorAll('.img-checkbox:checked');
  if (checkboxes.length === 0) {
    alert('請至少勾選一張圖片！');
    return;
  }

  const currentPrefix = document.getElementById('fileNameInput').value.trim() || 'image';
  const currentFolder = document.getElementById('folderInput').value.trim().replace(/^\/+|\/+$/g, '');
  const selectedUrls = Array.from(checkboxes).map(cb => cb.dataset.url);

  chrome.runtime.sendMessage({
    action: 'download_images',
    urls: selectedUrls,
    prefix: currentPrefix,
    folder: currentFolder
  });

  alert(`已開始下載 ${selectedUrls.length} 張圖片！`);
}