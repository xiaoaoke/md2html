/**
 * word-exporter.js — Markdown → Word (.doc) 导出模块
 * Mermaid 图表渲染为图片嵌入 Word，带超时保护
 */
window.WordExporter = (function() {

  function esc(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function inline(t) {
    t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<p style="text-align:center"><img src="$2" alt="$1" style="max-width:100%"/></p>');
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" style="color:#2563eb;">$1</a>');
    t = t.replace(/`([^`]+)`/g, '<span style="color:#e11d48;font-family:Consolas,monospace;font-size:0.9em;">$1</span>');
    t = t.replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>');
    t = t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    t = t.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<i>$1</i>');
    return t;
  }

  function table(lines) {
    var hdr = lines[0].replace(/^\||\|$/g,'').split('|').map(function(c){return c.trim();});
    var rows = lines.slice(2).map(function(l){return l.replace(/^\||\|$/g,'').split('|').map(function(c){return c.trim();});});
    var h = '<table style="width:100%;border-collapse:collapse;font-size:10pt;margin:10px 0;">';
    h += '<thead><tr>';
    hdr.forEach(function(c){
      h += '<th style="background:#1e40af;color:#fff;padding:8px 12px;text-align:left;font-weight:bold;border:1px solid #93c5fd;">'+inline(c)+'</th>';
    });
    h += '</tr></thead><tbody>';
    rows.forEach(function(r){
      h += '<tr>';
      r.forEach(function(c){
        h += '<td style="padding:6px 12px;border:1px solid #cbd5e1;">'+inline(c)+'</td>';
      });
      h += '</tr>';
    });
    h += '</tbody></table>';
    return h;
  }

  var ALERTS = {
    NOTE:      {icon:'ℹ️',  bd:'#3b82f6', title:'NOTE'},
    TIP:       {icon:'💡', bd:'#22c55e', title:'TIP'},
    IMPORTANT: {icon:'❗', bd:'#8b5cf6', title:'IMPORTANT'},
    WARNING:   {icon:'⚠️',  bd:'#f59e0b', title:'WARNING'},
    CAUTION:   {icon:'🔴', bd:'#ef4444', title:'CAUTION'}
  };

  function alertBlock(lines) {
    var first = lines[0].replace(/^>\s*/,'');
    var m = first.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/);
    if(!m) return null;
    var type = m[1], s = ALERTS[type], content = [];
    var rest = first.replace(/^\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/,'').trim();
    if(rest) content.push(rest);
    for(var i=1;i<lines.length;i++) content.push(lines[i].replace(/^>\s?/,''));
    var body = content.map(inline).join('<br/>');
    return '<table style="width:100%;border-collapse:collapse;margin:12px 0;"><tr><td style="width:4px;border:none;padding:0;"><div style="width:4px;min-height:20px;background-color:'+s.bd+';"></div></td><td style="border:none;padding:8px 16px;">'+
      '<p style="margin:0 0 4px 0;font-weight:bold;color:'+s.bd+';">'+s.icon+' '+s.title+'</p>'+
      '<p style="margin:0;color:#334155;">'+body+'</p></td></tr></table>';
  }

  // ─── 带超时的 Promise ───
  function withTimeout(promise, ms) {
    return new Promise(function(resolve, reject) {
      var timer = setTimeout(function() { reject(new Error('超时')); }, ms);
      promise.then(function(v) { clearTimeout(timer); resolve(v); })
             .catch(function(e) { clearTimeout(timer); reject(e); });
    });
  }

  // ─── SVG → PNG（固定输出宽度 600px，适配 Word A4 页面） ───
  var MAX_IMG_WIDTH = 600;

  function svgToPng(svgText) {
    return new Promise(function(resolve, reject) {
      // 挂载到 DOM 获取真实渲染尺寸
      var container = document.createElement('div');
      container.style.cssText = 'position:fixed;left:-9999px;top:-9999px;visibility:hidden;';
      container.innerHTML = svgText;
      document.body.appendChild(container);

      var svgEl = container.querySelector('svg');
      if (!svgEl) { document.body.removeChild(container); reject(new Error('无法解析SVG')); return; }

      // 从 viewBox 获取原始宽高比
      var vb = svgEl.getAttribute('viewBox');
      var vbW, vbH;
      if (vb) {
        var parts = vb.split(/[\s,]+/);
        vbW = parseFloat(parts[2]);
        vbH = parseFloat(parts[3]);
      }

      // 获取实际渲染尺寸
      var bbox = svgEl.getBoundingClientRect();
      var srcW = bbox.width || vbW || 600;
      var srcH = bbox.height || vbH || 400;

      // 按 viewBox 宽高比校正
      if (vbW && vbH && vbW > 0 && vbH > 0) {
        srcH = srcW * (vbH / vbW);
      }

      document.body.removeChild(container);

      // 计算输出尺寸：宽度固定 600px，高度等比缩放
      var outW = MAX_IMG_WIDTH;
      var outH = Math.round(srcH * (outW / srcW));

      // 用较大的 SVG 渲染尺寸来保证清晰度
      var renderW = outW * 2;
      var renderH = outH * 2;

      var tmp2 = document.createElement('div');
      tmp2.innerHTML = svgText;
      var svgEl2 = tmp2.querySelector('svg');
      svgEl2.setAttribute('width', renderW);
      svgEl2.setAttribute('height', renderH);
      if (!svgEl2.getAttribute('viewBox') && vbW && vbH) {
        svgEl2.setAttribute('viewBox', '0 0 ' + vbW + ' ' + vbH);
      }

      // 白底
      var rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('width', '100%');
      rect.setAttribute('height', '100%');
      rect.setAttribute('fill', '#ffffff');
      svgEl2.insertBefore(rect, svgEl2.firstChild);

      var svgData = new XMLSerializer().serializeToString(svgEl2);
      var url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgData);

      var img = new Image();
      img.onload = function() {
        // 最终 Canvas 固定为 600px 宽（Word 按此像素显示）
        var canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);
        ctx.drawImage(img, 0, 0, outW, outH);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = function() { reject(new Error('SVG转PNG失败')); };
      img.src = url;
    });
  }

  // ─── 单个 Mermaid 渲染（3秒超时）───
  var mermaidId = 0;
  function renderOneMermaid(code) {
    if (typeof mermaid === 'undefined' || !mermaid.render) {
      return Promise.resolve(null);
    }
    var id = 'wm-' + (mermaidId++);
    var task = mermaid.render(id, code).then(function(r) {
      return svgToPng(r.svg);
    });
    return withTimeout(task, 3000).catch(function() { return null; });
  }

  // ─── 主转换 ───
  function convertForWord(md) {
    var lines = md.split('\n'), out = [], toc = [];
    var hCount = 0, inList = false, listType = '';
    var mermaidBlocks = [];

    function closeList() {
      if(inList) { out.push(listType==='ol'?'</ol>':'</ul>'); inList = false; }
    }

    var i = 0;
    while(i < lines.length) {
      var line = lines[i], tr = line.trimEnd();
      if(tr==='') { i++; continue; }
      if(/^---+$/.test(tr)||/^\*\*\*+$/.test(tr)) { closeList(); out.push('<hr style="border:none;border-top:2px solid #e2e8f0;margin:20px 0;"/>'); i++; continue; }

      if(/^```/.test(tr)) {
        closeList();
        var lang = tr.replace(/^```\s*/,'').trim(), code = [];
        i++;
        while(i<lines.length && !/^```\s*$/.test(lines[i].trimEnd())) { code.push(lines[i]); i++; }
        i++;
        if(lang==='mermaid') {
          var ph = '<!--MM_' + mermaidBlocks.length + '-->';
          mermaidBlocks.push(code.join('\n'));
          out.push(ph);
        } else {
          out.push('<pre style="background:#1e293b;color:#e2e8f0;padding:16px;border-radius:8px;margin:12px 0;font-family:Consolas,\'Courier New\',monospace;font-size:9pt;line-height:1.6;white-space:pre-wrap;">');
          out.push(esc(code.join('\n')));
          out.push('</pre>');
        }
        continue;
      }

      if(/^>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/.test(tr)) {
        closeList();
        var blines = [tr]; i++;
        while(i<lines.length && /^>/.test(lines[i].trimEnd())) { blines.push(lines[i].trimEnd()); i++; }
        var ah = alertBlock(blines);
        if(ah) out.push(ah);
        continue;
      }

      if(/^>\s/.test(tr)) {
        closeList();
        var blines = [tr]; i++;
        while(i<lines.length && /^>/.test(lines[i].trimEnd())) { blines.push(lines[i].trimEnd()); i++; }
        var ct = blines.map(function(l){return inline(l.replace(/^>\s?/,''));}).join('<br/>');
        out.push('<table style="width:100%;border-collapse:collapse;margin:12px 0;"><tr><td style="width:3px;border:none;padding:0;"><div style="width:3px;min-height:16px;background-color:#818cf8;"></div></td><td style="border:none;padding:8px 16px;color:#64748b;">'+ct+'</td></tr></table>');
        continue;
      }

      if(/^\|/.test(tr) && i+1<lines.length && /^\|[\s\-:|]+\|/.test(lines[i+1].trimEnd())) {
        closeList();
        var tlines = [];
        while(i<lines.length && /^\|/.test(lines[i].trimEnd())) { tlines.push(lines[i].trimEnd()); i++; }
        out.push(table(tlines));
        continue;
      }

      var hm = tr.match(/^(#{1,6})\s+(.+)$/);
      if(hm) {
        closeList();
        var lv = hm[1].length, txt = hm[2];
        hCount++;
        var styles = {
          1: 'font-size:22pt;color:#1e40af;border-bottom:3px solid #3b82f6;padding-bottom:8px;margin:30px 0 12px 0;',
          2: 'font-size:17pt;color:#4338ca;border-bottom:1px solid #c7d2fe;padding-bottom:6px;margin:24px 0 10px 0;',
          3: 'font-size:14pt;color:#059669;margin:18px 0 8px 0;',
          4: 'font-size:12pt;color:#d97706;margin:14px 0 6px 0;',
          5: 'font-size:11pt;color:#64748b;margin:12px 0 4px 0;',
          6: 'font-size:10pt;color:#64748b;margin:10px 0 4px 0;'
        };
        if(lv<=2) toc.push({text:txt, level:lv});
        out.push('<h'+lv+' style="'+styles[lv]+'">'+inline(txt)+'</h'+lv+'>');
        i++; continue;
      }

      if(/^\d+\.\s/.test(tr)) {
        if(!inList||listType!=='ol') { closeList(); out.push('<ol style="padding-left:24px;margin:8px 0;color:#334155;">'); inList=true; listType='ol'; }
        out.push('<li style="margin:4px 0;">'+inline(tr.replace(/^\d+\.\s/,''))+'</li>');
        i++; continue;
      }

      if(/^[-*+]\s/.test(tr)) {
        if(!inList||listType!=='ul') { closeList(); out.push('<ul style="padding-left:24px;margin:8px 0;color:#334155;">'); inList=true; listType='ul'; }
        out.push('<li style="margin:4px 0;">'+inline(tr.replace(/^[-*+]\s/,''))+'</li>');
        i++; continue;
      }

      closeList();
      out.push('<p style="margin:8px 0;color:#334155;line-height:1.8;">'+inline(tr)+'</p>');
      i++;
    }
    closeList();
    return { html: out.join('\n'), toc: toc, headings: hCount, mermaidBlocks: mermaidBlocks };
  }

  function buildToc(items) {
    if(!items.length) return '';
    var h = '<div style="border:1px solid #e2e8f0;padding:20px;margin:20px 0;">';
    h += '<p style="color:#1e40af;font-size:14pt;font-weight:bold;margin:0 0 12px 0;">📑 目录</p>';
    h += '<ol style="padding-left:20px;margin:0;">';
    items.forEach(function(it){
      var weight = it.level===1 ? 'font-weight:bold;' : '';
      h += '<li style="margin:4px 0;color:#475569;'+weight+'">'+it.text+'</li>';
    });
    return h+'</ol></div>';
  }

  var FALLBACK = '<div style="border:1px solid #e2e8f0;padding:16px;margin:12px 0;text-align:center;color:#64748b;">' +
    '<p style="margin:0;font-style:italic;">📊 Mermaid 图表（请在 HTML 版本中查看）</p></div>';

  // ─── 生成 Word HTML（整体 10 秒超时保护）───
  async function generateWord(markdown, title) {
    var result = convertForWord(markdown);
    var tocHtml = buildToc(result.toc);
    var today = new Date().toISOString().split('T')[0];

    if(!title) {
      var tm = markdown.match(/^#\s+(.+)$/m);
      title = tm ? tm[1].replace(/[*_`]/g,'') : '文档';
    }

    var bodyHtml = result.html;
    var renderedCount = 0;

    // 只在 Mermaid 库已加载时才尝试渲染
    if (result.mermaidBlocks.length > 0 && typeof mermaid !== 'undefined') {
      try {
        mermaid.initialize({ startOnLoad: false, theme: 'default',
          themeVariables: { primaryColor:'#dbeafe', primaryTextColor:'#1e293b',
            primaryBorderColor:'#3b82f6', lineColor:'#64748b',
            fontFamily:'Microsoft YaHei,PingFang SC,sans-serif' }
        });
      } catch(e) {}

      // 逐个渲染（mermaid.render 不支持真正并行），每个 3 秒超时
      for (var idx = 0; idx < result.mermaidBlocks.length; idx++) {
        var png = await renderOneMermaid(result.mermaidBlocks[idx]);
        var tag = png
          ? '<div style="text-align:center;margin:16px 0;"><img src="' + png + '" style="border:1px solid #e2e8f0;" /></div>'
          : FALLBACK;
        bodyHtml = bodyHtml.replace('<!--MM_' + idx + '-->', tag);
        if (png) renderedCount++;
      }
    } else {
      // Mermaid 未加载，直接用占位符
      for (var idx = 0; idx < result.mermaidBlocks.length; idx++) {
        bodyHtml = bodyHtml.replace('<!--MM_' + idx + '-->', FALLBACK);
      }
    }

    var html =
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" '+
      'xmlns:w="urn:schemas-microsoft-com:office:word" '+
      'xmlns="http://www.w3.org/TR/REC-html40">\n'+
      '<head>\n<meta charset="UTF-8">\n'+
      '<meta http-equiv="Content-Type" content="text/html; charset=utf-8">\n'+
      '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View>'+
      '<w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->\n'+
      '<style>\n@page{size:A4;margin:2.5cm 2cm 2cm 2cm}\n'+
      'body{font-family:"Microsoft YaHei","PingFang SC","Segoe UI",sans-serif;font-size:10.5pt;color:#1e293b;line-height:1.8}\n'+
      'table{page-break-inside:auto}tr{page-break-inside:avoid}pre{page-break-inside:avoid}\n'+
      '</style>\n</head>\n<body>\n'+
      '<div style="text-align:center;padding:40px 0 30px 0;border-bottom:3px solid #3b82f6;margin-bottom:24px;">\n'+
      '<h1 style="font-size:26pt;color:#1e3a5f;margin:0 0 8px 0;letter-spacing:1px;">'+esc(title)+'</h1>\n'+
      '<p style="color:#94a3b8;font-size:11pt;margin:0;">文档渲染 · '+today+'</p>\n</div>\n'+
      tocHtml+'\n'+bodyHtml+'\n'+
      '<hr style="border:none;border-top:2px solid #e2e8f0;margin:30px 0;"/>\n'+
      '<p style="text-align:center;color:#94a3b8;font-size:9pt;">'+esc(title)+' · 渲染于 '+today+'</p>\n'+
      '</body>\n</html>';

    return { html: html, title: title,
      stats: { headings: result.headings, tocItems: result.toc.length,
               mermaid: result.mermaidBlocks.length, rendered: renderedCount }
    };
  }

  // ─── 下载（整体 10 秒超时）───
  async function download(markdown, title) {
    var result;
    try {
      result = await withTimeout(generateWord(markdown, title), 10000);
    } catch(e) {
      // 超时：跳过所有图表，直接导出纯文本版
      console.warn('Word 导出超时，跳过 Mermaid 图表');
      var r = convertForWord(markdown);
      var body = r.html;
      for (var i = 0; i < r.mermaidBlocks.length; i++) {
        body = body.replace('<!--MM_' + i + '-->', FALLBACK);
      }
      // 快速生成无图表版本
      var today = new Date().toISOString().split('T')[0];
      if(!title) { var tm = markdown.match(/^#\s+(.+)$/m); title = tm ? tm[1].replace(/[*_`]/g,'') : '文档'; }
      var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">\n'+
        '<head><meta charset="UTF-8"><style>@page{size:A4;margin:2.5cm 2cm}body{font-family:"Microsoft YaHei",sans-serif;font-size:10.5pt;color:#1e293b;line-height:1.8}</style></head>\n<body>\n'+
        '<div style="text-align:center;padding:40px 0 30px 0;border-bottom:3px solid #3b82f6;margin-bottom:24px;"><h1 style="font-size:26pt;color:#1e3a5f;">'+esc(title)+'</h1></div>\n'+
        buildToc(r.toc)+'\n'+body+'\n</body></html>';
      result = { html: html, title: title, stats: { headings: r.headings, tocItems: r.toc.length, mermaid: r.mermaidBlocks.length, rendered: 0 } };
    }

    var blob = new Blob(['\ufeff' + result.html], { type: 'application/msword;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = (result.title || '文档') + '.doc';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return result;
  }

  return { generateWord: generateWord, download: download };
})();
