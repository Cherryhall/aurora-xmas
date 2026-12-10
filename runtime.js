// 礼物的分享与读取。由 scripts/build.mjs 内联进页面末尾，先于树的脚本运行
(() => {
  // Keep the public maker's drafts separate from previously opened gifts.
  const isMaker = !document.getElementById('xmas-gift') && !new URLSearchParams(location.search).get('g');
  const DB = isMaker ? 'xmas-tree-maker' : 'xmas-tree';
  globalThis.__xmasStorageName = DB;
  const defaultGreeting = isMaker ? '小红书：圣诞树先生' : '';
  const PHOTOS = 'photos';
  const MUSIC = 'music';
  const musicAutoplayAt = performance.now() + 3000;
  const TRACK = 'track';
  const GIFT = 'xmas-gift';
  const SETTINGS = 'xmas-gift-settings';
  const GREETING = isMaker ? 'xmas-maker-greeting' : 'xmas-greeting';
  const GREETING_LIMIT = 30;
  const THEME = 'xmas-theme';
  const PALETTE = 'xmas-palette';
  const CAMERA_COLOR = 'xmas-camera-color';
  const RUNTIME = '<script id="xmas-gift-runtime">';
  const MEDIA_LIMIT = 45_000_000;
  globalThis.__xmasMediaLimit = MEDIA_LIMIT;
  const online = location.protocol === 'https:' || location.protocol === 'http:';
  // 本地单文件：页面脚本还没跑，这时的 DOM 就是原始文件，分享文件时以它为底
  // 网页版拆开加载，分享文件时取得轻量礼物模板
  const source = online ? null : '<!DOCTYPE html>' + document.documentElement.outerHTML;
  async function fetchTemplateParts(paths) {
    const parts = new Array(paths.length);
    let next = 0;
    let completed = 0;

    async function downloadParts() {
      while (next < paths.length) {
        const index = next++;
        for (let attempt = 0; attempt < 2; attempt++) {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 20000);
          try {
            const response = await fetch(paths[index], {
              signal: controller.signal,
              cache: attempt ? 'reload' : 'default',
            });
            if (!response.ok) throw new Error('模板请求返回 HTTP ' + response.status);
            parts[index] = await response.arrayBuffer();
            completed++;
            note('正在下载礼物模板，已完成 ' + completed + '/' + paths.length + ' 片', true);
            break;
          } catch (error) {
            if (attempt) {
              if (controller.signal.aborted) throw new Error('礼物模板下载超时（已完成 ' + completed + '/' + paths.length + ' 片）');
              throw error;
            }
          } finally {
            clearTimeout(timeout);
          }
        }
      }
    }

    const results = await Promise.allSettled(Array.from({ length: Math.min(4, paths.length) }, downloadParts));
    const failure = results.find((result) => result.status === 'rejected');
    if (failure) throw failure.reason;
    const decoder = new TextDecoder();
    return parts.map((part) => decoder.decode(part, { stream: true })).join('') + decoder.decode();
  }

  const offline = async () => {
    const manifest = document.querySelector('meta[name="xmas-gift-template-parts"]')?.content;
    if (manifest) return fetchTemplateParts(manifest.split(','));

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      let timeout;
      const resetTimeout = () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => controller.abort(), 20000);
      };
      resetTimeout();
      try {
        const response = await fetch('/gift-template.html', {
          signal: controller.signal,
          cache: attempt ? 'reload' : 'default',
        });
        if (!response.ok) throw new Error('模板请求返回 HTTP ' + response.status);
        if (!response.body?.getReader) return await response.text();

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        const chunks = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          resetTimeout();
          received += value.byteLength;
          chunks.push(decoder.decode(value, { stream: true }));
          note('正在下载礼物模板，已接收 ' + (received / 1000000).toFixed(1) + ' MB', true);
        }
        chunks.push(decoder.decode());
        return chunks.join('');
      } catch (error) {
        if (attempt) {
          if (controller.signal.aborted) throw new Error('礼物模板下载超时，请换个网络后重试');
          throw new Error(error.message || '无法下载礼物模板');
        }
        note('模板下载中断，正在重试一次', true);
      } finally {
        clearTimeout(timeout);
      }
    }
  };

  const open = () =>
    new Promise((ok, fail) => {
      const request = indexedDB.open(DB, 2);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PHOTOS)) db.createObjectStore(PHOTOS, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(MUSIC)) db.createObjectStore(MUSIC);
      };
      request.onsuccess = () => ok(request.result);
      request.onerror = () => fail(request.error);
    });
  const read = (db, store, pick) =>
    new Promise((ok, fail) => {
      const request = pick(db.transaction(store, 'readonly').objectStore(store));
      request.onsuccess = () => ok(request.result);
      request.onerror = () => fail(request.error);
    });
  const encode = (blob) =>
    new Promise((ok, fail) => {
      const reader = new FileReader();
      reader.onload = () => ok({ type: blob.type, data: reader.result.slice(reader.result.indexOf(',') + 1) });
      reader.onerror = () => fail(reader.error);
      reader.readAsDataURL(blob);
    });
  const decode = async ({ type, data }) => {
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(data)
      : Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
    return new Blob([bytes], { type });
  };

  const recall = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const remember = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  };
  /** 祝福语只留一行纯文字，与 lib/gift.js 的校验一致 */
  const tidy = (text) => (typeof text === 'string' ? text.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, GREETING_LIMIT) : '');

  let timer = 0;
  const note = (text, stay = false) => {
    const tree = document.querySelector('xmas-tree');
    const toast = tree?.querySelector('[data-toast]');
    if (!toast) return;
    toast.textContent = text;
    tree.dataset.notice = '';
    clearTimeout(timer);
    if (!stay) timer = setTimeout(() => delete tree.dataset.notice, 2800);
  };

  /** 礼物来自文件里内嵌的一份，或者链接上的 ?g= 编号 */
  async function incoming() {
    const embedded = document.getElementById(GIFT);
    if (embedded) return JSON.parse(embedded.textContent);
    const id = online && new URLSearchParams(location.search).get('g');
    if (!id) return null;
    const response = await fetch('/api/share/' + encodeURIComponent(id));
    if (response.status === 404) {
      note('这份礼物已经过期了');
      return null;
    }
    if (!response.ok) throw new Error('礼物读取失败 ' + response.status);
    return response.json();
  }

  // 第一次打开一份礼物时，先把照片、音乐和祝福语放进这台浏览器，树再去读；之后的改动归对方自己
  // 只还原送礼人的音乐开关，散成星河之类的状态不同步，每个人第一次打开都看默认的出场
  // 送礼人的设置记在本地，再打开同一份礼物不用重新下载也能还原
  const settled = (gift) => {
    const settings = { music: gift.settings?.music === true, customTrack: Boolean(gift.track) };
    remember(SETTINGS, JSON.stringify(settings));
    return settings;
  };
  const ready = (async () => {
    const id = document.getElementById(GIFT) ? null : online && new URLSearchParams(location.search).get('g');
    if (id && recall(GIFT) === id) return JSON.parse(recall(SETTINGS) ?? 'null');
    const gift = await incoming();
    if (!gift) return null;
    if (recall(GIFT) === gift.id) return settled(gift);
    const photos = await Promise.all(gift.items.map(async (item) => ({ ...item, blob: await decode(item.blob) })));
    const music = gift.track && (await decode(gift.track));
    const db = await open();
    try {
      const tx = db.transaction([PHOTOS, MUSIC], 'readwrite');
      const shelf = tx.objectStore(PHOTOS);
      shelf.clear();
      for (const photo of photos) shelf.put(photo);
      if (music) tx.objectStore(MUSIC).put(music, TRACK);
      else tx.objectStore(MUSIC).delete(TRACK);
      await new Promise((ok, fail) => {
        tx.oncomplete = ok;
        tx.onerror = tx.onabort = () => fail(tx.error);
      });
    } finally {
      db.close();
    }
    remember(GREETING, tidy(gift.greeting));
    remember(THEME, gift.theme ?? '');
    remember(PALETTE, gift.palette ?? '');
    remember(GIFT, gift.id);
    return settled(gift);
  })().catch((error) => {
    console.error('礼物没能挂上树', error);
    note('礼物没能打开，刷新再试一次');
    return null;
  });
  globalThis.__xmasGiftReady = ready;

  const tree = document.querySelector('xmas-tree');
  const button = (action) => tree?.querySelector('[data-action="' + action + '"]');
  const pressed = (action) => button(action)?.getAttribute('aria-pressed') === 'true';
  const treeReady = () =>
    new Promise((ok) => {
      if (!tree) return;
      const check = () => 'ready' in tree.dataset && (watch.disconnect(), ok());
      const watch = new MutationObserver(check);
      watch.observe(tree, { attributes: true, attributeFilter: ['data-ready'] });
      check();
    });

  /** 自选音乐延迟播放，受浏览器限制时等收件人互动。 */
  async function restore(settings) {
    await treeReady();
    if (!settings.music && !settings.customTrack) return;
    if (settings.customTrack) {
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, musicAutoplayAt - performance.now())));
      if (!pressed('music')) {
        const started = await Promise.race([
          tree.startGiftMusic(),
          new Promise((resolve) => setTimeout(() => resolve(false), 350)),
        ]);
        if (started) return;
      }
    }
    if (pressed('music')) return;
    note('点一下屏幕播放音乐', true);
    const events = ['pointerup', 'keydown'];
    const play = (event) => {
      for (const type of events) removeEventListener(type, play, true);
      delete tree.dataset.notice;
      // 对方点的正好是音乐相关的按钮，就照对方的意思来
      if (event.target instanceof Element && event.target.closest('[data-action="music"], [data-action="track"], [data-action="default-track"]')) return;
      if (!pressed('music')) button('music')?.click();
    };
    for (const type of events) addEventListener(type, play, true);
  }
  ready.then((settings) => settings && restore(settings));

  // 祝福语：显示在标题下面，从「更多」里打开底部的输入框来写，边写边显示
  const greeting = tree?.querySelector('[data-greeting]');
  const greetingInput = tree?.querySelector('[data-greeting-input]');
  const showGreeting = (text) => {
    if (!greeting) return;
    greeting.textContent = text;
    greeting.hidden = !text;
  };
  ready.then(() => showGreeting(tidy(recall(GREETING) ?? defaultGreeting)));
  const writing = (open) => {
    if (!tree || !greetingInput) return;
    tree.toggleAttribute('data-writing', open);
    if (!open) return greetingInput.blur();
    tree.querySelector('[popover]:popover-open')?.hidePopover();
    greetingInput.value = tidy(recall(GREETING) ?? defaultGreeting);
    greetingInput.focus();
  };
  greetingInput?.addEventListener('input', () => {
    const text = tidy(greetingInput.value);
    remember(GREETING, text);
    // 正在写的字直接出现，不再等出场动画
    if (greeting) greeting.dataset.live = '';
    showGreeting(text);
  });
  greetingInput?.addEventListener('keydown', (event) => (event.key === 'Enter' || event.key === 'Escape') && writing(false));

  // 主题：五套预设或自定义。自定义只挑树、灯光、点缀、天空四个主色，整套配色由树的脚本推出来
  // 选择记在本地，打开礼物时换成送礼人的那套；树和界面按 data-theme 与 data-palette 换色
  const HEX = /^#[0-9a-f]{6}$/i;
  const picks = [...(tree?.querySelectorAll('[data-theme-pick]') ?? [])];
  const tones = [...(tree?.querySelectorAll('[data-tone]') ?? [])];
  const custom = picks.find((pick) => pick.dataset.themePick === 'custom');
  const themes = picks.map((pick) => pick.dataset.themePick);
  const validPalette = (text) => {
    const colors = String(text ?? '').split(',');
    return colors.length === tones.length && colors.every((color) => HEX.test(color)) ? colors.join(',') : null;
  };
  const keysOf = (id) => picks.find((pick) => pick.dataset.themePick === id)?.dataset.keys;
  const useTheme = (id, palette) => {
    if (!tree || !themes.length) return;
    let theme = themes.includes(id) ? id : themes[0];
    const colors = theme === 'custom' ? validPalette(palette) : null;
    if (theme === 'custom' && !colors) theme = themes[0];
    tree.dataset.theme = theme;
    if (colors) tree.dataset.palette = colors;
    else delete tree.dataset.palette;
    for (const pick of picks) pick.setAttribute('aria-pressed', String(pick.dataset.themePick === theme));
    // 取色器只在选中自定义时展开，上次自定义过就接着改，没有就从眼前这套开始
    const shown = (colors ?? keysOf(theme) ?? '').split(',');
    tones.forEach((tone, index) => shown[index] && (tone.value = shown[index]));
    const swatch = validPalette(recall(PALETTE)) ?? colors;
    if (custom && swatch) swatch.split(',').forEach((color, index) => custom.style.setProperty('--c' + index, color));
  };
  const savedTheme = () => useTheme(recall(THEME), recall(PALETTE));
  savedTheme();
  ready.then(savedTheme);
  const choose = (id, palette) => {
    remember(THEME, id);
    if (palette) remember(PALETTE, palette);
    useTheme(id, palette);
  };
  for (const pick of picks)
    pick.addEventListener('click', () => {
      const id = pick.dataset.themePick;
      if (id !== 'custom') return choose(id);
      choose('custom', validPalette(recall(PALETTE)) ?? keysOf(tree.dataset.theme) ?? keysOf(themes[0]));
    });
  for (const tone of tones) tone.addEventListener('input', () => choose('custom', tones.map((t) => t.value).join(',')));

  // 调主题时只留配色面板，其他界面藏起来；点完成或按 Esc 回去。面板开关都会触发 toggle，状态只在这里同步
  const panel = tree?.querySelector('.theme-panel');
  const theming = (on) => {
    if (!panel || panel.matches(':popover-open') === on) return;
    if (on) tree.querySelector('#xmas-settings:popover-open')?.hidePopover();
    on ? panel.showPopover() : panel.hidePopover();
  };
  panel?.addEventListener('toggle', (event) => tree.toggleAttribute('data-theming', event.newState === 'open'));
  tree?.querySelector('[data-theme-open]')?.addEventListener('click', () => theming(true));
  panel?.querySelector('[data-theme-done]')?.addEventListener('click', () => theming(false));
  document.addEventListener('keydown', (event) => event.key === 'Escape' && theming(false));

  // 摄像头画面默认黑白，小窗右下角的圆点切换彩色；只是显示效果，识别始终用原始画面。选择记在本地，不随礼物分享
  const cameraColor = tree?.querySelector('[data-lens-color]');
  const useCameraColor = (on) => {
    tree.toggleAttribute('data-camera-color', on);
    cameraColor.setAttribute('aria-pressed', String(on));
  };
  if (cameraColor) {
    useCameraColor(recall(CAMERA_COLOR) === '1');
    cameraColor.addEventListener('click', () => {
      const on = !tree.hasAttribute('data-camera-color');
      remember(CAMERA_COLOR, on ? '1' : '');
      useCameraColor(on);
    });
  }

  tree?.querySelector('[data-replay-tree]')?.addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    await ready;
    await tree.waitForMedia?.();
    location.reload();
  });

  /** 把树上的照片、视频、字、音乐、祝福语、主题和音乐开关打包成礼物；什么都没有返回 null */
  async function pack() {
    await globalThis.__xmasGiftReady;
    await tree?.waitForMedia?.();
    const db = await open();
    let photos, music;
    try {
      [photos, music] = await Promise.all([read(db, PHOTOS, (s) => s.getAll()), read(db, MUSIC, (s) => s.get(TRACK))]);
    } finally {
      db.close();
    }
    const greeting = tidy(recall(GREETING) ?? defaultGreeting);

    return { photos, music, greeting, theme: tree?.dataset.theme, palette: tree?.dataset.palette, settings: { music: pressed('music') } };
  }

  const htmlJSON = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

  async function makeGiftBlob(base, gift) {
    const at = base.indexOf(RUNTIME);
    if (at < 0) throw new Error('礼物模板不完整');
    const { photos, music, ...settings } = gift;
    const metadata = htmlJSON(settings);
    const parts = [
      base.slice(0, at),
      '<script type="application/json" id="' + GIFT + '">',
      metadata.slice(0, -1), ',"items":[',
    ];
    for (const [index, { id, kind, caption, added, blob }] of photos.entries()) {
      if (index) parts.push(',');
      const item = { id, kind: kind ?? 'photo', caption, added, blob: await encode(blob) };
      parts.push(new Blob([htmlJSON(item)]));
    }
    parts.push('],"track":', music ? new Blob([htmlJSON(await encode(music))]) : 'null');
    parts.push('}<\/script>', base.slice(at));
    return new Blob(parts, { type: 'text/html' });
  }

  let closeGiftDownload = () => {};

  async function exportFile() {
    note('正在读取照片和音乐', true);
    const gift = await pack().catch(() => { throw new Error('无法读取本地素材'); });
    gift.id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    note('正在读取礼物模板', true);
    const template = source ?? (await offline()).replaceAll('__XMAS_GIFT_' + 'ASSET_ORIGIN__/assets/', location.origin + '/assets/');
    const base = template.replace(/<script type="application\/json" id="xmas-gift">[^<]*<\/script>/, '');
    note('正在打包这棵树', true);
    const file = await makeGiftBlob(base, gift);
    closeGiftDownload();
    const fileName = 'merry-christmas-' + new Date().getFullYear() + '-礼物.html';
    const url = URL.createObjectURL(file);
    const panel = document.createElement('section');
    panel.setAttribute('aria-label', '导出圣诞树礼物');
    panel.style.cssText = 'position:fixed;z-index:2147483647;bottom:max(24px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:min(88vw,380px);padding:16px;box-sizing:border-box;background:#17182a;color:#fff;border:1px solid #81768c;border-radius:14px;font:16px/1.5 system-ui,sans-serif';
    const message = document.createElement('p');
    message.textContent = '礼物已生成。下载后，可以在「文件」里找到 HTML，再作为附件发给朋友。';
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.textContent = '下载礼物 HTML';
    link.style.cssText = 'display:inline-block;padding:8px 12px;background:#f1ddb3;color:#221b20;border-radius:8px';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '关闭';
    close.style.cssText = 'margin-inline-start:12px;padding:8px';
    close.addEventListener('click', () => closeGiftDownload());
    panel.append(message, link, close);
    document.body.append(panel);
    closeGiftDownload = () => {
      panel.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      closeGiftDownload = () => {};
    };
    if (tree) delete tree.dataset.notice;
    link.focus();
  }

  let busy = false;
  const run = (task) => async () => {
    if (busy) return;
    busy = true;
    try {
      await task();
    } catch (error) {
      console.error(error);
      note('打包失败：' + (error?.message || '请重试'), true);
    } finally {
      busy = false;
    }
  };
  const actions = { export: run(exportFile), greeting: () => writing(true), 'greeting-done': () => writing(false) };

  document.addEventListener('click', (event) => {
    const button = event.target instanceof Element && event.target.closest('[data-action="export"], [data-action="greeting"], [data-action="greeting-done"]');
    if (button) actions[button.dataset.action]();
  });
})();
