/**
 * app.js — MD2HTML Web 应用交互逻辑
 */
(function() {
  'use strict';

  // ─── DOM 节点 ───
  var $ = function(s) { return document.querySelector(s); };
  var tabPaste    = $('#tabPaste'),    tabUpload   = $('#tabUpload');
  var tabPreview  = $('#tabPreview'),  tabSource   = $('#tabSource');
  var contentPaste  = $('#contentPaste'),  contentUpload  = $('#contentUpload');
  var contentPreview= $('#contentPreview'),contentSource = $('#contentSource');
  var mdInput     = $('#mdInput');
  var dropzone    = $('#dropzone'),    fileInput   = $('#fileInput');
  var fileInfo    = $('#fileInfo'),    fileName    = $('#fileName');
  var fileSizeEl  = $('#fileSize'),    btnRemove   = $('#btnRemoveFile');
  var btnClear    = $('#btnClear'),    btnConvert  = $('#btnConvert');
  var btnDownload = $('#btnDownload'), btnDownloadWord = $('#btnDownloadWord');
  var previewEmpty= $('#previewEmpty'),previewFrame= $('#previewFrame');
  var htmlSource  = $('#htmlSource'),  stats       = $('#stats');

  // ─── 状态 ───
  var currentMd = '';
  var currentHtml = '';
  var currentTitle = '';

  // ─── Tab 切换 ───
  function switchTab(tabBtn, tabContent, group) {
    var parent = tabBtn.parentElement;
    parent.querySelectorAll('.tab').forEach(function(t) { t.classList.remove('active'); });
    tabBtn.classList.add('active');
    var panel = tabBtn.closest('.panel');
    panel.querySelectorAll('.tab-content').forEach(function(c) { c.classList.remove('active'); });
    tabContent.classList.add('active');
  }

  tabPaste.addEventListener('click', function() { switchTab(tabPaste, contentPaste, 'input'); });
  tabUpload.addEventListener('click', function() { switchTab(tabUpload, contentUpload, 'input'); });
  tabPreview.addEventListener('click', function() { switchTab(tabPreview, contentPreview, 'output'); });
  tabSource.addEventListener('click', function() { switchTab(tabSource, contentSource, 'output'); });

  // ─── 输入监听 ───
  mdInput.addEventListener('input', function() {
    currentMd = mdInput.value;
    updateStats();
    updateConvertBtn();
  });

  // ─── 统计信息 ───
  function updateStats() {
    if (!currentMd) {
      stats.innerHTML = '';
      return;
    }
    var lines = currentMd.split('\n').length;
    var chars = currentMd.length;
    var words = currentMd.replace(/\s+/g, ' ').trim().split(' ').length;
    stats.innerHTML =
      '<span>行 <span class="stat-val">' + lines + '</span></span>' +
      '<span>字符 <span class="stat-val">' + chars.toLocaleString() + '</span></span>';
  }

  function updateConvertBtn() {
    btnConvert.disabled = !currentMd.trim();
  }

  // ─── 文件上传 ───
  dropzone.addEventListener('click', function() { fileInput.click(); });
  fileInput.addEventListener('change', function() {
    if (fileInput.files.length > 0) handleFile(fileInput.files[0]);
  });

  // 拖拽
  dropzone.addEventListener('dragover', function(e) {
    e.preventDefault();
    dropzone.classList.add('drag-over');
  });
  dropzone.addEventListener('dragleave', function() {
    dropzone.classList.remove('drag-over');
  });
  dropzone.addEventListener('drop', function(e) {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    if (e.dataTransfer.files.length > 0) handleFile(e.dataTransfer.files[0]);
  });

  function handleFile(file) {
    if (!file.name.match(/\.(md|markdown|txt)$/i)) {
      showToast('⚠️ 请选择 .md 或 .markdown 文件');
      return;
    }
    var reader = new FileReader();
    reader.onload = function(ev) {
      currentMd = ev.target.result;
      currentTitle = file.name.replace(/\.(md|markdown|txt)$/i, '');
      mdInput.value = currentMd;

      // 显示文件信息
      fileName.textContent = file.name;
      fileSizeEl.textContent = formatSize(file.size);
      fileInfo.style.display = 'flex';
      dropzone.style.display = 'none';

      updateStats();
      updateConvertBtn();

      // 自动切回粘贴tab
      switchTab(tabPaste, contentPaste, 'input');
      showToast('✅ 文件已载入: ' + file.name);
    };
    reader.readAsText(file);
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }

  // 移除文件
  btnRemove.addEventListener('click', function() {
    fileInfo.style.display = 'none';
    dropzone.style.display = 'flex';
    fileInput.value = '';
    currentTitle = '';
  });

  // ─── 清空 ───
  btnClear.addEventListener('click', function() {
    currentMd = '';
    currentHtml = '';
    currentTitle = '';
    mdInput.value = '';
    htmlSource.value = '';
    previewFrame.style.display = 'none';
    previewEmpty.style.display = 'flex';
    btnDownload.disabled = true;
    btnDownloadWord.disabled = true;
    fileInfo.style.display = 'none';
    dropzone.style.display = 'flex';
    fileInput.value = '';
    stats.innerHTML = '';
    updateConvertBtn();
  });

  // ─── 转换 ───
  btnConvert.addEventListener('click', function() {
    if (!currentMd.trim()) return;

    document.body.classList.add('converting');
    btnConvert.querySelector('.btn-icon').textContent = '⏳';

    // 延迟执行以显示动画
    setTimeout(function() {
      try {
        var result = MD2HTML.generateHTML(currentMd, currentTitle || undefined);
        currentHtml = result.html;

        // 更新预览
        previewEmpty.style.display = 'none';
        previewFrame.style.display = 'block';

        // 使用 blob URL 来加载 iframe（支持 Mermaid CDN）
        var blob = new Blob([currentHtml], { type: 'text/html;charset=utf-8' });
        var blobUrl = URL.createObjectURL(blob);
        previewFrame.src = blobUrl;

        // 更新源码
        htmlSource.value = currentHtml;

        // 启用下载
        btnDownload.disabled = false;
        btnDownloadWord.disabled = false;

        // 切到预览 tab
        switchTab(tabPreview, contentPreview, 'output');

        // 更新统计
        stats.innerHTML =
          '<span>标题 <span class="stat-val">' + result.stats.headings + '</span></span>' +
          '<span>目录 <span class="stat-val">' + result.stats.tocItems + '</span></span>' +
          '<span>Mermaid <span class="stat-val">' + result.stats.mermaid + '</span></span>' +
          '<span>HTML <span class="stat-val">' + formatSize(currentHtml.length) + '</span></span>';

        showToast('✅ 转换完成! ' + result.stats.headings + ' 个标题, ' + result.stats.mermaid + ' 个图表');
      } catch (e) {
        showToast('❌ 转换失败: ' + e.message);
        console.error(e);
      }
      document.body.classList.remove('converting');
      btnConvert.querySelector('.btn-icon').textContent = '⚡';
    }, 100);
  });

  // ─── 下载 ───
  btnDownload.addEventListener('click', function() {
    if (!currentHtml) return;

    var name = (currentTitle || '文档') + '.html';
    var blob = new Blob([currentHtml], { type: 'text/html;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('⬇️ 已下载: ' + name);
  });

  // ─── Word 下载（异步，支持 Mermaid 图表渲染）───
  btnDownloadWord.addEventListener('click', async function() {
    if (!currentMd) return;
    btnDownloadWord.disabled = true;
    btnDownloadWord.querySelector('.btn-icon').textContent = '⏳';
    showToast('📊 正在渲染 Mermaid 图表为图片...');
    try {
      var result = await WordExporter.download(currentMd, currentTitle || undefined);
      var mermaidMsg = result.stats.mermaid > 0 ? ' (' + result.stats.rendered + '/' + result.stats.mermaid + ' 图表)' : '';
      showToast('📄 Word 已导出: ' + result.title + '.doc' + mermaidMsg);
    } catch(e) {
      showToast('❌ Word 导出失败: ' + e.message);
      console.error(e);
    }
    btnDownloadWord.disabled = false;
    btnDownloadWord.querySelector('.btn-icon').textContent = '📄';
  });

  // ─── 全局拖拽（到任何位置都能上传）───
  document.body.addEventListener('dragover', function(e) { e.preventDefault(); });
  document.body.addEventListener('drop', function(e) {
    e.preventDefault();
    if (e.dataTransfer.files.length > 0) {
      var file = e.dataTransfer.files[0];
      if (file.name.match(/\.(md|markdown|txt)$/i)) {
        // 切到上传 tab
        switchTab(tabUpload, contentUpload, 'input');
        handleFile(file);
      }
    }
  });

  // ─── 快捷键 ───
  document.addEventListener('keydown', function(e) {
    // Ctrl+Enter 转换
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!btnConvert.disabled) btnConvert.click();
    }
    // Ctrl+S 下载 HTML
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      if (!btnDownload.disabled) btnDownload.click();
    }
    // Ctrl+D 导出 Word
    if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
      e.preventDefault();
      if (!btnDownloadWord.disabled) btnDownloadWord.click();
    }
  });

  // ─── Toast 提示 ───
  function showToast(msg) {
    var existing = document.querySelector('.toast');
    if (existing) existing.remove();

    var toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = msg;
    document.body.appendChild(toast);

    requestAnimationFrame(function() {
      toast.classList.add('show');
    });

    setTimeout(function() {
      toast.classList.remove('show');
      setTimeout(function() { toast.remove(); }, 400);
    }, 2500);
  }

  // ─── 初始化提示 ───
  updateConvertBtn();
  console.log('%c MD2HTML 🚀 %c Markdown → HTML 渲染器已就绪 ',
    'background:#38bdf8;color:#0a0e1a;font-weight:bold;padding:4px 8px;border-radius:4px 0 0 4px',
    'background:#818cf8;color:#fff;padding:4px 8px;border-radius:0 4px 4px 0');
  console.log('快捷键: Ctrl+Enter 转换 | Ctrl+S 下载');
})();
