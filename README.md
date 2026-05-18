# Family Whack Game

Family Whack-a-Mole 是一个 React + Vite 制作的家庭头像版“打地鼠”小游戏 Demo。玩家可以上传 Dad、Mom、Kid 的本地头像，选择难度后在 30 秒内点击随机弹出的头像得分。

## 功能列表

- 3x3 家庭头像打地鼠网格
- Dad / Mom / Kid 默认头像和本地上传头像
- 支持 png、jpg、jpeg、webp 图片上传
- Easy / Normal / Hard 难度选择
- 30 秒倒计时和最后 5 秒 `Hurry up!` 提示
- 点击头像加分和 `+1` 动画
- Pause / Resume / Quit 游戏控制
- Game Over 结束页、最终评价和成员命中统计
- Best Score 最高分记录
- Reset Avatars 和 Reset Best Score
- 可选 `src/assets/hit.mp3` 命中音效

## 本地运行

```bash
npm install
npm run dev
```

然后打开终端显示的本地地址，通常是：

```txt
http://localhost:5173/
```

## 构建

```bash
npm run build
```

Vite 默认会把生产构建输出到：

```txt
dist
```

本地预览生产构建：

```bash
npm run preview
```

## Vercel 部署

1. 将项目推送到 GitHub、GitLab 或 Bitbucket。
2. 在 Vercel 新建项目并导入仓库。
3. 使用以下配置：

```txt
Framework Preset: Vite
Build Command: npm run build
Output Directory: dist
```

4. 点击 Deploy。

## 注意事项

- 头像上传只保存在浏览器内存中，刷新页面后会丢失并恢复默认头像。
- 最高分使用 `localStorage` 保存在当前浏览器中，换浏览器或清理站点数据后会丢失。
- 项目没有后端、数据库或登录功能，所有逻辑都在前端完成。

## 目录结构

```txt
family-whack-game/
├── index.html
├── package.json
├── README.md
└── src/
    ├── assets/
    │   ├── dad.png
    │   ├── kid.png
    │   └── mom.png
    ├── App.css
    ├── App.jsx
    └── main.jsx
```
