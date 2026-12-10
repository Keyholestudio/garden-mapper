// exportUtils.js — PDF export for Garden Mapper
// Renders garden canvas with numbered plant callouts + legend table
// Uses jsPDF for PDF generation, Konva stage.toDataURL() for canvas capture
// On Android (Capacitor): writes to Cache dir (no permissions needed) then triggers share sheet

import { jsPDF } from 'jspdf'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

// ── Android share helper ──────────────────────────────────────────────────────
// Writes PDF to app cache (always writable, no permissions needed on any Android version)
// then triggers the native share sheet so the user can save to Files, Drive, etc.
async function shareAndroidPDF(base64Data, filename, title) {
  // Strip the data URI prefix if present
  const b64 = base64Data.replace(/^data:[^;]+;base64,/, '')
  // Write to cache — no permission dialog, works on Android 10–14
  const result = await Filesystem.writeFile({
    path: filename,
    data: b64,
    directory: Directory.Cache,
    recursive: true,
  })
  // Trigger native share sheet (Save to Files, Drive, WhatsApp, etc.)
  await Share.share({
    title,
    url: result.uri,
    dialogTitle: 'Save your Garden Plan',
  })
}

// jsPDF letter page in pts: 612 × 792
const MARGIN   = 18    // ~0.25" margins
const HDR_H    = 22    // space reserved for header above image
const ROW_H    = 10    // legend row height (pt)
const CIRCLE_R = 3.8   // legend number circle radius (pt)
const COL_GAP  = 4     // gap between circle edge and label text

// ── Build numbered plant legend ───────────────────────────────────────────────
// Same plant type (key) shares one number — landscape plan convention
export function buildPlantLegend(plantLayer, plantDataRef) {
  const keyToNum  = {}
  const plantNums = {}
  const legend    = []
  let counter = 1

  plantLayer.find('Group').forEach(group => {
    const id = group.id()
    const d  = plantDataRef.current[id]
    if (!d) return
    if (keyToNum[d.key] === undefined) {
      keyToNum[d.key] = counter
      legend.push({ num: counter, label: d.label, family: d.family, key: d.key })
      counter++
    }
    plantNums[id] = keyToNum[d.key]
  })

  return { legend, plantNums }
}

// ── Core export: crops to propBounds, renders callouts, returns dataURL ──────
// propBoundsRef: { x, y, w, h } in Konva world coords
// Renders at a fixed world-space scale regardless of current zoom
export async function renderExportCanvas(stage, plantLayer, plantDataRef, propBoundsRef) {
  const { legend, plantNums } = buildPlantLegend(plantLayer, plantDataRef)

  const pb  = propBoundsRef.current
  const pad = 24  // padding around property boundary (world px)

  // Crop region in world coords (zoom-independent)
  const worldX = pb.x - pad
  const worldY = pb.y - pad
  const worldW = pb.w + pad * 2
  const worldH = pb.h + pad * 2

  // On Android WebView, stage.toDataURL() throws SecurityError when cross-origin images
  // are drawn on the canvas without CORS headers (canvas taint). We capture each non-plant
  // layer cleanly, then manually re-draw plant stickers using fresh CORS-flagged image fetches.
  const isNative = window.Capacitor?.isNativePlatform()

  // Render at a fixed pixel density — use 1x on Android to stay within WebView memory limits, 4x on web
  // Cap the output canvas to MAX_CANVAS_PX on the longest side to avoid OOM crash on Android WebView
  // (Android WebView hard limit is ~100MB canvas RAM; a 3840×2560 canvas at 4 bytes/px = ~40MB per canvas,
  //  and we create 2-3 offscreen canvases simultaneously — easy to blow past 100MB on large gardens)
  const MAX_CANVAS_PX = isNative ? 2048 : 3000
  const rawScale = isNative ? 1 : 4
  const scaleFit = Math.min(1, MAX_CANVAS_PX / Math.max(worldW * rawScale, worldH * rawScale))
  const EXPORT_SCALE = rawScale * scaleFit
  const outW = Math.round(worldW * EXPORT_SCALE)
  const outH = Math.round(worldH * EXPORT_SCALE)

  // Use Konva's built-in crop: temporarily set scale to EXPORT_SCALE, capture, restore
  const prevScaleX = stage.scaleX()
  const prevScaleY = stage.scaleY()
  const prevX = stage.x()
  const prevY = stage.y()

  stage.scale({ x: EXPORT_SCALE, y: EXPORT_SCALE })
  stage.position({ x: -worldX * EXPORT_SCALE, y: -worldY * EXPORT_SCALE })
  stage.batchDraw()

  let stageImg
  if (isNative) {
    // ── Android path: capture non-plant layers only, then draw plants manually ──
    // Hide plant layer temporarily so stage capture has no cross-origin images
    plantLayer.hide()
    stage.batchDraw()

    // Change 1: wrap stage.toDataURL() — on strict WebViews (e.g. Sharp AQUOS)
    // even background textures can taint the canvas and throw an Event (not Error).
    // If capture fails, fall back to a blank white canvas so plants still render.
    let bgDataUrl = null
    try {
      bgDataUrl = stage.toDataURL({ pixelRatio: 1, x: 0, y: 0, width: outW, height: outH })
    } catch (e) {
      console.warn('exportUtils: bg capture failed, using blank canvas fallback:', e)
    }
    plantLayer.show()
    stage.batchDraw()

    // Restore transform before async work
    stage.scale({ x: prevScaleX, y: prevScaleY })
    stage.position({ x: prevX, y: prevY })
    stage.batchDraw()

    // Build offscreen canvas: bg layers + plants re-drawn with fresh CORS images
    const offscreenBg = document.createElement('canvas')
    offscreenBg.width  = outW
    offscreenBg.height = outH
    const bgCtx = offscreenBg.getContext('2d')
    bgCtx.fillStyle = '#ffffff'
    bgCtx.fillRect(0, 0, outW, outH)  // white base always
    if (bgDataUrl) {
      try {
        const bgImg = await loadImage(bgDataUrl)
        bgCtx.drawImage(bgImg, 0, 0, outW, outH)
      } catch (e) {
        console.warn('exportUtils: bg image draw failed, keeping white base:', e)
      }
    }
    // bgImg reference replaced by offscreenBg below — keeping variable name for clarity
    const bgImg = offscreenBg
    const offscreen = document.createElement('canvas')
    offscreen.width  = outW
    offscreen.height = outH
    const ctx = offscreen.getContext('2d')
    ctx.drawImage(bgImg, 0, 0, outW, outH)

    // Re-fetch and draw each plant sticker sequentially (not Promise.all) to avoid memory spikes
    const plantGroups = plantLayer.find('Group')
    for (const group of plantGroups) {
      const konvaImg = group.findOne('Image')
      if (!konvaImg) continue
      const currentImg = konvaImg.image()
      if (!currentImg?.src) continue
      try {
        const freshImg = await loadImage(currentImg.src)  // loadImage already sets crossOrigin
        const cx = (group.x() - worldX) * EXPORT_SCALE
        const cy = (group.y() - worldY) * EXPORT_SCALE
        const drawW = group.width()  * group.scaleX() * EXPORT_SCALE
        const drawH = group.height() * group.scaleY() * EXPORT_SCALE
        ctx.save()
        ctx.globalAlpha = group.opacity()
        ctx.drawImage(freshImg, cx, cy, drawW, drawH)
        ctx.restore()
      } catch (e) {
        // Skip images that fail — better than crashing the whole export
      }
    }
    stageImg = offscreen  // already a canvas, skip loadImage step below
  } else {
    // ── Web path: original toDataURL (works fine in browser) ──
    const stageDataUrl = stage.toDataURL({ pixelRatio: 1, x: 0, y: 0, width: outW, height: outH })
    // Restore original transform
    stage.scale({ x: prevScaleX, y: prevScaleY })
    stage.position({ x: prevX, y: prevY })
    stage.batchDraw()
    stageImg = await loadImage(stageDataUrl)
  }

  // On Android, stageImg is already the composited offscreen canvas; on web it's an Image element.
  // Either way drawImage accepts both, so we can use a single canvas for callout overlay.
  const offscreen = isNative ? stageImg : document.createElement('canvas')
  if (!isNative) {
    offscreen.width  = outW
    offscreen.height = outH
  }
  const ctx = isNative ? offscreen.getContext('2d') : offscreen.getContext('2d')
  if (!isNative) ctx.drawImage(stageImg, 0, 0, outW, outH)

  // Draw numbered callout circles in export coords (world * EXPORT_SCALE - crop offset)
  plantLayer.find('Group').forEach(group => {
    const id  = group.id()
    const num = plantNums[id]
    if (num === undefined) return

    const SIZE = group.width() * group.scaleX()  // world-space size
    // Plant center in export canvas coords
    const cx = (group.x() + SIZE / 2 - worldX) * EXPORT_SCALE
    const cy = (group.y() + SIZE / 2 - worldY) * EXPORT_SCALE
    const r  = Math.max(12, Math.min(28, SIZE * EXPORT_SCALE * 0.18))

    // White fill, dark green border
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fillStyle   = '#ffffff'
    ctx.fill()
    ctx.strokeStyle = '#11502A'
    ctx.lineWidth   = Math.max(2, r * 0.14)
    ctx.stroke()

    // Number — centered; shrink font for 3-digit numbers
    const baseFontSize = Math.max(10, Math.min(18, r * 1.05))
    const fontSize = num >= 100 ? baseFontSize * 0.72 : num >= 10 ? baseFontSize * 0.88 : baseFontSize
    ctx.save()
    ctx.font         = `bold ${fontSize}px sans-serif`
    ctx.fillStyle    = '#11502A'
    ctx.textAlign    = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(num), cx, cy)
    ctx.restore()
  })

  // Change 3: wrap final toDataURL — if anything tainted the canvas despite our
  // precautions, this throws an Event on strict WebViews. Catch and re-throw as Error.
  let finalDataUrl
  try {
    finalDataUrl = offscreen.toDataURL('image/png')
  } catch (e) {
    throw new Error('Canvas export blocked by browser security (canvas taint). Try closing and reopening the app.')
  }
  return { dataUrl: finalDataUrl, legend, canvasW: outW, canvasH: outH }
}

// ── Fit image into available area preserving aspect ratio ────────────────────
function fitImage(srcW, srcH, areaW, areaH) {
  const aspect = srcW / srcH
  let w = areaW
  let h = w / aspect
  if (h > areaH) { h = areaH; w = h * aspect }
  return { w, h }
}

// ── Draw page header ──────────────────────────────────────────────────────────
function drawHeader(doc, title, margin) {
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(17, 80, 42)
  doc.text(title, margin, margin + 9)
  doc.setFontSize(7)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(150, 150, 150)
  doc.text(`Garden Mapper  ·  ${new Date().toLocaleDateString()}`, margin, margin + 17)
}

// ── Legend page ───────────────────────────────────────────────────────────────
// Always called after doc.addPage() — legend gets its own page(s)
function addLegend(doc, legend, pageW, pageH) {
  const margin  = MARGIN
  const colW    = (pageW - margin * 2) / 2

  // Heading
  doc.setFontSize(12)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(17, 80, 42)
  doc.text('Plant Legend', margin, margin + 10)

  doc.setDrawColor(180, 220, 180)
  doc.line(margin, margin + 14, pageW - margin, margin + 14)

  let baseY = margin + 22   // y of first row center

  legend.forEach((item, i) => {
    const col = i % 2
    const row = Math.floor(i / 2)

    // New page when rows would overflow
    const rowY = baseY + row * ROW_H
    if (rowY + ROW_H > pageH - margin) {
      doc.addPage()
      baseY = margin + 10 - row * ROW_H  // reset so next row starts near top
    }

    const cy = baseY + row * ROW_H  // vertical center of this row
    const x  = margin + col * colW

    // Circle
    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(17, 80, 42)
    doc.setLineWidth(0.6)
    doc.circle(x + CIRCLE_R, cy, CIRCLE_R, 'FD')

    // Number — jsPDF centers text horizontally with align:'center'
    // Vertical: jsPDF text y is the baseline. To visually center in circle,
    // offset up by ~35% of font size (empirically correct for helvetica)
    // Scale font down for 3-digit numbers so they fit inside the circle
    const numFontSize = item.num >= 100 ? 4.5 : 6
    doc.setFontSize(numFontSize)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(17, 80, 42)
    doc.text(String(item.num), x + CIRCLE_R, cy + numFontSize * 0.35, { align: 'center' })

    // Plant name
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(40, 40, 40)
    const label = item.label.length > 28 ? item.label.slice(0, 26) + '…' : item.label
    doc.text(label, x + CIRCLE_R * 2 + COL_GAP, cy + 8 * 0.35)
  })
}

// ── 1-Page export ─────────────────────────────────────────────────────────────
// Page 1: full garden filling the page. Page 2: legend.
export async function exportOnePage(stage, plantLayer, plantDataRef, propBoundsRef, gardenName) {
  const { dataUrl, legend, canvasW, canvasH } = await renderExportCanvas(stage, plantLayer, plantDataRef, propBoundsRef)

  const doc   = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' })
  const pageW = doc.internal.pageSize.getWidth()   // 612pt
  const pageH = doc.internal.pageSize.getHeight()  // 792pt

  // Header
  drawHeader(doc, gardenName || 'My Garden', MARGIN)

  // Garden image — fills entire printable area below header
  const areaW = pageW - MARGIN * 2
  const areaH = pageH - MARGIN * 2 - HDR_H
  const { w: imgW, h: imgH } = fitImage(canvasW, canvasH, areaW, areaH)
  doc.addImage(dataUrl, 'PNG', MARGIN + (areaW - imgW) / 2, MARGIN + HDR_H, imgW, imgH)

  // Legend on its own page
  doc.addPage()
  addLegend(doc, legend, pageW, pageH)

  if (window.Capacitor?.isNativePlatform()) {
    const filename = `${gardenName || 'garden'}-plan.pdf`
    const base64 = doc.output('datauristring')
    await shareAndroidPDF(base64, filename, 'Garden Plan')
  } else {
    doc.save(`${gardenName || 'garden'}-plan.pdf`)
  }
}

// ── 4-Page tiled export ───────────────────────────────────────────────────────
// Pages 1-4: garden quadrants, each filling a page. Page 5: legend.
export async function exportFourPage(stage, plantLayer, plantDataRef, propBoundsRef, gardenName) {
  const { dataUrl, legend, canvasW, canvasH } = await renderExportCanvas(stage, plantLayer, plantDataRef, propBoundsRef)

  const doc   = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const areaW = pageW - MARGIN * 2
  const areaH = pageH - MARGIN * 2 - HDR_H

  const quadrants = [
    { qx: 0,           qy: 0,           label: 'Top Left (1 of 4)'     },
    { qx: canvasW / 2, qy: 0,           label: 'Top Right (2 of 4)'    },
    { qx: 0,           qy: canvasH / 2, label: 'Bottom Left (3 of 4)'  },
    { qx: canvasW / 2, qy: canvasH / 2, label: 'Bottom Right (4 of 4)' },
  ]

  const srcImg = await loadImage(dataUrl)

  for (let i = 0; i < 4; i++) {
    if (i > 0) doc.addPage()
    const { qx, qy, label } = quadrants[i]

    // Crop quadrant
    const qW = Math.ceil(canvasW / 2)
    const qH = Math.ceil(canvasH / 2)
    const qCanvas = document.createElement('canvas')
    qCanvas.width  = qW
    qCanvas.height = qH
    qCanvas.getContext('2d').drawImage(srcImg, qx, qy, qW, qH, 0, 0, qW, qH)
    const qDataUrl = qCanvas.toDataURL('image/png')

    // Header
    drawHeader(doc, `${gardenName || 'My Garden'} — ${label}`, MARGIN)

    // Quadrant fills the page
    const { w: imgW, h: imgH } = fitImage(qW, qH, areaW, areaH)
    doc.addImage(qDataUrl, 'PNG', MARGIN + (areaW - imgW) / 2, MARGIN + HDR_H, imgW, imgH)
  }

  // Legend on its own page (page 5)
  doc.addPage()
  addLegend(doc, legend, pageW, pageH)

  if (window.Capacitor?.isNativePlatform()) {
    const filename = `${gardenName || 'garden'}-plan-tiled.pdf`
    const base64 = doc.output('datauristring')
    await shareAndroidPDF(base64, filename, 'Garden Plan — Tiled')
  } else {
    doc.save(`${gardenName || 'garden'}-plan-tiled.pdf`)
  }
}

// ── Helper ────────────────────────────────────────────────────────────────────
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    // Change 2: data URIs have no origin — crossOrigin='anonymous' causes strict
    // WebViews (e.g. Sharp AQUOS) to reject them. Only set for real URLs.
    if (src && !src.startsWith('data:')) {
      img.crossOrigin = 'anonymous'
    }
    img.onload  = () => resolve(img)
    img.onerror = (e) => reject(new Error(`Image load failed: ${src?.slice(0, 80)} (${e?.type || 'error'})`))
    img.src     = src
  })
}
