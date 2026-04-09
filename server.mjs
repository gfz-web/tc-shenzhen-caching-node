/**
 * 打卡图片上传服务 — 与 app/utils/fileUpload.ts 约定一致：
 * POST /upload  JSON { image: base64, filename }
 * 成功 { code: 200, message, data: "完整可访问 URL" }（文件落在 uploads/images/）
 */
import express from 'express'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const PORT = Number(process.env.PORT) || 3008
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads')
/** POST /upload 写入的图片目录（相对 UPLOAD_DIR） */
const IMAGES_DIR = path.join(UPLOAD_DIR, 'images')
/** 生产务必设置，例如 https://api.example.com（无尾斜杠）。不设则用请求头推断（适合经 Nginx 反代） */
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '')
/** 浏览器前端来源，多个用逗号分隔；* 表示 Allow-Origin: * */
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*'
const MAX_BYTES = Number(process.env.MAX_UPLOAD_BYTES) || 6 * 1024 * 1024

const ALLOWED_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif'])

function sanitizeFilename(name) {
  const base = path.basename(String(name))
  const safe = base.replace(/[^a-zA-Z0-9._-]/g, '_')
  if (!safe || safe.length > 200)
    return null
  const ext = path.extname(safe).slice(1).toLowerCase()
  if (!ALLOWED_EXT.has(ext))
    return null
  return safe
}

function setCors(req, res) {
  if (CORS_ORIGIN === '*') {
    res.setHeader('Access-Control-Allow-Origin', '*')
  }
  else {
    const allowed = CORS_ORIGIN.split(',').map(s => s.trim()).filter(Boolean)
    const reqOrigin = req.headers.origin
    const pick = reqOrigin && allowed.includes(reqOrigin) ? reqOrigin : allowed[0]
    if (pick)
      res.setHeader('Access-Control-Allow-Origin', pick)
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS, GET')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

function publicBaseUrl(req) {
  if (PUBLIC_BASE_URL)
    return PUBLIC_BASE_URL
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim()
  const host = (req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim()
  return `${proto}://${host}`
}

const app = express()

app.use((req, res, next) => {
  setCors(req, res)
  if (req.method === 'OPTIONS')
    return res.status(204).end()
  next()
})

app.use(express.json({ limit: '12mb' }))

app.use('/uploads', express.static(IMAGES_DIR, { fallthrough: false }))

app.get('/health', (_req, res) => {
  res.json({ ok: true })
})

app.post('/upload', async (req, res) => {
  try {
    const { image, filename } = req.body || {}

    if (!image || typeof image !== 'string') {
      return res.status(200).json({ code: 400, message: '缺少 image 字段', data: null })
    }
    if (!filename || typeof filename !== 'string') {
      return res.status(200).json({ code: 400, message: '缺少 filename 字段', data: null })
    }

    const safeName = sanitizeFilename(filename)
    if (!safeName) {
      return res.status(200).json({ code: 400, message: '无效的文件名或扩展名', data: null })
    }

    let b64 = image.trim()
    if (b64.includes(','))
      b64 = b64.split(',')[1].trim()

    let buf
    try {
      buf = Buffer.from(b64, 'base64')
    }
    catch {
      return res.status(200).json({ code: 400, message: 'Base64 解码失败', data: null })
    }

    if (!buf.length || buf.length > MAX_BYTES) {
      return res.status(200).json({
        code: 400,
        message: `图片过大（最大 ${MAX_BYTES} 字节）`,
        data: null,
      })
    }

    await fs.mkdir(IMAGES_DIR, { recursive: true })
    const dest = path.join(IMAGES_DIR, safeName)
    await fs.writeFile(dest, buf)

    const base = publicBaseUrl(req)
    const url = `${base}/uploads/${safeName}`

    return res.json({
      code: 200,
      message: '图片上传成功',
      data: url,
    })
  }
  catch (e) {
    console.error('[upload]', e)
    return res.status(200).json({ code: 500, message: '服务器错误', data: null })
  }
})

app.use((_req, res) => {
  res.status(404).json({ code: 404, message: 'Not found', data: null })
})

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[upload] http://0.0.0.0:${PORT}  IMAGES_DIR=${IMAGES_DIR}`)
})
