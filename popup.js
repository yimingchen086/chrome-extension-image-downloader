document.getElementById('downloadBtn').addEventListener('click', async () => {
  const prefix = document.getElementById('prefixInput').value.trim() || 'image';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab) return;

  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: grabImagesFromPage
  }, async (results) => {
    if (!results || !results[0] || !results[0].result.length) {
      alert('未找到任何圖片！');
      return;
    }
    
    const imageUrls = results[0].result;
    
    // 將數據暫存到 chrome.storage 讓新分頁讀取
    await chrome.storage.local.set({ 
      pendingImages: imageUrls, 
      downloadPrefix: prefix 
    });

    // 打開圖片選擇頁面
    chrome.tabs.create({ url: chrome.runtime.getURL('select.html') });
  });
});

function grabImagesFromPage() {
  const images = document.querySelectorAll('img');
  const urls = [];
  images.forEach(img => {
    if (img.src && img.src.startsWith('http')) {
      urls.push(img.src);
    }
  });
  return urls;
}