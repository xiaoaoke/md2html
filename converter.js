/**
 * converter.js — 浏览器端 Markdown → HTML 转换引擎
 * 零依赖，支持完整Markdown语法 + Mermaid + GitHub Alerts
 */
window.MD2HTML = (function() {
  // ─── 工具函数 ───
  function esc(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // 行内格式
  function inline(t) {
    t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<figure><img src="$2" alt="$1"/><figcaption>$1</figcaption></figure>');
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" style="color:var(--ac);text-decoration:none;">$1</a>');
    t = t.replace(/`([^`]+)`/g, '<code class="ic">$1</code>');
    t = t.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
    t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<em>$1</em>');
    return t;
  }

  // 表格
  function table(lines) {
    var hdr = lines[0].replace(/^\||\|$/g,'').split('|').map(function(c){return c.trim();});
    var rows = lines.slice(2).map(function(l){return l.replace(/^\||\|$/g,'').split('|').map(function(c){return c.trim();});});
    var h = '<div class="tw"><table><thead><tr>';
    hdr.forEach(function(c){h+='<th>'+inline(c)+'</th>';});
    h += '</tr></thead><tbody>';
    rows.forEach(function(r){h+='<tr>';r.forEach(function(c){h+='<td>'+inline(c)+'</td>';});h+='</tr>';});
    h += '</tbody></table></div>';
    return h;
  }

  // Alert 样式
  var ALERTS = {
    NOTE:      {icon:'ℹ️',  bd:'#58a6ff', bg:'rgba(88,166,255,.08)'},
    TIP:       {icon:'💡', bd:'#3fb950', bg:'rgba(63,185,80,.08)'},
    IMPORTANT: {icon:'❗', bd:'#8957e5', bg:'rgba(137,87,229,.08)'},
    WARNING:   {icon:'⚠️',  bd:'#d29922', bg:'rgba(210,153,34,.08)'},
    CAUTION:   {icon:'🔴', bd:'#f85149', bg:'rgba(248,81,73,.08)'}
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
    return '<div class="alert" style="border-left:4px solid '+s.bd+';background:'+s.bg+'">'+
      '<span>'+s.icon+'</span> <strong>'+type+'</strong><br/>'+body+'</div>';
  }

  // ─── 主转换 ───
  function convert(md) {
    var lines = md.split('\n'), out = [], toc = [];
    var hCount = 0, mCount = 0, inList = false, listType = '';

    function closeList() {
      if(inList) { out.push(listType==='ol'?'</ol>':'</ul>'); inList = false; }
    }

    var i = 0;
    while(i < lines.length) {
      var line = lines[i], tr = line.trimEnd();

      // 空行
      if(tr==='') { i++; continue; }

      // 水平线
      if(/^---+$/.test(tr)||/^\*\*\*+$/.test(tr)) { closeList(); out.push('<hr/>'); i++; continue; }

      // 代码块
      if(/^```/.test(tr)) {
        closeList();
        var lang = tr.replace(/^```\s*/,'').trim(), code = [];
        i++;
        while(i<lines.length && !/^```\s*$/.test(lines[i].trimEnd())) { code.push(lines[i]); i++; }
        i++;
        if(lang==='mermaid') {
          var id = 'mermaid-'+mCount++;
          out.push('<div class="mermaid" id="'+id+'">');
          out.push(code.join('\n'));
          out.push('</div>');
        } else {
          out.push('<pre class="code-block"><code>');
          out.push(esc(code.join('\n')));
          out.push('</code></pre>');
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
        out.push('<blockquote>'+ct+'</blockquote>');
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
        var sid = 's'+hCount;
        if(lv<=2) toc.push({id:sid, text:txt, level:lv});
        out.push('<h'+lv+' id="'+sid+'">'+inline(txt)+'</h'+lv+'>');
        i++; continue;
      }

      // 有序列表
      if(/^\d+\.\s/.test(tr)) {
        if(!inList||listType!=='ol') { closeList(); out.push('<ol>'); inList=true; listType='ol'; }
        out.push('<li>'+inline(tr.replace(/^\d+\.\s/,''))+'</li>');
        i++; continue;
      }

      // 无序列表
      if(/^[-*+]\s/.test(tr)) {
        if(!inList||listType!=='ul') { closeList(); out.push('<ul>'); inList=true; listType='ul'; }
        out.push('<li>'+inline(tr.replace(/^[-*+]\s/,''))+'</li>');
        i++; continue;
      }

      // 段落
      closeList();
      out.push('<p>'+inline(tr)+'</p>');
      i++;
    }
    closeList();

    return {
      html: out.join('\n'),
      toc: toc,
      headings: hCount,
      mermaidCount: mCount
    };
  }

  // ─── 生成 TOC ───
  function buildToc(items) {
    if(!items.length) return '';
    var h = '<nav class="toc"><h3>📑 目录</h3><ol>';
    items.forEach(function(it){
      if(it.level===1) h += '<li><a href="#'+it.id+'"><strong>'+it.text+'</strong></a></li>';
      else h += '<li><a href="#'+it.id+'">'+it.text+'</a></li>';
    });
    return h+'</ol></nav>';
  }

  // ─── CSS（完整 PRD 风格）───
  var CSS = ':root{--bg:#0f172a;--sf:#1e293b;--sf2:#334155;--bd:#475569;--tx:#e2e8f0;--tm:#94a3b8;--ac:#38bdf8;--ac2:#818cf8;--ok:#34d399;--wn:#fbbf24;--dg:#f87171}*{margin:0;padding:0;box-sizing:border-box}body{font-family:"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;background:var(--bg);color:var(--tx);line-height:1.8}.ct{max-width:1100px;margin:0 auto;padding:40px 48px}.banner{background:linear-gradient(135deg,#1e3a5f,#0f172a 50%,#1a1a2e);border-bottom:2px solid var(--ac);padding:48px 0 36px;text-align:center;position:relative;overflow:hidden}.banner::before{content:"";position:absolute;top:-50%;left:-50%;width:200%;height:200%;background:radial-gradient(circle at 30% 50%,rgba(56,189,248,.08) 0%,transparent 50%),radial-gradient(circle at 70% 50%,rgba(129,140,248,.06) 0%,transparent 50%)}.banner h1{font-size:2rem;background:linear-gradient(90deg,var(--ac),var(--ac2));-webkit-background-clip:text;-webkit-text-fill-color:transparent;position:relative;margin:0;border:none;padding:0}.banner .sub{color:var(--tm);font-size:1rem;margin-top:8px;position:relative}h1{font-size:1.8rem;margin:48px 0 16px;padding-bottom:12px;border-bottom:2px solid var(--ac);color:var(--ac)}h2{font-size:1.5rem;margin:40px 0 16px;padding-bottom:8px;border-bottom:1px solid var(--sf2);color:var(--ac2)}h3{font-size:1.2rem;margin:28px 0 12px;color:var(--ok)}h4{font-size:1.05rem;margin:20px 0 8px;color:var(--wn)}h5{font-size:.95rem;margin:16px 0 6px;color:var(--tm)}h6{font-size:.88rem;margin:14px 0 4px;color:var(--tm)}p{margin:8px 0}strong{color:#f1f5f9}em{color:var(--tm);font-style:italic}a{color:var(--ac);text-decoration:none}a:hover{color:var(--ac2);text-decoration:underline}hr{border:none;border-top:1px solid var(--sf2);margin:32px 0}.tw{overflow-x:auto;margin:16px 0;border-radius:8px;border:1px solid var(--sf2)}table{width:100%;border-collapse:collapse;font-size:.92rem}th{background:var(--sf2);color:var(--ac);padding:10px 14px;text-align:left;font-weight:600;white-space:nowrap}td{padding:10px 14px;border-top:1px solid var(--sf2)}tr:hover td{background:rgba(56,189,248,.04)}.code-block{background:var(--sf);border:1px solid var(--sf2);border-radius:8px;padding:20px;overflow-x:auto;margin:16px 0;font-size:.85rem;line-height:1.6}.code-block code{color:var(--tx);font-family:"Cascadia Code","Fira Code",Consolas,monospace;white-space:pre}.ic{background:var(--sf2);color:var(--ac);padding:2px 6px;border-radius:4px;font-size:.88em;font-family:"Cascadia Code","Fira Code",monospace}ul,ol{padding-left:24px;margin:8px 0}li{margin:4px 0}blockquote{border-left:3px solid var(--ac2);padding:8px 16px;margin:12px 0;color:var(--tm);background:rgba(129,140,248,.06);border-radius:0 6px 6px 0}.alert{padding:14px 18px;margin:16px 0;border-radius:6px;background:var(--sf)}.mermaid{background:var(--sf);border:1px solid var(--sf2);border-radius:10px;padding:24px;margin:20px 0;text-align:center;overflow-x:auto}.mermaid svg{max-width:100%}figure{text-align:center;margin:20px 0}figure img{max-width:100%;border-radius:8px;border:1px solid var(--sf2)}figcaption{color:var(--tm);font-size:.88rem;margin-top:8px}.toc{background:var(--sf);border:1px solid var(--sf2);border-radius:10px;padding:24px;margin:24px 0}.toc h3{color:var(--ac);margin-top:0}.toc ol{padding-left:20px}.toc li{margin:6px 0}.toc a{color:var(--tm);text-decoration:none;transition:color .2s}.toc a:hover{color:var(--ac)}.back-top{position:fixed;bottom:32px;right:32px;width:44px;height:44px;border-radius:50%;background:var(--ac);color:var(--bg);display:flex;align-items:center;justify-content:center;font-size:20px;cursor:pointer;opacity:0;transition:opacity .3s,transform .3s;transform:translateY(16px);box-shadow:0 4px 16px rgba(56,189,248,.3);z-index:999;text-decoration:none}.back-top.show{opacity:1;transform:translateY(0)}@media print{body{background:#fff;color:#1e293b}.banner{background:#f8fafc;border-bottom-color:#e2e8f0}.banner h1{-webkit-text-fill-color:#1e293b;background:none}th{background:#f1f5f9;color:#1e293b}.code-block,.mermaid{background:#f8fafc;border-color:#e2e8f0}.toc{background:#f8fafc}.alert{background:#f8fafc}blockquote{background:#f8fafc}.back-top{display:none}}@media(max-width:768px){.ct{padding:20px 16px}h1{font-size:1.4rem}h2{font-size:1.2rem}table{font-size:.8rem}th,td{padding:6px 8px}.banner{padding:32px 16px 24px}.banner h1{font-size:1.5rem}}';

  // ─── Mermaid 脚本 ───
  var MERMAID_SCRIPT = '<script src="https://unpkg.com/mermaid@10/dist/mermaid.min.js"><\/script>\n<script>\ndocument.addEventListener("DOMContentLoaded",function(){if(typeof mermaid!=="undefined"){mermaid.initialize({startOnLoad:true,theme:"dark",themeVariables:{primaryColor:"#334155",primaryTextColor:"#e2e8f0",primaryBorderColor:"#475569",lineColor:"#64748b",secondaryColor:"#1e293b",tertiaryColor:"#0f172a",fontFamily:"Segoe UI,PingFang SC,Microsoft YaHei,sans-serif"},flowchart:{useMaxWidth:true,htmlLabels:true,curve:"basis"},sequence:{useMaxWidth:true},mindmap:{useMaxWidth:true}})}setTimeout(function(){document.querySelectorAll(".mermaid").forEach(function(el){if(!el.querySelector("svg")&&el.getAttribute("data-processed")!=="true"){el.style.color="#94a3b8";el.style.fontFamily="monospace";el.style.fontSize="0.85rem";el.style.textAlign="left";el.style.whiteSpace="pre"}})},5000);var btn=document.getElementById("backTop");if(btn){window.addEventListener("scroll",function(){btn.classList.toggle("show",window.scrollY>300)})}});\n<\/script>';

  // ─── 生成完整 HTML ───
  function generateHTML(markdown, title) {
    var result = convert(markdown);
    var tocHtml = buildToc(result.toc);
    var today = new Date().toISOString().split('T')[0];
    if(!title) {
      var tm = markdown.match(/^#\s+(.+)$/m);
      title = tm ? tm[1].replace(/[*_`]/g,'') : '文档';
    }

    var html = '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width,initial-scale=1.0">\n<title>'+esc(title)+'</title>\n<style>'+CSS+'</style>\n</head>\n<body>\n'+
      '<div class="banner"><h1>'+esc(title)+'</h1><p class="sub">文档渲染 · '+today+'</p></div>\n'+
      '<div class="ct">\n'+tocHtml+'\n'+result.html+'\n'+
      '<hr/><p style="text-align:center;color:var(--tm);font-size:.85rem;margin-top:40px">'+esc(title)+' · 渲染于 '+today+'</p>\n'+
      '</div>\n'+
      '<a id="backTop" class="back-top" href="#" title="回到顶部">↑</a>\n'+
      MERMAID_SCRIPT+'\n'+
      '</body>\n</html>';

    return {
      html: html,
      stats: {
        headings: result.headings,
        tocItems: result.toc.length,
        mermaid: result.mermaidCount
      }
    };
  }

  // 公开 API
  return {
    convert: convert,
    generateHTML: generateHTML,
    escapeHtml: esc
  };
})();
