/* Local PDF compression. Dependencies are loaded only after the user runs it. */
(function () {
  'use strict';
  var base = new URL('.', document.currentScript.src);
  var writerPromise, rendererPromise;
  function writer() {
    if (!writerPromise) writerPromise = new Promise(function (resolve, reject) {
      if (window.PDFLib) return resolve(window.PDFLib);
      var script = document.createElement('script');
      script.src = new URL('vendor/pdf-lib.min.js', base).href;
      script.onload = function () { resolve(window.PDFLib); };
      script.onerror = function () { script.remove(); reject(new Error('PDF 组件加载失败，请重试')); };
      document.head.appendChild(script);
    }).catch(function (error) { writerPromise = null; throw error; });
    return writerPromise;
  }
  function renderer() {
    if (!rendererPromise) rendererPromise = import(new URL('vendor/pdfjs-4.10.38/pdf.min.mjs', base).href)
      .then(function (lib) {
        lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs-4.10.38/pdf.worker.min.mjs', base).href;
        return lib;
      }).catch(function () {
        rendererPromise = null;
        throw new Error('PDF 渲染组件加载失败，请刷新页面后重试');
      });
    return rendererPromise;
  }
  function jpeg(canvas, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob); else reject(new Error('页面编码失败，请降低清晰度后重试'));
      }, 'image/jpeg', quality);
    });
  }
  async function compress(file, options, progress) {
    progress = progress || function () {};
    if (file.size > 100 * 1024 * 1024) throw new Error('单个 PDF 请控制在 100 MB 以内');
    var lib = await writer();
    var bytes = await file.arrayBuffer();
    var source;
    try {
      source = await lib.PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
    } catch (error) {
      if (/encrypt|password/i.test(error.message)) throw new Error('请先解除 PDF 密码保护，再导入压缩');
      throw new Error('无法读取 PDF，文件可能已损坏');
    }
    // Rewriting invalidates digital signatures; never silently return an unsigned copy.
    var signed = source.context.enumerateIndirectObjects().some(function (entry) {
      var object = entry[1];
      return object instanceof lib.PDFDict &&
        (String(object.get(lib.PDFName.of('FT'))) === '/Sig' || String(object.get(lib.PDFName.of('Type'))) === '/Sig');
    });
    if (signed) throw new Error('此 PDF 包含数字签名，请使用未签名的副本压缩');
    if (!source.getPageCount()) throw new Error('PDF 没有可处理的页面');
    var output = source;
    if (options.mode === 'scan') {
      // Release the structural parser before rendering pages sequentially on phones.
      source = null;
      output = await lib.PDFDocument.create();
      var pdfjs = await renderer();
      var task = pdfjs.getDocument({
        data: bytes, isEvalSupported: false,
        cMapUrl: new URL('vendor/pdfjs-4.10.38/cmaps/', base).href, cMapPacked: true,
        standardFontDataUrl: new URL('vendor/pdfjs-4.10.38/standard_fonts/', base).href
      });
      var canvas = document.createElement('canvas');
      try {
        var doc = await task.promise;
        for (var n = 1; n <= doc.numPages; n++) {
          progress('正在压缩第 ' + n + ' / ' + doc.numPages + ' 页');
          var page = await doc.getPage(n);
          var original = page.getViewport({ scale: 1 });
          // Keep the original physical page dimensions and rotation. Bound canvas memory.
          var dpi = Math.min(180, Math.max(72, Number(options.dpi) || 120));
          var scale = Math.min(dpi / 72, 4096 / Math.max(original.width, original.height),
            Math.sqrt(4000000 / (original.width * original.height)));
          var viewport = page.getViewport({ scale: scale });
          canvas.width = Math.max(1, Math.ceil(viewport.width));
          canvas.height = Math.max(1, Math.ceil(viewport.height));
          await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport,
            background: '#ffffff', intent: 'print' }).promise;
          var quality = Math.min(0.95, Math.max(0.3, Number(options.quality) / 100 || 0.72));
          var blob = await jpeg(canvas, quality);
          var image = await output.embedJpg(await blob.arrayBuffer());
          var next = output.addPage([original.width, original.height]);
          next.drawImage(image, { x: 0, y: 0, width: original.width, height: original.height });
          page.cleanup();
          canvas.width = canvas.height = 1;
          await new Promise(function (resolve) { setTimeout(resolve, 0); });
        }
      } finally {
        canvas.width = canvas.height = 1;
        await task.destroy();
      }
    }
    progress('正在生成 PDF…');
    var result = new Blob([await output.save({ useObjectStreams: true, objectsPerTick: 25, updateFieldAppearances: false })], { type: 'application/pdf' });
    var unchanged = result.size >= file.size;
    return {
      blob: unchanged ? new Blob([file], { type: 'application/pdf' }) : result,
      before: file.size,
      name: file.name.replace(/\.pdf$/i, '') + (unchanged ? '-原文件.pdf' : '-compressed.pdf'),
      note: unchanged ? '已是较小体积，保留原文件' : ''
    };
  }
  window.PdfCompressor = { compress: compress };
})();
