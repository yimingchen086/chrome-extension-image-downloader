chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'download_images') {
    const { urls, prefix } = message;
    
    urls.forEach((url, index) => {
      // 產生補零的流水號 (例如: 001, 002, 015)
      const serialNumber = String(index + 1).padStart(3, '0');
      
      // 嘗試從網址中抓取副檔名 (.jpg, .png 等)，若抓不到就預設 .jpg
      const extension = url.split('.').pop().split(/[?#]/)[0] || 'jpg';
      
      // 組合新檔名
      const filename = `${prefix}_${serialNumber}.${extension}`;
      
      // 執行下載
      chrome.downloads.download({
        url: url,
        filename: filename, // 這裡的 filename 可以包含資料夾路徑，例如 "my_pics/image_001.jpg"
        conflictAction: 'uniquify' // 若檔名衝突，自動加序號防止覆蓋
      });
    });
  }
});