# 实时换算器

一个可直接部署到 Cloudflare Pages 的 React/Vite 实时换算器。

功能：

- 法币汇率换算：Frankfurter API
- 加密货币价格换算：CoinGecko API
- 常规单位换算：本地公式
- 实时气象量换算：Open-Meteo Geocoding + Forecast API
- GitHub Actions 自动部署到 Cloudflare Pages
- 自动绑定域名：`calc.2025178.xyz`
- 自动创建/更新 DNS CNAME：`calc.2025178.xyz -> realtime-converter.pages.dev`

## 本地运行

```bash
npm install
npm run dev
```

## 本地构建

```bash
npm run build
npm run preview
```

## 推送到 GitHub

```bash
git init
git add .
git commit -m "init realtime converter"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

## GitHub Secrets

进入你的 GitHub 仓库：

`Settings -> Secrets and variables -> Actions -> New repository secret`

添加以下 Secrets：

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_ZONE_ID
```

其中：

- `CLOUDFLARE_ACCOUNT_ID`：Cloudflare 账号 ID。
- `CLOUDFLARE_ZONE_ID`：`2025178.xyz` 这个 zone 的 Zone ID。
- `CLOUDFLARE_API_TOKEN`：建议使用自定义 Token，至少包含：
  - `Account -> Cloudflare Pages -> Edit`
  - `Zone -> DNS -> Edit`
  - `Zone -> Zone -> Read`

## 自动部署

推送到 `main` 后，GitHub Actions 会自动：

1. 安装依赖；
2. 构建 Vite 项目；
3. 创建或复用 Cloudflare Pages 项目 `realtime-converter`；
4. 绑定 `calc.2025178.xyz`；
5. 创建或更新 DNS CNAME；
6. 部署 `dist` 到 Cloudflare Pages。

部署完成后访问：

```text
https://calc.2025178.xyz
```

首次绑定自定义域名时，Cloudflare 证书可能需要一点时间初始化。后续 push 会自动复用已有配置。

## 手动部署

本地配置环境变量后可手动执行：

```bash
export CLOUDFLARE_API_TOKEN="你的 token"
export CLOUDFLARE_ACCOUNT_ID="你的 account id"
export CLOUDFLARE_ZONE_ID="你的 zone id"

npm run build
npm run cf:setup
npx wrangler pages deploy dist --project-name=realtime-converter --branch=main
```

## 修改项目名或域名

默认值在 `.github/workflows/deploy.yml` 和 `scripts/cloudflare-pages-setup.mjs` 中：

```yaml
CLOUDFLARE_PROJECT_NAME: realtime-converter
CUSTOM_DOMAIN: calc.2025178.xyz
CLOUDFLARE_ZONE_NAME: 2025178.xyz
```

如果改项目名，请同步修改：

- `wrangler.jsonc`
- `.github/workflows/deploy.yml`
- `package.json` 中的 `cf:deploy` script

## 注意

当前前端直接请求免费第三方 API。若访问量变大，建议增加 Cloudflare Worker / Pages Function 作为代理层，用于缓存、限流、统一错误处理和隐藏可选 API key。
