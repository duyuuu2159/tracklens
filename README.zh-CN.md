> **维护地址已变更。** [查看新版源码和文档](https://github.com/duyuuu2159/duyu-offline/blob/main/apps/tracklens/README.zh-CN.md) · 本仓库保留原有版本与提交记录。

# TrackLens · WAV 分段工作台

[English](README.md) · [格式和算法](docs/model.md) · [窄屏界面](docs/mobile.png) · [导出面板](docs/export.png)

**把一段录音拆成多个 WAV，切点精确到原始音频帧。** 文件不用上传，导出不用重新编码。可以逐段试听、命名，把切点存成很小的 JSON，之后再打开同一段录音继续调整，或用命令行重复导出。

![TrackLens 展示夜市示例的双声道波形、橙色选区、三个分段和两个静音候选](docs/desktop-zh.png)

**指定启动语言。** 团队核对切点时，可指定中文界面，再对照分段项目里的帧编号。链接不包含录音，导出时仍需原始 WAV。 在浏览器地址栏给文件名加 `?lang=zh-CN`（例如 `tracklens.html?lang=zh-CN`）或 `?lang=en`。不带参数时沿用原来的选择方式，打开后仍可切换。

## 一分钟试用

如果拿到的是单文件版，双击 `tracklens.html` 即可。如果拿到源码压缩包，**先全部解压**，保留旁边的 `src` 目录，再用现代浏览器打开 [index.html](index.html)。两种方式都不需要服务器、安装依赖、登录或联网。

1. 点播放。默认示例 *Night Market* 已选中第 5 至第 10 秒。选择 **导出 → 选区音频**，得到正好 120,000 帧的立体声 WAV。
2. 点 **2 个候选**，试听某个静音切点前后各 1 秒。按同行的 **+** 只采用这一处。撤销后选择 **采用 2 个切点**，原有三段就变成五段。
3. 改一个分段名称。在波形上拖动带编号的小旗，或把某段的起点改成 `#239999`。点列表编号选中整段，右侧按钮可单独试听或下载。
4. 选择 **导出 → 全部分段**。ZIP 包含 `track-001.wav` 等音频、[分段清单](examples/tracks.csv) 和 [标记 JSON](examples/markers.tracklens.json)。切分只增加边界，不会剪掉静音或叠加淡入淡出。

**没有自动存档。** 离开前请点 **保存标记**，确认文件已下载，并保留原始录音。下次先打开同一份音频，再点 **导入标记**。JSON 不含音频。示例由[原创曲谱](src/demo.js)在本机合成，可通过 **导出 → 完整音频** 下载。

## 编辑自己的录音

拖入一个 WAV，或点 **打开 WAV**。点波形定位，正反方向拖动都能选区。放大后拖底部缩略图平移，点缩放倍率恢复全览。点击播放时间或选区，可输入 `1:02.500`、`62.5` 秒，或从零开始的帧号。区间**不含终点**，从 `#10` 到 `#11` 只有一帧。

| 快捷键 | 操作 |
| --- | --- |
| 空格 / M / Esc | 播放或暂停 / 在播放头切分 / 取消选区 |
| 波形聚焦时 ← 或 → | 移动 0.1 秒；加 Shift 移动 1 秒，加 Alt 移动 1 帧 |
| 波形聚焦时 Home / End | 跳到开头 / 结尾 |
| + / − | 放大 / 缩小 |
| Ctrl 或 ⌘ + S | 下载标记 JSON |
| Ctrl 或 ⌘ + Z / Shift + Z | 撤销 / 重做标记编辑，保留 64 步 |

点一下波形再用快捷键。输入框保留普通文本编辑行为，按钮聚焦时空格会触发该按钮。编辑分段字段时按 Enter 确认，按 Esc 取消。

### 哪些内容会保留？

- **输入**：不超过 256 MiB 的经典 RIFF/WAVE，单声道或立体声，8–96 kHz，整数 PCM 8/16/24/32 位或有限的 Float32。暂不支持 MP3、RF64、压缩或可扩展 WAV。分析和下载还需额外内存。
- **输出**：按原字节复制音频帧、重建 WAV 文件头，不保留原文件元数据。所以 **完整音频** 也不能代替原文件备份。浏览器试听可能重采样，浮点过载可能被限幅；导出不经过试听链路。
- **静音切分**：约每 20 毫秒比较较响声道的均方根音量，忽略首尾和已经标过的静音。它不会判断说话内容，建议先试听。最多分成 256 段。
- **交换格式**：CSV 保留精确起止帧。[CUE](examples/tracks.cue) 引用原文件名，向下取整到 1/75 秒。若时间戳重复、起点达到 100 分钟、文件名不支持或超过 99 段，则禁用 CUE。

## 命令行与开发

需 Node.js 20 或更高版本。无运行时依赖，在源码目录执行：

```sh
# 创建新示例目录，然后只读分析。
node tools/example.cjs night-market
node tools/render.cjs "night-market/Night Market.wav"

# 使用已保存的三个分段，或自动采用候选并写入另一个新文件。
node tools/render.cjs "night-market/Night Market.wav" --markers night-market/markers.tracklens.json --zip edited.zip
node tools/render.cjs "night-market/Night Market.wav" --auto -36 0.50 --zip automatic.zip

npm test
npm run portable
```

命令行在标准输出打印 JSON。运行 `node tools/render.cjs --help-zh` 查看中文 CLI 帮助（`--help` 为英文）。不加载标记时，示例有 600,000 帧、四处候选和一个尚未切分的完整分段。`--auto 分贝 最短秒数` 在现有切点上追加候选；省略它则只列出建议。只有 `--zip` 才会写文件，且拒绝覆盖。成功退出码为 0，输入、选项或读写错误为 2。安装本地 npm 压缩包后可直接用 `tracklens` 命令，参数相同。

`npm run portable` 在当前目录新建 `tracklens.html`。需要换名字时运行 `node tools/inline.cjs preview.html`，目标文件必须尚不存在。也可在 Node 中使用和界面相同的音频引擎：

```js
const fs = require("node:fs");
const T = require("./src/wave.js");
const audio = T.parse(fs.readFileSync("night-market/Night Market.wav"));
const index = T.analyze(audio);
const cuts = T.gaps(audio, index, -36, 0.5);
console.log(cuts.map(cut => cut.frame));
fs.writeFileSync("first.wav", T.wav(audio, 0, cuts[0].frame), {flag: "wx"});
```

## 复现测试

`npm test` 检查读取 WAV、重组音频字节、时间取整、编辑历史、ZIP 结构、命令行和单文件构建。可选集成测试需要 `playwright-core`、本机 Chromium 系浏览器，以及用于独立读取导出文件的 Python 3.10+。生成单文件版后，以下为 PowerShell 示例：

```powershell
npm install --no-save --package-lock=false playwright-core@1.66.1
$env:BROWSER_EXE = "C:\path\to\browser.exe"
$env:STUDIO_PATH = (Resolve-Path .\tracklens.html).Path
npm run test:browser
python tests/inspect_exports.py dist/qa
npm run test:stress
```

浏览器测试离线运行，测量真实 Web Audio 节点信号、下载文件、模拟触控，并检查中英两种语言在 24 个宽度下的布局。长录音测试临时生成 114 分钟音频，检查 113 处内部静音和 256 个分段。可用 `QA_OUT` 改变下载和截图目录，Python 脚本也应传入该目录。以上为浏览器自动化验证，不等同于手机真机测试。

欢迎贡献。请尽量用小型合成样本复现问题，不要提交个人录音；改动后运行 `npm test`。代码、原创曲谱和示例数据均采用 [MIT](LICENSE) 许可。
