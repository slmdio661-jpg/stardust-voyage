[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/slmdio661-jpg/stardust-voyage/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/slmdio661-jpg/stardust-voyage/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# 星尘远航 · STARDUST VOYAGE

驾驶勘测船穿越程序生成的深空星图，在有限燃料的约束下规划航线、扫描 8 处各具特色的星体与随机异常信号、采集矿石补给，集齐《星尘图鉴》并抵达最远处的「归雁信标」。

## 玩法说明

- **移动与惯性**：`WASD` 或方向键推进（滑行不耗油），`Shift` 逆向姿态制动；靠近中心「晨曦主星」外环可采氢补燃。
- **星图导航**：鼠标滚轮缩放星图、左键拖拽平移、`C` 键回中飞船；左键点击任意天体或异常点设定导航航向与耗油预估，悬停查看详情。
- **勘测与采集**：靠近目标后按 `E`（或点击扫描按钮）深度扫描，更新《星尘图鉴》与右侧发现日志并解锁飞船增益；按 `Space` 采集矿石、在「旧港七号」船坞以矿石低价换油，或激活「归雁信标」结算远航成绩。
- **应急炼油与界面**：`F` 键将 25 矿石应急精炼为燃料；`M` 键查阅《星尘图鉴》；`Esc` 暂停；右上角可随时静音 WebAudio 合成音效。

## 本地试玩

```bash
node serve.ts
# 浏览器打开 http://127.0.0.1:8080/
```
