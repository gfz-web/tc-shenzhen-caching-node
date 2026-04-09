/**
 * PM2 配置：在服务器 node-server 目录下执行
 *   pm2 start ecosystem.config.cjs
 *   pm2 save && pm2 startup
 *
 * 无域名（仅公网 IP）：
 *   - PUBLIC_BASE_URL 留空：由请求头 Host 推断，一般即 http://你的IP
 *   - 或显式写：'http://你的公网IP'（不要尾斜杠）
 *   - CORS_ORIGIN 用 '*' 方便多环境调试；有域名后改为 https://你的前端 更安全
 * 有域名后：
 *   - PUBLIC_BASE_URL 改为 https://api.xxx.com
 *   - CORS_ORIGIN 改为前端 https 地址；Nginx 换用 nginx-upload.conf.example
 */
const path = require('node:path')

module.exports = {
  apps: [
    {
      name: 'upload-api',
      script: path.join(__dirname, 'server.mjs'),
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      max_memory_restart: '200M',
      env: {
        NODE_ENV: 'production',
        PORT: 3008,
        UPLOAD_DIR: '/var/www/uploads',
        PUBLIC_BASE_URL: 'http://47.112.3.6',
        CORS_ORIGIN: '*',
      },
    },
  ],
}
