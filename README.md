# 极光圣诞树

一棵可以挂上照片、视频和祝福的互动粒子圣诞树。拖动树身，能从不同角度看树、照片和环绕一整圈的极光。

[打开升级版](https://aurora-xmas.pages.dev/)

## 玩法

- **看圣诞树点亮**。光点沿树身螺旋上升，到达树顶的瞬间，顶灯亮起并爆开。彩灯与照片随后从上往下依次出现。左下角依次浮现 Merry、Christmas 和祝福语，之后可以点击「重新播放动画」再看一次。
- **装饰照片和视频**。照片与视频合计最多 24 份。点开卡片可以写最多 50 字的文案，卡片最多显示 3 行，支持自动换行和手动换行。
- **配上音乐和祝福**。可以使用默认八音盒音乐，也可以换成自己的音乐。照片、视频和音乐合计最多 45 MB。在「更多」中可以编辑标题下方的祝福语。
- **调整配色**。可以选用玫瑰金、松林、霜雪、星梦或香槟主题，也可以自行调整树身、彩灯、点缀和天空的颜色。
- **和树互动**。拖动旋转，滚轮或双指缩放，点树顶的星星洒下金粉。开启摄像头手势后，可以握拳聚合、张开散开、捏住查看照片。手势识别在本机完成。
- **送出礼物**。选择「分享文件」，浏览器会把树、文案和导入的媒体打包为一个 HTML 文件，可直接发给收件人。制作和导出礼物都在本机完成，当前版本已关闭新建在线分享链接。

## 从 GitHub 部署到 Cloudflare Pages

将仓库连接到 Cloudflare Pages，生产分支选择 `main`，框架预设选择「无」，构建命令填写 `npm run build`，输出目录填写 `public`，根目录留空。之后向 `main` 提交更新，Pages 会自动构建并发布。

本仓库的 `wrangler.toml` 为历史分享链接保留了 KV 绑定。部署到其他 Cloudflare 账户时，需要将其中的命名空间 ID 换成自己账户的 KV ID；日常导出礼物文件不使用 KV。

## 本地构建

在仓库根目录运行：

```sh
npm ci
npm run build
```

构建后的网页入口是 `public/index.html`，可独立打开的完整版本是 `public/offline.html`。运行 `npm run dev` 可在本地预览 Pages 站点。

## 原作与第三方资源

本版本基于十月（Octy-10）的开源项目 [xmas](https://github.com/Octy-10/xmas) 改进，调整了环绕极光、点灯动画、照片排版与礼物文件导出流程。原项目代码采用 [MIT 许可证](LICENSE)。

按原项目列出的资源授权：

- [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 的 WebAssembly 组件与 Hand Landmarker 手势模型沿用 Apache License 2.0。
- [Long Cang](https://fonts.google.com/specimen/Long+Cang)、[Pinyon Script](https://fonts.google.com/specimen/Pinyon+Script)、[Archivo](https://fonts.google.com/specimen/Archivo) 和 [Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC) 字体子集沿用 SIL Open Font License 1.1。
