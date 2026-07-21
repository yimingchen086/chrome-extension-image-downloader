// 儲存下載任務的檔名對照表 (URL -> 預設新檔名)
const filenameMap = new Map();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'download_images') {
    const { urls, prefix } = message;

    urls.forEach((url, index) => {
      // 產生補零流水號 (001, 002, 003...)
      const serialNumber = String(index + 1).padStart(3, '0');
      
      // 從 URL 提取副檔名，若無則預設為 jpg
      let extension = 'jpg';
      try {
        const parsedUrl = new URL(url);
        const pathname = parsedUrl.pathname;
        const extMatch = pathname.match(/\.([a-zA-Z0-9]+)$/);
        if (extMatch) {
          extension = extMatch[1];
        }
      } catch (e) {
        // 使用預設副檔名
      }

      // 組合出你要的新檔名
      const newFilename = `${prefix}_${serialNumber}.${extension}`;

      // 紀錄這個 URL 對應的新檔名
      filenameMap.set(url, newFilename);

      // 發起下載
      chrome.downloads.download({
        url: url,
        filename: newFilename,
        conflictAction: 'uniquify'
      });
    });
  }
});

// 核心修正：強制覆蓋伺服器指定的檔名
chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  // 檢查這個下載項目的 URL 是否在我們的對照表內
  if (filenameMap.has(item.url)) {
    const customFilename = filenameMap.get(item.url);
    
    // 建議 Chrome 使用我們設定的檔名
    suggest({
      filename: customFilename,
      conflictAction: 'uniquify'
    });

    // 建議後隨即清除紀錄
    filenameMap.delete(item.url);
    return true; // 代表非同步處理
  }
});