document.getElementById('downloadBtn').addEventListener('click', async () => {
  const prefix = document.getElementById('prefixInput').value.trim() || 'image';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab) return;

  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: grabAllImagesFromPage
  }, async (results) => {
    if (!results || !results[0] || !results[0].result.length) {
      alert('未找到任何圖片或背景圖！');
      return;
    }
    
    const imageUrls = results[0].result;
    
    // 存入 local storage
    await chrome.storage.local.set({ 
      pendingImages: imageUrls, 
      downloadPrefix: prefix 
    });

    // 打開預覽勾選頁面
    chrome.tabs.create({ url: chrome.runtime.getURL('select.html') });
  });
});

// 核心改動：同時抓取 <img> 與 CSS background-image
function grabAllImagesFromPage() {
  const urls = [];
  const seenUrls = new Set(); // 避免同張圖片重複抓取

  // 取得頁面上所有的 DOM 元素（預設就是按 HTML 順序）
  const allElements = document.querySelectorAll('*');

  allElements.forEach(el => {
    // 1. 如果是 <img> 標籤
    if (el.tagName.toLowerCase() === 'img') {
      const src = el.src || el.currentSrc;
      if (src && src.startsWith('http') && !seenUrls.has(src)) {
        seenUrls.add(src);
        urls.push(src);
      }
    }

    // 2. 檢查任何元素的 CSS background-image
    const style = window.getComputedStyle(el);
    const bgImage = style.backgroundImage;

    if (bgImage && bgImage !== 'none') {
      // background-image 格式通常是: url("https://example.com/pic.jpg")
      // 我們用正則表達式把裡面的 URL 抽出來
      const match = bgImage.match(/^url\((['"]?)(.*?)\1\)$/);
      if (match && match[2]) {
        let url = match[2];

        // 處理相對路徑 (例如: /images/bg.jpg -> https://example.com/images/bg.jpg)
        if (url.startsWith('/')) {
          url = window.location.origin + url;
        } else if (!url.startsWith('http') && !url.startsWith('data:')) {
          url = new URL(url, window.location.href).href;
        }

        if (url.startsWith('http') && !seenUrls.has(url)) {
          seenUrls.add(url);
          urls.push(url);
        }
      }
    }
  });

  return urls;
}