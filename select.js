let imageUrls = [];

document.addEventListener('DOMContentLoaded', async () => {
  // 從 storage 讀取抓到的圖片列表與預設前綴
  const data = await chrome.storage.local.get(['pendingImages', 'downloadPrefix']);
  imageUrls = data.pendingImages || [];
  
  const fileNameInput = document.getElementById('fileNameInput');
  if (data.downloadPrefix) {
    fileNameInput.value = data.downloadPrefix;
  }

  renderImages();
  updateCountAndNames();

  // 監聽事件
  document.getElementById('selectAllBtn').addEventListener('click', () => toggleAll(true));
  document.getElementById('deselectAllBtn').addEventListener('click', () => toggleAll(false));
  document.getElementById('confirmDownloadBtn').addEventListener('click', startDownload);
  
  // 當輸入框內容改變時，動態更新下方預覽檔名
  fileNameInput.addEventListener('input', updateCountAndNames);
});

function renderImages() {
  const container = document.getElementById('imageContainer');
  container.innerHTML = '';

  imageUrls.forEach((url, index) => {
    const card = document.createElement('div');
    card.className = 'card';
    
    card.innerHTML = `
      <span class="index-badge">#${index + 1}</span>
      <img src="${url}" alt="image" loading="lazy">
      <div>
        <input type="checkbox" class="img-checkbox" data-url="${url}" checked>
      </div>
      <div class="file-preview-name" id="preview-${index}"></div>
    `;

    // 點擊卡片切換勾選狀態
    card.addEventListener('click', (e) => {
      if (e.target.tagName !== 'INPUT') {
        const checkbox = card.querySelector('.img-checkbox');
        checkbox.checked = !checkbox.checked;
      }
      updateCountAndNames();
    });

    container.appendChild(card);
  });
}

function toggleAll(checked) {
  document.querySelectorAll('.img-checkbox').forEach(cb => cb.checked = checked);
  updateCountAndNames();
}

// 動態計算已選數量，並更新每張圖片預覽的編號與新檔名
// 動態計算已選數量，並即時更新檔名顯示
function updateCountAndNames() {
  const checkboxes = document.querySelectorAll('.img-checkbox');
  const prefix = document.getElementById('fileNameInput').value.trim() || 'image';
  
  let selectedIndex = 1;
  let totalSelected = 0;

  checkboxes.forEach((cb, idx) => {
    const previewEl = document.getElementById(`preview-${idx}`);
    const url = cb.dataset.url;
    
    // 1. 嘗試從 URL 中提取原始檔名與副檔名
    const rawFilename = url.split('/').pop().split(/[?#]/)[0] || `image_${idx + 1}`;
    
    // 2. 如果這張圖有被勾選：顯示預計下載的「新檔名 (流水號.副檔名)」
    if (cb.checked) {
      totalSelected++;
      const serialNumber = String(selectedIndex).padStart(3, '0');
      const extension = url.split('.').pop().split(/[?#]/)[0] || 'jpg';
      
      previewEl.innerText = `${prefix}_${serialNumber}.${extension}`;
      previewEl.style.color = '#007bff'; // 藍色標記已勾選檔名
      previewEl.style.fontWeight = 'bold';
      selectedIndex++;
    } else {
      // 3. 如果未勾選：直接顯示它在網址上的「原始檔名」，不再顯示 (未選取)
      previewEl.innerText = rawFilename;
      previewEl.style.color = '#888'; // 灰色標記未選取檔名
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

  // 取得使用者最新輸入的 fileName (前綴)
  const currentPrefix = document.getElementById('fileNameInput').value.trim() || 'image';

  // 收集有被勾選的 URL（保持原始 HTML 中的自然順序）
  const selectedUrls = Array.from(checkboxes).map(cb => cb.dataset.url);

  // 發送給 background.js 開始下載
  chrome.runtime.sendMessage({
    action: 'download_images',
    urls: selectedUrls,
    prefix: currentPrefix
  });

  alert(`已開始下載 ${selectedUrls.length} 張圖片！`);
}