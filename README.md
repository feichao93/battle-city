# 坦克大战复刻版（Battle City Remake）

经典坦克大战的网页复刻，支持单人、双人、局域网联机、关卡编辑和 AI 托管。

在线游玩：https://battle-city.js.org

- 0.4.0 的设计与实现：[resources/introduction.md](resources/introduction.md)
- 0.3 版本的开发介绍：[知乎专栏](https://zhuanlan.zhihu.com/p/35551654)

如果游戏过程中发现任何 BUG 的话，欢迎提 [issue](https://github.com/feichao93/battle-city/issues/new)。

### 命令行一键启动

需要 Node.js 18 及以上：

```bash
npx battle-city            # 或者 npm i -g battle-city 之后运行 battle-city
npx battle-city --port 3000
npx battle-city host       # 局域网联机主机，把打印出的地址发给同一网络里的另一位玩家
```

启动后按 Enter 在浏览器中打开，Ctrl+C 退出。默认端口 8080，被占用时依次往后找。

### 本地开发

```bash
pnpm install
pnpm dev         # vite 开发服务器
pnpm test        # 单测；pnpm arena 跑托管 AI 对 bot 的无头对局统计
pnpm build       # 按相对路径打包到 dist/，放在任意路径下都能打开
pnpm build:npm   # 按相对路径打包到 www/，npm 包用的就是它
```

### 可选：手机手柄（本机单人 / 双人）

默认关闭。启用时用 Bash 在项目根目录执行以下命令（Node.js 24、pnpm 11.6.0）。SDK 单独取自 Controller+ 的公开仓库，不运行它的安装脚本。只把浏览器主机模块和许可证放到 Vite 的静态目录，别提交该目录。

```bash
pnpm install --frozen-lockfile
git clone --depth 1 --branch v0.40.0 https://github.com/controller-plus/sdk.git ../controller-plus-sdk
revision=e0f534255a4457a3ae4babc0a3939e61003eb775
test "$(git -C ../controller-plus-sdk rev-parse HEAD)" = "$revision" || exit 1
mkdir -p public/controller-plus
git -C ../controller-plus-sdk archive "$revision" LICENSE.md \
  src/{client,connection-info,controls,feedback-cues,feedback,instruments}.mjs \
  src/{motion-compatibility,output,peer,player-connection,players,protocol}.mjs \
  src/{relay-host,relays,remote-aim,remote-center,remote-hand,remote}.mjs \
  src/{surface-patches,surface,timing,wire}.mjs | tar -x -C public/controller-plus
VITE_PHONE_CONTROLS=1 pnpm dev
```

打开 `http://localhost:5173/battle-city/`，在画面下方选 P1 黄或 P2 绿的 PAIR PHONE，确认 CONNECT 后用手机浏览器扫码，或在 controller.plus 输入短码。无需注册或安装应用。每个位置单独配对，键盘仍可用。两部手机都能选模式、选关，单人开局后 P2 待机。横屏使用 Gamepad 的 Auto 布局，方向键控制移动，按住 FIRE 连射，PAUSE 暂停，RESUME 继续。暂停菜单可重开、选关或回标题，失败后 RESTART 回到选关。

- 中途可点同一位置查看连接或断开。意外掉线释放该手机的按键，原手机在保留期内重连可继续。游戏不会自动暂停，闲置托管仍遵循 Options 设置。主动断开、离开本机模式或关闭页面会结束对应房间。
- 确认后才从游戏同源加载上面列出的模块（入口 `src/relay-host.mjs`）。代码具备页面权限，请核对版本。仅使用 `https://controller.plus` 建房，关闭直连和 SDK 的实体手柄监听。第三方中继能看到 IP、来源、游戏标识、本机席位、按键和手柄界面，游戏不上传战场、分数、存档或账号信息。邀请码等同于该位置的控制权，不要公开或记录。
- 启用版用 `VITE_PHONE_CONTROLS=1 pnpm build`。SDK 单独适用 All Blue LLC 的 Controller+ SDK Integration License 0.1，分发时须保留其 `LICENSE.md` 和版权声明。要完全关闭，移走 `public/controller-plus/`，不设该变量，重新启动或构建。

### 开发进度

**Milestone 0.4.0（2026-09-28）**

在 Claude Opus 5.5 的帮助下全面重写：

- [x] 技术栈：TypeScript + Vite 6 + React 19 + PixiJS v8 + zustand；战场用 PixiJS 绘制，界面用 React + SVG；游戏逻辑为 60Hz 定步引擎，与渲染分离
- [x] 坦克数值、bot 出生规则对齐 NES 原版；玩家坦克在冰面上会滑行
- [x] 更合理的电脑玩家：进攻老鹰时按需打砖开路，开局多游荡、越往后越凶，偶尔转身打侧面的玩家
- [x] 玩家托管：一段时间不操作后由 AI 接管（Options 里可关闭）；双人托管分工配合、躲子弹、守老鹰
- [x] 局域网联机：`battle-city host` 启动大厅，同一网络里的两人创建或加入房间对战
- [x] 全键盘操作：标题页、选关、关卡列表、编辑器、画廊和弹窗；Options 页可改键位；Esc 暂停菜单
- [x] 界面细节：GAME OVER / 通关页展示分数与最高分，双人模式借命提示，页面背景跟随系统亮色 / 暗色主题
- [x] 无头试打（arena）与对局快照测试，调 AI 时用数据对比
- [x] npm 包与命令行一键启动

<details>
  <summary><b>Milestone 0.3（2018-11-03）</b></summary>

- [x] 性能优化
- [x] 完整的游戏音效（有一些小瑕疵）
- [x] 双人模式

</details>

<details>
  <summary><b>Milestone 0.2（2018-04-16）</b></summary>

- [x] 游戏的基本框架
- [x] 单人模式
- [x] 展览页面
- [x] 关卡编辑器与自定义关卡管理

</details>

0.2、0.3 使用 React 将原版素材封装为组件、用 SVG 渲染，使用 Immutable.js、redux 和 redux-saga/little-saga 管理游戏状态与逻辑，开发过程见 [resources/journal.md](resources/journal.md)。
