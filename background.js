// 儲存下載任務的檔名對照表 (URL -> 預設新檔名)
const filenameMap = new Map();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'download_images') {
    // 讀取傳遞過來的 startIndex，若未傳送則預設為 1
    const { urls, prefix, folder, startIndex } = message;
    
    // 確保 startIndex 是數字
    const startNum = (startIndex !== undefined && startIndex !== null) ? parseInt(startIndex, 10) : 1;

    urls.forEach((url, index) => {
      // 核心修正：正確算出身前下載檔案對應的編號
      const currentNumber = startNum + index;
      const serialNumber = String(currentNumber).padStart(3, '0');
      
      const extension = getOriginalExtension(url);

      let newFilename = `${prefix}_${serialNumber}.${extension}`;

      if (folder) {
        newFilename = `${folder}/${newFilename}`;
      }

      // 紀錄這個 URL 應該對應的新檔名
      filenameMap.set(url, newFilename);

      chrome.downloads.download({
        url: url,
        filename: newFilename,
        conflictAction: 'uniquify'
      });
    });
  }
});

function getOriginalExtension(url) {
  try {
    const cleanUrl = url.split('?')[0].split('#')[0];
    const filename = cleanUrl.split('/').pop();
    
    if (filename && filename.includes('.')) {
      const ext = filename.split('.').pop().toLowerCase();
      if (ext.length >= 1 && ext.length <= 5) {
        return ext;
      }
    }
  } catch (e) {
    console.error('解析副檔名失敗:', e);
  }
  
  return 'png';
}

// 強制覆蓋伺服器與 Chrome 預設檔名
chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  if (filenameMap.has(item.url)) {
    const customFilename = filenameMap.get(item.url);
    
    suggest({
      filename: customFilename,
      conflictAction: 'uniquify'
    });

    filenameMap.delete(item.url);
    return true;
  }
});