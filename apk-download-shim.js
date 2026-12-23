/* Adaptations APK Android : export natif vers Téléchargements, avec repli local. */
(function () {
  if (window.__badgeMineApkDownloadShim) return;
  window.__badgeMineApkDownloadShim = true;
  var originalClick = HTMLAnchorElement.prototype.click;
  var originalRevokeObjectURL = URL.revokeObjectURL;
  var pendingUrls = {};

  function apkNotify(ok, message) {
    try {
      if (typeof showToast === 'function') { showToast(message, ok ? 'success' : 'error'); return; }
      if (typeof toast === 'function') { toast(message, ok ? 'success' : 'error'); return; }
    } catch (e) {}
    try { alert(message); } catch (e) {}
  }

  function nativeBridge() {
    return window.BadgeMineNative && typeof window.BadgeMineNative.saveToDownloads === 'function' ? window.BadgeMineNative : null;
  }

  function filesystemPlugin() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem &&
      typeof window.Capacitor.Plugins.Filesystem.writeFile === 'function' ? window.Capacitor.Plugins.Filesystem : null;
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var result = String(reader.result || ''), comma = result.indexOf(',');
        resolve(comma >= 0 ? result.substring(comma + 1) : result);
      };
      reader.onerror = function () { reject(reader.error || new Error('Lecture du fichier impossible')); };
      reader.readAsDataURL(blob);
    });
  }

  function sourceToBase64(href) {
    if (href.indexOf('data:') === 0) {
      var comma = href.indexOf(',');
      if (comma >= 0 && href.substring(0, comma).indexOf(';base64') >= 0) return Promise.resolve(href.substring(comma + 1));
    }
    return fetch(href).then(function (response) {
      if (!response.ok && response.status !== 0) throw new Error('Lecture du fichier impossible (' + response.status + ')');
      return response.blob();
    }).then(blobToBase64);
  }

  function tryNative(name, base64) {
    var bridge = nativeBridge();
    if (!bridge) return Promise.resolve({ ok: false, error: 'pont natif indisponible' });
    try {
      return Promise.resolve(bridge.saveToDownloads(name, base64)).then(function (result) {
        if (typeof result === 'string' && result.indexOf('OK:') === 0) return { ok: true, result: result };
        return { ok: false, error: result ? String(result) : 'réponse native vide' };
      }).catch(function (error) { return { ok: false, error: error && error.message ? error.message : String(error) }; });
    } catch (error) {
      return Promise.resolve({ ok: false, error: error && error.message ? error.message : String(error) });
    }
  }

  function filesystemSave(name, base64) {
    var filesystem = filesystemPlugin();
    if (!filesystem) return Promise.reject(new Error('stockage local indisponible'));
    var directory = filesystem.Directory && filesystem.Directory.Documents ? filesystem.Directory.Documents : 'DOCUMENTS';
    return filesystem.writeFile({ path: 'BadgeMinePro/' + name, data: base64, directory: directory, recursive: true });
  }

  function releaseLater(url) {
    if (!url || url.indexOf('blob:') !== 0) return;
    setTimeout(function () {
      if (!pendingUrls[url]) return;
      try { originalRevokeObjectURL(url); } catch (e) {}
      delete pendingUrls[url];
    }, 60000);
  }

  HTMLAnchorElement.prototype.click = function () {
    var anchor = this, href = anchor.href || '', name = anchor.getAttribute('download') || '';
    var isExport = href.indexOf('blob:') === 0 || href.indexOf('data:') === 0;
    if (!name || !isExport || (!nativeBridge() && !filesystemPlugin())) return originalClick.call(anchor);
    if (href.indexOf('blob:') === 0) { pendingUrls[href] = true; releaseLater(href); }
    sourceToBase64(href).then(function (base64) {
      return tryNative(name, base64).then(function (nativeResult) {
        if (nativeResult.ok) {
          apkNotify(true, 'Fichier enregistré : ' + nativeResult.result.substring(3));
          return;
        }
        if (!filesystemPlugin()) throw new Error(nativeResult.error || 'enregistrement Android impossible');
        return filesystemSave(name, base64).then(function (saved) {
          apkNotify(true, 'Fichier enregistré dans les documents de l’application : BadgeMinePro/' + name);
          var uri = saved && saved.uri ? saved.uri : '';
          var share = window.Capacitor.Plugins.Share;
          if (uri && share && typeof share.share === 'function') {
            try { share.share({ title: name, text: 'BadgeMine Pro', url: uri, dialogTitle: 'Ouvrir ou enregistrer' }); } catch (e) {}
          }
        });
      });
    }).catch(function (error) {
      apkNotify(false, 'Échec de l’enregistrement : ' + (error && error.message ? error.message : error));
    });
    return;
  };

  URL.revokeObjectURL = function (url) {
    if (url && pendingUrls[url]) return;
    return originalRevokeObjectURL(url);
  };
})();
