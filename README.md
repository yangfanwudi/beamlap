# 梁鉴 BeamLab

材料力学 · 梁内力训练台。纯前端，Vite + TypeScript，无框架、无后端、无登录、不调用任何 LLM/API。

## 符号约定

全站与全部测试按这一套约定：

- 长度单位 m，力单位 kN，力偶单位 kN·m。
- **荷载向下为正**；集中力偶**逆时针为正**。
- **M > 0 表示下侧受拉（sagging）**；弯矩图按「画在受拉侧」绘制，M>0 画在零轴下方。
- **V 以使左侧段顺时针转为正**。
- 微分关系：`dM/dx = V`，`dV/dx = -q`。
- 简支：A 为铰支 x=0，B 为滚支 x=L；悬臂：x=0 固定，x=L 自由。
- 集中力处 `ΔV = P`（左极限减右极限）；力偶处 `|ΔM| = M0`。
- `sample(x)` 取**右极限**：x 落在跳变点时返回跳变后的值；`sampleSide(x, 'L' | 'R')` 可取指定侧。

## 求解器口径

- 把所有荷载统一成分段线性的 `q(x)` + 集中力跳变 + 力偶跳变。
- 简支由 ΣFy=0、ΣM_A=0 求 RA、RB，从左往右累加（M(0)=0）。
- 悬臂从自由端往左累加（V(L)=M(L)=0）。
- `sample(x)` 按荷载端点分段做 Simpson 积分（段内 q 线性，每段 20 个区间），不使用固定网格折线插值。
- `zeroShear` 在每个 Simpson 子区间内找符号变化并二分求根；三角分布段内 V 是二次，不做整段线性插值。
- `maxAbsM` 的候选截面只取「梁两端 + V=0 的截面 + 力偶两侧」；相邻候选之间用三分法找段内极值；
  `tied` 只比较不同候选截面，不比较相邻采样点；第二候选与最大值相差 <5% 时 `tied = true`。

## 命令

```bash
npm install
npm run dev        # 本地开发
npm run typecheck  # tsc --noEmit
npm run test       # vitest run
npm run verify     # typecheck && test
npm run build      # dist/
npm run build:single  # dist-single/beamlap.html
```
