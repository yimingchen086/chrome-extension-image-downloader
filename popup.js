document.getElementById('downloadBtn').addEventListener('click', async () => {
  const prefix = document.getElementById('prefixInput').value.trim() || 'image';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab) return;

  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: grabAllImagesFromPage
  }, async (results) => {
    if (!results || !results[0] || !results[0].result.length) {
      alert('未找到任何圖片或圖片連結！');
      return;
    }
    
    const imageUrls = results[0].result;
    
    await chrome.storage.local.set({ 
      pendingImages: imageUrls, 
      downloadPrefix: prefix 
    });

    chrome.tabs.create({ url: chrome.runtime.getURL('select.html') });
  });
});

// 核心升級：同時抓取 <img>、CSS background-image 以及 <a href="...圖片">
function grabAllImagesFromPage() {
  const urls = [];
  const seenUrls = new Set(); // 避免重複抓取

  // 常見的圖片副檔名（不分大小寫）
  const imageExtensions = /\.(jpg|jpeg|png|webp|gif|svg|avif|bmp|ico)($|\?|#)/i;

  // 按 HTML 順序遍歷頁面上的所有 DOM 元素
  const allElements = document.querySelectorAll('*');

  allElements.forEach(el => {
    const tagName = el.tagName.toLowerCase();

    // 1. 如果是 <img> 標籤
    if (tagName === 'img') {
      const src = el.src || el.currentSrc;
      if (src && src.startsWith('http') && !seenUrls.has(src)) {
        seenUrls.add(src);
        urls.push(src);
      }
    }

    // 2. 如果是 <a> 超連結，且連結指向圖片檔案
    if (tagName === 'a' && el.href) {
      const href = el.href;
      // 檢查 href 是否包含圖片副檔名，且必須是 http/https 開頭
      if (href.startsWith('http') && imageExtensions.test(href) && !seenUrls.has(href)) {
        seenUrls.add(href);
        urls.push(href);
      }
    }

    // 3. 檢查 CSS background-image
    const style = window.getComputedStyle(el);
    const bgImage = style.backgroundImage;

    if (bgImage && bgImage !== 'none') {
      const match = bgImage.match(/^url\((['"]?)(.*?)\1\)$/);
      if (match && match[2]) {
        let url = match[2];

        // 補全相對路徑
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