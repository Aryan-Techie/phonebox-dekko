<p align="center"><img src="docs/media/logo.png" width="76" alt=""></p>

<h1 align="center">Dekko</h1>

<p align="center"><b>旧手机的新工作：Mac、Windows 或 Linux 电脑旁的触控面板。</b></p>

<p align="center"><a href="README.md">English</a> · <b>简体中文</b></p>

<p align="center">
<a href="https://github.com/Aryan-Techie/phonebox-dekko"><img src="https://img.shields.io/github/stars/Aryan-Techie/phonebox-dekko?style=flat&labelColor=2c2c2e&color=ffb648" alt="Stars on GitHub"></a>
<a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/release/Aryan-Techie/phonebox-dekko?label=&color=ffb648" alt="The newest version"></a>
<a href="https://github.com/Aryan-Techie/phonebox-dekko/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/Aryan-Techie/phonebox-dekko/test.yml?branch=main&label=tests&labelColor=2c2c2e&color=ffb648" alt="Tests on Mac, Windows and Linux"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ffb648?labelColor=2c2c2e" alt="MIT license"></a>
<a href="https://github.com/sponsors/Aryan-Techie"><img src="https://img.shields.io/badge/sponsor-%E2%99%A5-ffb648?labelColor=2c2c2e" alt="Sponsor my work"></a>
</p>

<p align="center"><a href="#repository-container-header"><picture>
<source media="(max-width: 767px)" srcset="docs/media/star-phone.svg">
<img src="docs/media/star.svg" width="290" alt="点个 Star，方便以后找到">
</picture></a></p>

<p align="center">
<a href="https://dekko.aroice.in/"><b>在线体验</b></a> ·
<a href="https://youtu.be/Es8NIxzEzKs">观看视频</a> ·
<a href="#安装">安装</a> ·
<a href="CONTRIBUTING.md">参与贡献</a> ·
<a href="docs/PRIVACY.md">隐私</a>
</p>

<p align="center"><picture>
<source media="(prefers-reduced-motion: reduce)" srcset="docs/media/studio.webp">
<img src="docs/media/loop-studio.webp" width="860" alt="小支架上的一部黑色安卓手机。屏幕依次显示应用图标、带歌词的歌曲、AI 助手、任务、红色的麦克风提示，以及带有下一场会议的时钟">
</picture></p>

抽屉里的旧 iPhone、iPad 或安卓手机，屏幕其实还很好。Dekko 让它在键盘旁边重新派上用场。免费、开源，不用注册账号，也不用花钱。

> 这份中文说明和手机上的中文界面都还没有经过母语者校对。如果哪里读起来别扭，欢迎[告诉我们](https://github.com/Aryan-Techie/phonebox-dekko/issues)，或直接提交修改：[手机上的文字](pages/words/zh-CN.json)、[本页](README.zh-CN.md)。链接里的其他文档目前只有英文。

<p align="center">
<a href="docs/FEATURES.md#shortcuts"><img src="docs/media/tile-apps.webp" width="362" alt="常用应用，一点即开。点一下图标打开应用，长按退出"></a>
<a href="docs/FEATURES.md#agents"><img src="docs/media/tile-agents.webp" width="362" alt="在等你回答的 AI 助手。需要你的会话排在最上面，点一下就会打开它的窗口。圆环显示额度用了多少"></a>
<a href="docs/FEATURES.md#music"><img src="docs/media/tile-lyrics.webp" width="362" alt="正在播放的歌曲和歌词。歌词随歌曲滚动，点一行就跳到那里"></a>
<a href="docs/FEATURES.md#tasks"><img src="docs/media/tile-tasks.webp" width="362" alt="今天还剩什么。长按任务可以把它移到明天"></a>
<a href="docs/FEATURES.md#controls"><img src="docs/media/tile-volume.webp" width="362" alt="拇指下的音量。音量跟着手指走，还可以切换声音输出"></a>
<a href="docs/FEATURES.md#microphone-and-camera-light"><img src="docs/media/tile-live.webp" width="362" alt="有应用在用麦克风时的提示。屏幕边缘的红色提示说明 Meet 正在使用麦克风和摄像头"></a>
<a href="docs/FEATURES.md#standby"><img src="docs/media/tile-standby.webp" width="362" alt="锁屏时变成时钟。电脑锁定后，手机显示时钟和接下来的会议"></a>
<a href="docs/FEATURES.md#buttons-that-do-something"><img src="docs/media/tile-commands.webp" width="362" alt="你自己的命令按钮。点“Publish”运行命令，运行时有小圆点，完成后有绿色对勾"></a>
</p>

它可以换上[你喜欢的配色](docs/FEATURES.md#your-colours)，[记录你真正工作了多久](docs/FEATURES.md#stopwatch)，竖放横放都行，在平板上还能[同时显示两个页面](docs/FEATURES.md#on-every-phone-and-tablet)。[全部功能](docs/FEATURES.md)

> “点一下打开、长按退出，用起来非常自然；而用一个按钮运行自己的命令，是我最喜欢的部分。”
> <br>[Reddit 上的 hello_humen](https://www.reddit.com/r/MacOS/comments/1ytve7e/comment/19upo2cfghatg/)（译自英文），用的是抽屉里的平板和一台 MacBook

<p align="center">
<img src="docs/media/desk-xperia-z3.webp" width="362" alt="黑色小支架上的索尼手机，屏幕上是 Thunderbird、Kate、Spotify、Discord、GIMP、Steam、Firefox 等图标">
<img src="docs/media/desk-ipad-pro.webp" width="362" alt="电脑前的一台 iPad。左半边是 Spotify、YouTube、Pinterest、Discord、Photoshop 等图标，右半边是时钟、一句话和月历">
<br>2014 年的索尼 Xperia Z3，在 Debian 和 KDE 旁边重新上岗；以及 Windows 11 旁边的 iPad Pro。照片：<a href="https://www.threads.com/@charkwu/post/DhcACNAl7Bz">Threads 上的 charkwu</a>、<a href="https://www.reddit.com/r/IMadeThis/comments/1ytvduo/comment/19us2jr1kn2sl/">Reddit 上的 YogurtclosetUnique19</a></p>

## 先试一试

在旧手机上打开 **[dekko.aroice.in/try](https://dekko.aroice.in/try/)**。它会铺满屏幕，可以直接操作，什么都不用装。手边没有旧手机？[在浏览器里玩一下](https://dekko.aroice.in/)。

## 安装

**1. 安装 PhoneBox。** Dekko 是 [PhoneBox](https://github.com/ersinkoc/phonebox) 的插件。PhoneBox 是一个免费应用，负责把手机和电脑连起来。请[从 GitHub 下载](https://github.com/ersinkoc/phonebox/releases)，电脑上要装，安卓手机上也要装。iPhone 和 iPad 不需要装应用。

**2. 安装 Dekko。** 在 Mac 或 Linux 上：

```sh
curl -fsSL https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.sh | bash
```

在 Windows 的 PowerShell 里：

```powershell
irm https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.ps1 | iex
```

也可以用 Homebrew：`brew install aryan-techie/tap/dekko`，然后运行 `dekko settings`。

**3. 选择应用。** 浏览器里会打开一个设置页（目前只有英文）。选好要放到手机上的内容，然后按 *Apply*（应用）。用 iPhone 或 iPad 的话，在那里按 *Add an iPhone or iPad*，扫描二维码并输入代码。

**4. 换成中文。** 在设置页的 *Language and dates* 里填 `zh-CN`，再按一次 *Apply*。

<p align="center"><img src="docs/media/settings.webp" width="740" alt="设置页。左边是快捷方式的图标和所选项目的设置，右边是手机预览"></p>

电脑需要 macOS 14 或更高版本、Windows 10 或 11，或者 Linux；手机需要安卓 5 或 iOS 15.4 及以上。[各系统的具体要求](docs/SETUP.md#what-it-needs) · [我的手机够用吗？](https://dekko.aroice.in/phones/) · [先看看安装脚本](install.sh)

## 更新或卸载

```sh
dekko update      # 先告诉你有什么新内容，你同意后才更新
dekko uninstall   # 把 PhoneBox 恢复原样，并保留你的设置
```

Dekko 从不自动更新，而且只接受用它自己的密钥签名的版本。[它会改动电脑上的什么](docs/SETUP.md#what-it-changes-and-how-to-undo-it)

## 隐私

没有账号，没有服务器，没有统计。默认只有一件事会联网：打开歌词时，手机会向 `lrclib.net` 查询。你的令牌、命令和会议链接都留在电脑上。[所有网络请求的清单](docs/PRIVACY.md)

## 已知的限制

- **已在 PhoneBox 0.13 上测试。** 遇到没有测试过的版本，Dekko 会先询问你。
- **Windows：** 每个版本都在虚拟机和 GitHub 的测试环境里试过。有一位读者在真实的桌面上使用它：Windows 11 加一台 iPad Pro。两台显示器的情况还没有人反馈。
- **Linux** 在一台装有 Omarchy 的笔记本上试过，也单独试过 KDE、GNOME、Cinnamon（Linux Mint）、MATE、Xfce 等桌面（没有连接手机）。在 GNOME 上，图标下的小圆点需要[一个小扩展](docs/SETUP.md#gnome)。
- **iPhone 和 iPad** 通过 Safari 和 Wi-Fi 连接。有用户在 iPhone 15 和 iPad Pro 上使用。
- **Firefox** 可以打开网站，但没有程序能查询它的标签页。

[全部限制和常见问题](docs/QUESTIONS.md) · [测试过什么，没测试过什么](docs/TESTING.md)

## 更多文档（英文）

| 你想要 | 看这里 |
|---|---|
| 设置 Todoist、会议、勿扰模式 | [设置指南](docs/SETUP.md) |
| 了解每一项设置，或手动编辑文件 | [配置](docs/CONFIGURATION.md)、[示例](examples) |
| 解决问题 | [故障排查](docs/TROUBLESHOOTING.md) |
| 改变外观，或增加按钮 | [扩展](docs/EXTENDING.md)、[设计](docs/DESIGN.md) |
| 让编程助手来做 | [AGENTS.md](AGENTS.md) |

## 支持一下

<p align="center"><a href="https://youtu.be/Es8NIxzEzKs"><img src="docs/media/loop-line.webp" width="620" alt="一根线条画出一个抽屉。抽屉打开，里面的手机站起来，依次显示应用、音乐、对勾和时钟，最后变成 Dekko 的标志"></a></p>

一个 Star 能帮助更多抽屉里有旧手机的人找到它。也欢迎[告诉我们](https://github.com/Aryan-Techie/phonebox-dekko/issues)它在你的手机和电脑上用得怎么样，顺利的话也请说一声。可以用中文写。

Dekko 是免费的。如果它在你的桌上有了一席之地，而你也想回报一点，可以[在 GitHub 上赞助我](https://github.com/sponsors/Aryan-Techie)，或者[赞助一次](https://razorpay.me/@aroice)。谢谢 ♥

<a href="https://www.star-history.com/?repos=Aryan-Techie%2Fphonebox-dekko&type=date&legend=top-left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=Aryan-Techie/phonebox-dekko&type=date&theme=dark&legend=top-left">
    <img src="https://api.star-history.com/chart?repos=Aryan-Techie/phonebox-dekko&type=date&legend=top-left" width="620" alt="Dekko 在 GitHub 上 Star 数量的变化">
  </picture>
</a>

[网站](https://dekko.aroice.in) · [教程](https://dekko.aroice.in/guides/) · [博客](https://dekko.aroice.in/blog/) · [更新日志](CHANGELOG.md) · [参与贡献](CONTRIBUTING.md) · [安全](SECURITY.md) · [MIT 许可证](LICENSE)

PhoneBox 由 [Ersin Koç](https://github.com/ersinkoc) 和贡献者们开发，歌词来自 [LRCLIB](https://lrclib.net)。[全部致谢，以及图片的制作方式](docs/CREDITS.md)。Dekko 是独立项目，与 PhoneBox 以及这里出现的任何应用都没有隶属关系。

<p align="center"><i>属于 <a href="https://aroice.in">AROICE</a> 系列工具。这里还有一个<a href="https://aroice.in/shop">小店</a>。</i></p>
