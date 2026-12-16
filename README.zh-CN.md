<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo.svg" width="112" height="112" alt="Code Scroll logo">
</picture>

<h1>Code Scroll</h1>

<p><b>Oh, just another——又一个 OpenIDEA 代码缩略图。</b></p>

<p>
  <a href="README.md">English</a> · 简体中文 · <a href="README.tr.md">Türkçe</a> · <a href="README.ru.md">Русский</a> · <a href="README.ja.md">日本語</a>
</p>

<p>
  <a href="https://github.com/oh-just-another/code-scroll-openidea/releases/latest"><img src="https://img.shields.io/github/v/release/oh-just-another/code-scroll-openidea?label=version" alt="Version"></a>
  <a href="https://github.com/oh-just-another/code-scroll-openidea/actions/workflows/verify.yml"><img src="https://github.com/oh-just-another/code-scroll-openidea/actions/workflows/verify.yml/badge.svg" alt="Verify Plugin"></a>
  <img src="https://img.shields.io/badge/OpenIDEA-0.1.58%2B-4E8CFF" alt="OpenIDEA 0.1.58+">
  <img src="https://img.shields.io/badge/plugin%20API-1.21%2B-4E8CFF" alt="Plugin API 1.21+">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-111111" alt="MIT License"></a>
</p>

<p>
  <a href="#安装">安装</a> ·
  <a href="#使用缩略图">使用缩略图</a> ·
  <a href="#设置">设置</a> ·
  <a href="#构建">构建</a>
</p>

</div>

Code Scroll 为 [OpenIDEA](https://github.com/l0ng-ai/openidea) 的编辑器添加缩略图。它在代码旁以编辑器的语法颜色显示整个文件，在其上标出问题、改动和选区，为 TODO 注释、region、声明和 Markdown 标题显示标签，并可通过拖动标示当前位置的框来滚动。支持 OpenIDEA 0.1.58 及更高版本。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot-light.png" alt="TypeScript 文件旁的 Code Scroll 缩略图及其可见区域框">
</picture>

Code Scroll 也提供 JetBrains IDE 版本，可在[JetBrains Marketplace](https://plugins.jetbrains.com/plugin/35118-code-scroll) 获取（[源代码](https://github.com/oh-just-another/code-scroll)）。本仓库是 OpenIDEA 版本，基于 OpenIDEA 的插件 API 编写。

## 安装

打开 **设置 › 插件 › 插件市场**，搜索 **Code Scroll** 并点击 **安装**。本插件已收录于[OpenIDEA 插件注册表](https://github.com/l0ng-ai/openidea-plugins)，因此有新版本时 OpenIDEA 会提示更新。

如需手动安装插件包，请从 [Releases](https://github.com/oh-just-another/code-scroll-openidea/releases) 下载 `.oiplugin`文件，打开 **设置 › 插件**，点击齿轮图标并选择 **从插件包文件安装…**。

安装时，OpenIDEA 会请求授予两项低风险权限：

- **editor.read**：缩略图读取编辑器所显示文件的文本、颜色、问题、折叠、选区和 VCS 改动，用于绘制。
- **events**：Code Scroll 接收设置变更通知，使已打开的缩略图立即应用新设置。

Code Scroll 是基于 MIT 许可证的免费开源软件。它没有网络、进程或文件系统访问权限，不收集任何数据，也从不联网。

## 使用缩略图

拖动可见区域框即可滚动编辑器。在缩略图的其他位置按下鼠标时，框会跳到该处，光标移到对应行，按住鼠标期间框会持续跟随指针。按住 **Shift** 点击可选中到该行；在缩略图上滚动鼠标滚轮，效果与在编辑器中相同。

将指针停留在缩略图上，会在旁边的卡片中显示指针下方的代码。

<img src="docs/preview-dark.png" alt="Markdown 文件缩略图旁的代码预览，缩略图上标出了文件的标题">

右键点击缩略图可选择 **隐藏缩略图** 和 **设置…**。缩略图角落的 × 按钮和 **Code Scroll：显示或隐藏缩略图** 操作会在所有编辑器中隐藏或显示缩略图；**Code Scroll：设置** 用于打开其设置。这两个操作都可以在随处搜索中找到，并可在 **设置 › 按键映射** 中为其分配快捷键。

缩略图跟随编辑器的布局：折叠的代码不占空间，软换行的行与编辑器中占同样多的行，因此框覆盖的正是你所看到的内容。在 Markdown 文件中，缩略图会为标题显示标签。

## 设置

IDE 界面语言为中文时，设置页、操作和缩略图菜单均以中文显示。

所有设置位于 **设置 › 插件 › Code Scroll**。每个选项下方都有简短说明，设置搜索可按名称找到它们，修改立即生效。

| 设置 | 默认值 | 作用 |
|---|---|---|
| **缩略图** | | |
| 显示缩略图 | 开 | 在每个文本编辑器旁显示缩略图。 |
| 宽度 | 110 px | 缩略图的宽度：60、80、110、140、180 或 220 px。 |
| 缩放 | 固定行高 | *固定行高*：每行占「行高」像素，长文件随编辑器滚动。*长文件适应高度*：高于缩略图的文件会被压缩以适应。*适应并填满*：每个文件都填满缩略图的高度。 |
| 行高 | 3 px | 每行在缩略图上的高度，范围 1 到 8。 |
| 跟随折叠与软换行 | 开 | 折叠的代码不占空间，软换行的行与编辑器中占同样多的行。关闭时每行只占一行。 |
| 文本样式 | 简洁 | *简洁*：笔画均匀，行间留有间隙。*精确*：笔画贴合字母形状，大写字母、上伸部和下伸部都能分辨出来。 |
| 语法着色 | 开 | 按编辑器的方式为文本着色。关闭时缩略图只用一种颜色。 |
| 文本强度 | 70% | 文本相对背景的醒目程度，范围 20% 到 100%。 |
| 显示文本的最大行数 | 1,000,000 | 更长的文件显示不含文本的缩略图：只有可见区域框、问题和改动。 |
| 不显示文本的扩展名 | `ipynb` | 缩略图不显示文本的文件扩展名，用逗号分隔。 |
| **导航** | | |
| 点击缩略图 | 按下时跳转 | *按下时跳转*：可见区域框移到指针处，按住鼠标期间持续跟随指针。*松开时跳转*。*不执行操作*：只有拖动可见区域框和滚轮会滚动编辑器。 |
| 点击移动光标 | 开 | 像在编辑器中点击一样，把光标放到所点击的行。 |
| 光标放在指针所在列 | 关 | 把光标放在指针下方的列，而不是行首。 |
| 隐藏按钮 | 开 | 指针悬停在缩略图上时，在其角落显示 × 按钮。 |
| **预览** | | |
| 悬停代码预览 | 开 | 在缩略图旁显示指针下方的代码。 |
| 预览行数 | 15 | 预览显示的代码行数，范围 5 到 41。 |
| 预览宽度 | 520 px | 预览的宽度，范围 240 到 760 px。 |
| 预览延迟 | 250 ms | 指针停留多久后显示预览，范围 0 到 2000 ms。 |
| **标记** | | |
| 错误 | 开 | 在右边缘标记错误。 |
| 警告 | 开 | 标记警告。 |
| 弱警告 | 关 | 标记弱警告。 |
| 整行标记问题 | 关 | 为有问题的行整行着色，而不是在右边缘标记。 |
| VCS 改动 | 开 | 在左边缘以编辑器装订区的颜色标记新增、修改和删除的行。 |
| 选区与光标所在行 | 开 | 标记选中的行和光标所在行。 |
| 选中文本的出现位置 | 开 | 标记包含选中文本的每一行（单行内 2 到 200 个字符）。 |
| **标签** | | |
| 注释标记 | 开 | 为含有下列词语的注释和 Markdown 标题显示标签。 |
| 标记词 | `TODO,FIXME,MARK,region` | 使注释成为标签的词语。大写的词只匹配大写。`region` 和 `MARK` 只在注释开头时生效。 |
| 标记模式 | 空 | 自定义的注释标签模式，最多 256 个字符：支持字面量、字符类和一个量词，不支持分组和多选分支。 |
| 声明 | 开 | 为类、结构体、接口和枚举，以及下面两个过滤条件选中的函数显示标签。 |
| 按名称选择函数 | 空 | 要显示标签的函数，用逗号分隔。`*` 匹配任意文本，`?` 匹配一个字符。留空时不为函数显示标签。 |
| 按注解选择函数 | 空 | 只为带有这些注解的函数显示标签。留空时不限注解。 |
| 标签大小 | 10 | 标签的字号，范围 6 到 20。 |
| **颜色** | | |
| 自定义颜色 | 关 | 关闭时所有颜色跟随 IDE 主题。开启时使用下列颜色。 |
| 可见区域 | 主题 | 标示文件可见部分的框的填充色。 |
| 可见区域边框 | 主题 | 框的边框颜色。 |
| 选区 | 主题 | 选中行及选中文本出现位置的标记颜色。 |
| 光标所在行 | 主题 | 光标所在行的标记颜色。 |
| 注释标签 | 主题 | TODO、region 等注释标签的颜色。 |
| 声明标签 | 主题 | 类和函数标签的颜色。 |
| 可见区域不透明度 | 15% | 框填充色的不透明度。指针悬停或拖动时框会变亮。 |
| 边框不透明度 | 45% | 框的边框的不透明度。 |
| 边框宽度 | 0 px | 边框的粗细，范围 0 到 8。为 0 时框没有边框。 |
| **性能** | | |
| 输入后的重绘延迟 | 120 ms | 输入后缩略图等待多久才重新绘制文本，范围 50 到 2000 ms。 |

## 已知限制

OpenIDEA 的插件 API 目前还不允许插件实现以下功能：

- **拖动调整缩略图宽度**：面板宽度由插件清单固定，因此宽度作为一项设置提供。
- **在缩略图上显示书签、断点和搜索结果**：API 不提供这些信息。
- **软换行的断行位置**：API 只告知一行占多少行，而不告知在何处断开，因此该行的文本会平均分配到其所占的各行。
- **拆分编辑器另一侧的光标**：点击只会移动窗口中活动编辑器的光标；在另一侧点击只会滚动，不移动光标。
- **在 macOS 和 Linux 上精确定位预览**：在这些系统上 OpenIDEA 运行于 WebKit，插件页面无法得知自身在窗口中的位置，因此预览按 OpenIDEA 默认布局中缩略图的位置显示。如果右侧打开了工具窗口，或缩略图位于拆分编辑器的左侧，预览可能偏离缩略图。在 Windows 上可以精确定位。

类和函数标签来自文件文本，而非语言的代码模型，因此不常见的代码排版可能导致标签缺失或出现错误标签。标签只在文件的前 1 MB 中查找。

## 构建

需要 [Bun](https://bun.sh) 1.1 或更高版本，以及带 `rustup` 的 Rust。使用以下命令构建插件：

```sh
bun install
bun run build
```

页面输出到 `web/`，插件代码输出到 `dist/plugin.wasm`；此后该文件夹即为一个 OpenIDEA 插件。如需试用，先运行一次`bun tools/link.ts` 将该文件夹链接到你的 OpenIDEA，之后每次构建后在 **设置 › 插件 › 已安装** 中 Code Scroll 的页面上点击**从磁盘重新加载**。已打开的编辑器会保留原来的缩略图，直到重新打开项目窗口。

```sh
bun run test         # 页面和插件代码的单元测试
bun run check        # openidea-plugin check，与安装插件时的检查相同
bun run e2e          # 在 OpenIDEA 工作台中运行的端到端测试，分别使用 WebKit 和 Chromium
bun run verify       # 全部执行：构建、类型、测试、检查、端到端
bun run bench        # 在生成的文件上测量缩略图绘制、标签和搜索的耗时
```

端到端测试需要 OpenIDEA 的检出副本：`OPENIDEA_DIR` 指向已有副本，或由 `OPENIDEA_REF` 克隆某个标签或分支。`bun tools/screenshots.ts` 会在 OpenIDEA 的开发构建中重新截取上方的图片。

## 许可证

Code Scroll 基于 [MIT 许可证](LICENSE) 发布。插件链接了 OpenIDEA 插件 SDK，该 SDK 采用 Apache License 2.0 许可；[NOTICE](NOTICE) 列出了安装包中的第三方代码及其许可证。

问题反馈请提交到 [GitHub issues](https://github.com/oh-just-another/code-scroll-openidea/issues) 或发送邮件至 [rustam@n69.in](mailto:rustam@n69.in)。
