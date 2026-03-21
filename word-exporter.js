/**
 * word-exporter.js — Markdown → Word (.doc) 导出模块
 * 使用 Word-compatible HTML + XML namespace 生成 .doc 文件
 * 零依赖，浏览器端直接运行
 */
window.WordExporter = (function() {

  function esc(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // 行内格式（Word 版本 - 无 CSS class，用内联样式）
  function inline(t) {
    t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<p style="text-align:center"><img src="$2" alt="$1" style="max-width:100%"/></p>');
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" style="color:#2563eb;">$1</a>');
    t = t.replace(/`([^`]+)`/g, '<span style="color:#e11d48;font-family:Consolas,monospace;font-size:0.9em;">$1</span>');
    t = t.replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>');
    t = t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    t = t.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<i>$1</i>');
    return t;
  }

  // 表格（Word 内联样式）
  function table(lines) {
    var hdr = lines[0].replace(/^\||\|$/g,'').split('|').map(function(c){return c.trim();});
    var rows = lines.slice(2).map(function(l){return l.replace(/^\||\|$/g,'').split('|').map(function(c){return c.trim();});});
    var h = '<table style="width:100%;border-collapse:collapse;font-size:10pt;margin:10px 0;">';
    h += '<thead><tr>';
    hdr.forEach(function(c){
      h += '<th style="background:#1e40af;color:#fff;padding:8px 12px;text-align:left;font-weight:bold;border:1px solid #93c5fd;">'+inline(c)+'</th>';
    });
    h += '</tr></thead><tbody>';
    rows.forEach(function(r,ri){
      h += '<tr>';
      r.forEach(function(c){
        h += '<td style="padding:6px 12px;border:1px solid #cbd5e1;">'+inline(c)+'</td>';
      });
      h += '</tr>';
    });
    h += '</tbody></table>';
    return h;
  }

  // Alert 样式（Word 内联）
  var ALERTS = {
    NOTE:      {icon:'ℹ️',  bd:'#3b82f6', bg:'#eff6ff', title:'NOTE'},
    TIP:       {icon:'💡', bd:'#22c55e', bg:'#f0fdf4', title:'TIP'},
    IMPORTANT: {icon:'❗', bd:'#8b5cf6', bg:'#f5f3ff', title:'IMPORTANT'},
    WARNING:   {icon:'⚠️',  bd:'#f59e0b', bg:'#fffbeb', title:'WARNING'},
    CAUTION:   {icon:'🔴', bd:'#ef4444', bg:'#fef2f2', title:'CAUTION'}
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

  // 主转换（Word HTML 版本）
  function convertForWord(md) {
    var lines = md.split('\n'), out = [], toc = [];
    var hCount = 0, inList = false, listType = '';

    function closeList() {
      if(inList) { out.push(listType==='ol'?'</ol>':'</ul>'); inList = false; }
    }

    var i = 0;
    while(i < lines.length) {
      var line = lines[i], tr = line.trimEnd();
      if(tr==='') { i++; continue; }
      if(/^---+$/.test(tr)||/^\*\*\*+$/.test(tr)) {
        closeList();
        out.push('<hr style="border:none;border-top:2px solid #e2e8f0;margin:20px 0;"/>');
        i++; continue;
      }

      // 代码块
      if(/^```/.test(tr)) {
        closeList();
        var lang = tr.replace(/^```\s*/,'').trim(), code = [];
        i++;
        while(i<lines.length && !/^```\s*$/.test(lines[i].trimEnd())) { code.push(lines[i]); i++; }
        i++;
        if(lang==='mermaid') {
          out.push('<div style="border:1px solid #e2e8f0;padding:16px;margin:12px 0;text-align:center;color:#64748b;">');
          out.push('<p style="margin:0;font-style:italic;">📊 Mermaid 图表（请在 HTML 版本中查看）</p>');
          out.push('</div>');
        } else {
          out.push('<pre style="background:#1e293b;color:#e2e8f0;padding:16px;border-radius:8px;margin:12px 0;font-family:Consolas,\'Courier New\',monospace;font-size:9pt;line-height:1.6;overflow-x:auto;white-space:pre-wrap;">');
          out.push(esc(code.join('\n')));
          out.push('</pre>');
        }
        continue;
      }

      // GitHub Alert
      if(/^>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/.test(tr)) {
        closeList();
        var blines = [tr]; i++;
        while(i<lines.length && /^>/.test(lines[i].trimEnd())) { blines.push(lines[i].trimEnd()); i++; }
        var ah = alertBlock(blines);
        if(ah) out.push(ah);
        continue;
      }

      // 普通引用
      if(/^>\s/.test(tr)) {
        closeList();
        var blines = [tr]; i++;
        while(i<lines.length && /^>/.test(lines[i].trimEnd())) { blines.push(lines[i].trimEnd()); i++; }
        var ct = blines.map(function(l){return inline(l.replace(/^>\s?/,''));}).join('<br/>');
        out.push('<table style="width:100%;border-collapse:collapse;margin:12px 0;"><tr><td style="width:3px;border:none;padding:0;"><div style="width:3px;min-height:16px;background-color:#818cf8;"></div></td><td style="border:none;padding:8px 16px;color:#64748b;">'+ct+'</td></tr></table>');
        continue;
      }

      // 表格
      if(/^\|/.test(tr) && i+1<lines.length && /^\|[\s\-:|]+\|/.test(lines[i+1].trimEnd())) {
        closeList();
        var tlines = [];
        while(i<lines.length && /^\|/.test(lines[i].trimEnd())) { tlines.push(lines[i].trimEnd()); i++; }
        out.push(table(tlines));
        continue;
      }

      // 标题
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

      // 有序列表
      if(/^\d+\.\s/.test(tr)) {
        if(!inList||listType!=='ol') { closeList(); out.push('<ol style="padding-left:24px;margin:8px 0;color:#334155;">'); inList=true; listType='ol'; }
        out.push('<li style="margin:4px 0;">'+inline(tr.replace(/^\d+\.\s/,''))+'</li>');
        i++; continue;
      }

      // 无序列表
      if(/^[-*+]\s/.test(tr)) {
        if(!inList||listType!=='ul') { closeList(); out.push('<ul style="padding-left:24px;margin:8px 0;color:#334155;">'); inList=true; listType='ul'; }
        out.push('<li style="margin:4px 0;">'+inline(tr.replace(/^[-*+]\s/,''))+'</li>');
        i++; continue;
      }

      // 段落
      closeList();
      out.push('<p style="margin:8px 0;color:#334155;line-height:1.8;">'+inline(tr)+'</p>');
      i++;
    }
    closeList();

    return { html: out.join('\n'), toc: toc, headings: hCount };
  }

  // 生成目录（Word 版本）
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

  // 生成完整 Word HTML
  function generateWord(markdown, title) {
    var result = convertForWord(markdown);
    var tocHtml = buildToc(result.toc);
    var today = new Date().toISOString().split('T')[0];

    if(!title) {
      var tm = markdown.match(/^#\s+(.+)$/m);
      title = tm ? tm[1].replace(/[*_`]/g,'') : '文档';
    }

    // Word 兼容 HTML — 包含 Word XML 命名空间
    var html =
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" '+
      'xmlns:w="urn:schemas-microsoft-com:office:word" '+
      'xmlns="http://www.w3.org/TR/REC-html40">\n'+
      '<head>\n'+
      '<meta charset="UTF-8">\n'+
      '<meta http-equiv="Content-Type" content="text/html; charset=utf-8">\n'+
      '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View>'+
      '<w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->\n'+
      '<style>\n'+
      '  @page { size: A4; margin: 2.5cm 2cm 2cm 2cm; }\n'+
      '  body { font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif; font-size: 10.5pt; color: #1e293b; line-height: 1.8; }\n'+
      '  table { page-break-inside: auto; }\n'+
      '  tr { page-break-inside: avoid; page-break-after: auto; }\n'+
      '  pre { page-break-inside: avoid; }\n'+
      '</style>\n'+
      '</head>\n<body>\n'+
      // 标题区
      '<div style="text-align:center;padding:40px 0 30px 0;border-bottom:3px solid #3b82f6;margin-bottom:24px;">\n'+
      '  <h1 style="font-size:26pt;color:#1e3a5f;margin:0 0 8px 0;letter-spacing:1px;">'+esc(title)+'</h1>\n'+
      '  <p style="color:#94a3b8;font-size:11pt;margin:0;">文档渲染 · '+today+'</p>\n'+
      '</div>\n'+
      tocHtml + '\n' +
      result.html + '\n' +
      '<hr style="border:none;border-top:2px solid #e2e8f0;margin:30px 0;"/>\n' +
      '<p style="text-align:center;color:#94a3b8;font-size:9pt;">'+esc(title)+' · 渲染于 '+today+'</p>\n'+
      '</body>\n</html>';

    return {
      html: html,
      title: title,
      stats: { headings: result.headings, tocItems: result.toc.length }
    };
  }

  // 下载 Word 文件
  function download(markdown, title) {
    var result = generateWord(markdown, title);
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

  return {
    generateWord: generateWord,
    download: download
  };
})();
