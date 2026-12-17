# TL

打开完整的专用链接，输入访问密码。解锁后填写姓名和联系信息，选择微信或 WhatsApp 二维码，点击「下载名片 PNG」。二维码图片支持 PNG、JPG 和 WebP，单张不超过 10 MB。未提供个人码时可根据官网生成网站码。

- 名片为 2000 × 2240 像素双面合图。使用前请扫码核对。
- 解锁需要完整专用链接和密码。两者共同参与模板解密，密码不会附在链接中。请分开保管，勿提交到仓库或问题报告。
- 页面不记住密码，不再自动读取本地旧模板。刷新页面或点击「锁定名片」后需要重新解锁。
- 旧版书签访问当前页面也要输入密码。已保存的历史版本、离线文件和导出图片不受新密码控制。
- 姓名、联系信息和个人二维码仅供本次制作使用。下载的文件会包含填写的信息。

## 运行

静态页面。使用支持 Web Crypto、Canvas 和 WebP 的现代浏览器，在 HTTPS 或 localhost 上运行。无需外部 CDN。

- vendor/qrcode.js 使用 qrcode-generator 2.0.4，附 MIT 许可。
- vendor/jsQR.js 使用 jsQR 1.4.0，附 Apache 2.0 许可。
- vendor/montserrat.css 内嵌 Montserrat 拉丁字形，附 SIL Open Font License 1.1。
