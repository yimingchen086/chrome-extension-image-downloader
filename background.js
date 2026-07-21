// 儲存下載任務的檔名對照表 (URL -> 預設新檔名)
const filenameMap = new Map();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'download_images') {
    const { urls, prefix, folder } = message;

    urls.forEach((url, index) => {
      const serialNumber = String(index + 1).padStart(3, '0');
      
      // 核心修正：精準提取原始檔案的完整副檔名 (例如 png, webp, gif, svg 等)
      const extension = getOriginalExtension(url);

      // 組合新檔名，保持原始副檔名不變
      let newFilename = `${prefix}_${serialNumber}.${extension}`;

      if (folder) {
        newFilename = `${folder}/${newFilename}`;
      }

      filenameMap.set(url, newFilename);

      chrome.downloads.download({
        url: url,
        filename: newFilename,
        conflictAction: 'uniquify'
      });
    });
  }
});

// 精準抓取原網址副檔名的函式
function getOriginalExtension(url) {
  try {
    // 先去除 URL 中的 query 參數 (?v=123) 與 hash (#section)
    const cleanUrl = url.split('?')[0].split('#')[0];
    
    // 取得網址最後一個路徑段落
    const filename = cleanUrl.split('/').pop();
    
    // 如果檔名中有點 (.)，提取最後的副檔名
    if (filename && filename.includes('.')) {
      const ext = filename.split('.').pop().toLowerCase();
      // 確保副檔名長度合理 (避免抓到奇怪字串)
      if (ext.length >= 1 && ext.length <= 5) {
        return ext;
      }
    }
  } catch (e) {
    console.error('解析副檔名失敗:', e);
  }
  
  // 若真的完全抓不到任何副檔名，預設維持 png（比 jpg 更不損檔案品質）
  return 'png';
}

// 強制覆蓋伺服器指定的檔名，確保只換名字不變格式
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