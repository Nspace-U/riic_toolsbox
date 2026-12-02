# 基建工具箱

明日方舟基建工具箱，使用 Vue 3、TypeScript 和 Ant Design Vue 构建。

## 本地开发

```sh
npm install
npm run dev
```

## 同步游戏数据与图片

使用 Torappu 更新干员数据、头像、基建技能和物品图标：

```sh
npm run sync:torappu
npm run generate:operator-skills
```

该命令使用 Torappu 最新已完成版本的 Excel 和当前图片，中文分支来自 `uniequip_table.json`，保留本地实装顺序。资源版本记录在 `torappu-meta.json`。项目当前不使用干员完整立绘。

也可以使用其他同步方式：

```sh
npm run sync:kengxxiao
npm run sync:game-resource
```

`sync:kengxxiao` 使用 Kengxxiao Excel 和 Torappu 图片；`sync:game-resource` 使用 `yuanyan3060/ArknightsGameResource` 同一提交的 Excel、头像、基建技能和物品图标，头像徽标沿用本地资源。三种方式写入相同的本地快照，后运行的同步命令决定数据来源；同步后需运行 `npm run generate:operator-skills`。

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
