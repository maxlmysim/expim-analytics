import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { openStore } from './store.mjs'
import { InputError } from './domain/operations.mjs'

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/views.js', ['views.js', 'text/javascript']],
  ['/styles.css', ['styles.css', 'text/css']],
  ['/mark.svg', ['mark.svg', 'image/svg+xml']]
])

async function readJson(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new InputError('Ожидается запрос в формате JSON.')
  }
  let body = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    body += chunk
    if (body.length > 8192) throw new InputError('Слишком большой запрос.')
  }
  try {
    return JSON.parse(body)
  } catch {
    throw new InputError('Не удалось прочитать данные операции.')
  }
}

export async function createApp(options) {
  const store = await openStore(options)
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
    function json(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    try {
      const host = req.headers.host
      const local = ['127.0.0.1', 'localhost'].some(name => host === name + ':' + req.socket.localPort)
      if (!local || (req.headers.origin && req.headers.origin !== 'http://' + host)) {
        return json(403, { error: 'Доступ разрешён только с локального адреса приложения.' })
      }
      const { pathname, searchParams } = new URL(req.url, 'http://' + host)
      if (req.method === 'GET' && files.has(pathname)) {
        const [file, type] = files.get(pathname)
        const content = readFileSync(new URL('./public/' + file, import.meta.url))
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' })
        return res.end(content)
      }
      if (req.method === 'GET' && pathname === '/api/report') {
        return json(200, await store.report({ from: searchParams.get('from'), to: searchParams.get('to') }))
      }
      if (req.method === 'POST' && pathname === '/api/operations') {
        const result = await store.add(await readJson(req))
        return json(result.repeated ? 200 : 201, result)
      }
      if (req.method === 'POST' && pathname === '/api/reset') {
        await readJson(req)
        await store.reset()
        return json(200, { restored: true })
      }
      json(404, { error: 'Адрес не найден.' })
    } catch (error) {
      if (error instanceof InputError) return json(400, { error: error.message })
      console.error(error)
      json(500, { error: 'Ошибка сервера. Проверьте окно терминала.' })
    }
  })
  server.on('close', store.close)
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 3080)
  const server = await createApp()
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? `Порт ${port} занят. Задайте другой порт через PORT.` : error)
    process.exitCode = 1
  })
  server.listen(port, process.env.HOST || '127.0.0.1', () => {
    console.log(`EXPIM запущен. Откройте http://127.0.0.1:${server.address().port} в браузере. Остановка — Ctrl+C.`)
  })
}
