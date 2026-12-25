# 折柳共写

没有连接数据库时，`/willow/` 仍能读到 [静态笺](../src/data/willow.json)。只把已公开的文字和照片放进这个文件。待审的来稿、邀请和未解的密笺都只存放在 Supabase。

## 给园主开通共写

1. 在博客使用的 Supabase 项目中打开 **SQL Editor**，以数据库所有者运行 [willow.sql](../supabase/migrations/willow.sql)。脚本可以重复运行，不会清空旧笺。让 Data API 继续暴露 `public`，保留 `willow_private` 为内部 schema。
2. 在 **Authentication → Users** 中创建或选用一个已确认邮箱、可用密码登录的园主账号，复制它的 UID。把下方的占位文字换成实际 UID，再执行这条 SQL。

   ```sql
   insert into willow_private.owners (user_id)
   values ('园主的用户 UID'::uuid) on conflict do nothing;
   ```

3. 设置构建时的 `PUBLIC_SUPABASE_URL` 和 `PUBLIC_SUPABASE_ANON_KEY`。使用同一项目的 URL 和前端可用的 publishable 或 anon key。本地填写到仓库根目录的 `.env`，重启开发服务器。GitHub Pages 的 [部署流程](../.github/workflows/deploy.yml) 已读取这两个同名 Actions secrets，设置后重新构建。Fork 需要单独配置。**不要把密码、secret key 或 service_role key 写进前端变量。**
4. 在 `/willow/` 用园主邮箱和密码登录，选一枝或一枚旧笺发出邀请。先用无痕窗口试写一枚，再回园主窗口通过。刷新无痕窗口，应能读到新笺。要移除园主权限，可在 SQL Editor 执行 `delete from willow_private.owners where user_id = '园主的用户 UID'::uuid;`。

## 日常使用

庭院柳枝的「折柳」印通往 `/willow/`。点右上角人像登录，可以写笺、发邀请、审核来稿。园主在自己的窗口操作，朋友可以用其他浏览器或无痕窗口赴约。每次打开园主案头时会重新收取待阅来稿。

- 要续一段旧事，请打开那枚笺，点末尾的「折枝相邀」。要写一段新回忆，点树上的空绳，选好关系后生成邀请。朋友可以直接打开链接，也可以在「折枝相邀」输入口令。
- 「折柳集」按笺上日期自动归档，点「复制本集」可分享这一年的读本。点开某一枚也可以单独复制笺址。尚未解结的密笺不会被「起风了」抽中。
- 写笺时可选相关文章或造物录。填一对城市经纬度可以在旅蚁足迹查看位置，请避免填写私人住址。原地图不接受站点参数，带坐标的链接会先显示 OpenStreetMap 单站定位，点「查看全部足迹」即可回到原地图。

## 可见范围与限制

- **折枝相邀** 的链接持有人能投稿一次，七天后失效。请私发给朋友。签发时选定的枝和旧笺不能由朋友更改。填写错误可以重试，提交成功就用掉了这份邀请。退回会删除稿件及插图，重写时需再发一份邀请。
- **实笺和续笺** 的标题至多 60 字，署名至多 24 字，正文至多 3000 字，插图为一张 160 KiB 以内的 WebP。署名和 GitHub 用户名由投稿人填写，审核时请核实。园主自己写的笺直接上树。续笺与第一枚笺共用同一条枝，调整静态笺内容时保留其原有 `seed-` 编号和所属枝。
- **飘笺** 至多 140 字，审核后公开。按转发来源每分钟收一张，待阅飘笺达到 100 张时暂停接收。数据库只记来源摘要，在下一次接收时清除过期记录。自建代理需正确传递 [请求来源](https://supabase.com/docs/guides/api/securing-your-api)，否则访客可能共用这一分钟的限额。
- **密笺** 封存时，枝名、所属旧笺、日期、暗号、预定日期和封存时间均可见。标题、正文、署名、照片和关联链接在解结前不会通过站点接口发出。按北京时间，到期后仍须园主手动解结。数据库管理员可直接读取原文，避免写入需要对管理员保密的内容。

## 验证数据库逻辑

下面的命令从仓库根目录运行，测试库只存在于内存中。测试临时模拟 Supabase 的 `auth.uid()` 和 API 角色，不连接线上项目，也不改变博客的依赖。

```sh
npm install --prefix ../willow-test --no-save --ignore-scripts @electric-sql/pglite@0.6.4
node tools/check-willow-db.mjs ../willow-test
```

测试覆盖匿名与非园主访问、邀请过期与撤回、一次性提交、退回与通过、插图和文章反链的可见性、飘笺限流、密笺到期与人工解结。脚本按 [Supabase 的函数权限说明](https://supabase.com/docs/guides/database/functions) 限制可调用的函数，园主操作还会在数据库内核对账号 UID。
