// Refreshes view and like counts in pages/community/community.json (carousel) and
// pages/community/videos.json (long YouTube videos) from the public YouTube and TikTok
// pages, then re-sorts by views. Instagram hides its counts from
// logged-out visitors, so those entries keep whatever was last entered by hand.
// A count is only replaced when the page clearly returned one; anything odd keeps the old value.

const fs = require('fs')
const path = require('path')

const communityDir = path.resolve(__dirname, '..', 'pages', 'community')
// videos.json only holds YouTube videos, so its entries carry no platform.
const lists = [
  { file: path.join(communityDir, 'community.json'), platformOf: (item) => item.platform },
  { file: path.join(communityDir, 'videos.json'), platformOf: () => 'youtube' }
]
const headers = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36',
  'accept-language': 'en-US,en;q=0.9',
  cookie: 'CONSENT=YES+1'
}

// One video's card in a results page: from its id up to the next video's id.
const cardOf = (html, at, id) => html.slice(at, at + 15000).split(new RegExp('"videoId":"(?!' + id.replace(/[-]/g, '\\-') + '")'))[0]

const readers = {
  youtube: async (item) => {
    const html = await fetchText('https://www.youtube.com/watch?v=' + item.id).catch(() => '')
    // Make sure the counts belong to this video and not to a consent, sign-in or error page.
    const views = html.includes('"videoId":"' + item.id + '"') ? match(html, /"viewCount":"(\d+)"/) : null
    if (views) return { views, likes: match(html, /"likeCount":"(\d+)"/) }
    // YouTube answers CI runners with 429 or a sign-in wall on the watch page (Dec 2026), but its
    // search results still show the count: search for its link and read that video's card.
    const results = await fetchText('https://www.youtube.com/results?search_query=' + encodeURIComponent('https://youtu.be/' + item.id))
    const at = results.indexOf('"videoId":"' + item.id + '"')
    const card = at === -1 ? null : cardOf(results, at, item.id).match(/"viewCountText":\{"simpleText":"([\d,.\s]+) views?"/)
    if (card) return { views: Number(card[1].replace(/\D/g, '')), likes: null }
    // Shorts show up in search without a count, but their own /shorts/ page still has it in the description header
    // (the same number the watch page gives, not the bigger "views" of the channel's Shorts grid).
    const short = await fetchText('https://www.youtube.com/shorts/' + item.id)
    const header = short.match(/"videoDescriptionHeaderRenderer".{0,3000}?"views":\{"simpleText":"([\d,.\s]+) views?"/s)
    return header ? { views: Number(header[1].replace(/\D/g, '')), likes: null } : null
  },
  tiktok: async (item) => {
    const html = await fetchText('https://www.tiktok.com/' + item.author + '/video/' + item.id)
    const at = html.indexOf('"id":"' + item.id + '"')
    if (at === -1) return null
    const own = html.slice(at, at + 20000)
    return { views: match(own, /"playCount":(\d+)/), likes: match(own, /"diggCount":(\d+)/) }
  }
}

async function fetchText (url) {
  const response = await fetch(url, { headers, redirect: 'follow' })
  if (!response.ok) throw new Error(response.status + ' for ' + url)
  return response.text()
}

function match (text, pattern) {
  const found = text.match(pattern)
  return found ? Number(found[1]) : null
}

// Platforms round and recount, so allow small dips, but a big drop means a bad read.
function plausible (next, previous) {
  return Number.isFinite(next) && next > 0 && (!previous || next >= previous * 0.8)
}

function serialize (list) {
  const lines = list.map((item) => '  ' + JSON.stringify(item)
    .replace(/":/g, '": ')
    .replace(/,"/g, ', "')
    .replace(/^\{/, '{ ')
    .replace(/\}$/, ' }'))
  return '[\n' + lines.join(',\n') + '\n]\n'
}

async function refreshList ({ file, platformOf }) {
  if (!fs.existsSync(file)) return { readable: 0, failed: 0 }
  const original = fs.readFileSync(file, 'utf8')
  const list = JSON.parse(original)
  let updated = 0
  let failed = 0

  // YouTube cuts the runner off after a burst of requests ("fetch failed"), so the posts that fail get
  // a second, slower pass after a pause.
  const retry = []
  const readOne = async (item, last) => {
    const read = readers[platformOf(item)]
    try {
      const counts = await read(item)
      if (!counts) throw new Error('no counts on the page')
      let changed = false
      for (const key of ['views', 'likes']) {
        if (plausible(counts[key], item[key]) && counts[key] !== item[key]) {
          item[key] = counts[key]
          changed = true
        }
      }
      if (changed) updated++
    } catch (error) {
      if (!last) return retry.push(item)
      failed++
      console.warn(`! ${platformOf(item)} ${item.id} (${item.author}): ${error.message}`)
    }
  }
  for (const item of list) {
    if (!readers[platformOf(item)]) continue
    await readOne(item, false)
    await new Promise((resolve) => setTimeout(resolve, 700))
  }
  if (retry.length) await new Promise((resolve) => setTimeout(resolve, 30000))
  for (const item of retry) {
    await readOne(item, true)
    await new Promise((resolve) => setTimeout(resolve, 4000))
  }

  list.sort((a, b) => (b.views || 0) - (a.views || 0))
  const output = serialize(list)
  if (output !== original) fs.writeFileSync(file, output)

  const total = list.reduce((sum, item) => sum + (item.views || 0), 0)
  console.log(`${path.basename(file)}: updated ${updated} posts, ${failed} unreadable. Total views: ${total}.`)
  return { readable: list.filter((item) => readers[platformOf(item)]).length, failed }
}

async function main () {
  let stale = false
  for (const list of lists) {
    const { readable, failed } = await refreshList(list)
    // Fail the run when half or more of a list can't be read (e.g. YouTube blocks the runner), so stale
    // counts get noticed instead of the run reporting success. What could be read was already written.
    if (failed && failed * 2 >= readable) {
      console.error(`::error::${path.basename(list.file)}: ${failed} of ${readable} posts could not be read; view counts are going stale.`)
      stale = true
    }
  }
  if (stale) process.exit(1)
}

main()
