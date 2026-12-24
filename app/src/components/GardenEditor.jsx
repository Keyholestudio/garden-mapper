// GardenEditor.jsx - Top-level layout shell
// Phase 5: save/load localStorage, garden switcher
// Phase 7: responsive breakpoints
// ⚠️ TOKEN WARNING (72 KB) - Confirm with Rob before loading this file in full.
// Consider whether the needed logic can be found via targeted offset/limit read or grep first.
// Candidate for future splitting: state management, event handlers, and render could be separate files.

import { useRef, useState, useEffect, useCallback, lazy, Suspense } from 'react'
import { Capacitor } from '@capacitor/core'
import { IS_NATIVE, stickerSrc } from '../utils/cdnUtils'
import Konva from 'konva'
import { useGardenState, TEXTURE_MAP, PLANT_VARIANTS, SIZE_MAP, DECOR_VARIANTS }  from '../hooks/useGardenState'
import { useDrawTools }    from '../hooks/useDrawTools'
import { useSelection }    from '../hooks/useSelection'
import { PLANT_CATALOG, PLANT_CATALOG_TRAY, useLazyPacks } from '../hooks/usePlantCatalog'
import { addPlant }        from '../utils/plantUtils'
import { insertPointNearestSegment } from '../hooks/useSelection'
import { saveGarden, loadGarden, createNewGarden, readGardens, readLastGardenIndex, writeLastGardenIndex } from '../hooks/useSaveLoad'
import { useAuth } from '../hooks/useAuth'
import { useSubscription } from '../hooks/useSubscription'
import SubscribeModal from './SubscribeModal'
import AccountModal   from './AccountModal'
import SignInModal         from './SignInModal'
import NewUserSignInModal  from './NewUserSignInModal'
import NewUserEmailModal   from './NewUserEmailModal'
import MoreModal      from './MoreModal'
import RestorePrompt from './RestorePrompt'
import { seedDreamGarden, fetchDreamGardenUpdate } from '../hooks/useDreamGarden'
import { softDeleteCloudGarden } from '../supabase'
import { addRectStruct, isFreeMode, applyColourOrTexture, applyRoofStripTexture, refreshRoofStripTexture, applyPathTexture, updatePathTextureWidth, tryMergeRects } from '../utils/drawUtils'
import { drawRockBorders, buildRockBorderGroup, drawPicketFences, buildPicketFenceGroup, refreshPicketFenceGroup } from '../utils/rockBorderUtils'
import { useBreakpoint } from '../hooks/useBreakpoint'
import { useRecentPlants } from '../hooks/useRecentPlants'
import { useAudio } from '../hooks/useAudio'
import { useCreatures } from '../hooks/useCreatures'
import LogoBar        from './LogoBar'
import BottomBar      from './BottomBar'
import PlantTray      from './PlantTray'
import GardenCanvas, { drawGrid }  from './GardenCanvas'
import RightPanel    from './RightPanel'
import SetupOverlay  from './SetupOverlay'
import GardenSwitcher from './GardenSwitcher'
import PromoBanner from './PromoBanner'
const ExportModal = lazy(() => import('./ExportModal'))
import MobileSheet from './MobileSheet'
import './GardenEditor.css'

// ── Layer zone constants ─────────────────────────────────────────
// Within plantLayer (bottom → top):
//   TREE_ZONE  : 0 - 999   - trees render below plants/decor
//   PLANT_ZONE : 1000-1999 - plants + decor render above trees
const TREE_FAMILIES  = new Set(['Conifer Tree', 'Deciduous Tree', 'Fruit Tree'])
const TREE_ZONE_MAX  = 999
const PLANT_ZONE_MIN = 1000

// Returns true if the plant entry (from plantDataRef) is a tree
const isTreeFamily = (family) => TREE_FAMILIES.has(family)

// Place a newly-added group into its correct zone (top of its zone)
const placeInZone = (group, family, layer) => {
  const siblings = layer.find('Group')
  if (isTreeFamily(family)) {
    // Top of tree zone: find highest tree zIndex, or default to 0
    const treeZs = siblings
      .filter(g => g !== group && TREE_FAMILIES.has(g._family))
      .map(g => g.zIndex())
    const target = treeZs.length ? Math.max(...treeZs) + 1 : 0
    group.zIndex(Math.min(target, TREE_ZONE_MAX))
  } else {
    // Top of plant zone: just move to top (plant zone is always above tree zone)
    group.moveToTop()
  }
  // Tag the group for zone lookups (avoids needing to reach into plantDataRef)
  group._family = family
}

// Module-level Garden Friends catalog (must be outside component to avoid TDZ in useCallback)
const GARDEN_FRIENDS_CATALOG = {
  'bumbler':  { key: 'bumbler',  label: 'Bumbler',  family: 'Garden Friend', size: 'BEE',      decorGroup: 'bumbler',  src: '/creatures/bee/Bee-Up-Right.png' },
  'squirrel': { key: 'squirrel', label: 'Squirrel', family: 'Garden Friend', size: 'SQUIRREL', decorGroup: 'squirrel', src: '/creatures/squirrel/squirrel_1.png' },
}

export default function GardenEditor() {
  const state = useGardenState()
  const { isMobile, isTablet, isDesktop, breakpoint, isLandscapeMobile } = useBreakpoint()

  // Controlled season visibility state — resets from plantDataRef when selection changes
  const [selectedSeasons, setSelectedSeasons] = useState(['spring','summer','fall','winter'])
  const { recents, addRecent, removeRecent, clearRecents, hidden: recentsHidden, setHidden: setRecentsHidden } = useRecentPlants()
  const { loadPack, getPackEntries, isPackLoaded, isPackLoading, PACK_REGISTRY } = useLazyPacks()

  // Preload all texture images on mount so roof/path textures apply synchronously
  // (avoids black-flash on Android WebView where images are cold-cached)
  // preloadAllTextures removed — textures load async via applyRoofStripTexture onloadps

  // Load all lazy packs on mount - ensures packs are available on mobile
  // where the PlantTray scroll trigger never fires
  useEffect(() => {
    PACK_REGISTRY.filter(p => !p.eager).forEach(p => loadPack(p.id))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const lazyPacksProps = {
    registry: PACK_REGISTRY.filter(p => !p.eager),
    loaded:   Object.fromEntries(PACK_REGISTRY.filter(p => !p.eager && isPackLoaded(p.id)).map(p => [p.id, getPackEntries(p.id)])),
    loading:  Object.fromEntries(PACK_REGISTRY.filter(p => !p.eager).map(p => [p.id, isPackLoading(p.id)])),
  }
  const stageRef    = useRef(null)
  const layersRef   = useRef({})
  const showGridRef = useRef(state.showGrid) // always-current ref for snap in dragmove closures
  const multiSelectionRef = useRef([])       // always-current ref for drag-all in multiSelect
  const currentSeasonRef  = useRef(state.currentSeason) // always-current ref so applySeasonOpacity closures don't go stale
  const [stageReady, setStageReady] = useState(false)
  const stageReadyRef = useRef(false) // ref so closures always see current value
  const [scaleLabel, setScaleLabel] = useState('1 cell = 3 in')

  // Phase 5: save/load state
  const [currentGardenIndex, setCurrentGardenIndex] = useState(0)

  // ── Lasso select mode ──────────────────────────────────────────────────────
  const [lassoMode, setLassoMode] = useState(false)
  const lassoModeRef = useRef(false)   // always-current for pointer event closures
  const lassoRectRef = useRef(null)    // Konva.Rect drawn on uiLayer during drag
  const lassoStartRef = useRef(null)   // { x, y } world coords where drag started
  const clearSelectionRef = useRef(null) // kept current after clearSelection is defined; used by stage event closures
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [saveFlash, setSaveFlash] = useState(false)
  // Ref so save always reads the latest index without stale closures
  const currentGardenIndexRef = useRef(0)
  // Auto-save: debounced timer ref - fires 1.5s after last placement/change
  const autoSaveTimerRef = useRef(null)

  // ── Auth + cloud sync ────────────────────────────────────────────
  // Ref-based callback - set after all handlers are defined, avoids stale closure
  const loadGardenFromCloudRef = useRef(null)
  // isSubscribedRef: lets useAuth read the latest subscription state without hook ordering issues
  const isSubscribedRef = useRef(false)

  const {
    user,
    showRestorePrompt, cloudGardenData, restoreFromCloud, dismissRestore,
    showConflictPrompt, conflictGardens, resolveConflictLoadCloud, resolveConflictKeepLocal,
    ghostGardens, loadGhostGarden, deleteGhostGarden,
    cloudUpdateAvailable, dismissCloudUpdate, applyCloudUpdate,
    syncToCloud, syncStatus, signInWithGoogle, sendMagicLink, verifyOtp, signOut,
  } = useAuth({
    getLocalGardens: () => readGardens(),
    getIsSubscribed: () => isSubscribedRef.current,
    setLocalGardens: (gardens, loadIdx = 0) => {
      localStorage.setItem('gardenData', JSON.stringify(gardens))
      // Delegate to the ref - set after all handlers are defined below
      // If stage isn't ready yet, retry every 200ms until it is (max 5s)
      const tryLoad = (attemptsLeft) => {
        if (loadGardenFromCloudRef.current && stageReadyRef.current) {
          loadGardenFromCloudRef.current(loadIdx)
        } else if (attemptsLeft > 0) {
          setTimeout(() => tryLoad(attemptsLeft - 1), 200)
        } else {
          console.warn('[Editor] setLocalGardens: stage never became ready')
        }
      }
      tryLoad(25) // 25 * 200ms = 5s max wait
    },
  })

  // ── Subscription status (unified: Stripe on web, RC on native) ──
  const { isSubscribed, loading: subscriptionLoading, openCheckout, purchase, restorePurchases, checkoutLoading, error: stripeError } = useSubscription(user?.id)
  // Keep ref in sync so useAuth's restoreFromCloud always reads current subscription state
  useEffect(() => { isSubscribedRef.current = isSubscribed }, [isSubscribed])

  // After Google OAuth redirect: the page fully reloads, so in-memory state is gone.
  // We persist the pending plan in sessionStorage before navigating away,
  // then consume it here once the user lands back signed-in.
  useEffect(() => {
    if (!user || subscriptionLoading) return;
    const plan = sessionStorage.getItem('pendingPurchasePlan');
    if (plan) {
      sessionStorage.removeItem('pendingPurchasePlan');
      // Small delay to let useSubscription initialise with the fresh userId
      setTimeout(() => purchase(plan), 500);
    }
  }, [user, subscriptionLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Show upsell when: signed out, OR signed in + not subscribed (loading finished).
  // Prevents false positive during async fetch by waiting for subscriptionLoading to settle.
  const showSubscribeUpsell = !user || (!subscriptionLoading && !isSubscribed)

  // ── Audio ──
  const audio = useAudio({ isSubscribed })

  // ── Creatures ──
  // Garden Friends animate on plantLayer — no separate layer needed
  const { notifyCreaturePlaced, notifyCreatureRemoved, ensureAnimation, creatureStateRef } = useCreatures(stageRef, layersRef, state.plantDataRef)
  const CREATURE_IDS = new Set(['bumbler', 'squirrel'])
  // Garden Friends tap — arm pendingPlantRef directly (like plant click-to-place).
  // Do NOT change currentMode — that would navigate the user to the Decor panel.
  const handlePathSubTool = useCallback((id) => {
    if (id && CREATURE_IDS.has(id)) {
      const entry = GARDEN_FRIENDS_CATALOG[id]
      if (!entry) return
      pendingPlantRef.current = null
      const img = new Image()
      img.onload = () => { pendingPlantRef.current = { ...entry, _img: img } }
      img.onerror = () => console.warn('[Garden Friends] Image not found:', entry.src)
      img.src = stickerSrc(entry.src)
      state.setPathSubTool(null)
      // Stay in 'paths' mode so the Garden Friends panel stays visible
      // handleCanvasClick will place and return to select
    } else {
      state.setPathSubTool(id)
    }
  }, [state.setPathSubTool])

  const [subscribeModalOpen, setSubscribeModalOpen] = useState(false)
  const [accountModalOpen, setAccountModalOpen] = useState(false)
  const [signInModalOpen, setSignInModalOpen] = useState(false)
  const [newUserSignInModalOpen, setNewUserSignInModalOpen] = useState(false)
  const [newUserEmailModalOpen, setNewUserEmailModalOpen]   = useState(false)
  const [moreModalOpen, setMoreModalOpen] = useState(false)

  // ── Image loading helpers ──
  // Capacitor's WebViewLocalServer has a fixed thread pool for serving APK assets.
  // Concurrent image requests beyond pool size block each other → random onerror failures.
  // Fix: load sequentially (one at a time) on native to avoid thread pool contention.
  // IS_NATIVE imported from cdnUtils — same as Capacitor.isNativePlatform()

  const loadImgWithRetry = useCallback((src, maxRetries = 3, retryBase = 200) => {
    return new Promise(resolve => {
      let attempt = 0
      const try_ = () => {
        const img = new Image()
        img.onload  = () => resolve(img)
        img.onerror = () => {
          attempt++
          if (attempt < maxRetries) setTimeout(try_, retryBase * Math.pow(2, attempt - 1))
          else resolve(null)
        }
        img.src = src
      }
      try_()
    })
  }, [])

  // Sequential loader (native): drains queueRef one at a time, calls onEach after each load.
  const loadSequentialImgs = useCallback(async (qRef, getSrc, onEach) => {
    const result = {}
    while (qRef.current.length > 0) {
      const p = qRef.current.shift()
      const img = await loadImgWithRetry(getSrc(p), 3, 300)
      if (img) { result[p.key] = img; if (onEach) onEach(p.key, img) }
    }
    return result
  }, [loadImgWithRetry])

  // Batched loader (web): drains queueRef in groups of 10, 50ms delay between batches.
  // onBatch receives only the NEW entries from each batch (not cumulative) — keeps state updates small.
  const loadBatchedImgs = useCallback(async (qRef, getSrc, onBatch) => {
    const BATCH = 10; const DELAY = 50
    const result = {}
    while (qRef.current.length > 0) {
      const batch = qRef.current.splice(0, BATCH)
      const batchResult = {}
      const settled = await Promise.all(batch.map(p => loadImgWithRetry(getSrc(p)).then(img => ({ key: p.key, img }))))
      settled.forEach(({ key, img }) => { if (img) { result[key] = img; batchResult[key] = img } })
      if (onBatch && Object.keys(batchResult).length > 0) onBatch(batchResult)
      if (qRef.current.length > 0) await new Promise(r => setTimeout(r, DELAY))
    }
    return result
  }, [loadImgWithRetry])

  // ── Image loading ──
  const [loadedImages, setLoadedImages] = useState({})
  const loadedImagesRef = useRef({}) // ref so setLocalGardens closure sees current images
  const imgQueueRef    = useRef([])  // mutable load queue — prioritize() prepends to this

  // Build garden-first load order: plants used in saved garden load before the rest.
  const buildImgLoadOrder = useCallback(() => {
    let gardenKeys = new Set()
    try {
      const raw = localStorage.getItem('gardenData')
      if (raw) {
        const gardens = JSON.parse(raw)
        const list = Array.isArray(gardens) ? gardens : [gardens]
        list.forEach(g => (g?.plants || []).forEach(p => { if (p.key) gardenKeys.add(p.key) }))
      }
    } catch {}
    const seen = new Set()
    const priority = [], rest = []
    PLANT_CATALOG_TRAY.forEach(p => {
      if (seen.has(p.key)) return
      seen.add(p.key)
      if (gardenKeys.has(p.key)) priority.push(p)
      else rest.push(p)
    })
    return [...priority, ...rest]
  }, [])

  useEffect(() => {
    const ordered = buildImgLoadOrder()
    imgQueueRef.current = [...ordered]
    // getSrc: pack entries omit src and rely on key-based filename convention
    const getSrc = p => p.src || `/stickers/${p.key}.webp`
    const getSrcNative = p => stickerSrc(p.src || `/stickers/${p.key}.webp`)

    if (IS_NATIVE) {
      // Native: sequential loading from CDN to avoid WebViewLocalServer thread pool contention
      loadSequentialImgs(imgQueueRef, getSrcNative, (key, img) => {
        loadedImagesRef.current = { ...loadedImagesRef.current, [key]: img }
        setLoadedImages(prev => ({ ...prev, [key]: img }))
      })
    } else {
      // Web: batched loading (relative paths, served locally)
      loadBatchedImgs(imgQueueRef, getSrc, batchResult => {
        loadedImagesRef.current = { ...loadedImagesRef.current, ...batchResult }
        setLoadedImages(prev => ({ ...prev, ...batchResult }))
      }).then(() => {
        // Post-load sweep: retry anything still missing
        const failed = PLANT_CATALOG_TRAY.filter(p => !loadedImagesRef.current[p.key])
        if (failed.length > 0) {
          const retryQ = { current: [...failed] }
          loadBatchedImgs(retryQ, getSrc, batchResult => {
            loadedImagesRef.current = { ...loadedImagesRef.current, ...batchResult }
            setLoadedImages(prev => ({ ...prev, ...batchResult }))
          })
        }
      })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Intentionally empty deps: loaders are stable useCallbacks, IS_NATIVE is a module constant.
  // Re-running this effect would reset imgQueueRef and restart the entire load from scratch.

  // Inject keys to the front of the image load queue (search priority).
  // Safe to call at any time; skips already-loaded keys and keys already near the front.
  const prioritizeImages = useCallback((keys) => {
    if (!keys?.length) return
    const byKey = {}
    PLANT_CATALOG_TRAY.forEach(p => { byKey[p.key] = p })
    const frontKeys = new Set(imgQueueRef.current.slice(0, 20).map(p => p.key))
    const toPromote = keys
      .filter(k => !loadedImagesRef.current[k] && !frontKeys.has(k) && byKey[k])
      .map(k => byKey[k])
    if (toPromote.length === 0) return
    const promoteSet = new Set(toPromote.map(p => p.key))
    imgQueueRef.current = [
      ...toPromote,
      ...imgQueueRef.current.filter(p => !promoteSet.has(p.key)),
    ]
  }, [])

  // This effect is now a no-op — pack images are loaded via the main imgQueueRef pipeline
  // (PLANT_CATALOG_TRAY includes all pack entries). Kept as a stub to preserve the
  // Konva canvas swap logic for already-placed plants whose image arrives late.
  const loadedPackKeysRef = useRef({})
  useEffect(() => {
    const allPackEntries = Object.values(lazyPacksProps.loaded || {}).flat()
    const newEntries = allPackEntries.filter(p => !loadedPackKeysRef.current[p.key])
    if (newEntries.length === 0) return
    newEntries.forEach(p => { loadedPackKeysRef.current[p.key] = true })
    // Images already streamed in via imgQueueRef — just do the Konva canvas swap
    const plantLayer = layersRef.current.plantLayer
    if (!plantLayer) return
    let needsDraw = false
    plantLayer.find('Group').forEach(group => {
      const id = group.id()
      const d  = state.plantDataRef.current[id]
      if (!d) return
      const img = loadedImagesRef.current[d.key]
      if (!img) return
      const konvaImg = group.findOne('Image')
      if (konvaImg && konvaImg.image() !== img) { konvaImg.image(img); needsDraw = true }
    })
    if (needsDraw) plantLayer.batchDraw()
  }, [lazyPacksProps.loaded])

  // ── Swap placeholder Konva nodes when catalog images arrive ──────────────
  // When loadedImages updates (images stream in on native), walk the plant layer
  // and replace any placeholder Image nodes with the real loaded image.
  // This is the same pattern used for lazy pack image swaps below.
  useEffect(() => {
    const plantLayer = layersRef.current.plantLayer
    if (!plantLayer) return
    let needsDraw = false
    plantLayer.find('Group').forEach(group => {
      const id = group.id()
      const d  = state.plantDataRef.current[id]
      if (!d) return
      const realImg = loadedImages[d.key]
      if (!realImg) return
      // Skip if this sticker is showing a variant image — don't clobber it with the catalog default
      if (d.variantSrc) return
      const konvaImg = group.findOne('Image')
      // Only swap if the node is still showing a placeholder (width/height === size px, src !== real img)
      if (konvaImg && konvaImg.image() !== realImg) {
        konvaImg.image(realImg)
        needsDraw = true
      }
    })
    if (needsDraw) plantLayer.batchDraw()
  }, [loadedImages])

  // Keep showGridRef + currentSeasonRef current
  useEffect(() => { showGridRef.current = state.showGrid }, [state.showGrid])
  useEffect(() => { currentSeasonRef.current = state.currentSeason }, [state.currentSeason])

  // ── Window resize ─────────────────────────────────────────────────────────
  // GardenCanvas has a ResizeObserver that handles most resize cases.
  // This also catches window resize events (e.g. restoring from snap, browser
  // zoom-out) so the Konva stage remeasures its container.
  // NOTE (#32): browser zoom-IN on Chrome/Brave does not reliably fire resize
  // events - zooming in clips the right panel until page is refreshed.
  // Zoom-out works fine. Known limitation, deferred.
  useEffect(() => {
    if (!stageReady) return
    const updateStage = () => {
      requestAnimationFrame(() => {
        const stage = stageRef.current
        const { gridLayer } = layersRef.current
        if (!stage) return
        const wrap = stage.container()?.parentElement
        if (!wrap) return
        stage.width(wrap.clientWidth)
        stage.height(wrap.clientHeight)
        if (gridLayer) drawGrid(stage, gridLayer, state.showGrid, state.gardenUnit, state.currentSeason)
        stage.batchDraw()
      })
    }
    window.addEventListener('resize', updateStage)
    return () => window.removeEventListener('resize', updateStage)
  }, [stageReady])

  // ── Season visibility - mirrors v8 updatePlantVisibility() ──
  // Runs whenever season changes. Fades plants not visible in the current season.
  useEffect(() => {
    const { plantLayer } = layersRef.current
    if (!plantLayer || !stageReady) return
    const SEASON_NAMES = ['spring', 'summer', 'fall', 'winter']
    const sN = SEASON_NAMES[state.currentSeason]
    plantLayer.find('Group').forEach(g => {
      const d = state.plantDataRef.current[g.id()]
      if (!d) return
      if (d.transparent) { g.opacity(0.35); return }
      g.opacity(d.seasons?.includes(sN) ? 1 : 0.1)
    })
    plantLayer.batchDraw()
  }, [state.currentSeason, stageReady])

  // ── Multi-select yellow highlight ──
  // Keep multiSelectionRef in sync for drag-all closures
  useEffect(() => {
    multiSelectionRef.current = state.multiSelection || []
    // Auto-exit lasso when selection is cleared (e.g. user taps background)
    if (!state.multiSelection || state.multiSelection.length === 0) {
      lassoModeRef.current = false
      setLassoMode(false)
    }
  }, [state.multiSelection])

  // Keep lassoModeRef in sync for event handler closures
  useEffect(() => { lassoModeRef.current = lassoMode }, [lassoMode])

  // ── Garden Friend anchor indicator ───────────────────────────────────────────────
  // Helper: draw/update the crosshair at (ax, ay). Called on select + after drag.
  const drawCreatureAnchor = useCallback((ax, ay) => {
    const { uiLayer } = layersRef.current
    if (!uiLayer) return
    uiLayer.find('#__creatureAnchor').forEach(n => n.destroy())
    const R = 10
    uiLayer.add(
      new Konva.Line({ id: '__creatureAnchor', points: [ax - R - 4, ay, ax + R + 4, ay], stroke: '#FDD835', strokeWidth: 1, listening: false }),
      new Konva.Line({ id: '__creatureAnchor', points: [ax, ay - R - 4, ax, ay + R + 4], stroke: '#FDD835', strokeWidth: 1, listening: false }),
      new Konva.Circle({ id: '__creatureAnchor', x: ax, y: ay, radius: R, stroke: '#FDD835', strokeWidth: 1.5, dash: [3,3], listening: false }),
      new Konva.Circle({ id: '__creatureAnchor', x: ax, y: ay, radius: 3,  fill: '#FDD835', listening: false }),
    )
    uiLayer.batchDraw()
  }, [])

  const clearCreatureAnchor = useCallback(() => {
    const { uiLayer } = layersRef.current
    if (!uiLayer) return
    uiLayer.find('#__creatureAnchor').forEach(n => n.destroy())
    uiLayer.batchDraw()
  }, [])

  // Show anchor when a Garden Friend is selected; clear when deselected
  useEffect(() => {
    const sel = state.selectedPlant
    if (!sel) { clearCreatureAnchor(); return }
    const d = state.plantDataRef.current[sel.id]
    if (!d || d.family !== 'Garden Friend') { clearCreatureAnchor(); return }
    // Read from creatureStateRef — this is the true path centroid, not the bee's live position
    const s = creatureStateRef.current[sel.id]
    if (s?.anchorX != null) {
      drawCreatureAnchor(s.anchorX, s.anchorY)
    } else {
      // Fallback if animation hasn't initialised yet (freshly placed bee)
      // Wait one frame so the animation loop can set anchorX/Y first
      requestAnimationFrame(() => {
        const s2 = creatureStateRef.current[sel.id]
        const ax = s2?.anchorX ?? (sel.group.x() + (sel.group.width() || 15) / 2)
        const ay = s2?.anchorY ?? (sel.group.y() + (sel.group.height() || 15) / 2)
        drawCreatureAnchor(ax, ay)
      })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.selectedPlant, stageReady])

  // Redraws highlight rects on uiLayer whenever multiSelection changes
  const multiHighlightRef = useRef([])
  useEffect(() => {
    const { uiLayer } = layersRef.current
    if (!uiLayer) return
    // Clear old highlights
    multiHighlightRef.current.forEach(r => r.destroy())
    multiHighlightRef.current = []
    if (state.multiSelection?.length > 0) {
      const stage = stageRef.current
      state.multiSelection.forEach(({ shape }) => {
        if (!shape || !stage) return
        // getClientRect() returns coords relative to the canvas container (not screen)
        // Mirrors v8 drawMultiHighlight exactly
        const box = shape.getClientRect()
        const sc  = stage.scaleX()
        const ox  = stage.x(), oy = stage.y()
        const pad = 6
        const wx  = (box.x - ox) / sc - pad / sc
        const wy  = (box.y - oy) / sc - pad / sc
        const ww  = box.width  / sc + (pad * 2) / sc
        const wh  = box.height / sc + (pad * 2) / sc
        const r = new Konva.Rect({
          x: wx, y: wy, width: ww, height: wh,
          stroke: '#FFD600', strokeWidth: 2,
          strokeScaleEnabled: false,
          dash: [8, 4], fill: 'rgba(255,214,0,0.10)',
          listening: false,
        })
        uiLayer.add(r)
        multiHighlightRef.current.push(r)
      })
    }
    uiLayer.batchDraw()
  }, [state.multiSelection, stageReady])

  // ── Lasso: wire/unwire stage pointer events whenever lassoMode toggles ──────────────────
  useEffect(() => {
    const stage = stageRef.current
    const { uiLayer, plantLayer } = layersRef.current
    if (!stage || !uiLayer || !plantLayer) return

    if (!lassoMode) {
      // Clean up any lingering rect when mode is turned off
      if (lassoRectRef.current) { lassoRectRef.current.destroy(); lassoRectRef.current = null }
      return
    }

    // Lasso active: capture mousedown/mousemove/mouseup on the stage container
    const container = stage.container()

    const onDown = (e) => {
      if (!lassoModeRef.current) return
      if (e.button !== 0) return  // left button only
      // Get world coords from stage
      const stageBox = container.getBoundingClientRect()
      const sc = stage.scaleX()
      const wx = (e.clientX - stageBox.left - stage.x()) / sc
      const wy = (e.clientY - stageBox.top  - stage.y()) / sc
      lassoStartRef.current = { x: wx, y: wy }
      // Create the dashed selection rect on uiLayer
      if (lassoRectRef.current) { lassoRectRef.current.destroy() }
      const rect = new Konva.Rect({
        x: wx, y: wy, width: 0, height: 0,
        stroke: '#FFD600', strokeWidth: 1.5,
        strokeScaleEnabled: false,
        dash: [6, 4], fill: 'rgba(255,214,0,0.08)',
        listening: false,
      })
      uiLayer.add(rect)
      lassoRectRef.current = rect
      uiLayer.batchDraw()
    }

    const onMove = (e) => {
      if (!lassoModeRef.current || !lassoStartRef.current || !lassoRectRef.current) return
      const stageBox = container.getBoundingClientRect()
      const sc = stage.scaleX()
      const wx = (e.clientX - stageBox.left - stage.x()) / sc
      const wy = (e.clientY - stageBox.top  - stage.y()) / sc
      const x  = Math.min(wx, lassoStartRef.current.x)
      const y  = Math.min(wy, lassoStartRef.current.y)
      const w  = Math.abs(wx - lassoStartRef.current.x)
      const h  = Math.abs(wy - lassoStartRef.current.y)
      lassoRectRef.current.x(x); lassoRectRef.current.y(y)
      lassoRectRef.current.width(w); lassoRectRef.current.height(h)
      uiLayer.batchDraw()
    }

    const onUp = (e) => {
      if (!lassoModeRef.current || !lassoStartRef.current || !lassoRectRef.current) return
      const lx = lassoRectRef.current.x(), ly = lassoRectRef.current.y()
      const lw = lassoRectRef.current.width(), lh = lassoRectRef.current.height()
      lassoRectRef.current.destroy(); lassoRectRef.current = null
      lassoStartRef.current = null
      uiLayer.batchDraw()
      // Skip tiny drags (user just clicked, didn't drag)
      if (lw < 5 && lh < 5) return
      // Find all plant groups whose bounding box intersects the lasso rect
      const sc2 = stage.scaleX()
      const lassoIntersects = (shape) => {
        const box = shape.getClientRect({ skipTransform: false })
        const bx = (box.x - stage.x()) / sc2
        const by = (box.y - stage.y()) / sc2
        const bw = box.width  / sc2
        const bh = box.height / sc2
        return bx + bw > lx && bx < lx + lw && by + bh > ly && by < ly + lh
      }
      const hit = []
      // Plants
      plantLayer.find('Group').forEach(group => {
        const id = group.id()
        if (!state.plantDataRef.current[id]) return  // not a plant group
        if (lassoIntersects(group)) hit.push({ id, kind: 'plant', shape: group })
      })
      // Structs (fences, beds, pools, paths, buildings, decor, etc.)
      const { structLayer } = layersRef.current
      if (structLayer) {
        structLayer.getChildren().forEach(shape => {
          const id = shape.id()
          if (!id || !state.structDataRef.current[id]) return  // not a registered struct
          if (lassoIntersects(shape)) hit.push({ id, kind: 'struct', shape })
        })
      }
      if (hit.length === 0) return
      // Add to (or replace) multiSelection
      state.setMultiSelection(prev => {
        const existing = prev || []
        const existingIds = new Set(existing.map(i => i.id))
        const newItems = hit.filter(i => !existingIds.has(i.id))
        return [...existing, ...newItems]
      })
    }

    // Touch helpers — extract clientX/Y from first touch
    const onTouchDown = (e) => {
      if (!lassoModeRef.current) return
      if (e.touches.length !== 1) return
      const t = e.touches[0]
      e.preventDefault()  // prevent scroll/pan while lasso is drawing
      onDown({ button: 0, clientX: t.clientX, clientY: t.clientY })
    }
    const onTouchMove = (e) => {
      if (!lassoModeRef.current || !lassoStartRef.current) return
      if (e.touches.length !== 1) return
      const t = e.touches[0]
      e.preventDefault()
      onMove({ clientX: t.clientX, clientY: t.clientY })
    }
    const onTouchUp = (e) => {
      if (!lassoModeRef.current || !lassoStartRef.current) return
      const t = e.changedTouches[0]
      onUp({ clientX: t.clientX, clientY: t.clientY })
    }

    container.addEventListener('mousedown',  onDown,      { passive: false })
    window.addEventListener('mousemove',    onMove)
    window.addEventListener('mouseup',      onUp)
    container.addEventListener('touchstart', onTouchDown, { passive: false })
    container.addEventListener('touchmove',  onTouchMove, { passive: false })
    container.addEventListener('touchend',   onTouchUp)
    return () => {
      container.removeEventListener('mousedown',  onDown)
      window.removeEventListener('mousemove',    onMove)
      window.removeEventListener('mouseup',      onUp)
      container.removeEventListener('touchstart', onTouchDown)
      container.removeEventListener('touchmove',  onTouchMove)
      container.removeEventListener('touchend',   onTouchUp)
      if (lassoRectRef.current) { lassoRectRef.current.destroy(); lassoRectRef.current = null }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lassoMode, stageReady])

  // ── Clear selection ──
  const clearSelection = () => {
    exitEdit()  // destroy any stale edit handles before clearing selection
    state.setSelectedPlant(null)
    state.setSelectedStruct(null)
    state.setMultiSelection([])   // triggers highlight useEffect which destroys rects
    state.setEditingShapeId(null)
    state.setAddingPt(false)
    state.setRemovingPt(false)
    // Exit lasso mode when clearing selection
    lassoModeRef.current = false
    setLassoMode(false)
    if (lassoRectRef.current) { lassoRectRef.current.destroy(); lassoRectRef.current = null }
  }
  // Keep ref current so stage event closures (registered once in handleStageReady) always call latest version
  clearSelectionRef.current = clearSelection

  // ── Plant selection handler (shared) - handles Ctrl+click multi-select ──
  // Returns true if any draw/place tool is currently active (not idle select)
  const isDrawToolActive = () =>
    state.currentMode !== 'select' || pendingPlantRef.current !== null

  // Returns true specifically when freeform drawing is active (bed, path, fence, hedge, etc.)
  // In this case, clicks on plants/structs should be silently swallowed - draw tool handles them.
  const isFreeToolActive = () =>
    isFreeMode(state.currentMode, state.bedSubTool, state.fenceSubTool, state.fenceType,
               state.buildingSubTool, state.waterSubTool, state.pathSubTool)

  const handlePlantSelect = (id, group, evt) => {
    // Freeform drawing active: swallow click silently - useDrawTools onClick places the point
    if (isFreeToolActive()) return
    // Other draw tool active (tap-to-place rect/circle, pending plant): redirect to canvas handler
    if (isDrawToolActive()) {
      if (stageRef.current) handleCanvasClick(stageRef.current.getRelativePointerPosition())
      return
    }
    const ne = evt?.evt || evt
    // If already in multi-select mode, any tap adds/removes — use ref (not state) to avoid stale closure
    if (multiSelectionRef.current.length > 0 || (ne && (ne.ctrlKey || ne.metaKey || ne.shiftKey))) {
      state.setSelectedPlant(null)
      state.setSelectedStruct(null)
      state.setEditingShapeId(null)
      state.setMultiSelection(prev => {
        const already = prev.findIndex(x => x.id === id)
        if (already >= 0) return prev.filter(x => x.id !== id)
        return [...prev, { kind: 'plant', id, shape: group }]
      })
      return
    }
    state.setMultiSelection([])
    const plantData = state.plantDataRef.current[id]
    state.setSelectedPlant({ id, group, ...plantData })
    // Sync controlled season state from the newly selected plant
    setSelectedSeasons(plantData?.seasons ? [...plantData.seasons] : ['spring','summer','fall','winter'])
    state.setSelectedStruct(null)
    // Re-apply season opacity in case it drifted (e.g. immediately after copy)
    applySeasonOpacity()
  }

  // ── Long-press / double-click handler → adds to multiSelection ────────────
  const handleLongPressPlant = (id, group) => {
    if (isFreeToolActive() || isDrawToolActive()) return
    // Clear any single selection first
    state.setSelectedPlant(null)
    state.setSelectedStruct(null)
    state.setEditingShapeId(null)
    // Add or remove from multi-selection
    state.setMultiSelection(prev => {
      const already = prev.findIndex(x => x.id === id)
      if (already >= 0) return prev.filter(x => x.id !== id)
      return [...prev, { kind: 'plant', id, shape: group }]
    })
  }

  // ── Long-press / double-click on struct → adds to multiSelection ───────────
  const handleLongPressStruct = (id, shape) => {
    if (isFreeToolActive() || isDrawToolActive()) return
    state.setSelectedPlant(null)
    state.setSelectedStruct(null)
    state.setEditingShapeId(null)
    state.setMultiSelection(prev => {
      const already = prev.findIndex(x => x.id === id)
      if (already >= 0) return prev.filter(x => x.id !== id)
      return [...prev, { kind: 'struct', id, shape }]
    })
  }

  // ── Multi-select actions ─────────────────────────────────────────────────
  // Delete all items in multiSelection
  const handleMultiDelete = () => {
    const { plantLayer } = layersRef.current
    // Capture all plants before destroying (for undo)
    const saved = state.multiSelection
      .filter(({ kind }) => kind === 'plant')
      .map(({ id, shape }) => ({
        id,
        data:   { ...state.plantDataRef.current[id] },
        x:      shape.x(), y: shape.y(),
        scaleX: shape.scaleX(), scaleY: shape.scaleY(),
        img:    shape.findOne('Image')?.image(),
      }))
    state.multiSelection.forEach(({ kind, id, shape }) => {
      if (kind === 'plant') { shape?.destroy(); delete state.plantDataRef.current[id] }
      if (kind === 'struct') { shape?.destroy(); delete state.structDataRef.current[id] }
    })
    plantLayer?.batchDraw()
    layersRef.current.structLayer?.batchDraw()
    state.setMultiSelection([])
    state.pushUndo(() => {
      if (!plantLayer) return
      saved.forEach(({ id: savedId, data, x, y, scaleX, scaleY, img }) => {
        const entry = { ...data, _img: img }
        const newId = addPlant({
          entry, x: x + (img?.naturalWidth || 64) / 2, y: y + (img?.naturalHeight || 64) / 2,
          stage: stageRef.current, plantLayer,
          plantDataRef: state.plantDataRef, plantIdCtr: state.plantIdCtr,
          showGridRef,
          onSelect: handlePlantSelect,
          onLongPress: handleLongPressPlant,
          multiSelectionRef,
          autoSelect: false,
        })
        if (newId) {
          const group = plantLayer.findOne('#' + newId)
          if (group) {
            group.id(savedId); group.x(x); group.y(y)
            group.scaleX(scaleX); group.scaleY(scaleY)
            // Restore full saved data including seasons — overwrite addPlant defaults
            state.plantDataRef.current[savedId] = { ...data }
            delete state.plantDataRef.current[newId]
          }
        }
      })
      plantLayer.batchDraw()
      applySeasonOpacity()  // re-apply correct opacity for all restored plants
      triggerAutoSave()
    })
    triggerAutoSave()
  }

  // Set seasons on all plant items in multiSelection
  const handleMultiSeasonChange = (season, checked) => {
    state.multiSelection.forEach(({ kind, id }) => {
      if (kind !== 'plant') return
      const d = state.plantDataRef.current[id]
      if (!d) return
      const next = checked
        ? [...new Set([...(d.seasons || []), season])]
        : (d.seasons || []).filter(s => s !== season)
      d.seasons = next
    })
    applySeasonOpacity()
    triggerAutoSave()
  }

  // Move all multiSelection items by dx, dy (world px)
  const handleMultiMove = (dx, dy) => {
    state.multiSelection.forEach(({ shape }) => {
      if (!shape) return
      shape.x(shape.x() + dx)
      shape.y(shape.y() + dy)
    })
    layersRef.current.plantLayer?.batchDraw()
    layersRef.current.structLayer?.batchDraw()
    // Redraw multi-select highlights
    state.setMultiSelection(prev => [...prev])
    triggerAutoSave()
  }

  // ── Selection hook ──
  const { enterEdit, exitEdit, deleteSelected, buildEditHandles } = useSelection({
    stage:  stageReady ? stageRef.current : null,
    layers: stageReady ? layersRef.current : null,
    state,
    onSelectPlant:    handlePlantSelect,
    onSelectStruct:   (id, shape) => {
      if (isFreeToolActive()) return
      if (isDrawToolActive()) {
        if (stageRef.current) handleCanvasClick(stageRef.current.getRelativePointerPosition())
        return
      }
      state.setSelectedStruct({ id, shape, ...state.structDataRef.current[id] }); state.setSelectedPlant(null)
    },
    onClearSelection: clearSelection,
    onEditMode:       state.setEditingShapeId,
    onExitEditMode:   () => { state.setEditingShapeId(null); state.setAddingPt(false); state.setRemovingPt(false) },
  })

  // ── Draw tools hook ──
  useDrawTools({
    stage:  stageReady ? stageRef.current : null,
    layers: stageReady ? layersRef.current : null,
    propBoundsRef: state.propBoundsRef,
    state,
    lassoModeRef,
    multiSelectionRef,
    TEXTURE_MAP,
    isMobile,
    onLongPressStruct: handleLongPressStruct,
    onPushUndo: state.pushUndo,
    onEnterEdit: (id) => { if (lassoModeRef.current) return; enterEdit(id) },
    onAddPointDone: (id) => {
      // Rebuild edit handles after point insertion, turn off addingPt
      enterEdit(id)
      state.setAddingPt(false)
    },
    onStructSelect: (id, shape, evt) => {
      if (isFreeToolActive()) return
      if (isDrawToolActive()) {
        if (stageRef.current) handleCanvasClick(stageRef.current.getRelativePointerPosition())
        return
      }
      const ne = evt?.evt || evt
      // In lasso mode: any click/tap on a struct adds it to multi-selection
      if (lassoModeRef.current || (ne && (ne.ctrlKey || ne.metaKey || ne.shiftKey))) {
        state.setSelectedPlant(null)
        state.setSelectedStruct(null)
        state.setEditingShapeId(null)
        state.setMultiSelection(prev => {
          const already = prev.findIndex(x => x.id === id)
          if (already >= 0) return prev.filter(x => x.id !== id)
          return [...prev, { kind: 'struct', id, shape }]
        })
        return
      }
      // Always exit edit mode on selection — cleans up any stale handles from a
      // previous edit session that wasn't closed via Done Editing (mobile especially)
      exitEdit()
      state.setMultiSelection([])
      state.setSelectedStruct({ id, shape, ...state.structDataRef.current[id] })
      state.setSelectedPlant(null)
      state.setEditingShapeId(null)
      suppressNextClearRef.current = true  // prevent synthesized click from clearing selection
    },
    onModeChange: (mode) => {
      state.setCurrentMode(mode)
      // Reset all sub-tools to null when returning to select so no tool is pre-selected next visit
      if (mode === 'select') {
        state.setBedSubTool(null)
        state.setFenceSubTool(null)
        state.setFenceType(null)
        state.setPathSubTool(null)
        state.setBuildingSubTool(null)
        state.setWaterSubTool(null)
        state.setDecorSubTool(null)
        triggerAutoSave()  // struct/shape just placed
        // Defer rock border + picket fence draws by one task (setTimeout 0) so batchDraw()
        // runs outside the Konva touch event stack. On Android WebView, batchDraw() called
        // from inside an async Promise chain (even from React context) silently fails to
        // repaint when the chain originated in a Konva event. A fresh task guarantees paint.
        const _sl = layersRef.current.structLayer
        const _pl = layersRef.current.plantLayer
        const _sdr = state.structDataRef
        setTimeout(() => {
          drawRockBorders(_sl, _sdr, Konva)
          drawPicketFences(_sl, _sdr, Konva, _pl)
        }, 0)
        // Re-apply texture for any newly placed building using the live layer ref.
        // Scan structDataRef for buildings with #TX: colours whose shape has no pattern yet.
        const sl = layersRef.current.structLayer
        if (sl) {
          Object.entries(state.structDataRef.current).forEach(([sid, d]) => {
            if (d?.type === 'building' && d.colour?.startsWith('#TX:')) {
              const sh = sl.findOne('#' + sid)
              if (sh && sh.fillPriority() !== 'pattern') {
                applyColourOrTexture(sh, d.colour, sl, TEXTURE_MAP, false, d.roofRotated || false)
              }
            }
          })
        }
      }
    },
  })

  // ── Decor placement ──
  // Decor items are oversized stickers placed via the same click-to-place flow as plants.
  // DECOR_CATALOG entries match the plant entry shape so addPlant() can be reused.
  const DECOR_CATALOG = {
    'decor-rock-small':   { key: 'decor_rock-small_M_CA-US-FR-GB-AU',   label: 'Rocks', family: 'Decor', size: 'XS', decorGroup: 'rocks', src: '/stickers/decor_rock-small_M_CA-US-FR-GB-AU.webp'   },
    'decor-rock-medium':  { key: 'decor_rock-medium_L_CA-US-FR-GB-AU',  label: 'Rocks', family: 'Decor', size: 'XS', decorGroup: 'rocks', src: '/stickers/decor_rock-medium_L_CA-US-FR-GB-AU.webp'  },
    'decor-rock-large':        { key: 'decor_rock-large_XL_CA-US-FR-GB-AU',  label: 'Rocks', family: 'Decor', size: 'XS', decorGroup: 'rocks', src: '/stickers/decor_rock-large_XL_CA-US-FR-GB-AU.webp'  },
    'decor-rock-white':       { key: 'decor_rock-white_L_CA-US-FR-GB-AU',   label: 'Rocks', family: 'Decor', size: 'XS', decorGroup: 'rocks', src: '/stickers/decor_rock-white_L_CA-US-FR-GB-AU.webp'   },
    'decor-rock-brown':       { key: 'decor_rock-brown_L_CA-US-FR-GB-AU',   label: 'Rocks', family: 'Decor', size: 'XS', decorGroup: 'rocks', src: '/stickers/decor_rock-brown_L_CA-US-FR-GB-AU.webp'   },
    'decor-rock-flat':        { key: 'decor_rock-flat_L_CA-US-FR-GB-AU',    label: 'Rocks', family: 'Decor', size: 'XS', decorGroup: 'rocks', src: '/stickers/decor_rock-flat_L_CA-US-FR-GB-AU.webp'    },
    'decor-wheelbarrow-default': { key: 'decor_wheelbarrow-default_L_CA-US-FR-GB-AU',  label: 'Tools', family: 'Decor', size: 'L', decorGroup: 'wheelbarrows', src: '/stickers/decor_wheelbarrow-default_L_CA-US-FR-GB-AU.webp' },
    'decor-wheelbarrow-front':   { key: 'decor_wheelbarrow-front_L_CA-US-FR-GB-AU',    label: 'Tools', family: 'Decor', size: 'L', decorGroup: 'wheelbarrows', src: '/stickers/decor_wheelbarrow-front_L_CA-US-FR-GB-AU.webp' },
    'decor-tool-shovel':         { key: 'decor_tool-shovel_M_CA-US-FR-GB-AU',          label: 'Tools', family: 'Decor', size: 'M', decorGroup: 'wheelbarrows', src: '/stickers/decor_tool-shovel_M_CA-US-FR-GB-AU.webp' },
    'decor-tool-trowel':         { key: 'decor_tool-trowel_M_CA-US-FR-GB-AU',          label: 'Tools', family: 'Decor', size: 'M', decorGroup: 'wheelbarrows', src: '/stickers/decor_tool-trowel_M_CA-US-FR-GB-AU.webp' },
    'decor-tool-watering-can':   { key: 'decor_tool-watering-can_M_CA-US-FR-GB-AU',    label: 'Tools', family: 'Decor', size: 'M', decorGroup: 'wheelbarrows', src: '/stickers/decor_tool-watering-can_M_CA-US-FR-GB-AU.webp' },
    'decor-tool-garden-fork':    { key: 'decor_tool-garden-fork_M_CA-US-FR-GB-AU',     label: 'Tools', family: 'Decor', size: 'M', decorGroup: 'wheelbarrows', src: '/stickers/decor_tool-garden-fork_M_CA-US-FR-GB-AU.webp' },
    'decor-tool-rake':           { key: 'decor_tool-rake_M_CA-US-FR-GB-AU',            label: 'Tools', family: 'Decor', size: 'M', decorGroup: 'wheelbarrows', src: '/stickers/decor_tool-rake_M_CA-US-FR-GB-AU.webp' },
    'decor-tool-hose':           { key: 'decor_tool-hose_M_CA-US-FR-GB-AU',            label: 'Tools', family: 'Decor', size: 'M', decorGroup: 'wheelbarrows', src: '/stickers/decor_tool-hose_M_CA-US-FR-GB-AU.webp' },
    'decor-tool-garden-hoe':     { key: 'decor_tool-garden-hoe_M_CA-US-FR-GB-AU',      label: 'Tools', family: 'Decor', size: 'M', decorGroup: 'wheelbarrows', src: '/stickers/decor_tool-garden-hoe_M_CA-US-FR-GB-AU.webp' },
    'decor-shed-default': { key: 'decor_shed-default_XXL_CA-US-FR-GB-AU', label: 'Sheds', family: 'Decor', size: 'XXL', decorGroup: 'sheds', src: '/stickers/decor_shed-default_XXL_CA-US-FR-GB-AU.webp' },
    'decor-shed-cedar':   { key: 'decor_shed-cedar_XXL_CA-US-FR-GB-AU',   label: 'Sheds', family: 'Decor', size: 'XXL', decorGroup: 'sheds', src: '/stickers/decor_shed-cedar_XXL_CA-US-FR-GB-AU.webp' },
    'decor-shed-pine':    { key: 'decor_shed-pine_XXL_CA-US-FR-GB-AU',    label: 'Sheds', family: 'Decor', size: 'XXL', decorGroup: 'sheds', src: '/stickers/decor_shed-pine_XXL_CA-US-FR-GB-AU.webp' },
    'decor-bench-wood':  { key: 'decor_bench-wood_L_CA-US-FR-GB-AU',  label: 'Benches', family: 'Decor', size: 'L', decorGroup: 'benches', src: '/stickers/decor_bench-wood_L_CA-US-FR-GB-AU.webp' },
    'decor-bench-stone': { key: 'decor_bench-stone_L_CA-US-FR-GB-AU', label: 'Benches', family: 'Decor', size: 'L', decorGroup: 'benches', src: '/stickers/decor_bench-stone_L_CA-US-FR-GB-AU.webp' },
    'decor-bench-iron':  { key: 'decor_bench-iron_L_CA-US-FR-GB-AU',  label: 'Benches', family: 'Decor', size: 'L', decorGroup: 'benches', src: '/stickers/decor_bench-iron_L_CA-US-FR-GB-AU.webp' },
    'decor-compost-wood':    { key: 'decor_compost-wood_L_CA-US-FR-GB-AU',    label: 'Compost Bins', family: 'Decor', size: 'L', decorGroup: 'compost', src: '/stickers/decor_compost-wood_L_CA-US-FR-GB-AU.webp' },
    'decor-compost-plastic': { key: 'decor_compost-plastic_L_CA-US-FR-GB-AU', label: 'Compost Bins', family: 'Decor', size: 'L', decorGroup: 'compost', src: '/stickers/decor_compost-plastic_L_CA-US-FR-GB-AU.webp' },
    'decor-sundial-default': { key: 'decor_sundial-default_M_CA-US-FR-GB-AU', label: 'Sundials', family: 'Decor', size: 'M', decorGroup: 'sundials', src: '/stickers/decor_sundial-default_M_CA-US-FR-GB-AU.webp' },
    'decor-gnome-default': { key: 'decor_gnome-default_M_CA-US-FR-GB-AU', label: 'Gnomes', family: 'Decor', size: 'M', decorGroup: 'gnomes', src: '/stickers/decor_gnome-default_M_CA-US-FR-GB-AU.webp' },
    'decor-gnome-green':   { key: 'decor_gnome-green_M_CA-US-FR-GB-AU',   label: 'Gnomes', family: 'Decor', size: 'M', decorGroup: 'gnomes', src: '/stickers/decor_gnome-green_M_CA-US-FR-GB-AU.webp' },
    'decor-light-solar':        { key: 'decor_light-solar_M_CA-US-FR-GB-AU',        label: 'Lights', family: 'Decor', size: 'M', decorGroup: 'lights', src: '/stickers/decor_light-solar_M_CA-US-FR-GB-AU.webp' },
    'decor-light-lantern':       { key: 'decor_light-lantern_M_CA-US-FR-GB-AU',       label: 'Lights', family: 'Decor', size: 'M', decorGroup: 'lights', src: '/stickers/decor_light-lantern_M_CA-US-FR-GB-AU.webp' },
    'decor-light-stone-lantern': { key: 'decor_light-stone-lantern_M_CA-US-FR-GB-AU', label: 'Lights', family: 'Decor', size: 'M', decorGroup: 'lights', src: '/stickers/decor_light-stone-lantern_M_CA-US-FR-GB-AU.webp' },
    'decor-beehive-default':  { key: 'decor_beehive-default_L_CA-US-FR-GB-AU',  label: 'Beehives', family: 'Decor', size: 'L', decorGroup: 'beehives', src: '/stickers/decor_beehive-default_L_CA-US-FR-GB-AU.webp' },
    'decor-beehive-natural':  { key: 'decor_beehive-natural_L_CA-US-FR-GB-AU',  label: 'Beehives', family: 'Decor', size: 'L', decorGroup: 'beehives', src: '/stickers/decor_beehive-natural_L_CA-US-FR-GB-AU.webp' },
    'decor-greenhouse-default':      { key: 'decor_greenhouse-default_XXL_CA-US-FR-GB-AU',      label: 'Greenhouses', family: 'Decor', size: 'XXL', decorGroup: 'greenhouses', src: '/stickers/decor_greenhouse-default_XXL_CA-US-FR-GB-AU.webp' },
    'decor-greenhouse-victorian-open':{ key: 'decor_greenhouse-victorian-open_XXL_CA-US-FR-GB-AU',label: 'Greenhouses', family: 'Decor', size: 'XXL', decorGroup: 'greenhouses', src: '/stickers/decor_greenhouse-victorian-open_XXL_CA-US-FR-GB-AU.webp' },
    'decor-greenhouse-victorian':     { key: 'decor_greenhouse-victorian_XXL_CA-US-FR-GB-AU',     label: 'Greenhouses', family: 'Decor', size: 'XXL', decorGroup: 'greenhouses', src: '/stickers/decor_greenhouse-victorian_XXL_CA-US-FR-GB-AU.webp' },
    'decor-greenhouse-white':         { key: 'decor_greenhouse-white_XXL_CA-US-FR-GB-AU',         label: 'Greenhouses', family: 'Decor', size: 'XXL', decorGroup: 'greenhouses', src: '/stickers/decor_greenhouse-white_XXL_CA-US-FR-GB-AU.webp' },
    'decor-greenhouse-open-rect':     { key: 'decor_greenhouse-open-rect_XXL_CA-US-FR-GB-AU',     label: 'Greenhouses', family: 'Decor', size: 'XXL', decorGroup: 'greenhouses', src: '/stickers/decor_greenhouse-open-rect_XXL_CA-US-FR-GB-AU.webp' },
    'decor-greenhouse-rect':          { key: 'decor_greenhouse-rect_XXL_CA-US-FR-GB-AU',          label: 'Greenhouses', family: 'Decor', size: 'XXL', decorGroup: 'greenhouses', src: '/stickers/decor_greenhouse-rect_XXL_CA-US-FR-GB-AU.webp' },
    'decor-gazebo-square':   { key: 'decor_gazebo-square_XL_CA-US-FR-GB-AU',   label: 'Gazebos', family: 'Decor', size: 'XXL', decorGroup: 'gazebos', src: '/stickers/decor_gazebo-square_XL_CA-US-FR-GB-AU.webp'   },
    'decor-gazebo-oct':      { key: 'decor_gazebo-oct_XL_CA-US-FR-GB-AU',      label: 'Gazebos', family: 'Decor', size: 'XXL', decorGroup: 'gazebos', src: '/stickers/decor_gazebo-oct_XL_CA-US-FR-GB-AU.webp'      },
    'decor-gazebo-large':    { key: 'decor_gazebo-large_XL_CA-US-FR-GB-AU',    label: 'Gazebos', family: 'Decor', size: 'XXL', decorGroup: 'gazebos', src: '/stickers/decor_gazebo-large_XL_CA-US-FR-GB-AU.webp'    },
    'decor-pergola-corner':  { key: 'decor_pergola-corner_XL_CA-US-FR-GB-AU',  label: 'Gazebos', family: 'Decor', size: 'XXL', decorGroup: 'gazebos', src: '/stickers/decor_pergola-corner_XL_CA-US-FR-GB-AU.webp'  },
    'decor-pergola-cedar':   { key: 'decor_pergola-cedar_XL_CA-US-FR-GB-AU',   label: 'Gazebos', family: 'Decor', size: 'XXL', decorGroup: 'gazebos', src: '/stickers/decor_pergola-cedar_XL_CA-US-FR-GB-AU.webp'   },
    'decor-pergola-white':   { key: 'decor_pergola-white_XL_CA-US-FR-GB-AU',   label: 'Gazebos', family: 'Decor', size: 'XXL', decorGroup: 'gazebos', src: '/stickers/decor_pergola-white_XL_CA-US-FR-GB-AU.webp'   },
    'decor-lounge-modern':{ key: 'decor_lounge-modern_XL_CA-US-FR-GB-AU', label: 'Seating', family: 'Decor', size: 'XL',  decorGroup: 'seating', src: '/stickers/decor_lounge-modern_XL_CA-US-FR-GB-AU.webp' },
    'decor-lounge-wood':  { key: 'decor_lounge-wood_XL_CA-US-FR-GB-AU',  label: 'Seating', family: 'Decor', size: 'XL',  decorGroup: 'seating', src: '/stickers/decor_lounge-wood_XL_CA-US-FR-GB-AU.webp'  },
    'decor-table-pine':    { key: 'decor_table-pine_XXL_CA-US-FR-GB-AU',    label: 'Seating', family: 'Decor', size: 'XXL', decorGroup: 'seating', src: '/stickers/decor_table-pine_XXL_CA-US-FR-GB-AU.webp'    },
    'decor-table-stained':  { key: 'decor_table-stained_XXL_CA-US-FR-GB-AU',  label: 'Seating', family: 'Decor', size: 'XXL', decorGroup: 'seating', src: '/stickers/decor_table-stained_XXL_CA-US-FR-GB-AU.webp'  },
    'decor-table-enameled': { key: 'decor_table-enameled_XXL_CA-US-FR-GB-AU', label: 'Seating', family: 'Decor', size: 'XXL', decorGroup: 'seating', src: '/stickers/decor_table-enameled_XXL_CA-US-FR-GB-AU.webp' },
    'decor-table-bronzed':  { key: 'decor_table-bronzed_XXL_CA-US-FR-GB-AU',  label: 'Seating', family: 'Decor', size: 'XXL', decorGroup: 'seating', src: '/stickers/decor_table-bronzed_XXL_CA-US-FR-GB-AU.webp'  },
    'decor-umbrella':     { key: 'decor_umbrella_L_CA-US-FR-GB-AU',     label: 'Beach Umbrella',  family: 'Decor', size: 'L',  src: '/stickers/decor_umbrella_L_CA-US-FR-GB-AU.webp'     },
    'decor-pot-red-round':        { key: 'decor_pot-red-round_S_CA-US-FR-GB-AU',        label: 'Flower Pots', family: 'Decor', size: 'S', decorGroup: 'pots', src: '/stickers/decor_pot-red-round_S_CA-US-FR-GB-AU.webp'        },
    'decor-pot-terracotta-round':  { key: 'decor_pot-terracotta-round_M_CA-US-FR-GB-AU',  label: 'Flower Pots', family: 'Decor', size: 'M', decorGroup: 'pots', src: '/stickers/decor_pot-terracotta-round_M_CA-US-FR-GB-AU.webp'  },
    'decor-pot-blue':              { key: 'decor_pot-blue_S_CA-US-FR-GB-AU',              label: 'Flower Pots', family: 'Decor', size: 'S', decorGroup: 'pots', src: '/stickers/decor_pot-blue_S_CA-US-FR-GB-AU.webp'              },
    'decor-pot-terracotta':        { key: 'decor_pot-terracotta_S_CA-US-FR-GB-AU',        label: 'Flower Pots', family: 'Decor', size: 'S', decorGroup: 'pots', src: '/stickers/decor_pot-terracotta_S_CA-US-FR-GB-AU.webp'        },
    'decor-pot-green-round':       { key: 'decor_pot-green-round_M_CA-US-FR-GB-AU',       label: 'Flower Pots', family: 'Decor', size: 'M', decorGroup: 'pots', src: '/stickers/decor_pot-green-round_M_CA-US-FR-GB-AU.webp'       },
    'decor-stairs-wood':      { key: 'decor_stairs-wood_M_CA-US-FR-GB-AU',      label: 'Wood Stairs',      family: 'Decor', size: 'M', decorGroup: 'stairs', src: '/stickers/decor_stairs-wood_M_CA-US-FR-GB-AU.webp'      },
    'decor-stairs-wood-rail':  { key: 'decor_stairs-wood-rail_M_CA-US-FR-GB-AU',  label: 'Sandstone Stairs', family: 'Decor', size: 'M', decorGroup: 'stairs', src: '/stickers/decor_stairs-wood-rail_M_CA-US-FR-GB-AU.webp'  },
    'decor-stairs-brick':      { key: 'decor_stairs-brick_M_CA-US-FR-GB-AU',      label: 'Stairs', family: 'Decor', size: 'M', decorGroup: 'stairs', src: '/stickers/decor_stairs-brick_M_CA-US-FR-GB-AU.webp'      },
    'decor-stairs-stone':      { key: 'decor_stairs-stone_M_CA-US-FR-GB-AU',      label: 'Stone Stairs',     family: 'Decor', size: 'M', decorGroup: 'stairs', src: '/stickers/decor_stairs-stone_M_CA-US-FR-GB-AU.webp'      },
    'decor-arch-wood':    { key: 'decor_arch-wood_XL_CA-US-FR-GB-AU',    label: 'Arches', family: 'Decor', size: 'XL', decorGroup: 'arches', src: '/stickers/decor_arch-wood_XL_CA-US-FR-GB-AU.webp'    },
    'decor-arch-metal':   { key: 'decor_arch-metal_XL_CA-US-FR-GB-AU',   label: 'Arches', family: 'Decor', size: 'XL', decorGroup: 'arches', src: '/stickers/decor_arch-metal_XL_CA-US-FR-GB-AU.webp'   },
    'decor-trellis-wood-default': { key: 'decor_trellis-wood-default_L_CA-US-FR-GB-AU', label: 'Trellis', family: 'Decor', size: 'L',  decorGroup: 'trellises', src: '/stickers/decor_trellis-wood-default_L_CA-US-FR-GB-AU.webp' },
    'decor-trellis-lattice':      { key: 'decor_trellis-lattice_L_CA-US-FR-GB-AU',      label: 'Trellis', family: 'Decor', size: 'L',  decorGroup: 'trellises', src: '/stickers/decor_trellis-lattice_L_CA-US-FR-GB-AU.webp' },
    'decor-trellis-metal':        { key: 'decor_trellis-metal_XL_CA-US-FR-GB-AU',       label: 'Trellis', family: 'Decor', size: 'XL', decorGroup: 'trellises', src: '/stickers/decor_trellis-metal_XL_CA-US-FR-GB-AU.webp' },
    // GM Brand
    'decor-gm-text':   { key: 'brand_gm-text_M',   label: 'GM', family: 'Decor', size: 'M', decorGroup: 'gm', src: '/stickers/brand_gm-text_M.webp' },
    'decor-gm-ornate': { key: 'brand_gm-ornate_M', label: 'GM', family: 'Decor', size: 'M', decorGroup: 'gm', src: '/stickers/brand_gm-ornate_M.webp' },
    'decor-gm-badge':  { key: 'brand_gm-badge_M',  label: 'GM', family: 'Decor', size: 'M', decorGroup: 'gm', src: '/stickers/brand_gm-badge_M.webp' },
    // Gates
    'gate-white':    { key: 'decor_gate-wood-white_XL_CA-US-FR-GB-AU',    label: 'White Gate',    family: 'Gate', size: 'XL', src: '/stickers/decor_gate-wood-white_XL_CA-US-FR-GB-AU.webp'    },
    'gate-cedar':    { key: 'decor_gate-wood-cedar_XL_CA-US-FR-GB-AU',    label: 'Cedar Gate',    family: 'Gate', size: 'XL', src: '/stickers/decor_gate-wood-cedar_XL_CA-US-FR-GB-AU.webp'    },
    'gate-charcoal': { key: 'decor_gate-wood-charcoal_XL_CA-US-FR-GB-AU', label: 'Charcoal Gate', family: 'Gate', size: 'XL', src: '/stickers/decor_gate-wood-charcoal_XL_CA-US-FR-GB-AU.webp' },
    'gate-red':      { key: 'decor_gate-wood-red_XL_CA-US-FR-GB-AU',      label: 'Red Gate',      family: 'Gate', size: 'XL', src: '/stickers/decor_gate-wood-red_XL_CA-US-FR-GB-AU.webp'      },
    'gate-blue':     { key: 'decor_gate-wood-blue_XL_CA-US-FR-GB-AU',     label: 'Blue Gate',     family: 'Gate', size: 'XL', src: '/stickers/decor_gate-wood-blue_XL_CA-US-FR-GB-AU.webp'     },
    'gate-sage':     { key: 'decor_gate-wood-sage_XL_CA-US-FR-GB-AU',     label: 'Sage Gate',     family: 'Gate', size: 'XL', src: '/stickers/decor_gate-wood-sage_XL_CA-US-FR-GB-AU.webp'     },
    // Fountains - merged from FOUNTAIN_CATALOG (same placement flow as decor stickers)
    'fountain-sm': { key: 'water-feature_fountain-sm_S_CA-US-FR-GB-AU', label: 'Fountains', family: 'Water Feature', size: 'S', decorGroup: 'fountains', src: '/stickers/water-feature_fountain-sm_S_CA-US-FR-GB-AU.webp' },
    'fountain-md': { key: 'water-feature_fountain-md_M_CA-US-FR-GB-AU', label: 'Fountains', family: 'Water Feature', size: 'M', decorGroup: 'fountains', src: '/stickers/water-feature_fountain-md_M_CA-US-FR-GB-AU.webp' },
    'fountain-lg': { key: 'water-feature_fountain-lg_L_CA-US-FR-GB-AU', label: 'Fountains', family: 'Water Feature', size: 'L', decorGroup: 'fountains', src: '/stickers/water-feature_fountain-lg_L_CA-US-FR-GB-AU.webp' },
    'decor-pool-railing': { key: 'decor_pool-railing_M_CA-US-FR-GB-AU', label: 'Pool Railing', family: 'Decor', size: 'M', decorGroup: 'pool-railings', src: '/stickers/decor_pool-railing_M_CA-US-FR-GB-AU.webp' },
  }

  // When a decor sub-tool is clicked, load the image and queue it for placement (same as plant click-to-place)
  useEffect(() => {
    const id = state.decorSubTool
    // Explicit deselect (null while in decor mode) - cancel pending placement
    const isGatePlacement = state.currentMode === 'fences' && state.fenceType === 'gate'
    const isWaterDecor    = state.currentMode === 'water'  && id?.startsWith('decor-')
    if (id === null && (state.currentMode === 'decor' || isGatePlacement || isWaterDecor)) {
      pendingPlantRef.current = null
      return
    }
    if (!id || (state.currentMode !== 'decor' && !isGatePlacement && !isWaterDecor)) return
    const entry = DECOR_CATALOG[id]
    if (!entry) return
    // Do NOT clear decorSubTool here - keep it set so the button stays highlighted
    // It will be cleared after placement or when mode changes
    pendingPlantRef.current = null  // cancel any previous pending decor
    // Prioritize this decor item + all its variants in the shared image queue
    if (entry.decorGroup && DECOR_VARIANTS[entry.decorGroup]) {
      const variantKeys = DECOR_VARIANTS[entry.decorGroup].map(v => v.key || v.src?.split('/').pop()?.replace('.webp',''))
      prioritizeImages([entry.key, ...variantKeys.filter(Boolean)])
    } else {
      prioritizeImages([entry.key])
    }
    // Use already-loaded image from shared cache if available, otherwise load fresh
    const cached = loadedImagesRef.current[entry.key]
    if (cached) {
      pendingPlantRef.current = { ...entry, _img: cached }
      return
    }
    const img = new Image()
    img.onload = () => {
      loadedImagesRef.current[entry.key] = img
      pendingPlantRef.current = { ...entry, _img: img }
    }
    img.onerror = () => console.warn('Decor sticker not found:', entry.src)
    img.src = stickerSrc(entry.src)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.decorSubTool, state.currentMode, state.fenceType])

  // When leaving decor mode (Back button or switching tools), cancel any pending decor placement
  useEffect(() => {
    const isGatePlacement = state.currentMode === 'fences' && state.fenceType === 'gate'
    const isWaterDecor    = state.currentMode === 'water'  && state.decorSubTool?.startsWith('decor-')
    if (state.currentMode !== 'decor' && !isGatePlacement && !isWaterDecor) {
      if (pendingPlantRef.current?._img && state.decorSubTool) {
        pendingPlantRef.current = null
        state.setDecorSubTool(null)
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.currentMode, state.fenceType])

  // ── Plant placement ──
  const pendingPlantRef  = useRef(null)
  const draggingPlantRef = useRef(null)  // tracks plant being HTML5 drag-dropped
  const suppressNextClearRef = useRef(false) // set after struct placed via tap, prevents synthesized click from clearing selection
  const isPanDraggingRef = useRef(false)    // true while a pan drag is in progress — suppress clearSelection on click-after-pan
  const postPinchRef = useRef(false)         // true briefly after pinch ends — suppress stray tap that clears multiselect

  const handlePlantClick = (enrichedEntry) => {
    pendingPlantRef.current = enrichedEntry
    state.setCurrentMode('select')
  }

  const handlePlantDragStart = (enrichedEntry) => {
    draggingPlantRef.current = enrichedEntry
    // Cancel any pending click-to-place so drag doesn't also trigger a placement
    pendingPlantRef.current = null
  }

  const handleCanvasDrop = (worldPos) => {
    const entry = draggingPlantRef.current
    draggingPlantRef.current = null
    if (!entry) return
    const sfxName = entry.family === 'decor' ? 'decor-place' : 'plant-place'
    audio.playSfx(sfxName)
    // Block drops outside sandbox when viewing Dream Garden (bypass on localhost for editing)
    const isLocalDev = typeof window !== 'undefined' && window.location.hostname === 'localhost'
    if (isDreamGarden && !isLocalDev && !isInSandbox(worldPos.x, worldPos.y)) return
    const { plantLayer } = layersRef.current
    if (!plantLayer || !stageRef.current) return
    addRecent(entry, { defer: true })  // defer state update so re-render doesn't break drop
    const newId = addPlant({
      entry, x: worldPos.x, y: worldPos.y,
      stage: stageRef.current, plantLayer,
      plantDataRef: state.plantDataRef, plantIdCtr: state.plantIdCtr,
      showGridRef,
      onSelect: handlePlantSelect,
      onLongPress: handleLongPressPlant,
      multiSelectionRef,
    })
    if (newId) {
      const group = plantLayer.findOne('#' + newId)
      if (group) placeInZone(group, entry.family || '', plantLayer)
      state.pushUndo(() => {
        const g = layersRef.current.plantLayer?.findOne('#' + newId)
        if (g) { g.destroy(); delete state.plantDataRef.current[newId]; layersRef.current.plantLayer?.batchDraw() }
      })
      triggerAutoSave()
    }
  }
  const handleCanvasClick = (worldPos) => {
    const entry = pendingPlantRef.current
    if (!entry) {
      // After a touch-place of a struct, the browser fires a synthetic click on the stage.
      // Suppress the clearSelection for that one click so the struct edit panel stays open.
      if (suppressNextClearRef.current) { suppressNextClearRef.current = false; return }
      // Suppress clearSelection if this click is the tail-end of a pan drag
      if (isPanDraggingRef.current) return
      // Suppress clearSelection briefly after a pinch ends (stray tap fires post-pinch)
      if (postPinchRef.current) return
      // Suppress clearSelection while multiSelection is active — only ← Done or double-tap exits
      if (multiSelectionRef.current?.length > 0) return
      clearSelection(); return
    }
    // Block placements outside sandbox when viewing Dream Garden (bypass on localhost for editing)
    const isLocalDev = typeof window !== 'undefined' && window.location.hostname === 'localhost'
    if (isDreamGarden && !isLocalDev && !isInSandbox(worldPos.x, worldPos.y)) {
      pendingPlantRef.current = null
      return
    }
    pendingPlantRef.current = null
    const { plantLayer } = layersRef.current
    if (!plantLayer || !stageRef.current) return
    addRecent(entry, { defer: true })  // defer state update so re-render doesn't interrupt click
    // Switch to select mode so info panel shows after placement
    // (decor stays in decor mode until placement to avoid panel bounce)
    state.setCurrentMode('select')
    // Clear gate fenceType if this was a gate placement
    if (state.fenceType === 'gate') state.setFenceType(null)
    // Clear decor subtool now that placement is done (button unhighlights)
    if (state.decorSubTool) state.setDecorSubTool(null)
    const newId = addPlant({
      entry, x: worldPos.x, y: worldPos.y,
      stage: stageRef.current, plantLayer,
      plantDataRef: state.plantDataRef, plantIdCtr: state.plantIdCtr,
      showGridRef,
      onSelect: handlePlantSelect,
      onLongPress: handleLongPressPlant,
      multiSelectionRef,
    })
    // Push undo: remove the placed plant
    if (newId) {
      const sfxName = entry.family === 'decor' ? 'decor-place' : 'plant-place'
      audio.playSfx(sfxName)
      // If this is a Garden Friend, start the animation loop
      if (entry.family === 'Garden Friend') notifyCreaturePlaced()
      const group = plantLayer.findOne('#' + newId)
      if (group) placeInZone(group, entry.family || '', plantLayer)
      state.pushUndo(() => {
        const g = layersRef.current.plantLayer?.findOne('#' + newId)
        if (g) { g.destroy(); delete state.plantDataRef.current[newId]; layersRef.current.plantLayer?.batchDraw() }
      })
      triggerAutoSave()
    }
  }

  // Compute scale label - mirrors v8 updateScaleDisplay()
  const updateScaleLabel = (stage, gardenUnit) => {
    const CELL_PX = 8, CELL_IN = 3
    const sc = stage.scaleX()
    const maxCellPx = stage.width() / 4
    let mult = 1
    while (CELL_PX * sc * mult < 16 && CELL_PX * sc * mult < maxCellPx) mult *= 2
    if (mult < 2) mult = 2
    const ri = CELL_IN * mult
    const unit = gardenUnit || state.gardenUnit
    let lbl
    if (unit === 'ft') {
      lbl = ri >= 12 ? `1 cell = ${Math.round(ri / 12 * 10) / 10} ft` : `1 cell = ${ri} in`
    } else {
      lbl = ri >= 39.37 ? `1 cell = ${Math.round(ri / 39.37 * 10) / 10} m` : `1 cell = ${Math.round(ri * 2.54)} cm`
    }
    setScaleLabel(lbl)
  }

  // Shared pinch flag - set by GardenCanvas touch handlers, read by transformer
  const isPinchingRef = useRef(false)

  // ── Dream Garden overlay ──────────────────────────────────────────────────
  // When currentGardenIndex === 0 (Dream Garden), the canvas is view-only outside
  // the sandbox zone. sandboxBoundsRef holds the world-coord bounds of the editable
  // sandbox area so drop/click guards can check before placing anything.
  const isDreamGarden = currentGardenIndex === 0
  const sandboxBoundsRef = useRef(null) // { x, y, w, h } in world coords - set by GardenCanvas

  // Returns true if a world-coord point is inside the sandbox zone
  const isInSandbox = (wx, wy) => {
    const sb = sandboxBoundsRef.current
    if (!sb) return true // not yet set - allow
    return wx >= sb.x && wx <= sb.x + sb.w && wy >= sb.y && wy <= sb.y + sb.h
  }

  const handleStageReady = (stage, layers) => {
    stageRef.current  = stage
    layersRef.current = layers
    // Block transformer from starting a resize/scale during pinch-to-zoom.
    // Check the raw touch event directly - if 2+ fingers are present when
    // transformstart fires, it's a pinch not a deliberate resize, so abort it.
    if (layers.tr) {
      layers.tr.on('transformstart', (e) => {
        if (e.evt?.touches?.length >= 2) {
          layers.tr.stopTransform()
        }
      })
    }
    // Auto-save on any drag or resize completing - catches all shapes without per-shape wiring
    stage.on('dragend', () => {
      triggerAutoSave()
      // After dragend, wait one animation frame so useCreatures can recompute anchorX/Y,
      // then draw the crosshair at the true new path centroid
      const sel = state.selectedPlant
      if (!sel) return
      const d = state.plantDataRef.current[sel?.id]
      if (!d || d.family !== 'Garden Friend') return
      requestAnimationFrame(() => {
        const s = creatureStateRef.current[sel.id]
        if (!s) return
        drawCreatureAnchor(s.anchorX, s.anchorY)
      })
    })
    stage.on('transformend', () => triggerAutoSave())
    // Track pan drag state so handleCanvasClick can suppress clearSelection on click-after-pan.
    // Only set true if the mouse actually moved during the pan (not a stationary click).
    let _panStartPos = null
    stage.on('pan:start', () => {
      _panStartPos = stage.getPointerPosition()
      isPanDraggingRef.current = false  // not a drag yet — wait for mousemove
    })
    stage.on('mousemove', () => {
      if (_panStartPos === null) return
      const pos = stage.getPointerPosition()
      if (!pos) return
      const dx = pos.x - _panStartPos.x, dy = pos.y - _panStartPos.y
      if (Math.sqrt(dx*dx + dy*dy) > 4) isPanDraggingRef.current = true  // real drag threshold
    })
    stage.on('mouseup touchend', () => {
      _panStartPos = null
      // Use a short timeout so the click event (which fires after mouseup) sees the flag
      if (isPanDraggingRef.current) setTimeout(() => { isPanDraggingRef.current = false }, 50)
    })
    // Double-tap (mobile) / dblclick (desktop) on empty canvas exits multiselect
    let lastTapTime = 0
    stage.container().addEventListener('touchend', (e) => {
      if (multiSelectionRef.current?.length === 0) return
      if (lassoModeRef.current) return
      const now = Date.now()
      if (now - lastTapTime < 350) clearSelectionRef.current?.()
      lastTapTime = now
    }, { passive: true })
    stage.on('dblclick', (e) => {
      if (multiSelectionRef.current?.length === 0) return
      if (lassoModeRef.current) return
      if (e.target === stage) clearSelectionRef.current?.()  // only on empty canvas, not on a plant
    })
    stageReadyRef.current = true
    setStageReady(true)
  }

  // ── Undo helper ──
  // Runs the undo action then checks if the currently selected object still exists.
  // If it was the undone object, clears selection so the edit panel closes (#35).
  const handleUndo = () => {
    const selPlantId  = state.selectedPlant?.id
    const selStructId = state.selectedStruct?.id
    state.undo()
    layersRef.current.structLayer?.batchDraw()
    layersRef.current.plantLayer?.batchDraw()
    // If the selected object was just undone (destroyed), clear selection
    if (selPlantId && !layersRef.current.plantLayer?.findOne('#' + selPlantId)) clearSelection()
    if (selStructId && !layersRef.current.structLayer?.findOne('#' + selStructId)) clearSelection()
    triggerAutoSave()
  }

  // ── Copy / Paste ──
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault()
        handleUndo()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
        const sel = state.selectedPlant
        if (!sel) return
        const d = state.plantDataRef.current[sel.id]
        const img = loadedImages[d?.key] || sel.group.findOne('Image')?.image()
        state.setClipboard({
          kind: 'plant',
          entry: { ...d, _img: img,
            scaleX: sel.group.scaleX(),
            scaleY: sel.group.scaleY(),
          },
          srcX: sel.group.x(),
          srcY: sel.group.y(),
        })
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        const cb = state.clipboard
        if (!cb || cb.kind !== 'plant' || !cb.entry._img) return
        const { plantLayer } = layersRef.current
        if (!plantLayer) return
        const sizeMap = SIZE_MAP
        const size = sizeMap[cb.entry.size] || 64
        // srcX/srcY are group top-left. addPlant expects center coords.
        // Paste one plant-width to the right, same vertical position.
        const srcX = cb.srcX ?? 100
        const srcY = cb.srcY ?? 100
        const newId = addPlant({
          entry: cb.entry,
          x: srcX + size + 8 + size / 2,  // top-left of paste + half-size = center
          y: srcY + size / 2,              // same row, center y
          stage: stageRef.current, plantLayer,
          plantDataRef: state.plantDataRef, plantIdCtr: state.plantIdCtr,
          showGridRef,
          onSelect: handlePlantSelect,
          onLongPress: handleLongPressPlant,
      multiSelectionRef,
        })
        // Apply stored scale + place in correct layer zone
        if (newId) {
          const group = plantLayer.findOne('#' + newId)
          if (group) {
            if (cb.entry.scaleX) group.scaleX(cb.entry.scaleX)
            if (cb.entry.scaleY) group.scaleY(cb.entry.scaleY)
            placeInZone(group, cb.entry.family || '', plantLayer)
            // Advance srcX so next Ctrl+V steps one more plant to the right
            state.setClipboard({ ...cb, srcX: srcX + size + 8 })
          }
          plantLayer.batchDraw()
          // Push undo: remove pasted plant
          state.pushUndo(() => {
            const g = layersRef.current.plantLayer?.findOne('#' + newId)
            if (g) { g.destroy(); delete state.plantDataRef.current[newId]; layersRef.current.plantLayer?.batchDraw() }
          })
          triggerAutoSave()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state.clipboard, state.selectedPlant])

  // ── Right panel handlers ──
  const handleColourChange = (colour) => {
    const sel = state.selectedStruct
    if (!sel) return
    const d = state.structDataRef.current[sel.id]
    d.colour = colour
    const shape = sel.shape
    const noFill = ['path','fence','gate','underground-electrical','underground-plumbing'].includes(d.type)
    const isTexture = colour?.startsWith('#TX:')
    const isPath = d.type === 'path'
    if (isPath) {
      // If sel.shape is already a group (textured path), extract the inner hit line
      const hitLine = (shape instanceof Konva.Group)
        ? shape.findOne(`#${sel.id}`)
        : shape
      const onSel = (id, grp, e) => { exitEdit(); state.setMultiSelection([]); state.setSelectedStruct({ id, shape: grp, ...state.structDataRef.current[id] }); state.setSelectedPlant(null) }
      const onEd  = (id) => enterEdit(id)
      applyPathTexture(hitLine, colour, d.pathWidth || 18, layersRef.current.structLayer, TEXTURE_MAP, onSel, onEd)
      // Update sel.shape to the new group if a texture was applied
      if (colour?.startsWith('#TX:')) {
        const grp = layersRef.current.structLayer?.findOne(`#ptxg_${sel.id}`)
        if (grp) state.setSelectedStruct({ ...sel, colour, shape: grp })
        else     state.setSelectedStruct({ ...sel, colour })
        layersRef.current.structLayer?.batchDraw()
        triggerAutoSave()
        return
      }
    } else if (colour === '#TX:hedge') {
      // Restore hedge texture pattern — re-apply the hedge fill, clear stroke
      const hedgeImg = new window.Image()
      hedgeImg.onload = () => {
        shape.fillPriority('pattern')
        shape.fillPatternImage(hedgeImg)
        shape.fillPatternRepeat('repeat')
        shape.stroke('transparent')
        shape.strokeWidth(0)
        layersRef.current.structLayer?.batchDraw()
      }
      hedgeImg.src = '/textures/hedge.jpg'
    } else if (isTexture) {
      applyColourOrTexture(shape, colour, layersRef.current.structLayer, TEXTURE_MAP, false, d.roofRotated || false)
    } else {
      const isBed = d.type === 'bed' || d.type === 'bed-square'
      const isHedge = d.type === 'hedge' || d.type === 'hedge-sq'
      const isBuilding = d.type === 'building'
      const alpha = isBed ? 'FF' : 'CC'
      if (shape instanceof Konva.Rect)        { shape.fillPriority('color'); shape.fillPatternImage(null); shape.fill(colour + alpha); if (isHedge || isBuilding) { shape.stroke('transparent'); shape.strokeWidth(0) } }
      else if (shape instanceof Konva.Circle) { shape.fillPriority('color'); shape.fillPatternImage(null); shape.fill(colour + alpha); shape.stroke(colour) }
      else { shape.fillPriority('color'); shape.fillPatternImage(null); shape.fill(noFill ? 'transparent' : colour + alpha); if (noFill) shape.stroke(colour); if (isHedge) { shape.stroke('transparent'); shape.strokeWidth(0) } }
    }
    layersRef.current.structLayer?.batchDraw()
    state.setSelectedStruct({ ...sel, colour })
    triggerAutoSave()
  }

  const handleDeletePlant = () => {
    const sel = state.selectedPlant; if (!sel) return
    const { plantLayer } = layersRef.current
    // Capture state before destroying for undo
    const savedData  = { ...state.plantDataRef.current[sel.id] }
    const savedX     = sel.group.x()
    const savedY     = sel.group.y()
    const savedScaleX = sel.group.scaleX()
    const savedScaleY = sel.group.scaleY()
    const savedImg   = sel.group.findOne('Image')?.image()
    const savedId    = sel.id
    sel.group.destroy()
    delete state.plantDataRef.current[savedId]
    plantLayer?.batchDraw()
    clearSelection()
    state.pushUndo(() => {
      if (!plantLayer) return
      const entry = { ...savedData, _img: savedImg }
      const newId = addPlant({
        entry, x: savedX + (savedImg?.naturalWidth || 64) / 2, y: savedY + (savedImg?.naturalHeight || 64) / 2,
        stage: stageRef.current, plantLayer,
        plantDataRef: state.plantDataRef, plantIdCtr: state.plantIdCtr,
        showGridRef,
        onSelect: handlePlantSelect,
        onLongPress: handleLongPressPlant,
        multiSelectionRef,
        autoSelect: false,
      })
      if (newId) {
        // Restore the original id by remapping
        const group = plantLayer.findOne('#' + newId)
        if (group) {
          group.id(savedId)
          group.x(savedX); group.y(savedY)
          group.scaleX(savedScaleX); group.scaleY(savedScaleY)
          // Restore full saved data (including seasons) — overwrite addPlant defaults
          state.plantDataRef.current[savedId] = { ...savedData }
          delete state.plantDataRef.current[newId]
          plantLayer.batchDraw()
          // Re-select the plant so panel state (selectedSeasons etc.) reinitializes correctly
          handlePlantSelect(savedId, group)
          applySeasonOpacity()
        }
      }
      triggerAutoSave()
    })
    triggerAutoSave()
  }

  const handleDeleteStruct = () => {
    const sel = state.selectedStruct; if (!sel) return
    const id = sel.id
    sel.shape.destroy()  // for rock-border this IS the Group - destroys everything
    delete state.structDataRef.current[id]
    layersRef.current.structLayer?.batchDraw()
    clearSelection()
    triggerAutoSave()
  }

  const handleRockSpacingChange = (spacing) => {
    const sel = state.selectedStruct; if (!sel) return
    const d = state.structDataRef.current[sel.id]
    if (!d || d.type !== 'rock-border') return
    d.rockSpacing = spacing
    drawRockBorders(layersRef.current.structLayer, state.structDataRef, Konva)
    state.setSelectedStruct({ ...sel, rockSpacing: spacing })
    triggerAutoSave()
  }

  const handleRockVariantChange = (variant) => {
    const sel = state.selectedStruct; if (!sel) return
    const d = state.structDataRef.current[sel.id]
    if (!d) return
    if (d.type === 'picket-fence') {
      d.picketVariant = variant
      // Redraw on whichever layer the fence is currently on
      drawPicketFences(layersRef.current.structLayer, state.structDataRef, Konva, layersRef.current.plantLayer)
      state.setSelectedStruct({ ...sel, picketVariant: variant })
      triggerAutoSave()
      return
    }
    if (d.type !== 'rock-border') return
    d.rockVariant = variant
    // Redraw stones with new variant
    drawRockBorders(layersRef.current.structLayer, state.structDataRef, Konva)
    state.setSelectedStruct({ ...sel, rockVariant: variant })
    triggerAutoSave()
  }

  const handlePathWidthChange = (w) => {
    const sel = state.selectedStruct; if (!sel) return
    state.structDataRef.current[sel.id].pathWidth = w
    if (sel.shape instanceof Konva.Group && state.structDataRef.current[sel.id]?.type === 'path') {
      // Textured path — extract hit line and rebuild group with new width
      const hitLine = sel.shape.findOne(`#${sel.id}`)
      if (hitLine) {
        const onSel = (id, grp, e) => { exitEdit(); state.setMultiSelection([]); state.setSelectedStruct({ id, shape: grp, ...state.structDataRef.current[id] }); state.setSelectedPlant(null) }
        applyPathTexture(hitLine, state.structDataRef.current[sel.id].colour, w, layersRef.current.structLayer, TEXTURE_MAP, onSel, (id) => enterEdit(id))
        const grp = layersRef.current.structLayer?.findOne(`#ptxg_${sel.id}`)
        if (grp) state.setSelectedStruct(prev => ({ ...prev, shape: grp }))
      }
    } else {
      sel.shape.strokeWidth(w)
    }
    layersRef.current.structLayer?.batchDraw()
    triggerAutoSave()
  }

  const handleDimRectApply = (w, h) => {
    const sel = state.selectedStruct
    if (!sel || !(sel.shape instanceof Konva.Rect)) return
    const px = 32 * (state.gardenUnit === 'm' ? 3.281 : 1)
    sel.shape.width(w * px); sel.shape.height(h * px)
    sel.shape.scaleX(1); sel.shape.scaleY(1)
    // Rebuild roof-strip tile so edges re-lock to new bounding box
    refreshRoofStripTexture(sel.shape, layersRef.current.structLayer, TEXTURE_MAP)
    layersRef.current.structLayer?.batchDraw()
    triggerAutoSave()
  }

  const handleDimCircleApply = (d) => {
    const sel = state.selectedStruct
    if (!sel || !(sel.shape instanceof Konva.Circle)) return
    sel.shape.radius((d / 2) * 32 * (state.gardenUnit === 'm' ? 3.281 : 1))
    layersRef.current.structLayer?.batchDraw()
    triggerAutoSave()
  }

  const handleRoofRotate = () => {
    const sel = state.selectedStruct
    if (!sel || !(sel.shape instanceof Konva.Rect)) return
    const d = state.structDataRef.current[sel.id]
    if (!d) return
    d.roofRotated = !d.roofRotated
    // If the image is already cached on the shape, rebuild the tile directly (faster)
    if (sel.shape._roofTileImg) {
      sel.shape._roofRotated = d.roofRotated
      refreshRoofStripTexture(sel.shape, layersRef.current.structLayer)
    } else {
      applyRoofStripTexture(sel.shape, d.colour, layersRef.current.structLayer, TEXTURE_MAP, d.roofRotated)
    }
    // Force panel re-render so button label updates
    state.setSelectedStruct({ ...sel, roofRotated: d.roofRotated })
    triggerAutoSave()
  }

  // ── Apply season opacity to entire plant layer ────────────────────────────
  const applySeasonOpacity = (plantLayerOverride) => {
    const plantLayer = plantLayerOverride || layersRef.current?.plantLayer
    if (!plantLayer) return
    const SEASON_NAMES = ['spring','summer','fall','winter']
    const sN = SEASON_NAMES[currentSeasonRef.current]  // use ref — not state — so closures always see live season
    plantLayer.find('Group').forEach(g => {
      const pd = state.plantDataRef.current[g.id()]
      if (!pd) return
      if (pd.transparent) { g.opacity(0.35); return }
      g.opacity(pd.seasons?.includes(sN) ? 1 : 0.1)
    })
    plantLayer.batchDraw()
  }

  // ── Overlap-aware layer stepping ─────────────────────────────────────────
  // Finds siblings whose bounding boxes intersect the selected item, then
  // jumps directly to the nearest overlapping sibling in the requested direction.
  // If nothing overlaps, does nothing (Option B).
  const handleLayerMove = (kind, dir) => {
    const TOUCH_PAD = -1 // require genuine pixel overlap — 0 or positive catches flush/touching plants and causes ripple

    if (kind === 'plant' && state.selectedPlant) {
      const target = state.selectedPlant.group
      const layer  = layersRef.current.plantLayer
      if (!layer) return

      const siblings = layer.find('Group').filter(g => g !== target)
      const tBox = target.getClientRect()

      // Filter to overlapping siblings only
      const overlapping = siblings.filter(g => {
        const b = g.getClientRect()
        return (
          tBox.x < b.x + b.width  + TOUCH_PAD &&
          tBox.x + tBox.width  + TOUCH_PAD > b.x &&
          tBox.y < b.y + b.height + TOUCH_PAD &&
          tBox.y + tBox.height + TOUCH_PAD > b.y
        )
      })

      if (overlapping.length === 0) { triggerAutoSave(); return } // Option B: nothing to step over

      const targetZ = target.zIndex()

      if (dir === 'up') {
        // Find the overlapping sibling with the smallest zIndex that is still above target
        const above = overlapping.filter(g => g.zIndex() > targetZ)
        if (above.length === 0) { triggerAutoSave(); return }
        const nextZ = Math.min(...above.map(g => g.zIndex()))
        const nextSib = above.find(g => g.zIndex() === nextZ)
        // Swap z-indices directly — avoids Konva renormalization ripple to non-overlapping nodes
        nextSib.zIndex(targetZ)
        target.zIndex(nextZ)
      } else {
        // Find the overlapping sibling with the largest zIndex that is still below target
        const below = overlapping.filter(g => g.zIndex() < targetZ)
        if (below.length === 0) { triggerAutoSave(); return }
        const nextZ = Math.max(...below.map(g => g.zIndex()))
        const nextSib = below.find(g => g.zIndex() === nextZ)
        // Swap z-indices directly
        nextSib.zIndex(targetZ)
        target.zIndex(nextZ)
      }

      layer.batchDraw()

    } else if (kind === 'struct' && state.selectedStruct) {
      const target = state.selectedStruct.shape
      const d      = state.structDataRef.current[state.selectedStruct.id]
      const isPicket = d?.type === 'picket-fence'
      const { structLayer, plantLayer } = layersRef.current

      // Picket fence: simple layer toggle — Forward = above plants, Back = below plants
      if (isPicket) {
        const onPlant = target.getLayer() === plantLayer
        if (dir === 'up' && !onPlant) {
          target.moveTo(plantLayer)
          target.moveToTop()
          if (d) d.onPlantLayer = true
        } else if (dir === 'down' && onPlant) {
          target.moveTo(structLayer)
          target.moveToTop()
          if (d) d.onPlantLayer = false
        } else if (dir === 'up' && onPlant) {
          target.moveToTop()  // already on plant layer, just push to very top
        } else if (dir === 'down' && !onPlant) {
          target.moveToBottom()  // already on struct layer, push to bottom
        }
        structLayer?.batchDraw(); plantLayer?.batchDraw()
        triggerAutoSave(); return
      }

      const layer = structLayer
      if (!layer) return

      // Exclude non-data shapes (propBounds, propLabel) from consideration
      // Include Groups (rock borders, connected buildings) in z-order stepping
      const siblings = layer.find('Line,Rect,Circle,Path,Group').filter(s =>
        s !== target && !!state.structDataRef.current[s.id()]
      )
      const tBox = target.getClientRect()

      const overlapping = siblings.filter(s => {
        const b = s.getClientRect()
        return (
          tBox.x < b.x + b.width  + TOUCH_PAD &&
          tBox.x + tBox.width  + TOUCH_PAD > b.x &&
          tBox.y < b.y + b.height + TOUCH_PAD &&
          tBox.y + tBox.height + TOUCH_PAD > b.y
        )
      })

      if (overlapping.length === 0) { triggerAutoSave(); return }

      const targetZ = target.zIndex()

      if (dir === 'up') {
        const above = overlapping.filter(s => s.zIndex() > targetZ)
        if (above.length === 0) { triggerAutoSave(); return }
        const nextZ   = Math.min(...above.map(s => s.zIndex()))
        const nextSib = above.find(s => s.zIndex() === nextZ)
        // Swap z-indices directly — avoids Konva renormalization ripple to non-overlapping nodes
        nextSib.zIndex(targetZ)
        target.zIndex(nextZ)
      } else {
        const below = overlapping.filter(s => s.zIndex() < targetZ)
        if (below.length === 0) { triggerAutoSave(); return }
        const nextZ   = Math.max(...below.map(s => s.zIndex()))
        const nextSib = below.find(s => s.zIndex() === nextZ)
        // Swap z-indices directly
        nextSib.zIndex(targetZ)
        target.zIndex(nextZ)
      }

      layer.batchDraw()
    }

    triggerAutoSave()
  }

  const handleTransparentPlant = () => {
    const sel = state.selectedPlant; if (!sel) return
    const d = state.plantDataRef.current[sel.id]
    d.transparent = !d.transparent
    if (d.transparent) {
      sel.group.opacity(0.35); sel.group.moveToBottom()
    } else {
      sel.group.opacity(1)
      placeInZone(sel.group, d.family || '', layersRef.current.plantLayer)
    }
    layersRef.current.plantLayer?.batchDraw()
    state.setSelectedPlant({ ...sel })
    triggerAutoSave()
  }

  const handleTransparentStruct = () => {
    const sel = state.selectedStruct; if (!sel) return
    const d = state.structDataRef.current[sel.id]
    d.transparent = !d.transparent
    const isUG = d.type?.startsWith('underground')
    if (d.transparent) {
      sel.shape.opacity(isUG ? 0.5 : 0.35)
      if (!isUG) sel.shape.moveToBottom()
    } else {
      sel.shape.opacity(1)
      if (!isUG) sel.shape.moveToTop()
    }
    layersRef.current.structLayer?.batchDraw()
    state.setSelectedStruct({ ...sel })
    triggerAutoSave()
  }

  const handleCopyStruct = () => {
    const sel = state.selectedStruct; if (!sel) return
    const d = state.structDataRef.current[sel.id]; if (!d) return
    const { structLayer } = layersRef.current; if (!structLayer) return
    const OFFSET = 24 // px offset so copy appears beside original
    const newId = 'struct_' + (++state.plantIdCtr.current)
    const shape = sel.shape
    let newShape
    if (shape instanceof Konva.Rect) {
      newShape = new Konva.Rect({
        id: newId,
        x: shape.x() + OFFSET, y: shape.y() + OFFSET,
        width: shape.width(), height: shape.height(),
        fill: shape.fill(), stroke: shape.stroke(), strokeWidth: shape.strokeWidth(),
        opacity: shape.opacity(), draggable: true,
        cornerRadius: shape.cornerRadius(),
        fillPatternImage: shape.fillPatternImage() || undefined,
        fillPatternRepeat: shape.fillPatternRepeat() || undefined,
        fillPatternScale: shape.fillPatternScale() || undefined,
      })
    } else if (shape instanceof Konva.Circle) {
      newShape = new Konva.Circle({
        id: newId,
        x: shape.x() + OFFSET, y: shape.y() + OFFSET,
        radius: shape.radius(),
        fill: shape.fill(), stroke: shape.stroke(), strokeWidth: shape.strokeWidth(),
        opacity: shape.opacity(), draggable: true,
      })
    } else if (shape instanceof Konva.Line) {
      const pts = shape.points()
      // Offset all points
      const newPts = pts.map((v, i) => v + OFFSET)
      newShape = new Konva.Line({
        id: newId,
        x: shape.x(), y: shape.y(),
        points: newPts,
        fill: shape.fill(), stroke: shape.stroke(), strokeWidth: shape.strokeWidth(),
        closed: shape.closed(), opacity: shape.opacity(), draggable: true,
        tension: shape.tension(),
        fillPatternImage: shape.fillPatternImage() || undefined,
        fillPatternRepeat: shape.fillPatternRepeat() || undefined,
        fillPatternScale: shape.fillPatternScale() || undefined,
      })
    } else if (shape instanceof Konva.Group && d.type === 'picket-fence') {
      // Picket fence: rebuild a new Group from the hit line's points
      const hitLine = shape.getChildren(c => c instanceof Konva.Line)[0]
      if (!hitLine) return
      // Keep flatPoints in local space (relative to group origin) — do NOT offset them.
      // Only the group x/y moves the copy in world space. Offsetting points too = double-offset.
      const flatPts = hitLine.points().slice()
      const newData = { ...d, label: d.label ? d.label + ' (copy)' : '', onPlantLayer: false }
      state.structDataRef.current[newId] = newData
      const { structLayer: sl, plantLayer: pl } = layersRef.current
      const grp = buildPicketFenceGroup({
        id: newId,
        flatPoints: flatPts,
        tension: 0,
        variant: d.picketVariant || 'white',
        x: shape.x() + OFFSET, y: shape.y() + OFFSET,
        Konva, showGrid: state.showGrid, snapCell: state.snapCell,
        onSelect: (id2, g) => {
          if (isFreeToolActive() || isDrawToolActive()) return
          state.setMultiSelection([])
          state.setSelectedPlant(null)
          state.setSelectedStruct({ id: id2, shape: g, ...state.structDataRef.current[id2] })
        },
        onReady: () => sl?.batchDraw(),
        structDataRef: state.structDataRef,
      })
      sl.add(grp)
      grp.moveToTop()
      // Render tiles immediately (same as fresh placement)
      drawPicketFences(sl, state.structDataRef, Konva)
      sl.batchDraw()
      state.setSelectedStruct({ id: newId, shape: grp, ...state.structDataRef.current[newId] })
      state.pushUndo(() => {
        grp.destroy()
        delete state.structDataRef.current[newId]
        sl?.batchDraw()
      })
      triggerAutoSave()
      return
    } else if (shape instanceof Konva.Group && d.type === 'rock-border') {
      // Rock border: rebuild a new Group from the hit line's points
      const hitLine = shape.getChildren(c => c instanceof Konva.Line)[0]
      if (!hitLine) return
      const flatPts = hitLine.points()
      state.structDataRef.current[newId] = { ...d, label: d.label ? d.label + ' (copy)' : '' }
      const { structLayer: sl } = layersRef.current
      const grp = buildRockBorderGroup({
        id: newId,
        flatPoints: flatPts,
        tension: hitLine.tension(),
        variant: d.rockVariant || 'grey-river',
        spacingOverride: d.rockSpacing ?? null,
        x: shape.x() + OFFSET, y: shape.y() + OFFSET,
        Konva, showGrid: state.showGrid, snapCell: state.snapCell,
        onSelect: (id2, g) => {
          if (isFreeToolActive() || isDrawToolActive()) return
          state.setMultiSelection([])
          state.setSelectedPlant(null)
          state.setSelectedStruct({ id: id2, shape: g, ...state.structDataRef.current[id2] })
        },
        onReady: () => sl?.batchDraw(),
      })
      sl.add(grp)
      grp.moveToTop()
      sl.batchDraw()
      state.setSelectedStruct({ id: newId, shape: grp, ...state.structDataRef.current[newId] })
      state.pushUndo(() => {
        grp.destroy()
        delete state.structDataRef.current[newId]
        sl?.batchDraw()
      })
      triggerAutoSave()
      return
    } else {
      return // Other Groups (connected buildings) - not supported for copy
    }
    // Copy data
    state.structDataRef.current[newId] = { ...d, label: d.label ? d.label + ' (copy)' : '' }
    // Wire up select handler
    newShape.on('click tap', (e) => {
      if (isFreeToolActive() || isDrawToolActive()) return
      state.setMultiSelection([])
      state.setSelectedPlant(null)
      state.setSelectedStruct({ id: newId, shape: newShape, ...state.structDataRef.current[newId] })
    })
    newShape.on('dragend', () => {
      if (shape instanceof Konva.Rect) {
        tryMergeRects(newId, newShape, {
          structDataRef: state.structDataRef,
          structIdCtr: state.structIdCtr,
          groupIdCtr: state.groupIdCtr,
          structLayer,
          snapCell: state.snapCell,
          showGrid: state.showGrid,
          onSelect: (id, sh) => state.setSelectedStruct({ id, shape: sh, ...state.structDataRef.current[id] }),
        })
      }
      triggerAutoSave()
    })
    structLayer.add(newShape)
    newShape.moveToTop()
    structLayer.batchDraw()
    // Select the new copy
    state.setSelectedStruct({ id: newId, shape: newShape, ...state.structDataRef.current[newId] })
    // Push undo
    state.pushUndo(() => {
      newShape.destroy()
      delete state.structDataRef.current[newId]
      structLayer.batchDraw()
    })
    triggerAutoSave()
  }

  const handleLockPlant = () => {
    const sel = state.selectedPlant; if (!sel) return
    const d = state.plantDataRef.current[sel.id]
    d.locked = !d.locked
    sel.group.draggable(!d.locked)
    if (d.locked) {
      // Detach transformer so handles disappear
      layersRef.current.tr?.nodes([])
      layersRef.current.uiLayer?.batchDraw()
    }
    layersRef.current.plantLayer?.batchDraw()
    state.setSelectedPlant({ ...sel })
    triggerAutoSave()
  }

  const handlePlantVariantChange = (variantSrc, newSize, routeSize) => {
    const sel = state.selectedPlant; if (!sel) return
    const d = state.plantDataRef.current[sel.id]
    // null = default swatch selected - clear variantSrc, resolve to base catalog src
    d.variantSrc = variantSrc || null
    // Garden Friends: store route size so useCreatures picks the right path
    if (routeSize) d.creaturePathSize = routeSize
    const baseSrc = PLANT_CATALOG.find(p => p.key === d.key)?.src || d.src
    const resolvedSrc = stickerSrc(variantSrc || baseSrc)
    const img = new window.Image()
    img.onload = () => {
      const konvaImg = sel.group.findOne('Image')
      if (konvaImg) {
        konvaImg.image(img)
        // Resize sticker if the new variant has a different size (e.g. fountain S->L)
        if (newSize && SIZE_MAP[newSize]) {
          const SIZE = SIZE_MAP[newSize]
          const aspect = (img.naturalWidth && img.naturalHeight) ? img.naturalWidth / img.naturalHeight : 1
          const W = aspect >= 1 ? SIZE : SIZE * aspect
          const H = aspect >= 1 ? SIZE / aspect : SIZE
          // Update image dimensions
          konvaImg.width(W); konvaImg.height(H)
          konvaImg.offsetX(0); konvaImg.offsetY(0)
          // Update hitRect to match new size
          const hitRect = sel.group.findOne('Rect')
          if (hitRect) { hitRect.width(W); hitRect.height(H) }
          // Reposition group so sticker stays centered on same point
          const oldW = sel.group.width() || W
          const oldH = sel.group.height() || H
          sel.group.x(sel.group.x() + (oldW - W) / 2)
          sel.group.y(sel.group.y() + (oldH - H) / 2)
          sel.group.width(W); sel.group.height(H)
          d.size = newSize
        }
        layersRef.current.plantLayer?.batchDraw()
      }
    }
    img.src = resolvedSrc
    state.setSelectedPlant({ ...sel })
    triggerAutoSave()
  }

  const handleLockStruct = () => {
    const sel = state.selectedStruct; if (!sel) return
    const d = state.structDataRef.current[sel.id]
    d.locked = !d.locked
    sel.shape.draggable(!d.locked)
    // Always keep listening:true so click/tap still fires on locked shapes
    sel.shape.listening(true)
    // For textured paths: the group wraps the hit line — ensure both stay interactive
    if (d.type === 'path' && sel.shape instanceof Konva.Group) {
      const hitLine = sel.shape.findOne('#' + sel.id)
      if (hitLine) { hitLine.listening(true); hitLine.draggable(false) }
    }
    if (d.locked) {
      // Detach transformer and exit any active edit mode
      layersRef.current.tr?.nodes([])
      layersRef.current.uiLayer?.batchDraw()
      if (state.editingShapeId === sel.id) exitEdit()
    }
    layersRef.current.structLayer?.batchDraw()
    state.setSelectedStruct({ ...sel })
    triggerAutoSave()
  }

  const handleDisconnect = () => {
    const sel = state.selectedStruct
    if (!sel || !(sel.shape instanceof Konva.Group)) return
    const gd = state.structDataRef.current[sel.id]
    const groupType = gd?.type
    // Collect member rects with world coords; prefer per-member structData for colour/roofRotated
    const memberData = gd?.members || []
    const members = sel.shape.getChildren().filter(c => c instanceof Konva.Rect).map((r, i) => ({
      x: r.x() + sel.shape.x(), y: r.y() + sel.shape.y(),
      w: r.width(), h: r.height(),
      // Use stored member colour if available, fall back to fill (works for flat colours)
      colour: memberData[i]?.colour || r.fill().replace(/FF$|CC$/, ''),
      roofRotated: memberData[i]?.roofRotated || r._roofRotated || false,
      type: groupType,
    }))
    sel.shape.destroy()
    delete state.structDataRef.current[sel.id]
    clearSelection()
    const { structLayer } = layersRef.current
    members.forEach(m => {
      const newId = addRectStruct({
        type: m.type, x: m.x, y: m.y, w: m.w, h: m.h, colour: m.colour,
        roofRotated: m.roofRotated,
        TEXTURE_MAP,
        structIdCtr: state.structIdCtr, structDataRef: state.structDataRef,
        groupIdCtr: state.groupIdCtr,
        snapCell: null, showGrid: false,
        structLayer,
        onSelect: (id, shape) => {
          state.setSelectedStruct({ id, shape, ...state.structDataRef.current[id] })
          state.setSelectedPlant(null)
        },
        onModeChange: null,
      })
      // For roof-strip textures, re-apply with correct roofRotated after addRectStruct
      // (addRectStruct applies texture without rotation; we need to override)
      if (m.colour?.startsWith('#TX:') && TEXTURE_MAP[m.colour]?.roofStrip) {
        const shape = structLayer?.findOne('#' + newId)
        if (shape) applyRoofStripTexture(shape, m.colour, structLayer, TEXTURE_MAP, m.roofRotated)
      }
    })
    structLayer?.batchDraw()
    triggerAutoSave()
  }

  const handleRemoveLastPt = () => {
    const id = state.editingShapeId; if (!id) return
    const shape = layersRef.current.structLayer?.findOne('#' + id)
    if (!shape || !(shape instanceof Konva.Line)) return
    const pts = shape.points()
    if (pts.length <= 6) return
    shape.points(pts.slice(0,-2)); layersRef.current.structLayer.batchDraw()
  }

  const [showClearConfirm, setShowClearConfirm] = useState(false)

  const handleClearAll = () => setShowClearConfirm(true)

  const doClearAll = () => {
    layersRef.current.structLayer?.getChildren()
      .filter(c => c.id() !== '__propBounds' && c.id() !== '__propLabel')
      .forEach(c => c.destroy())
    Object.keys(state.structDataRef.current).forEach(k => delete state.structDataRef.current[k])
    layersRef.current.plantLayer?.destroyChildren()
    Object.keys(state.plantDataRef.current).forEach(k => delete state.plantDataRef.current[k])
    layersRef.current.structLayer?.batchDraw()
    layersRef.current.plantLayer?.batchDraw()
    clearSelection()
    setShowClearConfirm(false)
  }

  const handleResetView = () => {
    const stage = stageRef.current
    const propBounds = state.propBoundsRef.current
    if (!stage || !propBounds) return
    const W = stage.width(), H = stage.height(), pad = 20
    let scale
    if (isMobile) {
      // Mobile: fit to height so the full garden fills the screen top-to-bottom
      scale = Math.min((H - pad * 2) / propBounds.h, 2)
    } else {
      // Desktop/tablet: fit the smaller dimension (original behaviour)
      scale = Math.min((W - pad * 2) / propBounds.w, (H - pad * 2) / propBounds.h, 2)
    }
    stage.scale({ x: scale, y: scale })
    stage.x(W/2 - (propBounds.x + propBounds.w/2) * scale)
    stage.y(H/2 - (propBounds.y + propBounds.h/2) * scale)
    stage.batchDraw()
  }

  // ── Auto-load on startup: runs after all handlers are defined so closures are valid ──
  // Mirrors v8: on first load, reads LS and restores last garden. Skips setup for returning users.
  // Guard ref: ensures startup load fires exactly once, even if loadedImagesCount changes in batches.
  const hasAutoLoaded = useRef(false)
  const loadedImagesCount = Object.keys(loadedImages).length
  useEffect(() => {
    if (!stageReady || loadedImagesCount === 0) return
    if (hasAutoLoaded.current) return  // already fired - ignore subsequent loadedImages batch updates
    hasAutoLoaded.current = true
    seedDreamGarden()  // no-op if already seeded; seeds only Dream Garden on first run (no blank garden - restore prompt handles cloud gardens)
    const gardens = readGardens()
    if (gardens.length === 0) return  // still empty after seed - show setup overlay (shouldn't happen)
    fetchDreamGardenUpdate()  // silent background fetch - updates dream garden if newer version available

    // Option A: if the only garden is the Dream Garden (no user gardens yet),
    // skip loading and leave SetupOverlay open so the user creates their first garden.
    const isDream = (g) => !!(g?._isDreamGarden || g?.name === '🌸 Dream Garden' || g?.name === 'Dream Garden')
    const userGardens = gardens.filter(g => !isDream(g))
    if (userGardens.length === 0) return  // new user — show setup overlay, wait for first garden creation

    const lastIdx = Math.min(readLastGardenIndex(), gardens.length - 1)
    // If last index points to Dream Garden and user has their own gardens, load their first user garden instead
    const resolvedIdx = (isDream(gardens[lastIdx]) && userGardens.length > 0)
      ? gardens.findIndex(g => !isDream(g))
      : lastIdx
    loadGarden({
      idx: resolvedIdx,
      stage: stageRef.current,
      layers: layersRef.current,
      state,
      loadedImages,
      showGridRef,
      onSelectPlant: handlePlantSelect,
      onLongPressPlant: handleLongPressPlant,
      multiSelectionRef,
      onSelectStruct: (id, shape) => {
        if (isFreeToolActive()) return
        if (isDrawToolActive()) {
          if (stageRef.current) handleCanvasClick(stageRef.current.getRelativePointerPosition())
          return
        }
        state.setSelectedStruct({ id, shape, ...state.structDataRef.current[id] })
        state.setSelectedPlant(null)
      },
      onClearSelection: clearSelection,
      onEnterEdit: enterEdit,
      setGardenName: state.setGardenName,
      setGardenW:    state.setGardenW,
      setGardenH:    state.setGardenH,
      setGardenUnit: state.setGardenUnit,
      setIsSetup:    state.setIsSetup,
      onZoomToFit:   handleResetView,
    })
    currentGardenIndexRef.current = resolvedIdx
    setCurrentGardenIndex(resolvedIdx)
    // Draw rock borders + picket fences after garden loads
    // drawPicketFences is async: preloads all variant images first, then renders in one pass
    drawRockBorders(layersRef.current.structLayer, state.structDataRef, Konva)
    drawPicketFences(layersRef.current.structLayer, state.structDataRef, Konva, layersRef.current.plantLayer)
    // Apply season opacity immediately after load so plants start in correct state
    // (the useEffect on currentSeason won't re-fire since season hasn't changed)
    applySeasonOpacity(layersRef.current.plantLayer)
    // Start creature animation for any Garden Friends in the loaded garden
    ensureAnimation()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageReady, loadedImagesCount])

  // ── Phase 5: Save ──
  // Plain function (not useCallback) - closes over refs so always reads latest values
  const handleSave = () => {
    if (!stageRef.current) return
    // Dream Garden is read-only on web/mobile - never overwrite index 0 from user interaction
    if (isDreamGarden && typeof window !== 'undefined' && window.location.hostname !== 'localhost') return
    saveGarden({
      stage: stageRef.current,
      layers: layersRef.current,
      state,
      currentGardenIndex: currentGardenIndexRef.current,
    })
    setSaveFlash(true)
    setTimeout(() => setSaveFlash(false), 500)
    // Cloud sync - push after every local save if user is signed in
    syncToCloud(readGardens())
  }

  // Auto-save: debounced 1.5s after any placement or structural change.
  // Reuses handleSave so the flash indicator fires too.
  const triggerAutoSave = () => {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)
    autoSaveTimerRef.current = setTimeout(() => {
      handleSave()
      autoSaveTimerRef.current = null
    }, 1500)
  }

  // ── Phase 5: Load ──
  const handleLoad = (idx, snapshot = null) => {
    if (!stageRef.current) return
    const ok = loadGarden({
      idx,
      snapshot,
      stage: stageRef.current,
      layers: layersRef.current,
      state,
      loadedImages,
      showGridRef,
      onSelectPlant: handlePlantSelect,
      onLongPressPlant: handleLongPressPlant,
      multiSelectionRef,
      onSelectStruct: (id, shape) => {
        if (isFreeToolActive()) return
        if (isDrawToolActive()) {
          if (stageRef.current) handleCanvasClick(stageRef.current.getRelativePointerPosition())
          return
        }
        state.setSelectedStruct({ id, shape, ...state.structDataRef.current[id] })
        state.setSelectedPlant(null)
      },
      onClearSelection: clearSelection,
      onEnterEdit: enterEdit,
      setGardenName: state.setGardenName,
      setGardenW:    state.setGardenW,
      setGardenH:    state.setGardenH,
      setGardenUnit: state.setGardenUnit,
      setIsSetup:    state.setIsSetup,
      onZoomToFit:   handleResetView,
    })
    if (ok) {
      currentGardenIndexRef.current = idx
      setCurrentGardenIndex(idx)
      writeLastGardenIndex(idx)
      drawRockBorders(layersRef.current.structLayer, state.structDataRef, Konva)
      applySeasonOpacity(layersRef.current.plantLayer)
    }
  }

  // Wire the cloud-restore callback now that all handlers exist
  // useAuth.setLocalGardens delegates here via loadGardenFromCloudRef
  loadGardenFromCloudRef.current = (loadIdx) => {
    loadGarden({
      idx: loadIdx,
      stage: stageRef.current,
      layers: layersRef.current,
      state,
      loadedImages: loadedImagesRef.current,
      showGridRef,
      onSelectPlant: handlePlantSelect,
      onLongPressPlant: handleLongPressPlant,
      multiSelectionRef,
      onSelectStruct: (id, shape) => {
        state.setSelectedStruct({ id, shape, ...state.structDataRef.current[id] })
        state.setSelectedPlant(null)
      },
      onClearSelection: clearSelection,
      onEnterEdit: enterEdit,
      setGardenName: state.setGardenName,
      setGardenW:    state.setGardenW,
      setGardenH:    state.setGardenH,
      setGardenUnit: state.setGardenUnit,
      setIsSetup:    state.setIsSetup,
      onZoomToFit:   handleResetView,
    })
    currentGardenIndexRef.current = loadIdx
    setCurrentGardenIndex(loadIdx)
    drawRockBorders(layersRef.current.structLayer, state.structDataRef, Konva)
    applySeasonOpacity(layersRef.current.plantLayer)
  }

  // ── Redraw garden boundary rect + label for given dimensions ──
  // Called after resize so canvas boundary matches new W×H immediately.
  // Anchors from top-left: boundary stays at same (ox, oy), right/bottom edges move.
  const reapplyBoundary = useCallback((w, h, unit) => {
    const stage = stageRef.current
    const { structLayer } = layersRef.current
    if (!stage || !structLayer) return
    const UNIT_PX = 32
    const u = unit || state.gardenUnit
    const pw = w * UNIT_PX * (u === 'm' ? 3.281 : 1)
    const ph = h * UNIT_PX * (u === 'm' ? 3.281 : 1)
    // Keep existing top-left origin if boundary already placed; otherwise center
    const existing = state.propBoundsRef.current
    const ox = existing ? existing.x : Math.max(16, (stage.width() - pw) / 2)
    const oy = existing ? existing.y : Math.max(16, (stage.height() - ph) / 2)
    state.propBoundsRef.current = { x: ox, y: oy, w: pw, h: ph }
    structLayer.findOne('#__propBounds')?.destroy()
    structLayer.findOne('#__propLabel')?.destroy()
    structLayer.add(new Konva.Rect({
      id: '__propBounds', x: ox, y: oy, width: pw, height: ph,
      stroke: '#558B2F', strokeWidth: 2, dash: [10, 5],
      fill: 'transparent', listening: false, strokeScaleEnabled: false,
    }))
    structLayer.add(new Konva.Text({
      id: '__propLabel', x: ox + 6, y: oy + 5,
      text: `${state.gardenName}  ${w}x${h} ${u}`,
      fontSize: 11, fontStyle: 'bold', fill: '#558B2F', opacity: 0.65, listening: false,
    }))
    structLayer.batchDraw()
    drawGrid(stageRef.current, layersRef.current.gridLayer, state.showGrid, u, state.currentSeason)
  }, [state])

  // ── Rename a garden (from switcher) ──
  const handleRenameGarden = useCallback((idx, newName) => {
    const gardens = readGardens()
    if (!gardens[idx]) return
    gardens[idx].name = newName
    try { localStorage.setItem('gardenData', JSON.stringify(gardens)) } catch(e) {}
    // If renaming the active garden, update live state too
    if (idx === currentGardenIndexRef.current) {
      state.setGardenName(newName)
    }
    // Push rename to cloud
    if (user) syncToCloud(gardens)
  }, [user, syncToCloud, state])

  // ── Resize a garden (from switcher) ──
  const handleResizeGarden = useCallback((idx, w, h) => {
    const gardens = readGardens()
    if (!gardens[idx]) return
    gardens[idx].w = w
    gardens[idx].h = h
    try { localStorage.setItem('gardenData', JSON.stringify(gardens)) } catch(e) {}
    // If resizing the active garden, update live state + redraw boundary
    if (idx === currentGardenIndexRef.current) {
      state.setGardenW(w)
      state.setGardenH(h)
      reapplyBoundary(w, h, gardens[idx].unit)
    }
    if (user) syncToCloud(gardens)
  }, [user, syncToCloud, state, reapplyBoundary])

  // ── Phase 5: New garden (mirrors v8 newGarden exactly) ──
  const handleNewGarden = () => {
    if (!stageRef.current) return
    const result = createNewGarden({
      currentGardenIndex: currentGardenIndexRef.current,
      stage: stageRef.current,
      layers: layersRef.current,
      state,
      isSubscribed,
    })
    if (result.limitReached) {
      // Signed out → open sign-in modal; signed in free → open subscribe modal
      if (!user) { setSignInModalOpen(true) } else { setSubscribeModalOpen(true) }
      return
    }

    // Clear the canvas (mirrors v8: initKonva creates a fresh canvas)
    const { structLayer, plantLayer, uiLayer } = layersRef.current
    plantLayer?.destroyChildren()
    structLayer?.destroyChildren()
    if (uiLayer) { uiLayer.find('Circle,Line').forEach(n => n.destroy()); layersRef.current.tr?.nodes([]) }
    Object.keys(state.plantDataRef.current).forEach(k => delete state.plantDataRef.current[k])
    Object.keys(state.structDataRef.current).forEach(k => delete state.structDataRef.current[k])
    structLayer?.batchDraw(); plantLayer?.batchDraw()
    clearSelection()

    // Show setup overlay (same as v8 showing setup-overlay)
    state.setGardenName('New Garden')
    state.setGardenW(60)
    state.setGardenH(40)
    state.setGardenUnit('ft')
    state.setIsSetup(false)
    currentGardenIndexRef.current = result.newIndex
    setCurrentGardenIndex(result.newIndex)
    setSwitcherOpen(false)
  }

  return (
    <div className={`editor-layout bp-${breakpoint}${isLandscapeMobile ? ' landscape-mobile' : ''}`}>
      <SubscribeModal
        isOpen={subscribeModalOpen}
        onClose={() => setSubscribeModalOpen(false)}
        onSubscribe={(plan) => { setSubscribeModalOpen(false); purchase(plan) }}
        onGetProAccess={(plan) => {
          setSubscribeModalOpen(false);
          if (user) {
            // Already signed in — skip Modal 3, go straight to payment
            purchase(plan);
          } else {
            // Not signed in — persist plan across OAuth page reload, then open Modal 3
            sessionStorage.setItem('pendingPurchasePlan', plan || 'lifetime');
            setNewUserSignInModalOpen(true);
          }
        }}
      />

      {/* Modal 3 — New User Sign In */}
      <NewUserSignInModal
        isOpen={newUserSignInModalOpen}
        onClose={() => setNewUserSignInModalOpen(false)}
        onSignInGoogle={() => { signInWithGoogle(); setNewUserSignInModalOpen(false); }}
        onOpenEmailModal={() => { setNewUserSignInModalOpen(false); setNewUserEmailModalOpen(true); }}
      />

      {/* Modal 5 — New User Email / Sign-In Link */}
      <NewUserEmailModal
        isOpen={newUserEmailModalOpen}
        onClose={() => setNewUserEmailModalOpen(false)}
        onBack={() => { setNewUserEmailModalOpen(false); setNewUserSignInModalOpen(true); }}
        onSendMagicLink={sendMagicLink}
        onVerifyOtp={verifyOtp}
      />

      {/* More modal */}
      {moreModalOpen && (
        <MoreModal onClose={() => setMoreModalOpen(false)} audio={audio} />
      )}

      {/* Sign In modal */}
      <SignInModal
        isOpen={signInModalOpen}
        onClose={() => setSignInModalOpen(false)}
        onSignInGoogle={() => { signInWithGoogle(); setSignInModalOpen(false); }}
        onSendMagicLink={sendMagicLink}
        onVerifyOtp={verifyOtp}
        onUpgradePro={() => { setSignInModalOpen(false); setSubscribeModalOpen(true); }}
      />

      {/* Account modal */}
      {accountModalOpen && (
        <AccountModal
          user={user}
          onClose={() => setAccountModalOpen(false)}
          onSubscribe={() => { setAccountModalOpen(false); setSubscribeModalOpen(true) }}
          onRestorePurchases={restorePurchases}
        />
      )}
      {showRestorePrompt && cloudGardenData && (
        <RestorePrompt
          mode="restore"
          gardens={cloudGardenData}
          onRestore={restoreFromCloud}
          onDismiss={dismissRestore}
          isSubscribed={isSubscribed}
          localUserGardenCount={0}
        />
      )}
      {showConflictPrompt && conflictGardens.length > 0 && (
        <RestorePrompt
          mode="conflict"
          conflict={conflictGardens[0]}
          onLoadCloud={resolveConflictLoadCloud}
          onKeepLocal={resolveConflictKeepLocal}
        />
      )}
      {/* Cross-device update banner */}
      {cloudUpdateAvailable && (
        <div className="cloud-update-banner">
          <span className="cloud-update-text">
            📱 <strong>{cloudUpdateAvailable.gardenName}</strong> was updated on {cloudUpdateAvailable.device}
          </span>
          <div className="cloud-update-actions">
            <button className="cloud-update-btn cloud-update-btn--load" onClick={() => applyCloudUpdate(cloudUpdateAvailable.cloudRow)}>Load it</button>
            <button className="cloud-update-btn cloud-update-btn--dismiss" onClick={dismissCloudUpdate}>Dismiss</button>
          </div>
        </div>
      )}
      {/* AUTH debug banner removed - login working */}
      <PromoBanner />
      {!state.isSetup && (
        <SetupOverlay
          gardenName={state.gardenName} gardenW={state.gardenW}
          gardenH={state.gardenH}      gardenUnit={state.gardenUnit}
          onSetGardenName={state.setGardenName} onSetGardenW={state.setGardenW}
          onSetGardenH={state.setGardenH}       onSetGardenUnit={state.setGardenUnit}
          onStart={(name, w, h, unit) => {
            // Mirrors v8 startGarden() → initKonva(): reinit boundary for new dimensions
            const stage = stageRef.current
            const { structLayer } = layersRef.current
            if (stage && structLayer) {
              // Replace boundary rect + label
              structLayer.findOne('#__propBounds')?.destroy()
              structLayer.findOne('#__propLabel')?.destroy()
              const UNIT_PX = 32
              const pw = w * UNIT_PX * (unit === 'm' ? 3.281 : 1)
              const ph = h * UNIT_PX * (unit === 'm' ? 3.281 : 1)
              const ox = Math.max(16, (stage.width() - pw) / 2)
              const oy = Math.max(16, (stage.height() - ph) / 2)
              state.propBoundsRef.current = { x: ox, y: oy, w: pw, h: ph }
              const LAWN_TEXTURES = { spring: '/textures/lawn-spring.jpg', summer: '/textures/lawn-summer.jpg', fall: '/textures/lawn-fall-early.jpg', winter: '/textures/lawn-winter.jpg' }
              const LAWN_OPACITY  = { spring: 1.0, summer: 1.0, fall: 0.7, winter: 1.0 }
              const SEASON_NAMES  = ['spring','summer','fall','winter']
              const boundsRect = new Konva.Rect({
                id: '__propBounds', x: ox, y: oy, width: pw, height: ph,
                stroke: '#558B2F', strokeWidth: 2, dash: [10, 5],
                fill: 'transparent', listening: false, strokeScaleEnabled: false,
              })
              structLayer.add(boundsRect)
              structLayer.add(new Konva.Text({
                id: '__propLabel', x: ox + 6, y: oy + 5,
                text: `${name}  ${w}x${h} ${unit}`,
                fontSize: 11, fontStyle: 'bold', fill: '#558B2F', opacity: 0.65, listening: false,
              }))
              structLayer.batchDraw()
              // Apply lawn texture (disabled - set LAWN_TEXTURES_ENABLED=true in GardenCanvas.jsx + useSaveLoad.js to restore)
              // const sName = SEASON_NAMES[state.currentSeason] || 'spring'
              // const texImg = new window.Image()
              // texImg.onload = () => { boundsRect.fillPriority('pattern'); boundsRect.fillPatternImage(texImg); boundsRect.fillPatternRepeat('repeat'); boundsRect.opacity(LAWN_OPACITY[sName] ?? 1.0); structLayer.batchDraw() }
              // texImg.src = LAWN_TEXTURES[sName]
              handleResetView()
            }
            // Save the new garden to localStorage and point currentGardenIndex at it.
            // For a brand-new user: gardens = [DreamGarden]. We append the new garden at index 1.
            // For an existing user adding a new garden via setup (edge case): append at end.
            const gardensNow = readGardens()
            const newGardenEntry = {
              _schemaVersion: 2,
              garden_id: crypto.randomUUID(),
              _savedAt: new Date().toISOString(),
              _lastSynced: null,
              _deviceId: null,
              _deviceLabel: null,
              lockedDimensions: true,
              name,
              unit,
              w,
              h,
              plants: [],
              structs: [],
            }
            gardensNow.push(newGardenEntry)
            try { localStorage.setItem('gardenData', JSON.stringify(gardensNow)) } catch {}
            const newIdx = gardensNow.length - 1
            try { localStorage.setItem('gardenLastIndex', String(newIdx)) } catch {}
            currentGardenIndexRef.current = newIdx
            setCurrentGardenIndex(newIdx)
            state.setIsSetup(true)
          }}
        />
      )}

      <LogoBar
        gardenName={state.gardenName} gardenW={state.gardenW}
        gardenH={state.gardenH}       gardenUnit={state.gardenUnit}
        currentSeason={state.currentSeason}
        onSeasonChange={state.setCurrentSeason}
        onSave={handleSave}
        onOpenSwitcher={() => setSwitcherOpen(true)}
        onExport={() => setExportOpen(true)}
        saveFlash={saveFlash}
        scaleLabel={scaleLabel}
        isMobile={isMobile}
        isLandscapeMobile={isLandscapeMobile}
        user={user}
        isSubscribed={isSubscribed}
        onSignIn={signInWithGoogle}
        onOpenSignIn={() => setSignInModalOpen(true)}
        onOpenSubscribe={() => setSubscribeModalOpen(true)}
        onSignOut={signOut}
        syncStatus={syncStatus}
        onOpenAccount={() => setAccountModalOpen(true)}
        onOpenMore={() => setMoreModalOpen(true)}
        audio={audio}
      />

      {/* Clear All confirm modal */}
      {showClearConfirm && (
        <div style={{
          position:'fixed',inset:0,background:'rgba(0,0,0,0.45)',
          zIndex:9000,display:'flex',alignItems:'center',justifyContent:'center'
        }} onClick={() => setShowClearConfirm(false)}>
          <div style={{
            background:'#fff',borderRadius:14,padding:'28px 32px',
            boxShadow:'0 4px 24px rgba(0,0,0,0.2)',textAlign:'center',maxWidth:300
          }} onClick={e => e.stopPropagation()}>
            <div style={{fontSize:15,fontWeight:700,color:'#2A3D1A',marginBottom:8}}>Clear all objects?</div>
            <div style={{fontSize:12,color:'#666',marginBottom:20}}>This cannot be undone.</div>
            <div style={{display:'flex',gap:10,justifyContent:'center'}}>
              <button onClick={() => setShowClearConfirm(false)}
                style={{padding:'8px 20px',borderRadius:8,border:'1.5px solid #ccc',background:'#f5f5f5',fontWeight:700,cursor:'pointer'}}>
                Cancel
              </button>
              <button onClick={doClearAll}
                style={{padding:'8px 20px',borderRadius:8,border:'none',background:'#c62828',color:'#fff',fontWeight:700,cursor:'pointer'}}>
                Clear All
              </button>
            </div>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        <ExportModal
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          stage={stageRef.current}
          plantLayer={layersRef.current.plantLayer}
          plantDataRef={state.plantDataRef}
          propBoundsRef={state.propBoundsRef}
          gardenName={state.gardenName}
        />
      </Suspense>

      <GardenSwitcher
        open={switcherOpen}
        currentIndex={currentGardenIndex}
        onLoad={handleLoad}
        onNew={handleNewGarden}
        onClose={() => setSwitcherOpen(false)}
        ghostGardens={ghostGardens}
        onLoadGhost={(ghostItem) => {
          loadGhostGarden(ghostItem)
          // After saving to local, find the new index and load it into the canvas
          setTimeout(() => {
            const gardens = readGardens()
            const idx = gardens.findIndex(g => g.garden_id === (ghostItem.garden_json?.garden_id || ghostItem.garden_id))
            if (idx !== -1) handleLoad(idx)
          }, 50)
        }}
        onDeleteGhost={deleteGhostGarden}
        onDeleteLocal={(gardenId) => { if (gardenId) softDeleteCloudGarden(gardenId) }}
        isSubscribed={isSubscribed}
        showSubscribeUpsell={showSubscribeUpsell}
        onSubscribe={() => setSubscribeModalOpen(true)}
        onRenameGarden={handleRenameGarden}
        onResizeGarden={handleResizeGarden}
      />

      <div className="editor-body">
        {/* Plant tray - desktop/tablet only */}
        {!isMobile && (
          <PlantTray
            loadedImages={loadedImages}
            onPlantClick={handlePlantClick}
            onPlantDragStart={handlePlantDragStart}
            recents={recents}
            onAddRecent={addRecent}
            onRemoveRecent={removeRecent}
            onClearRecents={clearRecents}
            recentsHidden={recentsHidden}
            onSetRecentsHidden={setRecentsHidden}
            lazyPacks={lazyPacksProps}
            onLoadPack={loadPack}
            onPrioritize={prioritizeImages}
          />
        )}
        <div className="canvas-wrap">
          <GardenCanvas
            gardenName={state.gardenName} gardenW={state.gardenW}
            gardenH={state.gardenH}       gardenUnit={state.gardenUnit}
            currentSeason={state.currentSeason} showGrid={state.showGrid} panMode={state.panMode}
            propBoundsRef={state.propBoundsRef}
            pendingPlantRef={pendingPlantRef}
            onStageReady={handleStageReady}
            onCanvasClick={handleCanvasClick}
            onScaleChange={(stage) => updateScaleLabel(stage, state.gardenUnit)}
            editingShapeId={state.editingShapeId}
            onDrop={handleCanvasDrop}
            isMobile={isMobile}
            isPinchingRef={isPinchingRef}
            isDreamGarden={isDreamGarden}
            sandboxBoundsRef={sandboxBoundsRef}
            onPinchEnd={() => {
              // Re-apply locked state after pinch ends (draggable was blanket-reset to true)
              const { plantLayer, structLayer } = layersRef.current
              plantLayer?.find('Group').forEach(n => {
                const d = state.plantDataRef.current[n.id()]
                if (d?.locked) n.draggable(false)
              })
              structLayer?.find('Line,Rect,Circle,Path').forEach(n => {
                const d = state.structDataRef.current[n.id()]
                if (d?.locked) n.draggable(false)
              })
              // Suppress the stray tap that fires after pinch ends — prevents multiselect being cleared
              postPinchRef.current = true
              setTimeout(() => { postPinchRef.current = false }, 300)
            }}
          />
          <div id="draw-hint" className="draw-hint" style={{ display: 'none' }} />
          {/* Mobile sheet: floats over canvas, anchored to canvas-wrap bottom */}
          {isMobile && (
            <MobileSheet
              loadedImages={loadedImages}
              onPlantClick={(entry) => { addRecent(entry, { defer: true }); handlePlantClick(entry) }}
              lazyPacks={lazyPacksProps}
              onLoadPack={loadPack}
              onPrioritize={prioritizeImages}
              // Selection
              selectedPlant={state.selectedPlant}
              selectedStruct={state.selectedStruct}
              multiSelection={state.multiSelection}
              plantDataRef={state.plantDataRef}
              structDataRef={state.structDataRef}
              layers={layersRef.current}
              gardenUnit={state.gardenUnit}
              // Edit handlers
              onDeletePlant={handleDeletePlant}
              onDeleteStruct={handleDeleteStruct}
              onTransparentPlant={handleTransparentPlant}
              onLockPlant={handleLockPlant}
              onLockStruct={handleLockStruct}
              onCopyPlant={() => {
                const sel = state.selectedPlant; if (!sel) return
                const d = state.plantDataRef.current[sel.id]
                // Use the current displayed image — variant if set, otherwise default
                const currentKonvaImg = sel.group.findOne('Image')?.image()
                const img = currentKonvaImg || loadedImages[d?.key]
                if (!img) return
                const scaleX = sel.group.scaleX(); const scaleY = sel.group.scaleY()
                const srcX = sel.group.x(); const srcY = sel.group.y()
                const sizeMap = SIZE_MAP
                const size = sizeMap[d?.size] || 64
                const entry = { ...d, _img: img, scaleX, scaleY }
                const { plantLayer } = layersRef.current
                if (!plantLayer) return
                const newId = addPlant({ entry, x: srcX + size + 8 + size / 2, y: srcY + size / 2, stage: stageRef.current, plantLayer, plantDataRef: state.plantDataRef, plantIdCtr: state.plantIdCtr, showGridRef, onSelect: handlePlantSelect, onLongPress: handleLongPressPlant, multiSelectionRef, autoSelect: false })
                if (newId) {
                  // Preserve variantSrc + seasons BEFORE selecting so panel shows correct state immediately
                  if (d?.variantSrc) state.plantDataRef.current[newId].variantSrc = d.variantSrc
                  const copiedSeasons = d?.seasons ? [...d.seasons] : ['spring','summer','fall','winter']
                  state.plantDataRef.current[newId].seasons = copiedSeasons
                  const group = plantLayer.findOne('#' + newId)
                  if (group) { group.scaleX(scaleX); group.scaleY(scaleY); placeInZone(group, d?.family || '', plantLayer) }
                  // Select the new plant and sync season panel state
                  state.setMultiSelection([])
                  state.setSelectedPlant({ id: newId, group, ...state.plantDataRef.current[newId] })
                  state.setSelectedStruct(null)
                  setSelectedSeasons(copiedSeasons)
                  applySeasonOpacity(plantLayer)
                  state.pushUndo(() => { const g = layersRef.current.plantLayer?.findOne('#' + newId); if (g) { g.destroy(); delete state.plantDataRef.current[newId]; layersRef.current.plantLayer?.batchDraw() } })
                  triggerAutoSave()
                }
              }}
              onUndo={handleUndo}
              canUndo={state.canUndo}
              onPlantVariantChange={handlePlantVariantChange}
              onColourChange={handleColourChange}
              onRockVariantChange={handleRockVariantChange}
              onRockSpacingChange={handleRockSpacingChange}
              onPathWidthChange={handlePathWidthChange}
              onDimRectApply={handleDimRectApply}
              onDimCircleApply={handleDimCircleApply}
              onRoofRotate={handleRoofRotate}
              onLayerMove={handleLayerMove}
              onTransparentStruct={handleTransparentStruct}
              onCopyStruct={handleCopyStruct}
              onDisconnect={handleDisconnect}
              selectedSeasons={selectedSeasons}
              onSeasonToggle={(season, checked) => {
                const sel = state.selectedPlant; if (!sel) return
                const d = state.plantDataRef.current[sel.id]; if (!d) return
                const next = checked
                  ? [...(d.seasons || []), season]
                  : (d.seasons || []).filter(s => s !== season)
                d.seasons = next
                setSelectedSeasons([...next])
                applySeasonOpacity()
                triggerAutoSave()
              }}
              onClearSelection={clearSelection}
              // Multi-select
              onMultiDelete={handleMultiDelete}
              onMultiSeasonChange={handleMultiSeasonChange}
              onMultiMove={handleMultiMove}
              isLassoMode={lassoMode}
              onToggleLasso={() => { const next = !lassoMode; lassoModeRef.current = next; setLassoMode(next) }}
              // Edit points
              editingShapeId={state.editingShapeId}
              onEnterEdit={enterEdit}
              onExitEdit={exitEdit}
              addingPt={state.addingPt}
              onToggleAddPt={() => {
                const next = !state.addingPt
                state.setAddingPt(next)
                if (next) state.setRemovingPt(false)
                if (state.editingShapeId) {
                  let sh = layersRef.current.structLayer?.findOne('#' + state.editingShapeId)
                  // Rock border: buildEditHandles needs the hitLine, not the Group
                  if (sh instanceof Konva.Group) sh = sh.getChildren(c => c instanceof Konva.Line)[0] || sh
                  if (sh) buildEditHandles(state.editingShapeId, sh)
                }
              }}
              removingPt={state.removingPt}
              onToggleRemovePt={() => {
                const next = !state.removingPt
                state.setRemovingPt(next)
                if (next) state.setAddingPt(false)
                if (state.editingShapeId) {
                  let sh = layersRef.current.structLayer?.findOne('#' + state.editingShapeId)
                  // Rock border: buildEditHandles needs the hitLine, not the Group
                  if (sh instanceof Konva.Group) sh = sh.getChildren(c => c instanceof Konva.Line)[0] || sh
                  if (sh) buildEditHandles(state.editingShapeId, sh)
                }
              }}
              // Recently used plants
              recents={recents}
              onAddRecent={addRecent}
              onRemoveRecent={removeRecent}
              onClearRecents={clearRecents}
              recentsHidden={recentsHidden}
              onSetRecentsHidden={setRecentsHidden}
              // Tool menu
              currentMode={state.currentMode}   onModeChange={state.setCurrentMode}
              bedSubTool={state.bedSubTool}     onBedSubTool={state.setBedSubTool}
              fenceSubTool={state.fenceSubTool} onFenceSubTool={state.setFenceSubTool}
              fenceType={state.fenceType}       onFenceType={state.setFenceType}
              pathSubTool={state.pathSubTool}   onPathSubTool={handlePathSubTool}
              buildingSubTool={state.buildingSubTool} onBuildingSubTool={state.setBuildingSubTool}
              waterSubTool={state.waterSubTool} onWaterSubTool={state.setWaterSubTool}
              decorSubTool={state.decorSubTool} onDecorSubTool={state.setDecorSubTool}
              showGrid={state.showGrid}         onToggleGrid={() => state.setShowGrid(v => !v)}
              panMode={state.panMode}            onTogglePan={() => state.setPanMode(v => !v)}
              onResetView={handleResetView}     onClearAll={handleClearAll}
              isLassoMode={lassoMode}
              onToggleLasso={() => { const next = !lassoMode; lassoModeRef.current = next; setLassoMode(next) }}
            />
          )}
        </div>
        {/* Right panel - desktop/tablet only */}
        {!isMobile && <RightPanel
          selectedPlant={state.selectedPlant}
          selectedStruct={state.selectedStruct}
          multiSelection={state.multiSelection}
          editingShapeId={state.editingShapeId}
          plantDataRef={state.plantDataRef}
          structDataRef={state.structDataRef}
          layers={layersRef.current}
          gardenUnit={state.gardenUnit}
          currentMode={state.currentMode}         onModeChange={state.setCurrentMode}
          bedSubTool={state.bedSubTool}           onBedSubTool={state.setBedSubTool}
          fenceSubTool={state.fenceSubTool}       onFenceSubTool={state.setFenceSubTool}
          fenceType={state.fenceType}             onFenceType={state.setFenceType}
          pathSubTool={state.pathSubTool}         onPathSubTool={handlePathSubTool}
          buildingSubTool={state.buildingSubTool} onBuildingSubTool={state.setBuildingSubTool}
          waterSubTool={state.waterSubTool}       onWaterSubTool={state.setWaterSubTool}
          decorSubTool={state.decorSubTool}       onDecorSubTool={state.setDecorSubTool}
          showGrid={state.showGrid}               onToggleGrid={() => state.setShowGrid(v => !v)}
          panMode={state.panMode}                  onTogglePan={() => state.setPanMode(v => !v)}
          onResetView={handleResetView}
          onClearAll={handleClearAll}
          onDeletePlant={handleDeletePlant}
          onDeleteStruct={handleDeleteStruct}
          onDeleteMulti={handleMultiDelete}
          onMultiSeasonChange={handleMultiSeasonChange}
          onMultiMove={handleMultiMove}
          onTransparentPlant={handleTransparentPlant}
          onLockPlant={handleLockPlant}
          onLockStruct={handleLockStruct}
          onCopyPlant={() => {
            const sel = state.selectedPlant; if (!sel) return
            const d = state.plantDataRef.current[sel.id]
            // Use the current displayed image — variant if set, otherwise default
            const currentKonvaImg = sel.group.findOne('Image')?.image()
            const img = currentKonvaImg || loadedImages[d?.key]
            if (!img) return
            const scaleX = sel.group.scaleX()
            const scaleY = sel.group.scaleY()
            const srcX   = sel.group.x()
            const srcY   = sel.group.y()
            const sizeMap = SIZE_MAP
            const size = sizeMap[d?.size] || 64
            const entry = { ...d, _img: img, scaleX, scaleY }
            // Copy + immediately paste to the right (touch-friendly: one tap)
            const { plantLayer } = layersRef.current
            if (!plantLayer) return
            const newId = addPlant({
              entry,
              x: srcX + size + 8 + size / 2,
              y: srcY + size / 2,
              stage: stageRef.current, plantLayer,
              plantDataRef: state.plantDataRef, plantIdCtr: state.plantIdCtr,
              showGridRef,
              onSelect: handlePlantSelect,
              onLongPress: handleLongPressPlant,
              multiSelectionRef,
              autoSelect: false,
            })
            if (newId) {
              // Preserve variantSrc + seasons BEFORE selecting so panel shows correct state immediately
              if (d?.variantSrc) state.plantDataRef.current[newId].variantSrc = d.variantSrc
              const copiedSeasons = d?.seasons ? [...d.seasons] : ['spring','summer','fall','winter']
              state.plantDataRef.current[newId].seasons = copiedSeasons
              const group = plantLayer.findOne('#' + newId)
              if (group) {
                group.scaleX(scaleX); group.scaleY(scaleY)
                placeInZone(group, entry.family || '', plantLayer)
              }
              // Select the new plant and sync season panel state
              state.setMultiSelection([])
              state.setSelectedPlant({ id: newId, group, ...state.plantDataRef.current[newId] })
              state.setSelectedStruct(null)
              setSelectedSeasons(copiedSeasons)
              applySeasonOpacity(plantLayer)
              state.pushUndo(() => {
                const g = layersRef.current.plantLayer?.findOne('#' + newId)
                if (g) { g.destroy(); delete state.plantDataRef.current[newId]; layersRef.current.plantLayer?.batchDraw() }
              })
              triggerAutoSave()
            }
            // Advance srcX so next tap steps one more plant to the right
            state.setClipboard({ kind: 'plant', entry, srcX: srcX + size + 8, srcY })
          }}
          onPlantVariantChange={handlePlantVariantChange}
          onColourChange={handleColourChange}
          onRockVariantChange={handleRockVariantChange}
          onRockSpacingChange={handleRockSpacingChange}
          onPathWidthChange={handlePathWidthChange}
          onEnterEdit={enterEdit}
          onExitEdit={exitEdit}
          addingPt={state.addingPt}
          onToggleAddPt={() => {
            const next = !state.addingPt
            state.setAddingPt(next)
            if (next) state.setRemovingPt(false)  // mutually exclusive
            if (state.editingShapeId) {
              let sh = layersRef.current.structLayer?.findOne('#' + state.editingShapeId)
              // Rock border: buildEditHandles needs the hitLine, not the Group
              if (sh instanceof Konva.Group) sh = sh.getChildren(c => c instanceof Konva.Line)[0] || sh
              if (sh) buildEditHandles(state.editingShapeId, sh)
            }
          }}
          removingPt={state.removingPt}
          onToggleRemovePt={() => {
            const next = !state.removingPt
            state.setRemovingPt(next)
            if (next) state.setAddingPt(false)  // mutually exclusive
            if (state.editingShapeId) {
              let sh = layersRef.current.structLayer?.findOne('#' + state.editingShapeId)
              // Rock border: buildEditHandles needs the hitLine, not the Group
              if (sh instanceof Konva.Group) sh = sh.getChildren(c => c instanceof Konva.Line)[0] || sh
              if (sh) buildEditHandles(state.editingShapeId, sh)
            }
          }}
          onDimRectApply={handleDimRectApply}
          onDimCircleApply={handleDimCircleApply}
          onRoofRotate={handleRoofRotate}
          onLayerMove={handleLayerMove}
          onTransparentStruct={handleTransparentStruct}
          onCopyStruct={handleCopyStruct}
          onDisconnect={handleDisconnect}
          selectedSeasons={selectedSeasons}
          onSeasonToggle={(season, checked) => {
            const sel = state.selectedPlant; if (!sel) return
            const d = state.plantDataRef.current[sel.id]; if (!d) return
            const next = checked
              ? [...(d.seasons || []), season]
              : (d.seasons || []).filter(s => s !== season)
            d.seasons = next
            setSelectedSeasons([...next])
            applySeasonOpacity()
            triggerAutoSave()
          }}
          onClearSelection={clearSelection}
          onUndo={handleUndo}
          canUndo={state.canUndo}
          isLassoMode={lassoMode}
          onToggleLasso={() => { const next = !lassoMode; lassoModeRef.current = next; setLassoMode(next) }}
        />}
      </div>

      {/* Season slider (desktop/tablet only - mobile uses MobileSheet; hidden in landscape mobile) */}
      {!isMobile && !isLandscapeMobile && (
        <BottomBar
          currentSeason={state.currentSeason} onSeasonChange={state.setCurrentSeason}
          isMobile={false}
        />
      )}
    </div>
  )
}

