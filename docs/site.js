/* Hero preview deck: stacked cards with swipe, horizontal wheel and arrow controls. */
(() => {
  'use strict'

  function initDeck(deck) {
    const cards = Array.from(deck.querySelectorAll('[data-deck-card]'))
    if (cards.length === 0) return

    const stage = deck.querySelector('[data-deck-stage]')
    const rail = deck.querySelector('[data-deck-rail]')
    const titleEl = deck.querySelector('[data-deck-title]')
    const descEl = deck.querySelector('[data-deck-desc]')
    const indexEl = deck.querySelector('[data-deck-index]')
    const totalEl = deck.querySelector('[data-deck-total]')
    const prevBtn = deck.querySelector('[data-deck-prev]')
    const nextBtn = deck.querySelector('[data-deck-next]')
    const pills = []
    let active = 0

    if (totalEl) totalEl.textContent = String(cards.length).padStart(2, '0')

    if (rail) {
      cards.forEach((card, index) => {
        const pill = document.createElement('button')
        pill.type = 'button'
        pill.className = 'deck-pill'
        pill.setAttribute('role', 'tab')
        pill.setAttribute('aria-label', `${String(index + 1).padStart(2, '0')} · ${card.dataset.title || ''}`)
        const number = document.createElement('span')
        number.className = 'deck-pill-num'
        number.textContent = String(index + 1).padStart(2, '0')
        const label = document.createElement('span')
        label.textContent = card.dataset.title || ''
        pill.append(number, label)
        pill.addEventListener('click', () => show(index))
        rail.append(pill)
        pills.push(pill)
      })
    }

    function show(next) {
      active = ((next % cards.length) + cards.length) % cards.length
      paint(false)
    }

    function paint(instant) {
      const count = cards.length
      const half = Math.floor(count / 2)
      for (let i = 0; i < count; i++) {
        let relative = ((i - active) % count + count) % count
        if (relative > half) relative -= count
        const distance = Math.abs(relative)
        const card = cards[i]
        const visible = distance <= 3
        const position = visible ? relative : (relative > 0 ? 3 : -3)
        const depth = Math.abs(position)
        card.style.zIndex = String(50 - depth)
        card.style.opacity = visible ? (distance === 0 ? '1' : distance === 1 ? '0.8' : distance === 2 ? '0.42' : '0.16') : '0'
        card.style.transform = `translateX(calc(-50% + ${position * 26}px)) translateY(${depth * 12}px) scale(${1 - depth * 0.055}) rotate(${position * 3.4}deg)`
        card.style.filter = distance === 0 ? 'none' : `blur(${depth * 0.4}px) brightness(${1 - depth * 0.09})`
        card.style.pointerEvents = distance === 0 ? 'auto' : 'none'
        card.setAttribute('aria-hidden', distance === 0 ? 'false' : 'true')
        card.classList.toggle('is-active', distance === 0)
      }

      const current = cards[active]
      if (titleEl) titleEl.textContent = current.dataset.title || ''
      if (descEl) descEl.textContent = current.dataset.desc || ''
      if (indexEl) indexEl.textContent = String(active + 1).padStart(2, '0')

      pills.forEach((pill, index) => {
        const on = index === active
        pill.classList.toggle('is-active', on)
        pill.setAttribute('aria-selected', on ? 'true' : 'false')
        pill.tabIndex = on ? 0 : -1
      })

      const pill = pills[active]
      if (rail && pill) {
        const railRect = rail.getBoundingClientRect()
        const pillRect = pill.getBoundingClientRect()
        const target = rail.scrollLeft + (pillRect.left - railRect.left) - (rail.clientWidth - pillRect.width) / 2
        rail.scrollTo({ left: target, behavior: instant ? 'auto' : 'smooth' })
      }
    }

    function step(direction) {
      show(active + direction)
    }

    if (prevBtn) prevBtn.addEventListener('click', () => step(-1))
    if (nextBtn) nextBtn.addEventListener('click', () => step(1))

    deck.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        step(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        step(1)
      }
    })

    if (stage) {
      let pointerId = null
      let startX = 0
      let startY = 0
      let dragging = false

      stage.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return
        pointerId = event.pointerId
        startX = event.clientX
        startY = event.clientY
        dragging = false
        try { stage.setPointerCapture(event.pointerId) } catch {}
      })

      stage.addEventListener('pointermove', (event) => {
        if (event.pointerId !== pointerId) return
        const dx = event.clientX - startX
        const dy = event.clientY - startY
        if (!dragging && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) dragging = true
      })

      const endDrag = (event) => {
        if (event.pointerId !== pointerId) return
        const dx = event.clientX - startX
        const dy = event.clientY - startY
        pointerId = null
        if (dragging && Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1)
        dragging = false
      }
      stage.addEventListener('pointerup', endDrag)
      stage.addEventListener('pointercancel', (event) => {
        if (event.pointerId !== pointerId) return
        pointerId = null
        dragging = false
      })
    }

    let wheelAccum = 0
    let wheelAt = 0
    let wheelReset = 0
    deck.addEventListener('wheel', (event) => {
      const horizontal = Math.abs(event.deltaX) > 2 && Math.abs(event.deltaX) >= Math.abs(event.deltaY) * 0.7
      if (!horizontal && !event.shiftKey) return
      const delta = horizontal ? event.deltaX : event.deltaY
      if (Math.abs(delta) < 1) return
      event.preventDefault()
      wheelAccum += delta
      clearTimeout(wheelReset)
      wheelReset = setTimeout(() => { wheelAccum = 0 }, 200)
      const now = Date.now()
      if (Math.abs(wheelAccum) >= 24 && now - wheelAt >= 240) {
        step(wheelAccum > 0 ? 1 : -1)
        wheelAccum = 0
        wheelAt = now
      }
    }, { passive: false })

    paint(true)
    deck.classList.add('is-ready')
  }

  for (const deck of document.querySelectorAll('[data-deck]')) initDeck(deck)
})()
