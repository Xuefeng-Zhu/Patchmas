import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'

const expires = Date.parse('2027-01-08T08:00:00.000Z')
const cooldown = 10 * 60_000
const day = 24 * 60 * 60_000
const uuid = value => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
const deny = (ms = day) => ({ allowed: false, retryAfter: Math.max(1, Math.ceil(ms / 1000)) })
const slot = i => (i + 1) + '.json'

// One private directory per campaign. Each launch spends the next numbered
// slot before any connector work. No refund, rotation or reset on restart.
export async function reserveJudge(root, id, now = Date.now()) {
  if (!uuid(id) || !Number.isSafeInteger(now) || now < 0 || now >= expires) return deny()
  try {
    if (!isAbsolute(root)) return deny()
    await mkdir(root, { recursive: true, mode: 0o700 })
    const files = await readdir(root, { withFileTypes: true })
    if (files.length >= 12 || files.some(f => !f.isFile())) return deny()
    const ids = new Set()
    const times = []
    for (let i = 0; i < files.length; i++) {
      // Missing slots, unexpected files and interrupted writes all fail closed.
      const text = await readFile(join(root, slot(i)), 'utf8')
      const { id: spent, at } = JSON.parse(text)
      if (!uuid(spent) || ids.has(spent) || !Number.isSafeInteger(at) || at < 0 || at > now ||
          text !== JSON.stringify({ id: spent, at }) ||
          (i >= 1 && at - times[i - 1] < cooldown) ||
          (i >= 4 && at - times[i - 4] < day)) return deny()
      ids.add(spent)
      times.push(at)
    }
    if (ids.has(id)) return deny()
    const next = Math.max((times.at(-1) ?? -cooldown) + cooldown, (times.at(-4) ?? -day) + day)
    if (now < next) return deny(next - now)

    // Concurrent readers of the same snapshot contend for the same slot.
    await writeFile(join(root, slot(files.length)), JSON.stringify({ id, at: now }),
      { flag: 'wx', mode: 0o600, flush: true })
    return { allowed: true }
  } catch (error) {
    return deny(error.code === 'EEXIST' ? cooldown : day)
  }
}
