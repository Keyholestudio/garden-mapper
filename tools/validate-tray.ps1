# validate-tray.ps1 — Garden Mapper plant tray health check
# Checks for: missing stickers, cross-duplicates, orphan files
# Sources scanned: usePlantCatalog.js, all pack-*.js, useGardenState.js (DECOR_VARIANTS/PLANT_VARIANTS)
# Run manually: pwsh tools\validate-tray.ps1

$ROOT          = "C:\Users\RG\.openclaw\workspace\projects\garden-planner"
$CATALOG       = "$ROOT\app\src\hooks\usePlantCatalog.js"
$GARDEN_STATE  = "$ROOT\app\src\hooks\useGardenState.js"
$STICKERS      = "$ROOT\app\public\stickers"

# Auto-load all pack files from packs directory
$PACK_DIR   = "$ROOT\app\src\data\packs"
$PACK_FILES = Get-ChildItem "$PACK_DIR\pack-*.js" | Select-Object -ExpandProperty FullName

$errors   = @()
$warnings = @()

# KNOWN EXCEPTIONS — files that exist on disk and ARE used in the app but aren't reachable
# via the standard src: scan (e.g. loaded via cdnUtils/stickerSrc() at runtime, or
# colour-picker variants whose pack entry uses key-as-filename with a region-suffix mismatch).
# DO NOT delete these files. Add a note explaining why each is here.
$knownOrphans = @(
    # Group A — size-mismatch duplicates: pack loads _M_, these _L_ files exist from an earlier
    # generation run. The _M_ version is what the app loads; these are genuinely unused but
    # Rob confirmed all 3 ferns display correctly. Keep for now, clean up opportunistically.
    'plant-fern_broad-buckler-fern_L_CA-US-FR-GB-AU.webp',
    'plant-fern_male-fern_L_CA-US-FR-GB-AU.webp',
    'plant-fern_soft-shield-fern_L_CA-US-FR-GB-AU.webp',

    # Group B — sticker assets generated and confirmed working in app (2026-12-06) but
    # pack entry uses key-as-filename or cdnUtils runtime resolution — not a static src: field.
    # These are NOT duplicates and should NOT be deleted. Wire into pack src: fields eventually.
    'fruit-vine_dragon-fruit_L_CA-US-FR-GB-AU.webp',
    'fruit-vine_kiwi_XL_CA-US-FR-GB-AU.webp',
    'plant-fern_autumn-fern_M_CA-US-FR-GB-AU.webp',
    'plant-fern_sword-fern_M_CA-US-FR-GB-AU.webp',
    'plant-fern_tree-fern_XL_CA-US-FR-GB-AU.webp',
    'shrub-flowering_choisya_M_CA-US-FR-GB-AU.webp',
    'shrub-flowering_hydrangea-paniculata_M_CA-US-FR-GB-AU.webp',
    'shrub-flowering_osmanthus_M_CA-US-FR-GB-AU.webp',
    'shrub-flowering_quince_M_CA-US-FR-GB-AU.webp',
    'tree-conifer_norway-spruce_XXL_CA-US-FR-GB-AU.webp',
    'tree-deciduous_amelanchier_L_CA-US-FR-GB-AU.webp',
    'tree-deciduous_crabapple_XL_CA-US-FR-GB-AU.webp',
    'tree-deciduous_dogwood_L_CA-US-FR-GB-AU.webp',
    'tree-deciduous_judas-tree_L_CA-US-FR-GB-AU.webp',
    'tree-deciduous_laburnum_L_CA-US-FR-GB-AU.webp',
    'tree-deciduous_ornamental-plum_L_CA-US-FR-GB-AU.webp',
    'tree-deciduous_redbud_L_CA-US-FR-GB-AU.webp',
    'tree-fruit_blood-orange_M_CA-US-FR-GB-AU.webp',
    'vegetable-asian_chinese-spinach_M_CA-US-FR-GB-AU.webp',
    'vegetable-brassica_romanesco_M_CA-US-FR-GB-AU.webp',

    # UI / legacy assets — not stickers, not wired via src:, safe to ignore
    'flower-cluster_hydrangea_M_CA-US-FR-GB-AU.png',  # superseded by colour variants
    'Logo.png'                                          # UI logo asset, not a plant sticker
)

# Extract all keys + src paths from a JS file
function Get-Entries($file) {
    $content = (Get-Content $file) | Where-Object { $_ -notmatch '^\s*//' } | Out-String
    $keys  = [regex]::Matches($content, "key:\s*'([^']+)'") | ForEach-Object { $_.Groups[1].Value }
    $srcs  = [regex]::Matches($content, "src:\s*'([^']+)'") | ForEach-Object { $_.Groups[1].Value }
    $result = @()
    for ($i = 0; $i -lt $keys.Count; $i++) {
        $result += [PSCustomObject]@{ Key = $keys[$i]; Src = if ($i -lt $srcs.Count) { $srcs[$i] } else { '' } }
    }
    return $result
}

$catalogEntries = Get-Entries $CATALOG
$allPackEntries = @()
foreach ($packFile in $PACK_FILES) {
    $allPackEntries += Get-Entries $packFile
}

# Extract src: paths from useGardenState.js (DECOR_VARIANTS / PLANT_VARIANTS)
# These are colour-picker variant stickers — not in catalog or packs but actively used in-app
$gsContent     = (Get-Content $GARDEN_STATE) | Where-Object { $_ -notmatch '^\s*//' } | Out-String
$gsVariantSrcs = [regex]::Matches($gsContent, "src:\s*'(/stickers/[^']+)'") |
                 ForEach-Object { $_.Groups[1].Value -replace '^/stickers/', '' } |
                 Sort-Object -Unique

# 1. Cross-duplicates (key in both catalog and any pack)
$catalogKeys = $catalogEntries | ForEach-Object { $_.Key }
$packKeys    = $allPackEntries  | ForEach-Object { $_.Key }
$crossDups   = $packKeys | Where-Object { $catalogKeys -contains $_ }
foreach ($dup in $crossDups) {
    $errors += "DUPLICATE: '$dup' exists in both usePlantCatalog.js and a pack file (will show twice in tray)"
}

# 2. Internal catalog duplicates
$catalogDups = $catalogKeys | Group-Object | Where-Object { $_.Count -gt 1 }
foreach ($d in $catalogDups) {
    $errors += "CATALOG DUPLICATE: '$($d.Name)' appears $($d.Count) times in usePlantCatalog.js"
}

# 3. Missing sticker files (explicit src: entries in catalog + packs)
$allEntries = $catalogEntries + $allPackEntries
foreach ($entry in $allEntries) {
    if (-not $entry.Src) { continue }
    $filename = $entry.Src -replace '^/stickers/', ''
    $path = "$STICKERS\$filename"
    if (-not (Test-Path $path)) {
        $errors += "MISSING STICKER: '$($entry.Key)' -> $filename"
    }
}

# 3b. Missing variant stickers (useGardenState.js DECOR_VARIANTS / PLANT_VARIANTS)
foreach ($filename in $gsVariantSrcs) {
    $path = "$STICKERS\$filename"
    if (-not (Test-Path $path)) {
        $errors += "MISSING VARIANT STICKER (useGardenState): $filename"
    }
}

# 3c. Key-as-filename entries (pack entries with no src:)
# Pack entries that omit src: rely on key-based filename: /stickers/<key>.webp
foreach ($entry in $allPackEntries) {
    if ($entry.Src) { continue }
    $filename = "$($entry.Key).webp"
    $path = "$STICKERS\$filename"
    if (-not (Test-Path $path)) {
        $warnings += "MISSING KEY-AS-FILENAME: '$($entry.Key)' -> $filename (key-as-filename pack entry)"
    }
}

# 4. Orphaned stickers (in folder but not referenced anywhere)
# Collect ALL src: values from every JS file in src/ — no pairing, just raw extraction
$allJsFiles  = Get-ChildItem "$ROOT\app\src" -Recurse -Include "*.js","*.jsx" | Select-Object -ExpandProperty FullName
$allJsContent = ($allJsFiles | ForEach-Object { Get-Content $_ }) | Where-Object { $_ -notmatch '^\s*//' } | Out-String
$allReferencedSrcs = [regex]::Matches($allJsContent, "src:\s*'(/stickers/[^']+)'") |
                     ForEach-Object { $_.Groups[1].Value -replace '^/stickers/', '' } |
                     Sort-Object -Unique

$stickerFiles = Get-ChildItem "$STICKERS\*.webp", "$STICKERS\*.png" -ErrorAction SilentlyContinue |
                ForEach-Object { $_.Name }

foreach ($file in $stickerFiles) {
    # Skip known exceptions (confirmed working in app, see $knownOrphans list above)
    if ($knownOrphans -contains $file) { continue }
    # Check explicit src: references across all JS
    $srcMatch = $allReferencedSrcs -contains $file
    # Check key-as-filename pack entries (no src:, resolves to <key>.webp)
    $keyMatch = $allPackEntries | Where-Object { -not $_.Src -and "$($_.Key).webp" -eq $file }
    if (-not $srcMatch -and -not $keyMatch) {
        $warnings += "ORPHAN STICKER (not referenced anywhere): $file"
    }
}

# Report
$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm"
Write-Host "=== Garden Mapper Tray Validator -- $timestamp ===" -ForegroundColor Cyan
Write-Host "Catalog entries:       $($catalogEntries.Count)"
Write-Host "Pack entries:          $($allPackEntries.Count)"
Write-Host "GardenState variants:  $($gsVariantSrcs.Count)"
Write-Host "Sticker files:         $($stickerFiles.Count) (.webp + .png)"
Write-Host ""

if ($errors.Count -eq 0 -and $warnings.Count -eq 0) {
    Write-Host "All good -- no issues found." -ForegroundColor Green
} else {
    if ($errors.Count -gt 0) {
        Write-Host "ERRORS ($($errors.Count)):" -ForegroundColor Red
        $errors | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
        Write-Host ""
    }
    if ($warnings.Count -gt 0) {
        Write-Host "WARNINGS ($($warnings.Count)):" -ForegroundColor Yellow
        $warnings | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
    }
}

# Exit code for cron
if ($errors.Count -gt 0) { exit 1 } else { exit 0 }
