/** Sondea URLs candidatas con el transporte HTTP del servidor (`pedir`) para verificar HTTP 200 sin sesión ni captcha. */
export {}
process.env['CACHE_DIR'] = 'off'
const { cargar } = await import('../src/nucleo/parse/limpieza.ts')
const { pedir } = await import('../src/nucleo/http/index.ts')

const urls = process.argv.slice(2)
if (!urls.length) {
  process.stdout.write('Uso: node scripts/sondear.ts <url>...\n')
  process.exit(0)
}

for (const url of urls) {
  process.stdout.write(`\n=== ${url}\n`)
  try {
    const r = await pedir(url, { plazo: 25_000 })
    const captcha = /cf-turnstile|g-recaptcha|hcaptcha|just a moment|captcha/i.test(r.cuerpo)
    const login = /iniciar sesi[oó]n|login|password|usuario y contrase[nñ]a/i.test(r.cuerpo)
    process.stdout.write(`status=${r.status} bytes=${r.cuerpo.length} captcha=${captcha} login=${login}\n`)
    if (r.cuerpo.trim().startsWith('{') || r.cuerpo.trim().startsWith('[')) {
      process.stdout.write(`json=${r.cuerpo.slice(0, 600)}\n`)
    } else {
      const pagina = cargar(r.cuerpo)
      const titulo = pagina.find('title').text().trim()
      const forms = pagina.find('form').mapa((f) => `${f.attr('method') ?? 'GET'} ${f.attr('action') ?? ''}`)
      const enlaces = pagina
        .find('a[href]')
        .mapa((a) => `${a.text().replace(/\s+/g, ' ').trim().slice(0, 50)} -> ${a.attr('href')}`)
        .slice(0, 15)
      process.stdout.write(`title=${titulo}\nforms=${JSON.stringify(forms)}\nenlaces:\n  ${enlaces.join('\n  ')}\n`)
    }
  } catch (e) {
    process.stdout.write(`ERROR: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}\n`)
  }
}
