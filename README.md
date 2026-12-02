# 基建工具箱

明日方舟基建工具箱，使用 Vue 3、TypeScript 和 Ant Design Vue 构建。

## 本地开发

```sh
npm install
npm run dev
```

## 同步游戏数据与图片

使用 `yuanyan3060/ArknightsGameResource` 更新干员数据、头像、基建技能和物品图标：

```sh
npm run sync:game-resource
npm run generate:operator-skills
```

该命令使用仓库 `main` 的同一提交读取 Excel 和图片，保留本地实装顺序，头像徽标继续使用已有本地资源。项目当前不使用干员完整立绘。资源版本和提交 SHA 记录在 `torappu-meta.json`。

也可以继续使用原有的 Kengxxiao Excel + Torappu 图片同步方式：

```sh
npm run sync:torappu
npm run generate:operator-skills
```

两种方式写入相同的本地快照，后运行的同步命令决定数据来源。

## 可选：同步 PRTS WIKI 实装顺序

需要补充 PRTS WIKI 实装顺序时，可运行以下命令从干员一览页读取 `data-sortid` 和干员上线时间，并写入本地 `character_table.json`。游戏数据同步不会调用此命令：

```sh
npm run sync:prts
```

页面运行时只读取本地 JSON，不会直接请求 PRTS WIKI。
旧的 `operator-base-skills.csv` 不参与数据同步或兼容字段读取。

## 构建检查

```sh
npm run build
```
