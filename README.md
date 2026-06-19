# Codex Desktop 背景补丁

给 Windows 版 Codex Desktop 添加自定义本地背景图。

这个项目**不会修改** `C:\Program Files\WindowsApps` 里的原始 Codex 文件。安装脚本会把已安装的 Codex 复制到本项目的 `build/Codex-patched-app`，只修改这份本地副本，然后把桌面上的 `Codex.lnk` 快捷方式切换到 patched 版。还原脚本会把桌面快捷方式恢复回原版。

## 效果

- 给 Codex 主界面加一张全窗口背景图。
- 主内容区变透明，让背景融入界面。
- 侧边栏、输入框、下拉菜单、顶部栏保留可调的半透明深色遮罩，保证文字可读。
- 不碰系统安装目录里的原始 Codex。

## 环境要求

- Windows
- 已安装 Codex Desktop
- 已安装 Node.js，并且命令行里能运行 `node`
- PowerShell 5 或更新版本

## 快速使用

1. 克隆或下载本项目。

2. 把你想用的背景图复制到：

   ```text
   assets/background.png
   ```

3. 复制配置模板：

   ```powershell
   Copy-Item .\config.example.json .\config.json
   ```

4. 运行安装脚本：

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1
   ```

5. 从桌面的 `Codex` 快捷方式启动。

第一次运行会把已安装的 Codex 复制到 `build/Codex-patched-app`，所以会稍微慢一点。

## 还原原版

运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\restore.ps1
```

它会用 `Codex.original-desktop-shortcut.lnk` 恢复原来的桌面快捷方式。

## 替换成自己的背景图

默认配置使用：

```json
"backgroundImage": "assets/background.png"
```

最简单的做法是直接把你的图片命名为 `background.png`，放进 `assets` 文件夹。

如果你想用别的文件名，例如 `my-image.jpg`，修改 `config.json`：

```json
"backgroundImage": "assets/my-image.jpg",
"backgroundAssetName": "custom-codex-background.jpg"
```

然后重新运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1
```

支持的图片格式取决于 Chromium/Electron。一般 PNG、JPG、WebP、AVIF 都可以。

## 调整不透明度和观感

所有外观参数都在 `config.json` 里。

### 背景暗度

背景图上方叠了两层深色渐变遮罩：

```json
"overlay": {
  "leftOpacity": 0.74,
  "centerOpacity": 0.54,
  "rightOpacity": 0.64,
  "topOpacity": 0.46,
  "bottomOpacity": 0.54
}
```

数值越大，背景越暗；数值越小，背景图越明显。

常用调法：

- 觉得背景太抢眼：把这些数值调高。
- 觉得背景太黑：把这些数值调低。
- 只想让中间更亮：降低 `centerOpacity`。
- 左侧文字看不清：提高 `leftOpacity`。

### 顶部栏不透明度

顶部标题栏由这个参数控制：

```json
"titlebarOpacity": 0.18
```

`0.18` 表示 18% 不透明度。按钮和菜单看不清时可以调高，比如 `0.25` 或 `0.32`。

### 侧边栏、输入框和下拉菜单

```json
"surfaces": {
  "sidebarOpacity": 0.66,
  "inputOpacity": 0.82,
  "dropdownOpacity": 0.9,
  "borderOpacity": 0.12
}
```

- `sidebarOpacity`：左侧边栏的深色遮罩强度。
- `inputOpacity`：输入框面板的深色遮罩强度。
- `dropdownOpacity`：菜单和下拉框的深色遮罩强度。
- `borderOpacity`：边框线的不透明度。

输入框太突兀就降低 `inputOpacity`；输入文字不清楚就提高 `inputOpacity`。

### 背景图滤镜

```json
"backgroundSaturation": 0.82,
"backgroundContrast": 0.96,
"backgroundBrightness": 0.9
```

- `backgroundSaturation`：饱和度，越低越灰。
- `backgroundContrast`：对比度。
- `backgroundBrightness`：亮度，越低越暗。

如果背景颜色太艳，降低 `backgroundSaturation`。如果背景太亮，降低 `backgroundBrightness`。

### 背景图裁切和位置

```json
"backgroundPosition": "center",
"backgroundSize": "cover"
```

常用示例：

```json
"backgroundPosition": "center top"
```

```json
"backgroundPosition": "70% center"
```

`cover` 会铺满窗口，可能裁切图片边缘。`contain` 会显示完整图片，但可能留下空白区域。

## 项目结构

```text
assets/
  README.md
scripts/
  install.ps1
  restore.ps1
  patch-codex-asar.js
config.example.json
README.md
LICENSE
.gitignore
```

运行后生成的文件会放到 `build/`，并且已经被 `.gitignore` 忽略。

## 注意事项

- 不要提交 `build/`、`app.asar` 或复制出来的 Codex 程序文件。
- 不要把私人背景图提交到公开仓库，除非你确认可以公开分享。
- 这是非官方 UI 补丁。Codex 更新后，如果 CSS 文件名或界面结构变化，补丁可能需要调整。
- Codex 更新后，重新运行 `scripts/install.ps1`，它会基于新的已安装版本重新生成 patched 版。
- 如果你从开始菜单或任务栏固定的 AppX 图标启动，可能打开的是原版 Codex。请使用安装脚本生成的桌面 `Codex` 快捷方式。
