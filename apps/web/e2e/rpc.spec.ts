import { createRpcClient, ORPCError, RPC_PATH } from '@race/core/rpc/client'
import { expect, test } from './fixtures'
import { BASE_URL } from './env'

/** The typed RPC router, called exactly like the mobile app calls it. */
const rpc = createRpcClient({ origin: BASE_URL })

test('gives a passage in the language, never the one to avoid', async () => {
  const first = await rpc.race.text({ locale: 'fr' })
  expect(first.locale).toBe('fr')
  expect(first.text.length).toBeGreaterThan(50)
  for (let i = 0; i < 5; i++) expect((await rpc.race.text({ locale: 'fr', avoid: first.id })).id).not.toBe(first.id)
})

test('lists every passage of a language with its source', async () => {
  const texts = await rpc.race.texts({ locale: 'es' })
  expect(texts.length).toBeGreaterThanOrEqual(6)
  expect(texts.every((text) => text.locale === 'es')).toBe(true)
  expect(texts.some((text) => text.source?.author === 'Miguel de Cervantes')).toBe(true)
})

test('rejects invalid input with a typed error', async () => {
  // @ts-expect-error: a language the site doesn't have.
  const error = await rpc.race.text({ locale: 'xx' }).catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ORPCError)
  expect((error as ORPCError<string, unknown>).code).toBe('BAD_REQUEST')
})

test('sends cacheable reads as GET with CDN cache headers, and per-call answers as POST', async () => {
  const texts = await fetch(`${BASE_URL}${RPC_PATH}/race/texts?data=${encodeURIComponent(JSON.stringify({ json: { locale: 'en' } }))}`)
  expect(texts.status).toBe(200)
  expect(texts.headers.get('cdn-cache-control')).toBe('max-age=3600, stale-while-revalidate=3600')

  // A random pick never answers GET.
  const text = await fetch(`${BASE_URL}${RPC_PATH}/race/text?data=${encodeURIComponent(JSON.stringify({ json: { locale: 'en' } }))}`)
  expect(text.status).toBe(404)
})

test('opens a friend room with a shareable code, never cached', async () => {
  const first = await rpc.room.create({ locale: 'es' })
  const second = await rpc.room.create({ locale: 'es' })
  expect(first.code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/)
  expect(second.code).not.toBe(first.code)
  const get = await fetch(`${BASE_URL}${RPC_PATH}/room/create?data=${encodeURIComponent(JSON.stringify({ json: { locale: 'en' } }))}`)
  expect(get.status).toBe(404)
})
