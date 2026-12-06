import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './style.css'
import { blockCount, createTower, removableCount } from './tower.js'

const byId = (id) => document.getElementById(id)
const canvas = byId('tower')
const reset = byId('reset')
const retry = byId('retry')
const turnLeft = byId('turn-left')
const turnRight = byId('turn-right')
const sceneStatus = byId('scene-status')
const viewAngle = byId('view-angle')
const removedCount = byId('removed')
const remainingCount = byId('remaining')
const progress = byId('progress')
const bestCount = byId('best')
const message = byId('stage-message')
const stageTitle = byId('stage-title')
const stageDetail = byId('stage-detail')
const announcement = byId('announcement')
const recordKey = 'timberline.best.v2'
const formatCount = (value) => String(value).padStart(2, '0')
let best = 0
let phase = 'loading'
let selection = null
let gesture = null

try {
  const saved = Number(localStorage.getItem(recordKey))
  if (Number.isInteger(saved) && saved >= 0 && saved <= removableCount) best = saved
} catch {
  // The round still works with browser storage disabled.
}
bestCount.textContent = formatCount(best)

function renderState(state) {
  const previousPhase = phase
  phase = state.phase
  selection = state.selection
  if (best < state.standingScore) {
    best = state.standingScore
    bestCount.textContent = formatCount(best)
    try {
      localStorage.setItem(recordKey, String(best))
    } catch {
      // Keep the record in memory for this session.
    }
  }
  removedCount.textContent = formatCount(state.removed)
  remainingCount.textContent = `${state.remaining} / ${blockCount}`
  progress.value = state.remaining
  viewAngle.textContent = `${String(state.angle).padStart(3, '0')}°`

  const roundOver = phase === 'collapsed' || phase === 'cleared'
  message.hidden = !roundOver
  sceneStatus.textContent = {
    ready: 'Tower ready',
    pulling: 'Removing block',
    settling: 'Settling',
    collapsed: 'Tower down',
    cleared: 'Round complete',
  }[phase]
  if (phase === previousPhase) return

  if (roundOver) {
    stageTitle.textContent = phase === 'collapsed' ? 'Tower down.' : 'Tower still standing.'
    const noun = state.removed === 1 ? 'block' : 'blocks'
    stageDetail.textContent = `You removed ${state.removed} ${noun}. Best standing score ${best}.`
    announcement.textContent = `${stageTitle.textContent} ${stageDetail.textContent}`
    if (document.activeElement === canvas) retry.focus()
  } else if (phase === 'ready') {
    announcement.textContent = `${state.remaining} blocks remaining. Tower ready.`
  }
}

async function start() {
  const tower = await createTower(canvas, renderState)
  for (const control of [reset, turnLeft, turnRight]) control.disabled = false
  reset.addEventListener('click', () => tower.reset())
  retry.addEventListener('click', () => {
    tower.reset()
    canvas.focus()
  })
  turnLeft.addEventListener('click', () => tower.orbit(-90))
  turnRight.addEventListener('click', () => tower.orbit(90))

  canvas.addEventListener('pointerdown', (event) => {
    if (gesture || event.button !== 0 || !event.isPrimary) return
    const target = phase === 'ready' ? tower.blockAt(event) : null
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, target, moved: false }
    canvas.setPointerCapture(event.pointerId)
  })

  canvas.addEventListener('pointermove', (event) => {
    if (!gesture) {
      const id = phase === 'ready' ? tower.blockAt(event) : null
      canvas.dataset.target = String(id !== null)
      tower.select(id)
      return
    }
    if (gesture.id !== event.pointerId) return
    const dx = event.clientX - gesture.x
    const dy = event.clientY - gesture.y
    if (!gesture.moved && Math.hypot(dx, dy) < 5) return

    gesture.moved = true
    gesture.x = event.clientX
    gesture.y = event.clientY
    canvas.dataset.orbit = 'true'
    tower.select(null)
    tower.orbit(-dx * 0.42, -dy * 0.006)
  })

  canvas.addEventListener('pointerup', (event) => {
    if (gesture?.id !== event.pointerId) return
    if (!gesture.moved && gesture.target !== null && tower.blockAt(event) === gesture.target) {
      tower.remove(gesture.target)
    }
    stopGesture()
  })

  function stopGesture() {
    gesture = null
    canvas.dataset.orbit = 'false'
    canvas.dataset.target = 'false'
  }

  canvas.addEventListener('lostpointercapture', stopGesture)
  canvas.addEventListener('pointerleave', () => {
    if (gesture) return
    canvas.dataset.target = 'false'
    tower.select(null)
  })

  canvas.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      const block = tower.selectNext(event.key === 'ArrowRight' ? 1 : -1)
      if (block) announcement.textContent = `Selected layer ${block.layer + 1}, block ${block.slot + 1} of 3.`
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (selection !== null) tower.remove(selection)
    } else if (event.key === 'Escape') {
      tower.select(null)
    }
  })
}

start().catch((error) => {
  console.error(error)
  sceneStatus.textContent = 'Unavailable'
  stageTitle.textContent = 'Couldn’t start the game.'
  stageDetail.textContent = 'Reload in a browser with WebGL and hardware acceleration enabled.'
  message.hidden = false
  retry.hidden = true
  announcement.textContent = stageTitle.textContent
})
