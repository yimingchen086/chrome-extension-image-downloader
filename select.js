let imageUrls = [];
let prefix = 'image';

document.addEventListener('DOMContentLoaded', async () => {
  // 從 storage 讀取剛才抓到的圖片列表
  const data = await chrome.storage.local.get(['pendingImages', 'downloadPrefix']);
  imageUrls = data.pendingImages || [];
  prefix = data.downloadPrefix || 'image';

  renderImages();
  updateCount();

  // 事件綁定
  document.getElementById('selectAllBtn').addEventListener('click', () => toggleAll(true));
  document.getElementById('deselectAllBtn').addEventListener('click', () => toggleAll(false));
  document.getElementById('confirmDownloadBtn').addEventListener('click', startDownload);
});

function renderImages() {
  const container = document.getElementById('imageContainer');
  container.innerHTML = '';

  imageUrls.forEach((url, index) => {
    const card = document.createElement('div');
    card.className = 'card';
    
    // 預設全部勾選
    card.innerHTML = `
      <span class="index-badge">#${index + 1}</span>
      <img src="${url}" alt="image">
      <div>
        <input type="checkbox" class="img-checkbox" data-url="${url}" checked>
      </div>
    `;

    // 點擊卡片任意處也可以切換勾選狀態
    card.addEventListener('click', (e) => {
      if (e.target.tagName !== 'INPUT') {
        const checkbox = card.querySelector('.img-checkbox');
        checkbox.checked = !checkbox.checked;
      }
      updateCount();
    });

    container.appendChild(card);
  });
}

function toggleAll(checked) {
  document.querySelectorAll('.img-checkbox').forEach(cb => cb.checked = checked);
  updateCount();
}

function updateCount() {
  const selected = document.querySelectorAll('.img-checkbox:checked').length;
  document.getElementById('selectedCount').innerText = `已選擇: ${selected} / ${imageUrls.length} 張`;
}

function startDownload() {
  const checkboxes = document.querySelectorAll('.img-checkbox:checked');
  if (checkboxes.length === 0) {
    alert('請至少勾選一張圖片！');
    return;
  }

  // 收集有被勾選的 URL（保持 HTML 中的原始順序）
  const selectedUrls = Array.from(checkboxes).map(cb => cb.dataset.url);

  // 發送給 background.js 開始下載
  chrome.runtime.sendMessage({
    action: 'download_images',
    urls: selectedUrls,
    prefix: prefix
  });

  alert(`已開始下載 ${selectedUrls.length} 張圖片！`);
}