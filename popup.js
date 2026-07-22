document.getElementById('downloadBtn').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab) return;

  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: grabAllImagesFromPage
  }, async (results) => {
    if (!results || !results[0] || !results[0].result.length) {
      alert('未找到任何圖片！');
      return;
    }
    
    const imageUrls = results[0].result;
    
    // 將抓到的圖片網址存入 storage，供 select.html 讀取
    await chrome.storage.local.set({ 
      pendingImages: imageUrls 
    });

    // 打開預覽勾選頁面
    chrome.tabs.create({ url: chrome.runtime.getURL('select.html') });
  });
});

// 同時抓取 <img>、CSS background-image 以及 <a href="...圖片">
function grabAllImagesFromPage() {
  const urls = [];
  const seenUrls = new Set();
  const imageExtensions = /\.(jpg|jpeg|png|webp|gif|svg|avif|bmp|ico)($|\?|#)/i;

  const allElements = document.querySelectorAll('*');

  allElements.forEach(el => {
    const tagName = el.tagName.toLowerCase();

    // 1. <img> 標籤
    if (tagName === 'img') {
      const src = el.src || el.currentSrc;
      if (src && src.startsWith('http') && !seenUrls.has(src)) {
        seenUrls.add(src);
        urls.push(src);
      }
    }

    // 2. <a> 圖片連結
    if (tagName === 'a' && el.href) {
      const href = el.href;
      if (href.startsWith('http') && imageExtensions.test(href) && !seenUrls.has(href)) {
        seenUrls.add(href);
        urls.push(href);
      }
    }

    // 3. CSS background-image
    const style = window.getComputedStyle(el);
    const bgImage = style.backgroundImage;

    if (bgImage && bgImage !== 'none') {
      const match = bgImage.match(/^url\((['"]?)(.*?)\1\)$/);
      if (match && match[2]) {
        let url = match[2];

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