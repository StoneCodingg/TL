# TL

[打开名片生成器](https://stonecodingg.github.io/TL/)

首次使用可点「载入本地模板」，选择团队提供的本地版 HTML 文件。浏览器仅提取模板数据，不执行文件里的脚本。模板会保留在当前浏览器中，可随时点「移除本机模板」。请在可信设备上使用。

填写姓名和联系方式，上传微信或 WhatsApp 二维码，点击「下载名片 PNG」。支持 PNG、JPG 和 WebP，单张最大 10 MB。未提供个人二维码时可根据官网生成网站码。使用前请扫码核对。

通用版导出 2000 × 1120 单面名片，载入双面模板后导出 2000 × 2240 合图。重置或刷新不会保留输入的个人资料和二维码。请勿把本地模板或生成的名片提交到仓库。

## 运行

静态页面，使用支持 Canvas、WebP 和本地字体的现代浏览器。无需构建或外部 CDN。

- vendor/qrcode.js 使用 qrcode-generator 2.0.4，附 MIT 许可。
- vendor/jsQR.js 使用 jsQR 1.4.0，附 Apache 2.0 许可。
- vendor/montserrat.css 内嵌 Montserrat 拉丁字形，附 SIL Open Font License 1.1。
