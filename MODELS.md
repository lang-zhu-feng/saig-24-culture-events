# 本地规则、数据和组件

本工程不使用本地或在线大模型，不需要 API 密钥、模型权重、GPU 或模型安装目录。没有权重下载项。离线规则由 validation08.py 识别速写、摄影或走读，app.py 生成时段与文案，ledger.py 汇总。海报以本地字体和几何图形绘制，沿用题面要求的可见 AI生成 与 AIGC 元数据标识。

| 组件 | 用途与许可 | 官方来源 |
|---|---|---|
| CPython 3.14.5、SQLite 3.50.4 | 实测解释器与内置数据库。PSF License 与 SQLite 公有领域 | https://www.python.org/downloads/ 、https://sqlite.org/copyright.html |
| Pillow 12.2.0 | 绘制 PNG，HPND | https://pypi.org/project/pillow/12.2.0/ |
| python-qrcode 8.2 | 二维码，BSD，原许可随 vendor/qrcode-8.2.dist-info 附带 | https://pypi.org/project/qrcode/8.2/ |
| OpenStreetMap 地图快照 | ODbL 1.0，详见地图来源08.md，web08/streets.json.gz | https://www.openstreetmap.org/copyright |

运行依赖安装到项目 .venv，见 README.md。没有安装 Pillow 时请补装 requirements.txt。Windows 微软雅黑字体由操作系统提供，不在项目中分发。地图加载失败仍可使用文字地址。只有参加人主动打开高德地图 URI 时才跳转查看公开集合点，未集成在线 SDK，URI 无固定模型版本。官方说明 https://lbs.amap.com/api/uri-api/summary 。定位由浏览器提供，不把设备坐标发给业务服务。

扩展测试使用 Node.js 24、Playwright 1.62.1（Apache-2.0，https://playwright.dev/）和本机 Edge。历史扫码解码测试使用 zxing-cpp 2.3.0（Apache-2.0，https://pypi.org/project/zxing-cpp/2.3.0/）。FFmpeg 9.0.2 仅用于录制及解码核对，不随应用分发，不是启动依赖。许可按具体构建，见 https://ffmpeg.org/legal.html 。
