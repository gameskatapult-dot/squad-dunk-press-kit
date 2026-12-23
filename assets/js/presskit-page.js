(function () {
  'use strict'

  const storageKey = 'squad-dunk-presskit-language'
  let activeTranslation = null
  let activeLanguage = 'en'

  function localizePage (root) {
    if (!activeTranslation) return
    const scope = root || document
    const attributes = ['alt', 'title', 'aria-label', 'aria-roledescription', 'content', 'data-gallery-title']
    const nodes = Array.from(scope.querySelectorAll('[data-l10n]'))
    nodes.forEach(function (node) {
      const value = getPathValue(activeTranslation, node.getAttribute('data-l10n'))
      if (typeof value === 'string') node.textContent = value
    })
    Array.from(scope.querySelectorAll('[data-l10n-template]')).forEach(function (node) {
      const value = getPathValue(activeTranslation, node.getAttribute('data-l10n-template'))
      if (typeof value === 'string') node.textContent = value.replace('{name}', node.getAttribute('data-name') || '')
    })
    attributes.forEach(function (attribute) {
      const marker = 'data-l10n-' + attribute
      const targets = Array.from(scope.querySelectorAll('[' + marker + ']'))
      if (scope.matches && scope.matches('[' + marker + ']')) targets.push(scope)
      targets.forEach(function (node) {
        const value = getPathValue(activeTranslation, node.getAttribute(marker))
        if (typeof value === 'string') node.setAttribute(attribute, value)
      })
    })
  }

  function screenshotPosition (index, total) {
    const template = getPathValue(activeTranslation, 'ui.carousel.position') || '{current} / {total}'
    return template.replace('{current}', String(index + 1)).replace('{total}', String(total))
  }

  // GoatCounter only counts the production host, so local builds, previews and staging stay out of
  // the stats. count.js itself honours the per-browser opt-out (#toggle-goatcounter).
  const analyticsHosts = ['dunkthegame.com']
  const campaignKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref']
  const campaignStorageKey = 'dunk-campaign'
  // The Steam UTMs the site has always sent; each one is the fallback when the visit has no campaign.
  const steamDefaults = { utm_source: 'squaddunk', utm_medium: 'website', utm_campaign: 'announcement' }

  function loadAnalytics () {
    const meta = document.querySelector('meta[name="goatcounter"][content]')
    if (!meta || analyticsHosts.indexOf(window.location.hostname) === -1 || window.navigator.webdriver) return

    const script = document.createElement('script')
    script.async = true
    script.src = 'https://gc.zgo.at/count.js'
    script.setAttribute('data-goatcounter', meta.getAttribute('content'))
    script.setAttribute('data-goatcounter-settings', '{"no_events": true}')
    document.head.appendChild(script)
  }

  // "home" or "presskit", from the canonical URL (the /squad-dunk/ copy reports as presskit).
  function analyticsPage () {
    const canonical = document.querySelector('link[rel="canonical"][href]')
    const path = canonical ? new URL(canonical.href).pathname : window.location.pathname
    return path.replace(/^\/+|\/+$/g, '') || 'home'
  }

  // A campaign in the URL wins and is kept for the rest of the tab's visit; otherwise reuse the saved one.
  function readCampaign () {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = {}
    campaignKeys.forEach(function (key) {
      const value = params.get(key)
      if (value) fromUrl[key] = value
    })
    if (Object.keys(fromUrl).length) {
      try { window.sessionStorage.setItem(campaignStorageKey, JSON.stringify(fromUrl)) } catch {}
      return fromUrl
    }

    try {
      const stored = JSON.parse(window.sessionStorage.getItem(campaignStorageKey))
      return stored && typeof stored === 'object' ? stored : {}
    } catch {
      return {}
    }
  }

  // Links between home and the press kit carry the campaign, so the next pageview keeps it.
  function carryCampaign (campaign) {
    if (!Object.keys(campaign).length) return
    document.querySelectorAll('[data-language-link]').forEach(function (link) {
      const target = new URL(link.getAttribute('href'), window.location.href)
      Object.keys(campaign).forEach(function (key) {
        if (!target.searchParams.has(key)) target.searchParams.set(key, campaign[key])
      })
      link.setAttribute('href', target.pathname + target.search + target.hash)
    })
  }

  // Steam gets the visit's source/medium/campaign/term (falling back field by field to the historical
  // values) and utm_content "<page>-<placement>", so Steam's UTM report shows which button sent the visit.
  function tagSteamLinks (campaign) {
    const page = analyticsPage()
    document.querySelectorAll('a[data-analytics-placement][href*="store.steampowered.com"]').forEach(function (link) {
      const target = new URL(link.href)
      campaignKeys.forEach(function (key) { target.searchParams.delete(key) })
      target.searchParams.set('utm_source', campaign.utm_source || campaign.ref || steamDefaults.utm_source)
      target.searchParams.set('utm_medium', campaign.utm_medium || steamDefaults.utm_medium)
      target.searchParams.set('utm_campaign', campaign.utm_campaign || steamDefaults.utm_campaign)
      if (campaign.utm_term) target.searchParams.set('utm_term', campaign.utm_term)
      target.searchParams.set('utm_content', page + '-' + link.getAttribute('data-analytics-placement'))
      link.href = target.toString()
    })
  }

  function setupCampaign () {
    const campaign = readCampaign()
    carryCampaign(campaign)
    tagSteamLinks(campaign)
  }

  function trackAnalyticsEvent (name, details) {
    if (!name || !window.goatcounter || typeof window.goatcounter.count !== 'function') return

    const eventData = {
      path: name,
      title: details && details.language ? name + ': ' + details.language : name,
      event: true
    }

    try {
      window.goatcounter.count(eventData)
    } catch {
      // Analytics must never interrupt the visitor experience.
    }
  }

  // One listener for the whole page: one event per activation. Middle-click opens a tab without
  // firing "click", so it is counted through "auxclick" instead.
  function setupAnalyticsEvents () {
    function handle (event) {
      if (event.type === 'auxclick' && event.button !== 1) return
      const origin = event.target
      if (!origin || typeof origin.closest !== 'function') return

      const target = origin.closest('[data-analytics-event]')
      if (!target) return

      const name = target.getAttribute('data-analytics-event')
      const placement = target.getAttribute('data-analytics-placement')
      trackAnalyticsEvent(placement ? name + ': ' + analyticsPage() + ' / ' + placement : name)
    }
    document.addEventListener('click', handle)
    document.addEventListener('auxclick', handle)
  }

  function getPathValue (source, path) {
    return path.split('.').reduce(function (value, segment) {
      if (value == null) return undefined
      return value[segment]
    }, source)
  }

  async function readLocalization () {
    const script = document.getElementById('presskit-localization')
    if (!script) return null

    try {
      if (script.dataset.src) {
        const response = await fetch(script.dataset.src, { cache: 'no-cache' })
        if (!response.ok) return null
        return await response.json()
      }
      return JSON.parse(script.textContent)
    } catch (error) {
      return null
    }
  }

  async function setupLanguageSelector () {
    const data = await readLocalization()
    const select = document.querySelector('[data-language-select]')
    if (!data || !select || !Array.isArray(data.languages)) return

    const supported = data.languages.map(function (language) { return language.code })
    const defaultLanguage = data.defaultLanguage || 'en'
    const params = new URLSearchParams(window.location.search)
    const urlLanguage = params.get('lang')
    let storedLanguage = null
    try { storedLanguage = window.localStorage.getItem(storageKey) } catch {}

    function isSupported (language) {
      return supported.indexOf(language) !== -1
    }

    function fallbackLanguage () {
      if (isSupported('en')) return 'en'
      if (isSupported(defaultLanguage)) return defaultLanguage
      return supported[0]
    }

    function normalizeLanguageCode (language) {
      if (typeof language !== 'string') return ''
      return language.trim().toLowerCase().replace('_', '-')
    }

    function matchSupportedLanguage (language) {
      const normalized = normalizeLanguageCode(language)
      if (!normalized) return ''
      if (isSupported(normalized)) return normalized

      const primary = normalized.split('-')[0]
      if (isSupported(primary)) return primary

      return ''
    }

    function detectBrowserLanguage () {
      const browserLanguages = []
      if (window.navigator) {
        if (Array.isArray(window.navigator.languages)) {
          browserLanguages.push.apply(browserLanguages, window.navigator.languages)
        }
        if (window.navigator.language) browserLanguages.push(window.navigator.language)
      }

      for (let i = 0; i < browserLanguages.length; i++) {
        const match = matchSupportedLanguage(browserLanguages[i])
        if (match) return match
      }

      return fallbackLanguage()
    }

    function initialLanguage () {
      const urlMatch = matchSupportedLanguage(urlLanguage)
      if (urlMatch) return urlMatch

      const storedMatch = matchSupportedLanguage(storedLanguage)
      if (storedMatch) return storedMatch

      return detectBrowserLanguage()
    }

    function applyLanguage (language, options) {
      const settings = options || {}
      const selectedLanguage = matchSupportedLanguage(language) || fallbackLanguage()
      activeLanguage = data.translations && data.translations[selectedLanguage] && Object.keys(data.translations[selectedLanguage]).length
        ? selectedLanguage
        : fallbackLanguage()
      activeTranslation = data.translations ? data.translations[activeLanguage] : null

      select.value = selectedLanguage
      document.documentElement.setAttribute('lang', activeLanguage)

      if (settings.persist) {
        try { window.localStorage.setItem(storageKey, selectedLanguage) } catch {}
      }

      if (activeTranslation) {
        localizePage()
        document.querySelectorAll('[data-language-link]').forEach(function (link) {
          const target = new URL(link.getAttribute('href'), window.location.href)
          target.searchParams.set('lang', activeLanguage)
          link.setAttribute('href', target.pathname + target.search + target.hash)
        })
        window.dispatchEvent(new CustomEvent('presskit:languagechange'))
      }

      if (settings.updateUrl && window.history && window.history.replaceState) {
        // Preserve every incoming query parameter, including press outreach UTMs:
        // ?utm_source=email&utm_medium=press&utm_campaign=squad_dunk_announcement
        const nextUrl = new URL(window.location.href)
        nextUrl.searchParams.set('lang', selectedLanguage)
        window.history.replaceState({}, '', nextUrl.toString())
      }

      return activeLanguage
    }

    select.addEventListener('change', function () {
      const activeLanguage = applyLanguage(select.value, { updateUrl: true, persist: true })
      trackAnalyticsEvent('Language Changed', { language: activeLanguage })
    })

    applyLanguage(initialLanguage(), { updateUrl: Boolean(urlLanguage), persist: false })
  }

  function setupNavigation () {
    const links = Array.prototype.slice.call(document.querySelectorAll('.nav__item[href^="#"]'))
    if (!links.length) return

    const items = links.map(function (link) {
      const id = decodeURIComponent(link.getAttribute('href').slice(1))
      return {
        id,
        link,
        section: document.getElementById(id)
      }
    }).filter(function (item) {
      return item.section
    })

    if (!items.length) return

    function setActive (id) {
      items.forEach(function (item) {
        const active = item.id === id
        item.link.classList.toggle('is-active', active)
        if (active) {
          item.link.setAttribute('aria-current', 'true')
        } else {
          item.link.removeAttribute('aria-current')
        }
      })
    }

    function updateActive () {
      const probe = Math.max(120, window.innerHeight * 0.22)
      let current = items[0]

      for (let i = 0; i < items.length; i++) {
        const rect = items[i].section.getBoundingClientRect()
        if (rect.top <= probe && rect.bottom > probe) {
          current = items[i]
          break
        }
        if (rect.top <= probe) current = items[i]
      }

      setActive(current.id)
    }

    let ticking = false
    function requestUpdate () {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(function () {
        updateActive()
        ticking = false
      })
    }

    links.forEach(function (link) {
      link.addEventListener('click', function (event) {
        const id = decodeURIComponent(link.getAttribute('href').slice(1))
        const target = document.getElementById(id)
        if (!target) return

        event.preventDefault()
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
        if (window.history && window.history.pushState) {
          window.history.pushState({}, '', '#' + id)
        }
        setActive(id)
      })
    })

    window.addEventListener('scroll', requestUpdate, { passive: true })
    window.addEventListener('resize', requestUpdate)
    updateActive()
  }

  function setupLandingHero () {
    const nav = document.querySelector('.landing-nav')
    const hero = document.querySelector('.landing-hero')
    if (!nav || !hero) return

    function updateLandingState () {
      const threshold = Math.min(120, Math.max(48, hero.offsetHeight * 0.12))
      nav.classList.toggle('is-scrolled', window.scrollY > threshold)
    }

    let ticking = false
    function requestUpdate () {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(function () {
        updateLandingState()
        ticking = false
      })
    }

    window.addEventListener('scroll', requestUpdate, { passive: true })
    window.addEventListener('resize', requestUpdate)
    updateLandingState()
  }

  function setupYoutubeEmbeds () {
    const trigger = document.querySelector('[data-video-trigger]')
    const frame = document.querySelector('[data-youtube-src]')
    const container = document.querySelector('.landing-video__frame')
    if (!trigger || !frame || !container) return

    trigger.addEventListener('click', function () {
      const source = frame.getAttribute('data-youtube-src')
      if (!source) return

      const separator = source.indexOf('?') === -1 ? '?' : '&'
      frame.setAttribute('src', source + separator + 'autoplay=1&origin=' + encodeURIComponent(window.location.origin))
      container.classList.add('is-playing')
    })
  }

  // The trailer shows a still until it is asked for, then loads YouTube's player and plays.
  // Links marked data-trailer-open ("Watch the trailer") scroll to it and start it too.
  function setupTrailer () {
    const player = document.querySelector('[data-trailer]')
    if (!player) return

    function play () {
      if (player.querySelector('iframe')) return
      const frame = document.createElement('iframe')
      frame.src = 'https://www.youtube.com/embed/' + player.getAttribute('data-youtube-id') + '?autoplay=1&rel=0&playsinline=1'
      frame.title = document.getElementById('trailer-title') ? document.getElementById('trailer-title').textContent : 'Trailer'
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
      frame.allowFullscreen = true
      frame.referrerPolicy = 'strict-origin-when-cross-origin'
      player.innerHTML = ''
      player.appendChild(frame)
    }

    const start = player.querySelector('[data-trailer-play]')
    if (start) start.addEventListener('click', play)

    document.querySelectorAll('[data-trailer-open]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault()
        player.scrollIntoView({ behavior: 'smooth', block: 'center' })
        play()
      })
    })
  }

  // Hand-picked community posts from community.json. The section stays hidden until it has one.
  // Each card shows a thumbnail and only loads the platform's player when clicked.
  const communityPlatforms = {
    youtube: {
      name: 'YouTube',
      url: function (item) { return 'https://www.youtube.com/watch?v=' + item.id },
      embed: function (item) { return 'https://www.youtube.com/embed/' + item.id + '?autoplay=1&rel=0&playsinline=1' },
      // Shorts have a portrait oardefault; hq720 is a true 16:9 frame. Older uploads only have
      // the letterboxed hqdefault, which still crops well to either shape.
      thumb: function (item) { return 'https://i.ytimg.com/vi/' + item.id + (item.vertical ? '/oardefault.jpg' : '/hq720.jpg') },
      fallback: function (item) { return 'https://i.ytimg.com/vi/' + item.id + '/hqdefault.jpg' }
    },
    tiktok: {
      name: 'TikTok',
      url: function (item) { return 'https://www.tiktok.com/' + item.author + '/video/' + item.id },
      embed: function (item) { return 'https://www.tiktok.com/player/v1/' + item.id + '?autoplay=1&rel=0' }
    },
    instagram: {
      name: 'Instagram',
      url: function (item) { return 'https://www.instagram.com/reel/' + item.id + '/' },
      embed: function (item) { return 'https://www.instagram.com/reel/' + item.id + '/embed/' }
    }
  }

  const communityIcons = {
    views: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 5C6.5 5 2.7 9.3 1.5 12c1.2 2.7 5 7 10.5 7s9.3-4.3 10.5-7C21.3 9.3 17.5 5 12 5m0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9m0-2.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4"/></svg>'
  }

  function communityStat (icon, count) {
    const stat = document.createElement('span')
    stat.className = 'community__stat'
    stat.setAttribute('data-community-count', count)
    stat.innerHTML = icon
    stat.appendChild(document.createElement('span'))
    return stat
  }

  async function setupCommunity () {
    const section = document.querySelector('[data-community]')
    const list = section && section.querySelector('[data-community-list]')
    if (!list) return

    let items = []
    let listUrl = window.location.href
    try {
      const response = await fetch(section.dataset.src, { cache: 'no-cache' })
      if (response.ok) {
        items = await response.json()
        listUrl = response.url
      }
    } catch (error) {}
    items = Array.isArray(items) ? items.filter(function (item) { return communityPlatforms[item.platform] && item.id }) : []
    // A clip cross-posted on several platforms shows once; its other copies still count in the total.
    const cards = items.filter(function (item) { return !item.duplicateOf })
    if (!cards.length) return

    cards.forEach(function (item) {
      const platform = communityPlatforms[item.platform]
      const li = document.createElement('li')
      li.className = 'community__item' + (item.vertical || item.platform !== 'youtube' ? ' community__item--vertical' : '')

      const media = document.createElement('div')
      media.className = 'community__media'
      const start = document.createElement('button')
      start.type = 'button'
      start.className = 'community__start'
      start.setAttribute('aria-label', (item.title || platform.name) + ' — ' + item.author)
      start.setAttribute('data-analytics-event', 'Community Play')
      const thumb = item.thumb ? new URL(item.thumb, listUrl).href : (platform.thumb && platform.thumb(item))
      if (thumb) {
        const img = document.createElement('img')
        img.src = thumb
        img.alt = ''
        img.loading = 'lazy'
        if (!item.thumb && platform.fallback) {
          img.addEventListener('error', function () { img.src = platform.fallback(item) }, { once: true })
        }
        start.appendChild(img)
      } else if (item.title) {
        const text = document.createElement('span')
        text.className = 'community__text'
        text.textContent = item.title
        start.appendChild(text)
      }
      start.insertAdjacentHTML('beforeend', '<span class="community__play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></span>')

      // View count, as of the last refresh.
      if (item.views) {
        const stats = document.createElement('span')
        stats.className = 'community__stats'
        stats.appendChild(communityStat(communityIcons.views, item.views))
        start.appendChild(stats)
      }
      start.addEventListener('click', function () { openCommunityPlayer(platform.embed(item), item.title || platform.name, start, item.platform) })
      media.appendChild(start)

      // Credit the creator and link to the original post.
      const credit = document.createElement('a')
      credit.className = 'community__credit'
      credit.href = item.url || platform.url(item)
      credit.target = '_blank'
      credit.rel = 'noopener'
      credit.setAttribute('data-analytics-event', 'Community Credit Click')
      credit.textContent = item.author + ' · ' + platform.name

      li.appendChild(media)
      li.appendChild(credit)
      list.appendChild(li)
    })
    // Headline figure: every view added up, rounded down so it never overstates ("240K+").
    // It reads "views on creator videos", so our own posts (own: true) stay out of it.
    const total = section.querySelector('[data-community-total]')
    if (total) {
      const sum = items.reduce(function (acc, item) { return acc + (item.own ? 0 : item.views || 0) }, 0)
      const unit = Math.pow(10, Math.max(0, String(Math.round(sum)).length - 2))
      total.setAttribute('data-community-count', Math.floor(sum / unit) * unit)
      total.setAttribute('data-community-suffix', '+')
      total.appendChild(document.createElement('span'))
    }
    section.hidden = false
    formatCommunityCounts()
    setupCommunityCarousel(list, section.querySelector('[data-community-viewport]') || list)
    new MutationObserver(formatCommunityCounts).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
  }

  // Long community videos from videos.json (written by tools/radar/radar.mjs), most watched first,
  // with the visitor's own language moved to the front (a video marked "pinned" in videos.json goes first of all). One big player plus an "up next" list;
  // YouTube's player only loads when a video is asked for. The section stays hidden until it has one.
  async function setupVideos () {
    const section = document.querySelector('[data-videos]')
    const player = section && section.querySelector('[data-videos-player]')
    const list = section && section.querySelector('[data-videos-list]')
    const chips = section && section.querySelector('[data-videos-chips]')
    if (!player || !list) return

    let videos = []
    try {
      const response = await fetch(section.dataset.src, { cache: 'no-cache' })
      if (response.ok) videos = await response.json()
    } catch (error) {}
    videos = Array.isArray(videos) ? videos.filter(function (video) { return video && video.id }) : []
    if (!videos.length) return

    const text = function (path, fallback) {
      const value = activeTranslation && getPathValue(activeTranslation, path)
      return typeof value === 'string' ? value : fallback
    }
    const handle = function (video) {
      try { return decodeURIComponent(video.author || '') } catch (error) { return video.author || '' }
    }
    const thumb = function (video) { return 'https://i.ytimg.com/vi/' + video.id + '/hq720.jpg' }
    const fallbackThumb = function (img, video) {
      img.addEventListener('error', function () { img.src = 'https://i.ytimg.com/vi/' + video.id + '/hqdefault.jpg' }, { once: true })
    }
    const languageName = function (code) {
      try {
        const name = new Intl.DisplayNames([code], { type: 'language' }).of(code)
        return name.charAt(0).toLocaleUpperCase(code) + name.slice(1)
      } catch (error) { return code.toUpperCase() }
    }

    let filter = ''
    let current = null
    let playing = false

    function ordered () {
      const own = (document.documentElement.lang || 'en').slice(0, 2)
      return videos
        .filter(function (video) { return !filter || video.lang === filter })
        .slice()
        .sort(function (a, b) { return (!!b.pinned - !!a.pinned) || (b.lang === own) - (a.lang === own) || (b.views || 0) - (a.views || 0) })
    }

    function showMain (video, autoplay) {
      current = video
      player.innerHTML = ''
      if (autoplay) {
        const frame = document.createElement('iframe')
        frame.src = 'https://www.youtube.com/embed/' + video.id + '?autoplay=1&rel=0&playsinline=1'
        frame.title = video.title || 'YouTube'
        frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
        frame.allowFullscreen = true
        frame.referrerPolicy = 'strict-origin-when-cross-origin'
        player.appendChild(frame)
        playing = true
      } else {
        const start = document.createElement('button')
        start.type = 'button'
        start.className = 'trailer__start'
        start.setAttribute('data-analytics-event', 'Video Play')
        start.setAttribute('aria-label', (video.title || 'Video') + ' — ' + handle(video))
        const img = document.createElement('img')
        img.src = thumb(video)
        img.alt = ''
        img.loading = 'lazy'
        fallbackThumb(img, video)
        start.appendChild(img)
        start.insertAdjacentHTML('beforeend', '<span class="gameplay__play" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M8 5v14l11-7z"/></svg></span>')
        start.addEventListener('click', function () { showMain(video, true) })
        player.appendChild(start)
        playing = false
      }
      section.querySelector('[data-videos-title]').textContent = video.title || ''
      const author = section.querySelector('[data-videos-author]')
      author.textContent = handle(video)
      author.href = 'https://www.youtube.com/watch?v=' + video.id
      const stats = section.querySelector('[data-videos-stats]')
      stats.innerHTML = ''
      const views = document.createElement('span')
      views.setAttribute('data-community-count', video.views || 0)
      views.appendChild(document.createElement('span'))
      stats.appendChild(views)
      const label = document.createElement('span')
      label.setAttribute('data-l10n', 'ui.videos.views_label')
      label.textContent = text('ui.videos.views_label', 'views')
      stats.appendChild(document.createTextNode(' '))
      stats.appendChild(label)
      list.querySelectorAll('li').forEach(function (li) {
        const on = li.getAttribute('data-id') === video.id
        li.classList.toggle('is-current', on)
        li.querySelector('button').setAttribute('aria-current', on ? 'true' : 'false')
        const badge = li.querySelector('.gameplay__now')
        if (badge) badge.hidden = !on
      })
      formatCommunityCounts()
    }

    function renderList () {
      const items = ordered()
      list.innerHTML = ''
      items.forEach(function (video) {
        const li = document.createElement('li')
        li.setAttribute('data-id', video.id)
        const button = document.createElement('button')
        button.type = 'button'
        button.setAttribute('data-analytics-event', 'Video Play')
        const box = document.createElement('span')
        box.className = 'gameplay__thumb'
        const img = document.createElement('img')
        img.src = thumb(video)
        img.alt = ''
        img.loading = 'lazy'
        fallbackThumb(img, video)
        box.appendChild(img)
        const badge = document.createElement('span')
        badge.className = 'gameplay__now'
        badge.setAttribute('data-l10n', 'ui.videos.now_playing')
        badge.textContent = text('ui.videos.now_playing', 'Now playing')
        badge.hidden = true
        box.appendChild(badge)
        const info = document.createElement('span')
        const name = document.createElement('span')
        name.className = 'gameplay__name'
        name.textContent = video.title || ''
        const sub = document.createElement('span')
        sub.className = 'gameplay__sub'
        sub.textContent = handle(video) + ' · '
        const views = document.createElement('span')
        views.setAttribute('data-community-count', video.views || 0)
        views.appendChild(document.createElement('span'))
        sub.appendChild(views)
        info.appendChild(name)
        info.appendChild(sub)
        button.appendChild(box)
        button.appendChild(info)
        button.addEventListener('click', function () {
          showMain(video, true)
          if (window.matchMedia('(max-width: 900px)').matches) player.scrollIntoView({ behavior: 'smooth', block: 'center' })
        })
        li.appendChild(button)
        list.appendChild(li)
      })
      list.scrollTop = 0
      list.scrollLeft = 0
      showMain(items[0], false)
    }

    // Language filter: only the languages there are videos in, most common first, each in its own name.
    const counts = {}
    videos.forEach(function (video) { if (video.lang) counts[video.lang] = (counts[video.lang] || 0) + 1 })
    const languages = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] })
    if (chips && languages.length > 1) {
      const add = function (code, label, l10n) {
        const chip = document.createElement('button')
        chip.type = 'button'
        chip.textContent = label
        if (l10n) chip.setAttribute('data-l10n', l10n)
        chip.setAttribute('aria-pressed', code === filter ? 'true' : 'false')
        chip.addEventListener('click', function () {
          filter = code
          chips.querySelectorAll('button').forEach(function (other) { other.setAttribute('aria-pressed', other === chip ? 'true' : 'false') })
          renderList()
        })
        chips.appendChild(chip)
      }
      add('', text('ui.videos.all', 'All'), 'ui.videos.all')
      languages.forEach(function (code) { add(code, languageName(code)) })
    }

    // Headline figures (views and languages), views rounded down like the carousel's ("190K+").
    const sum = videos.reduce(function (acc, video) { return acc + (video.views || 0) }, 0)
    const unit = Math.pow(10, Math.max(0, String(Math.round(sum)).length - 2))
    section.querySelector('[data-videos-languages]').textContent = languages.length
    const total = section.querySelector('[data-videos-views]')
    total.setAttribute('data-community-count', Math.floor(sum / unit) * unit)
    total.setAttribute('data-community-suffix', '+')
    total.appendChild(document.createElement('span'))

    renderList()
    section.hidden = false
    formatCommunityCounts()
    // A new site language moves its videos to the front, unless one is already playing.
    window.addEventListener('presskit:languagechange', function () {
      if (!playing) renderList()
      formatCommunityCounts()
    })
  }

  // Articles about DUNK from press.json (written by tools/radar/press.mjs), newest first.
  // Each card links out to the article; headlines stay in the outlet's own language.
  async function setupPress () {
    const section = document.querySelector('[data-press]')
    const list = section && section.querySelector('[data-press-list]')
    if (!list) return

    let items = []
    let listUrl = window.location.href
    try {
      const response = await fetch(section.dataset.src, { cache: 'no-cache' })
      if (response.ok) {
        items = await response.json()
        listUrl = response.url
      }
    } catch (error) {}
    items = Array.isArray(items) ? items.filter(function (item) { return item.url && item.title }) : []
    if (!items.length) return

    items.forEach(function (item) {
      const li = document.createElement('li')
      li.className = 'press__item'
      const link = document.createElement('a')
      link.className = 'press__card'
      link.href = item.url
      link.target = '_blank'
      link.rel = 'noopener'
      link.setAttribute('data-analytics-event', 'Press Article Click')

      const media = document.createElement('span')
      media.className = 'press__media'
      const img = document.createElement('img')
      img.alt = ''
      img.loading = 'lazy'
      if (item.thumb) {
        img.src = new URL(item.thumb, listUrl).href
        media.appendChild(img)
      } else {
        // No image from the outlet: the key art, dimmed, with the outlet's name on top.
        img.src = section.dataset.fallback
        media.classList.add('press__media--plain')
        media.appendChild(img)
        const name = document.createElement('span')
        name.className = 'press__media-name'
        name.textContent = item.outlet
        media.appendChild(name)
      }

      const meta = document.createElement('span')
      meta.className = 'press__meta'
      const outlet = document.createElement('span')
      outlet.className = 'press__outlet'
      outlet.textContent = item.outlet
      meta.appendChild(outlet)
      if (item.lang) {
        const lang = document.createElement('span')
        lang.className = 'press__lang'
        lang.textContent = item.lang.toUpperCase()
        meta.appendChild(lang)
      }
      if (item.date) {
        const date = document.createElement('time')
        date.className = 'press__date'
        date.dateTime = item.date
        meta.appendChild(date)
      }

      const title = document.createElement('span')
      title.className = 'press__title'
      title.textContent = item.title
      if (item.lang) title.lang = item.lang

      link.appendChild(media)
      link.appendChild(meta)
      link.appendChild(title)
      li.appendChild(link)
      list.appendChild(li)
    })

    const languages = new Set(items.map(function (item) { return item.lang }).filter(Boolean))
    section.querySelector('[data-press-articles]').textContent = items.length
    section.querySelector('[data-press-languages]').textContent = languages.size
    section.hidden = false
    formatPressDates()
    new MutationObserver(formatPressDates).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })

    // Arrows step one card; touch and trackpads scroll the row natively.
    const prev = section.querySelector('[data-press-prev]')
    const next = section.querySelector('[data-press-next]')
    function update () {
      const overflow = list.scrollWidth > list.clientWidth + 1
      prev.hidden = !overflow || list.scrollLeft <= 1
      next.hidden = !overflow || list.scrollLeft >= list.scrollWidth - list.clientWidth - 1
    }
    function step (direction) {
      const card = list.firstElementChild
      list.scrollBy({ left: direction * (card.offsetWidth + 16), behavior: 'smooth' })
    }
    prev.addEventListener('click', function () { step(-1) })
    next.addEventListener('click', function () { step(1) })
    list.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    update()
  }

  // Puts a container's children in a new random order and returns them in that order.
  function shuffleChildren (parent) {
    const items = Array.from(parent.children)
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const swap = items[i]
      items[i] = items[j]
      items[j] = swap
    }
    items.forEach(function (item) { parent.appendChild(item) })
    return items
  }

  // Discord invite card: live member and online counts (and the server's name and icon) from
  // Discord's public invite endpoint. If that can't be reached the card keeps its static text.
  async function setupDiscordInvite () {
    const card = document.querySelector('[data-discord-invite]')
    if (!card || !card.dataset.code) return
    let data = null
    try {
      const response = await fetch('https://discord.com/api/v10/invites/' + encodeURIComponent(card.dataset.code) + '?with_counts=true')
      if (response.ok) data = await response.json()
    } catch (error) {}
    if (!data || !data.guild) return
    const number = new Intl.NumberFormat(activeLanguage || 'en')
    const name = card.querySelector('[data-discord-name]')
    if (name && data.guild.name) name.textContent = data.guild.name
    const icon = card.querySelector('[data-discord-icon]')
    if (icon && data.guild.icon) icon.src = 'https://cdn.discordapp.com/icons/' + data.guild.id + '/' + data.guild.icon + '.png?size=128'
    const members = card.querySelector('[data-discord-members]')
    if (members && data.approximate_member_count) {
      members.removeAttribute('data-l10n')
      members.textContent = number.format(data.approximate_member_count)
    }
    const online = card.querySelector('[data-discord-online]')
    const onlineWrap = card.querySelector('[data-discord-online-wrap]')
    if (online && onlineWrap && data.approximate_presence_count) {
      online.textContent = number.format(data.approximate_presence_count)
      onlineWrap.hidden = false
    }
  }

  // Email signup. data-form is the id of the EmailOctopus form (public, unlike an API key); while it is
  // empty the section stays hidden. Their script, which also brings reCAPTCHA, is only requested when
  // the visitor gets near the section. The form has one language, so its field and button are translated here.
  function setupNews () {
    const section = document.querySelector('[data-news]')
    if (!section || !/^[\w-]+$/.test(section.dataset.form || '')) return
    const holder = section.querySelector('[data-news-form]')
    section.hidden = false

    function localizeForm () {
      const text = getPathValue(activeTranslation, 'ui.news')
      if (!text) return
      const email = holder.querySelector('input[type="email"]')
      if (email && email.placeholder !== text.placeholder) {
        email.placeholder = text.placeholder
        email.setAttribute('aria-label', text.placeholder)
      }
      const button = holder.querySelector('button[type="submit"]')
      if (button && !button.disabled && button.textContent !== text.cta) button.textContent = text.cta
    }

    function load () {
      const script = document.createElement('script')
      script.async = true
      script.src = 'https://eocampaign1.com/form/' + section.dataset.form + '.js'
      script.setAttribute('data-form', section.dataset.form)
      new MutationObserver(localizeForm).observe(holder, { childList: true, subtree: true })
      window.addEventListener('presskit:languagechange', localizeForm)
      // Without the form (blocked or offline) there is nothing to sign up with.
      script.addEventListener('error', function () { section.hidden = true })
      holder.appendChild(script)
    }

    if (!('IntersectionObserver' in window)) return load()
    const observer = new IntersectionObserver(function (entries) {
      if (!entries.some(function (entry) { return entry.isIntersecting })) return
      observer.disconnect()
      load()
    }, { rootMargin: '600px 0px' })
    observer.observe(section)
  }

  // Community clips: muted loops that only load and play while on screen (and not at all with
  // reduced motion, where the poster stays).
  function setupHangoutVideos () {
    const board = document.querySelector('[data-hangout-photos]')
    if (board) shuffleChildren(board)
    const videos = Array.from(document.querySelectorAll('[data-hangout-video]'))
    if (!videos.length || !('IntersectionObserver' in window)) return
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        const video = entry.target
        if (entry.isIntersecting) {
          const playing = video.play()
          if (playing && playing.catch) playing.catch(function () {})
        } else {
          video.pause()
        }
      })
    }, { threshold: 0.25 })
    videos.forEach(function (video) { observer.observe(video) })
  }

  // Fan tweets from tweets.json (written by tools/radar/tweets.mjs) in rows (three once there are 18+) drifting opposite ways.
  // Each row repeats its quotes until half of it is wider than the screen, then doubles itself, so the
  // -50% loop never shows a gap. The repeats are hidden from screen readers and the keyboard.
  async function setupVoices () {
    const section = document.querySelector('[data-voices]')
    const belt = section && section.querySelector('[data-voices-belt]')
    if (!belt) return

    let items = []
    let listUrl = window.location.href
    try {
      const response = await fetch(section.dataset.src, { cache: 'no-cache' })
      if (response.ok) {
        items = await response.json()
        listUrl = response.url
      }
    } catch (error) {}
    items = Array.isArray(items) ? items.filter(function (item) { return item.url && item.text }) : []
    if (!items.length) return

    function quote (item, copy) {
      const link = document.createElement('a')
      link.className = 'voices__quote'
      link.href = item.url
      link.target = '_blank'
      link.rel = 'noopener'
      link.setAttribute('data-analytics-event', 'Fan Tweet Click')
      if (copy) {
        link.setAttribute('aria-hidden', 'true')
        link.tabIndex = -1
      }
      const avatar = document.createElement('img')
      avatar.className = 'voices__avatar'
      avatar.alt = ''
      avatar.loading = 'lazy'
      if (item.avatar) avatar.src = new URL(item.avatar, listUrl).href
      const body = document.createElement('span')
      body.className = 'voices__body'
      const text = document.createElement('span')
      text.className = 'voices__text'
      text.textContent = '“' + item.text + '”'
      const who = document.createElement('span')
      who.className = 'voices__who'
      who.textContent = item.name + ' · @' + item.handle
      body.appendChild(text)
      body.appendChild(who)
      link.appendChild(avatar)
      link.appendChild(body)
      return link
    }

    // Three rows once there are enough quotes to keep each row varied, two below that.
    const rowCount = items.length >= 18 ? 3 : items.length > 3 ? 2 : 1
    const size = Math.ceil(items.length / rowCount)
    const groups = []
    for (let start = 0; start < items.length; start += size) groups.push(items.slice(start, start + size))
    section.hidden = false
    groups.forEach(function (group, index) {
      const row = document.createElement('div')
      row.className = 'voices__row' + (index % 2 ? ' voices__row--reverse' : '')
      belt.appendChild(row)
      group.forEach(function (item) { row.appendChild(quote(item, false)) })
      // Fill to the widest likely screen, then double: the second half is the seamless twin.
      for (let copies = 0; row.scrollWidth < Math.max(window.innerWidth, 1920) && copies < 12; copies++) {
        group.forEach(function (item) { row.appendChild(quote(item, true)) })
      }
      Array.from(row.children).forEach(function (node) {
        const twin = node.cloneNode(true)
        twin.setAttribute('aria-hidden', 'true')
        twin.tabIndex = -1
        row.appendChild(twin)
      })
      // About 40px a second, whatever the row's length.
      row.style.setProperty('--voices-time', Math.max(20, Math.round(row.scrollWidth / 2 / 40)) + 's')
    })
  }

  // Steam's store widget: a fixed 646×190 iframe. It reflows down to 480px wide; narrower
  // boxes get the 480px layout scaled down. Its language follows the page's.
  const steamLanguages = { en: 'english', es: 'latam', ru: 'russian', ja: 'japanese', zh: 'schinese', de: 'german', fr: 'french', pt: 'brazilian' }
  function setupSteamWidgets () {
    const widgets = Array.from(document.querySelectorAll('[data-steam-widget]'))
    if (!widgets.length) return
    function fit (box) {
      const frame = box.querySelector('iframe')
      const width = box.clientWidth
      const inner = Math.max(480, Math.min(646, width))
      const scale = Math.min(1, width / inner)
      frame.style.width = inner + 'px'
      frame.style.transform = scale < 1 ? 'scale(' + scale + ')' : ''
      box.style.height = Math.ceil(190 * scale) + 'px'
    }
    function localize () {
      const language = steamLanguages[(document.documentElement.lang || 'en').slice(0, 2)] || 'english'
      widgets.forEach(function (box) {
        const frame = box.querySelector('iframe')
        const src = frame.src.replace(/\?.*$/, '') + '?l=' + language
        if (frame.src !== src) frame.src = src
      })
    }
    const observer = new ResizeObserver(function (entries) { entries.forEach(function (entry) { fit(entry.target) }) })
    widgets.forEach(function (box) { fit(box); observer.observe(box) })
    localize()
    new MutationObserver(localize).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
  }

  function formatPressDates () {
    let format
    try {
      format = new Intl.DateTimeFormat(document.documentElement.lang || 'en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    } catch (error) {
      format = { format: function (date) { return date.toISOString().slice(0, 10) } }
    }
    document.querySelectorAll('.press__date').forEach(function (node) {
      node.textContent = format.format(new Date(node.dateTime + 'T12:00:00Z'))
    })
  }

  // The most-viewed clip sits in the middle with the next ones on either side (2nd to its right,
  // 3rd to its left, and so on), so the best clips are always in view. The row only sways a little
  // around that spot; arrows step one card, and the row swipes (touch) or drags (mouse) by hand.
  function setupCommunityCarousel (list, viewport) {
    const prev = viewport.querySelector('[data-community-prev]')
    const next = viewport.querySelector('[data-community-next]')
    const ranked = Array.from(list.children)
    const left = ranked.filter(function (card, index) { return index > 0 && index % 2 === 0 }).reverse()
    const right = ranked.filter(function (card, index) { return index % 2 === 1 })
    left.concat([ranked[0]], right).forEach(function (card) { list.appendChild(card) })

    if (list.scrollWidth <= list.clientWidth + 1) {
      if (prev) prev.hidden = true
      if (next) next.hidden = true
      return
    }
    setupCommunityDrag(list)
    list.classList.add('is-swaying')

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const period = 9 // seconds for one sway back and forth
    function cardStep () {
      return ranked[0].offsetWidth + parseFloat(getComputedStyle(list).columnGap || 16)
    }
    function clamp (x) {
      return Math.max(0, Math.min(list.scrollWidth - list.clientWidth, x))
    }
    let base = clamp(ranked[0].offsetLeft + ranked[0].offsetWidth / 2 - list.clientWidth / 2)
    let position = base
    let target = null // where an arrow click is gliding to
    let phase = 0
    let paused = 0
    let last = null
    list.scrollLeft = base

    function go (direction) {
      if (target === null) position = list.scrollLeft
      base = clamp((target === null ? position : target) + direction * cardStep())
      target = base
      phase = 0
    }
    if (prev) prev.addEventListener('click', function () { go(-1) })
    if (next) next.addEventListener('click', function () { go(1) })

    function hold () { paused++ }
    function release () { paused = Math.max(0, paused - 1) }
    viewport.addEventListener('mouseenter', hold)
    viewport.addEventListener('mouseleave', release)
    list.addEventListener('touchstart', hold, { passive: true })
    list.addEventListener('touchend', release)
    viewport.addEventListener('focusin', hold)
    viewport.addEventListener('focusout', release)
    list.addEventListener('pointerdown', function () { target = null })

    function step (time) {
      const dt = last === null ? 0 : Math.min(time - last, 100)
      if (target !== null) {
        position += (target - position) * Math.min(1, dt / 110)
        if (Math.abs(target - position) < 0.5) { position = target; target = null; phase = 0 }
        list.scrollLeft = position
      } else if (!paused && !reduced && !document.hidden && !document.body.classList.contains('has-community-player')) {
        phase += dt / 1000
        const amplitude = Math.min(36, cardStep() * 0.2)
        list.scrollLeft = clamp(base + amplitude * Math.sin(phase / period * 2 * Math.PI))
      } else {
        // Held or moved by hand: sway again from wherever the row is now.
        base = list.scrollLeft
        phase = 0
      }
      last = time
      window.requestAnimationFrame(step)
    }
    window.requestAnimationFrame(step)
  }

  // On-page player: a dimmed overlay with the clip at phone shape, so visitors never leave the page.
  let communityPlayer = null
  function openCommunityPlayer (src, title, opener, platform) {
    if (!communityPlayer) {
      const overlay = document.createElement('div')
      overlay.className = 'community-player'
      overlay.hidden = true
      overlay.setAttribute('role', 'dialog')
      overlay.setAttribute('aria-modal', 'true')
      overlay.innerHTML = '<div class="community-player__frame"></div>' +
        '<button class="community-player__close" type="button" data-l10n-aria-label="ui.landing.close" aria-label="Close video">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7l-1.4-1.4L9.2 12 2.9 5.7l1.4-1.4 6.3 6.3 6.3-6.3z"/></svg></button>'
      document.body.appendChild(overlay)
      const close = function () {
        overlay.hidden = true
        overlay.querySelector('.community-player__frame').innerHTML = ''
        document.body.classList.remove('has-community-player')
        if (communityPlayer.opener) communityPlayer.opener.focus()
      }
      overlay.addEventListener('click', function (event) { if (event.target === overlay) close() })
      overlay.querySelector('.community-player__close').addEventListener('click', close)
      document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && !overlay.hidden) close() })
      communityPlayer = { overlay: overlay, opener: null }
      localizePage(overlay)
    }
    const frame = document.createElement('iframe')
    frame.src = src
    frame.title = title
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
    frame.allowFullscreen = true
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    communityPlayer.opener = opener
    const box = communityPlayer.overlay.querySelector('.community-player__frame')
    box.setAttribute('data-platform', platform)
    box.appendChild(frame)
    communityPlayer.overlay.setAttribute('aria-label', title)
    communityPlayer.overlay.hidden = false
    document.body.classList.add('has-community-player')
    communityPlayer.overlay.querySelector('.community-player__close').focus()
  }

  // Mouse users can grab the row and drag it; a drag never counts as a click on a card.
  function setupCommunityDrag (list) {
    let startX = 0
    let startScroll = 0
    let dragging = false
    let moved = false

    list.addEventListener('dragstart', function (event) { event.preventDefault() })
    list.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'mouse' || event.button !== 0) return
      dragging = true
      moved = false
      startX = event.clientX
      startScroll = list.scrollLeft
    })
    window.addEventListener('pointermove', function (event) {
      if (!dragging) return
      const dx = event.clientX - startX
      if (Math.abs(dx) > 5) {
        moved = true
        list.classList.add('is-dragging')
      }
      if (moved) list.scrollLeft = startScroll - dx
    })
    window.addEventListener('pointerup', function () {
      dragging = false
      list.classList.remove('is-dragging')
    })
    list.addEventListener('click', function (event) {
      if (!moved) return
      moved = false
      event.preventDefault()
      event.stopPropagation()
    }, true)
  }

  // "2.7K" / "2,7 mil" / "2670" depending on the active language.
  function formatCommunityCounts () {
    let format
    try {
      format = new Intl.NumberFormat(document.documentElement.lang || 'en', { notation: 'compact', maximumFractionDigits: 1 })
    } catch (error) {
      format = { format: String }
    }
    document.querySelectorAll('[data-community-count]').forEach(function (stat) {
      stat.lastChild.textContent = format.format(Number(stat.getAttribute('data-community-count'))) + (stat.getAttribute('data-community-suffix') || '')
    })
  }

  function setupScreenshotCarousels () {
    document.querySelectorAll('[data-carousel]').forEach(function (carousel) {
      const track = carousel.querySelector('[data-carousel-track]')
      const slides = Array.from(carousel.querySelectorAll('[data-carousel-slide]'))
      const thumbs = Array.from(carousel.querySelectorAll('[data-carousel-thumb]'))
      const navigation = carousel.querySelector('[data-carousel-navigation]')
      const count = carousel.querySelector('[data-carousel-count]')
      if (!track || !slides.length) return

      let current = 0
      let scheduled = false
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

      function update (index) {
        current = index
        count.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(slides.length).padStart(2, '0')
        count.setAttribute('aria-label', screenshotPosition(index, slides.length))
        thumbs.forEach(function (thumb, i) {
          thumb.setAttribute('aria-pressed', String(i === index))
        })
        const active = thumbs[index]
        if (active) {
          const rail = active.parentElement
          if (active.offsetLeft < rail.scrollLeft || active.offsetLeft + active.offsetWidth > rail.scrollLeft + rail.clientWidth) {
            rail.scrollTo({ left: active.offsetLeft - rail.clientWidth / 2 + active.offsetWidth / 2, behavior: reducedMotion.matches ? 'auto' : 'smooth' })
          }
        }
      }

      function go (index) {
        const target = (index + slides.length) % slides.length
        track.scrollTo({ left: target * track.clientWidth, behavior: reducedMotion.matches ? 'auto' : 'smooth' })
      }

      carousel.querySelector('[data-carousel-prev]').addEventListener('click', function () { go(current - 1) })
      carousel.querySelector('[data-carousel-next]').addEventListener('click', function () { go(current + 1) })
      thumbs.forEach(function (thumb, index) { thumb.addEventListener('click', function () { go(index) }) })
      track.addEventListener('keydown', function (event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        go(current + (event.key === 'ArrowRight' ? 1 : -1))
      })
      track.addEventListener('scroll', function () {
        if (scheduled) return
        scheduled = true
        window.requestAnimationFrame(function () {
          update(Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / track.clientWidth))))
          scheduled = false
        })
      }, { passive: true })
      new ResizeObserver(function () {
        track.scrollTo({ left: current * track.clientWidth, behavior: 'auto' })
      }).observe(track)
      navigation.hidden = false
      window.addEventListener('presskit:languagechange', function () { update(current) })
      update(0)
    })
  }

  function setupGalleryLightbox () {
    const links = Array.prototype.slice.call(document.querySelectorAll('[data-gallery="screenshots"]'))
    if (!links.length) return

    const items = links.map(function (link) {
      const image = link.querySelector('img')
      return {
        element: link,
        href: link.getAttribute('href'),
        title: link.getAttribute('data-gallery-title') || link.getAttribute('title') || '',
        alt: image ? image.getAttribute('alt') || '' : ''
      }
    }).filter(function (item) {
      return item.href
    })

    if (!items.length) return

    let currentIndex = 0
    let returnFocus = null
    const lightbox = document.createElement('div')
    lightbox.className = 'gallery-lightbox'
    lightbox.setAttribute('role', 'dialog')
    lightbox.setAttribute('aria-modal', 'true')
    lightbox.setAttribute('data-l10n-aria-label', 'ui.viewer.label')
    lightbox.innerHTML = [
      '<div class="gallery-lightbox__dialog">',
      '  <figure class="gallery-lightbox__figure">',
      '    <img class="gallery-lightbox__image" alt="">',
      '  </figure>',
      '  <div class="gallery-lightbox__caption">',
      '    <span class="gallery-lightbox__title"></span>',
      '    <span class="gallery-lightbox__count"></span>',
      '    <a class="gallery-lightbox__download" download data-l10n="ui.media.original">Original ↗</a>',
      '  </div>',
      '  <button class="gallery-lightbox__button gallery-lightbox__close" type="button" data-l10n-aria-label="ui.viewer.close">×</button>',
      '  <button class="gallery-lightbox__button gallery-lightbox__prev" type="button" data-l10n-aria-label="ui.carousel.previous">‹</button>',
      '  <button class="gallery-lightbox__button gallery-lightbox__next" type="button" data-l10n-aria-label="ui.carousel.next">›</button>',
      '</div>'
    ].join('')

    document.body.appendChild(lightbox)
    localizePage(lightbox)

    const image = lightbox.querySelector('.gallery-lightbox__image')
    const title = lightbox.querySelector('.gallery-lightbox__title')
    const count = lightbox.querySelector('.gallery-lightbox__count')
    const download = lightbox.querySelector('.gallery-lightbox__download')
    const closeButton = lightbox.querySelector('.gallery-lightbox__close')
    const prevButton = lightbox.querySelector('.gallery-lightbox__prev')
    const nextButton = lightbox.querySelector('.gallery-lightbox__next')

    function render () {
      const item = items[currentIndex]
      image.setAttribute('src', item.href)
      image.setAttribute('alt', item.element.querySelector('img').getAttribute('alt'))
      title.textContent = item.element.getAttribute('data-gallery-title')
      count.textContent = (currentIndex + 1) + ' / ' + items.length
      count.setAttribute('aria-label', screenshotPosition(currentIndex, items.length))
      download.setAttribute('href', item.href)
    }

    function open (index) {
      currentIndex = index
      returnFocus = document.activeElement
      render()
      lightbox.classList.add('is-open')
      document.body.classList.add('gallery-lightbox-open')
      closeButton.focus()
    }

    function close () {
      lightbox.classList.remove('is-open')
      document.body.classList.remove('gallery-lightbox-open')
      if (returnFocus) returnFocus.focus({ preventScroll: true })
    }

    function move (direction) {
      currentIndex = (currentIndex + direction + items.length) % items.length
      render()
    }

    links.forEach(function (link, index) {
      link.addEventListener('click', function (event) {
        event.preventDefault()
        open(index)
      })
    })

    closeButton.addEventListener('click', close)
    prevButton.addEventListener('click', function () { move(-1) })
    nextButton.addEventListener('click', function () { move(1) })
    window.addEventListener('presskit:languagechange', function () {
      if (lightbox.classList.contains('is-open')) render()
    })

    lightbox.addEventListener('click', function (event) {
      if (event.target === lightbox) close()
    })

    document.addEventListener('keydown', function (event) {
      if (!lightbox.classList.contains('is-open')) return

      if (event.key === 'Tab') {
        const focusable = [download, closeButton, prevButton, nextButton]
        const index = focusable.indexOf(document.activeElement)
        event.preventDefault()
        focusable[(index + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length].focus()
      }

      if (event.key === 'Escape') close()
      if (event.key === 'ArrowLeft') move(-1)
      if (event.key === 'ArrowRight') move(1)
    })
  }

  function setupHeroVideo () {
    const video = document.querySelector('[data-hero-video]')
    if (!video) return
    const toggle = document.querySelector('[data-hero-toggle]')
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    function setPaused (paused) {
      if (paused) video.pause()
      else video.play().catch(function () {})
      if (!toggle) return
      toggle.setAttribute('aria-pressed', paused ? 'true' : 'false')
      toggle.setAttribute('data-l10n-aria-label', paused ? 'ui.hero.play' : 'ui.hero.pause')
      localizePage(toggle)
    }

    // The Chinese build of the announcement video has the Chinese logo and call to action.
    function syncSource () {
      const suffix = activeLanguage === 'zh' && video.getAttribute('data-src-zh') ? 'zh' : 'default'
      const src = video.getAttribute('data-src-' + suffix)
      if (video.getAttribute('src') === src) return
      const wasPaused = video.paused
      video.setAttribute('poster', video.getAttribute('data-poster-' + suffix))
      const ambient = document.querySelector('[data-hero-ambient]')
      if (ambient) ambient.style.backgroundImage = "url('" + video.getAttribute('data-poster-' + suffix) + "')"
      video.setAttribute('src', src)
      if (!wasPaused || !reduceMotion) video.play().catch(function () {})
    }

    if (toggle) toggle.addEventListener('click', function () { setPaused(!video.paused) })
    window.addEventListener('presskit:languagechange', syncSource)
    syncSource()
    if (reduceMotion) setPaused(true)
  }

  // Images with a Chinese version (the 友尽大扣篮 logo) swap in when the page is in Chinese.
  function setupLocalizedImages () {
    const images = Array.prototype.slice.call(document.querySelectorAll('img[data-src-zh]'))
    if (!images.length) return
    images.forEach(function (img) {
      img.setAttribute('data-src-default', img.getAttribute('src'))
      img.setAttribute('data-alt-default', img.getAttribute('alt') || '')
    })

    function sync () {
      const suffix = activeLanguage === 'zh' ? 'zh' : 'default'
      images.forEach(function (img) {
        const src = img.getAttribute('data-src-' + suffix)
        if (img.getAttribute('src') === src) return
        img.setAttribute('src', src)
        img.setAttribute('alt', img.getAttribute('data-alt-' + suffix) || img.getAttribute('data-alt-default'))
        img.removeAttribute('width')
        img.removeAttribute('height')
      })
    }
    window.addEventListener('presskit:languagechange', sync)
    sync()
  }

  // Key art windows: each PSD layer moves at its own speed while the window crosses the screen.
  function setupScenes () {
    const scenes = Array.prototype.slice.call(document.querySelectorAll('[data-scene]'))
    if (!scenes.length) return
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const items = scenes.map(function (scene) {
      return {
        scene: scene,
        layers: Array.prototype.slice.call(scene.querySelectorAll('[data-depth]')).map(function (layer) {
          return { element: layer, depth: parseFloat(layer.getAttribute('data-depth')) || 0 }
        })
      }
    })

    function update () {
      const viewport = window.innerHeight
      items.forEach(function (item) {
        const rect = item.scene.getBoundingClientRect()
        if (rect.bottom < -100 || rect.top > viewport + 100) return
        // -1 when the window enters at the bottom, 1 when it leaves at the top.
        const progress = Math.max(-1, Math.min(1, (viewport / 2 - (rect.top + rect.height / 2)) / ((viewport + rect.height) / 2)))
        item.layers.forEach(function (layer) {
          layer.element.style.transform = 'translate3d(0,' + (-progress * layer.depth * rect.height).toFixed(1) + 'px,0)'
        })
      })
    }

    let ticking = false
    function requestUpdate () {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(function () {
        update()
        ticking = false
      })
    }

    window.addEventListener('scroll', requestUpdate, { passive: true })
    window.addEventListener('resize', requestUpdate)
    update()
  }

  // Arriving with a #section (e.g. from the home page's press links): the browser's own jump
  // happens before the language is applied and is lost, so land on the section once set up.
  function scrollToInitialHash () {
    const id = decodeURIComponent(window.location.hash.slice(1))
    const target = id && document.getElementById(id)
    if (target) target.scrollIntoView({ behavior: 'instant', block: 'start' })
  }

  document.addEventListener('DOMContentLoaded', async function () {
    loadAnalytics()
    setupCampaign()
    setupAnalyticsEvents()
    await setupLanguageSelector()
    setupNavigation()
    setupLandingHero()
    setupHeroVideo()
    setupLocalizedImages()
    setupScenes()
    setupYoutubeEmbeds()
    setupTrailer()
    // These fill in from JSON and push the sections below them down, so a #section arrival is
    // repeated once they are in, unless the visitor has started scrolling by then.
    const loading = [setupCommunity(), setupVideos(), setupPress(), setupVoices()]
    setupHangoutVideos()
    setupDiscordInvite()
    setupSteamWidgets()
    setupScreenshotCarousels()
    setupGalleryLightbox()
    scrollToInitialHash()
    let moved = false
    const stop = function () { moved = true }
    ;['wheel', 'touchstart', 'keydown'].forEach(function (type) { window.addEventListener(type, stop, { once: true, passive: true }) })
    // Once the page has its real height, so that "near the section" means it.
    Promise.allSettled(loading).then(setupNews)
    await Promise.allSettled(loading)
    if (!moved) scrollToInitialHash()
  })
}())
