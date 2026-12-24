// useGardenState.js — Central state for the garden editor
// Mirrors the flat state variables from v8 prototype, lifted into React

import { useState, useRef } from 'react'

// Constants (ported directly from v8)
export const SEASONS = ['spring', 'summer', 'fall', 'winter']
export const SEASON_NAMES = ['🌸 Spring', '☀️ Summer', '🍂 Fall', '❄️ Winter']
export const UNIT_PX = 32
export const CELL_IN = 3
export const CELL_PX = 8
export const SIZE_MAP = { XS: 24, S: 40, M: 64, L: 96, XL: 128, XXL: 160, BEE: 15, SQUIRREL: 45 } // BEE/SQUIRREL: Garden Friends fixed display sizes

export const BED_COLOURS     = ['#8B6340','#6D4C1F','#C8A96A','#9E9E9E','#BDBDBD','#78909C',
  '#TX:soil-brown']
export const BUILDING_COLOURS= [
  '#TX:roof-terracotta-tiles','#TX:roof-cedar-shingles-strip','#TX:roof-grey-shingles',
  '#90A4AE','#BCAAA4','#78909C','#A1887F']
export const FENCE_COLOURS   = ['#795548','#6D4C41','#4E342E','#BCAAA4','#90A4AE']
export const HEDGE_COLOURS   = ['#TX:hedge','#388E3C','#2E7D32','#1B5E20','#558B2F']
export const PATH_COLOURS    = ['#TX:path-brick','#TX:path-clay-brick','#TX:path-grey-brick','#TX:path-flagstone-beige',
  '#TX:path-woodchip-warm','#TX:path-woodchip-cedar','#TX:path-woodchip-dark','#TX:path-straw']
export const WATER_COLOURS   = ['#64B5F6','#42A5F5','#1E88E5','#90CAF9','#B3E5FC']
export const DECKING_COLOURS = ['#C8A96A','#A0785A','#8B6340','#D4A96A','#6D4C41',
  '#TX:deck-medium-brown','#TX:deck-dark-brown','#TX:deck-cedar']

// Texture map: colour token -> texture file path + display label
export const TEXTURE_MAP = {
  '#TX:soil-brown':          { src: '/textures/soil-brown.jpg',          label: 'Brown Soil' },
  '#TX:soil-dark-brown':     { src: '/textures/soil-dark-brown.jpg',     label: 'Dark Soil' },
  '#TX:soil-red-mulch':      { src: '/textures/soil-red-mulch.jpg',      label: 'Red Mulch' },
  '#TX:soil-cedar-mulch':    { src: '/textures/soil-cedar-mulch.jpg',    label: 'Cedar Mulch' },
  '#TX:soil-hay':            { src: '/textures/soil-hay.jpg',            label: 'Hay' },
  '#TX:roof-terracotta-tiles': { src: '/textures/roof-terracotta-tiles.png', label: 'Terracotta Roof',  roofStrip: true },
  '#TX:roof-grey-shingles':         { src: '/textures/roof-grey-shingles.png',         label: 'Grey Shingles',    roofStrip: true },
  '#TX:roof-cedar-shingles-strip':  { src: '/textures/roof-cedar-shingles-strip.png',  label: 'Cedar Shingles',   roofStrip: true },
  '#TX:path-stepping-round': { src: '/textures/path-stepping-round.jpg', label: 'Round Stepping Stones' },
  '#TX:path-stepping-square':{ src: '/textures/path-stepping-square.jpg',label: 'Square Pavers' },
  '#TX:path-flagstone':      { src: '/textures/path-flagstone.jpg',      label: 'Flagstone' },
  '#TX:path-brick':              { src: '/textures/path-brick.jpg',          label: 'Brick Path' },
  '#TX:path-clay-brick':         { src: '/textures/path-clay-brick.jpg',      label: 'Clay Brick Path' },
  '#TX:path-grey-brick':         { src: '/textures/path-grey-brick.jpg',      label: 'Grey Brick Path' },
  '#TX:path-flagstone-beige':    { src: '/textures/path-flagstone-beige.png', label: 'Beige Flagstone' },
  '#TX:path-brick-red':          { src: '/textures/path-brick-red.jpg',       label: 'Red Brick Path' },
  '#TX:path-woodchip-warm':      { src: '/textures/path-woodchip-warm.jpg',   label: 'Warm Wood Chips' },
  '#TX:path-woodchip-cedar':     { src: '/textures/path-woodchip-cedar.jpg',  label: 'Cedar Wood Chips' },
  '#TX:path-woodchip-dark':      { src: '/textures/path-woodchip-dark.png',   label: 'Dark Wood Chips' },
  '#TX:path-straw':              { src: '/textures/path-straw.jpg',            label: 'Straw Path' },
  '#TX:deck-medium-brown':   { src: '/textures/deck-medium-brown.jpg',   label: 'Medium Brown Planks' },
  '#TX:deck-dark-brown':     { src: '/textures/deck-dark-brown.jpg',     label: 'Dark Brown Planks' },
  '#TX:deck-cedar':          { src: '/textures/deck-cedar.jpg',          label: 'Cedar Planks' },
  '#TX:hedge':               { src: '/textures/hedge.jpg',               label: 'Hedge Texture' },
}
export const PLANT_VARIANTS = {
  // Rule: first entry is always the default (src: null = use base catalog src, variantSrc cleared to null on click)
  // label = family value from usePlantCatalog.js — matches the subtitle shown for plants without a colour picker
  'tree-trunk_oak': [
    { label: 'Tree Trunk', name: 'Oak Trunk',    colour: '#C8862A', src: null },
    { label: 'Dead',       name: 'Dead Trunk',   colour: '#8A9070', src: '/stickers/tree-trunk_dead_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Birch',      name: 'Birch Trunk',  colour: '#E8E8D8', src: '/stickers/tree-trunk_birch_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Cherry',     name: 'Cherry Trunk', colour: '#A0522D', src: '/stickers/tree-trunk_cherry_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Cedar',      name: 'Cedar Trunk',  colour: '#C87941', src: '/stickers/tree-trunk_cedar_XL_CA-US-FR-GB-AU.webp' },
  ],
  'tree-deciduous_maple': [
    { label: 'Deciduous Tree', name: 'Maple Tree',      colour: '#4CAF50', src: null },
    { label: 'Dark Green',     name: 'Maple Tree',      colour: '#2E7D32', src: '/stickers/tree-deciduous_maple_XXL_dark-green.webp' },
    { label: 'Silver',         name: 'Silver Maple',    colour: '#78909C', src: '/stickers/tree-deciduous_maple_XXL_silver-green.webp' },
    { label: 'Purple',         name: 'Royal Red Maple', colour: '#6A1B9A', src: '/stickers/tree-deciduous_maple_XXL_purple-leaf.webp' },
    { label: 'Japanese',       name: 'Japanese Maple',  colour: '#C0392B', src: '/stickers/tree-deciduous_japanese-maple_XXL_CA-US-FR-GB-AU.webp' },
  ],
  'flower-spike_iris': [
    { label: 'Perennial', name: 'Iris',          colour: '#7B35C8', src: null },
    { label: 'Bearded',   name: 'Bearded Iris',  colour: '#7B35C8', src: '/stickers/flower-spike_iris_M_CA-US-FR-GB-AU.webp' },
    { label: 'Species',   name: 'Species Iris',  colour: '#FFD700', src: '/stickers/flower-spike_iris_M_species_CA-US-FR-GB-AU.webp' },
    { label: 'Peach',     name: 'Peach Iris',    colour: '#F5C090', src: '/stickers/flower-spike_iris_M_peach_CA-US-FR-GB-AU.webp' },
  ],
  'shrub-flowering_azalea': [
    { label: 'Shrub', name: 'Azalea',       colour: '#E84A2A', src: null },
    { label: 'White', name: 'White Azalea', colour: '#F8F8F0', src: '/stickers/shrub-flowering_azalea_M_white_CA-US-FR-GB-AU.webp' },
    { label: 'Pink',  name: 'Pink Azalea',  colour: '#F5A8C8', src: '/stickers/shrub-flowering_azalea_M_pink_CA-US-FR-GB-AU.webp' },
    { label: 'Red',   name: 'Red Azalea',   colour: '#D42B2B', src: '/stickers/shrub-flowering_azalea_M_red_CA-US-FR-GB-AU.webp' },
  ],
  'flower-spike_hollyhock': [
    { label: 'Biennial', name: 'Hollyhock',       colour: '#E8407A', src: null },
    { label: 'Pink',     name: 'Pink Hollyhock',  colour: '#F5A8C8', src: '/stickers/flower-spike_hollyhock_XL_pink_CA-US-FR-GB-AU.webp' },
    { label: 'Red',      name: 'Red Hollyhock',   colour: '#D42B2B', src: '/stickers/flower-spike_hollyhock_XL_red_CA-US-FR-GB-AU.webp' },
    { label: 'White',    name: 'White Hollyhock', colour: '#F8F8F0', src: '/stickers/flower-spike_hollyhock_XL_white_CA-US-FR-GB-AU.webp' },
  ],
  'flower-rose_peony': [
    { label: 'Perennial', name: 'Peony',       colour: '#E8407A', src: null },
    { label: 'White',     name: 'White Peony', colour: '#F8F8F0', src: '/stickers/flower-rose_peony_M_white_CA-US-FR-GB-AU.webp' },
    { label: 'Pink',      name: 'Pink Peony',  colour: '#F5A8C8', src: '/stickers/flower-rose_peony_M_pink_CA-US-FR-GB-AU.webp' },
    { label: 'Coral',     name: 'Coral Peony', colour: '#E8603A', src: '/stickers/flower-rose_peony_M_coral_CA-US-FR-GB-AU.webp' },
  ],
  'flower-rose_rose': [
    { label: 'Shrub / Rose', name: 'Rose',             colour: '#C41230', src: null },
    { label: 'White',        name: 'White Rose',        colour: '#F8F8F0', src: '/stickers/flower-rose_rose_M_white_CA-US-FR-GB-AU.webp' },
    { label: 'Pink',         name: 'Pink Rose',         colour: '#F5A8C8', src: '/stickers/flower-rose_rose_M_pink_CA-US-FR-GB-AU.webp' },
    { label: 'Red',          name: 'Red Rose',          colour: '#D42B2B', src: '/stickers/flower-rose_rose_M_red_CA-US-FR-GB-AU.webp' },
  ],
  'flower-rose_climbing-rose': [
    { label: 'Shrub / Rose', name: 'Climbing Rose',       colour: '#C41230', src: null },
    { label: 'White',        name: 'White Climbing Rose', colour: '#F8F8F0', src: '/stickers/flower-rose_climbing-rose_M_white_CA-US-FR-GB-AU.webp' },
    { label: 'Pink',         name: 'Pink Climbing Rose',  colour: '#F5A8C8', src: '/stickers/flower-rose_climbing-rose_M_pink_CA-US-FR-GB-AU.webp' },
    { label: 'Red',          name: 'Red Climbing Rose',   colour: '#D42B2B', src: '/stickers/flower-rose_climbing-rose_M_red_CA-US-FR-GB-AU.webp' },
  ],
  'herb-small_basil': [
    { label: 'Herb',   name: 'Basil',         colour: '#5AB83A', src: null },
    { label: 'Green',  name: 'Sweet Basil',   colour: '#5AB83A', src: '/stickers/herb-small_basil_S_CA-US-FR-GB-AU.webp' },
    { label: 'Thai',   name: 'Thai Basil',    colour: '#2A5A1A', src: '/stickers/herb-small_basil_S_thai_CA-US-FR-GB-AU.webp' },
    { label: 'Purple', name: 'Purple Basil',  colour: '#6A1A3A', src: '/stickers/herb-small_basil_S_purple_CA-US-FR-GB-AU.webp' },
    { label: 'Greek',  name: 'Greek Basil',   colour: '#4A7C2F', src: '/stickers/herb-small_basil_S_greek_CA-US-FR-GB-AU.webp' },
    { label: 'Opal',   name: 'Opal Basil',    colour: '#5A1A6A', src: '/stickers/herb-small_basil_S_opal_CA-US-FR-GB-AU.webp' },
  ],
  'flower-daisy_zinnia': [
    { label: 'Annual Flower', name: 'Zinnia',       colour: '#FF6B1A', src: null },
    { label: 'Orange',        name: 'Orange Zinnia', colour: '#FF6B1A', src: '/stickers/flower-daisy_zinnia_S_orange_CA-US-FR-GB-AU.webp' },
    { label: 'Red',           name: 'Red Zinnia',    colour: '#D42B2B', src: '/stickers/flower-daisy_zinnia_S_red_CA-US-FR-GB-AU.webp' },
    { label: 'Pink',          name: 'Pink Zinnia',   colour: '#E8207A', src: '/stickers/flower-daisy_zinnia_S_pink_CA-US-FR-GB-AU.webp' },
  ],
  'flower-daisy_dahlia': [
    { label: 'Bulb / Annual', name: 'Dahlia',        colour: '#C41270', src: null },
    { label: 'Purple',        name: 'Purple Dahlia', colour: '#7B35C8', src: '/stickers/flower-daisy_dahlia_M_purple_CA-US-FR-GB-AU.webp' },
    { label: 'Red',           name: 'Red Dahlia',    colour: '#D42B2B', src: '/stickers/flower-daisy_dahlia_M_red_CA-US-FR-GB-AU.webp' },
    { label: 'Yellow',        name: 'Yellow Dahlia', colour: '#FFD700', src: '/stickers/flower-daisy_dahlia_M_yellow_CA-US-FR-GB-AU.webp' },
  ],
  'flower-daisy_geranium': [
    { label: 'Annual Flower', name: 'Geranium',              colour: '#D42B2B', src: null },
    { label: 'Red Zonal',     name: 'Red Zonal Geranium',    colour: '#D42B2B', src: '/stickers/flower-daisy_geranium_S_red-zonal_CA-US-FR-GB-AU.webp' },
    { label: 'Pink Ivy',      name: 'Pink Ivy Geranium',     colour: '#F5A8C8', src: '/stickers/flower-daisy_geranium_S_pink-ivy_CA-US-FR-GB-AU.webp' },
    { label: 'Pink Angel',    name: 'Angel Geranium',        colour: '#F5C8D8', src: '/stickers/flower-daisy_geranium_S_pink-angel_CA-US-FR-GB-AU.webp' },
    { label: 'Scented',       name: 'Scented Geranium',      colour: '#7A9A60', src: '/stickers/flower-daisy_geranium_S_scented_CA-US-FR-GB-AU.webp' },
    { label: 'Fancy Leaf',    name: 'Fancy Leaf Geranium',   colour: '#D4A820', src: '/stickers/flower-daisy_geranium_S_fancy-leaf_CA-US-FR-GB-AU.webp' },
  ],
  'flower-daisy_marigold': [
    { label: 'Annual Flower', name: 'Marigold',        colour: '#FF8C00', src: null },
    { label: 'Yellow',        name: 'Yellow Marigold', colour: '#FFD700', src: '/stickers/flower-daisy_marigold_S_yellow_CA-US-FR-GB-AU.webp' },
    { label: 'Cream',         name: 'Cream Marigold',  colour: '#F5F0D8', src: '/stickers/flower-daisy_marigold_S_cream_CA-US-FR-GB-AU.webp' },
    { label: 'French',        name: 'French Marigold', colour: '#FF6B00', src: '/stickers/flower-daisy_marigold_S_french_CA-US-FR-GB-AU.webp' },
  ],
  'flower-cluster_hydrangea': [
    { label: 'Arborescens', name: 'Hydrangea Arborescens', colour: '#F0EEE0', src: '/stickers/flower-cluster_hydrangea_M_arborescens_CA-US-FR-GB-AU.webp' },
    { label: 'Nikko Blue',  name: 'Nikko Blue Hydrangea',  colour: '#5B8DD9', src: '/stickers/flower-cluster_hydrangea_M_nikko-blue_CA-US-FR-GB-AU.webp' },
    { label: 'Blue Deckle', name: 'Blue Deckle Hydrangea', colour: '#7AAAD8', src: '/stickers/flower-cluster_hydrangea_M_blue-deckle_CA-US-FR-GB-AU.webp' },
    { label: 'Eldorado',    name: 'Eldorado Hydrangea',    colour: '#A8D840', src: '/stickers/flower-cluster_hydrangea_M_eldorado_CA-US-FR-GB-AU.webp' },
    { label: 'Unique',      name: 'Unique Hydrangea',      colour: '#F5D8D8', src: '/stickers/flower-cluster_hydrangea_M_unique_CA-US-FR-GB-AU.webp' },
    { label: 'Miss Saori',  name: 'Miss Saori Hydrangea',  colour: '#C82860', src: '/stickers/flower-cluster_hydrangea_M_miss-saori_CA-US-FR-GB-AU.webp' },
  ],
  'bulb-spring_tulip': [
    { label: 'Bulb',       name: 'Tulip',           colour: '#D42B2B', src: null },
    { label: 'Pink',       name: 'Pink Impression',  colour: '#F5A8C8', src: '/stickers/bulb-spring_tulip_S_pink_CA-US-FR-GB-AU.webp' },
    { label: 'Orange',     name: 'Orange Tulip',     colour: '#FF6B1A', src: '/stickers/bulb-spring_tulip_S_orange_CA-US-FR-GB-AU.webp' },
    { label: 'Yellow',     name: 'Yellow Tulip',     colour: '#FFD700', src: '/stickers/bulb-spring_tulip_S_yellow_CA-US-FR-GB-AU.webp' },
    { label: 'Fosteriana', name: 'Emperor Tulip',    colour: '#F5F0E0', src: '/stickers/bulb-spring_tulip_S_fosteriana_CA-US-FR-GB-AU.webp' },
    { label: 'Fringed',    name: 'Fringed Tulip',    colour: '#7B35C8', src: '/stickers/bulb-spring_tulip_S_fringed_CA-US-FR-GB-AU.webp' },
  ],
  'vegetable-leafy_lettuce': [
    { label: 'Vegetable',   name: 'Lettuce',               colour: '#66BB6A', src: null },
    { label: 'Green',       name: 'Lettuce',               colour: '#66BB6A', src: '/stickers/vegetable-leafy_lettuce_M_CA-US-FR-GB-AU.webp' },
    { label: 'Light Green', name: 'Butterhead Lettuce',    colour: '#A5D6A7', src: '/stickers/vegetable-leafy_lettuce_M_light-green.webp' },
    { label: 'Dark Green',  name: 'Romaine Lettuce',       colour: '#2E7D32', src: '/stickers/vegetable-leafy_lettuce_M_dark-green.webp' },
    { label: 'Red-Green',   name: 'Lollo Rossa Lettuce',   colour: '#E57373', src: '/stickers/vegetable-leafy_lettuce_M_red-green.webp' },
    { label: 'Burgundy',    name: 'Red Romaine Lettuce',   colour: '#880E4F', src: '/stickers/vegetable-leafy_lettuce_M_burgundy.webp' },
    { label: 'Bronze',      name: 'Bronze Lettuce',        colour: '#A1887F', src: '/stickers/vegetable-leafy_lettuce_M_bronze.webp' },
  ],
  'bulb-summer_gladiolus_L_CA-US-FR-GB-AU': [
    { label: 'Reddish Pink', name: 'Gladiolus',             colour: '#D43060', src: null },
    { label: 'Light Pink',   name: 'Gladiolus (Light Pink)', colour: '#F5C0D0', src: '/stickers/bulb-summer_gladiolus_light-pink_L_CA-US-FR-GB-AU.webp' },
    { label: 'Yellow',       name: 'Gladiolus (Yellow)',    colour: '#FFD700', src: '/stickers/bulb-summer_gladiolus_yellow_L_CA-US-FR-GB-AU.webp' },
  ],
}

export const ELEC_COLOURS    = ['#111111','#E53935','#FDD835']
export const PLUMB_COLOURS   = ['#757575','#1976D2','#6D4C41']

const GATE_VARIANT_LIST = [
  { label: 'White',    colour: '#F5F5F5', src: '/stickers/decor_gate-wood-white_XL_CA-US-FR-GB-AU.webp' },
  { label: 'Cedar',    colour: '#8B5E3C', src: '/stickers/decor_gate-wood-cedar_XL_CA-US-FR-GB-AU.webp' },
  { label: 'Charcoal', colour: '#3A3A3A', src: '/stickers/decor_gate-wood-charcoal_XL_CA-US-FR-GB-AU.webp' },
  { label: 'Red',      colour: '#8B2020', src: '/stickers/decor_gate-wood-red_XL_CA-US-FR-GB-AU.webp' },
  { label: 'Blue',     colour: '#3A5FAB', src: '/stickers/decor_gate-wood-blue_XL_CA-US-FR-GB-AU.webp' },
  { label: 'Sage',     colour: '#7A9E7E', src: '/stickers/decor_gate-wood-sage_XL_CA-US-FR-GB-AU.webp' },
]

export const PICKET_VARIANTS = [
  { id: 'white', label: 'White',    colour: '#F5F5F5' },
  { id: 'black', label: 'Black',    colour: '#2A2A2A' },
  { id: 'blue',  label: 'Blue',     colour: '#3A5FAB' },
  { id: 'cedar', label: 'Cedar',    colour: '#8B5E3C' },
  { id: 'red',   label: 'Red',      colour: '#8B2020' },
  { id: 'sage',  label: 'Sage',     colour: '#7A9E7E' },
]

export const GATE_VARIANTS = {
  'decor_gate-wood-white_XL_CA-US-FR-GB-AU':    GATE_VARIANT_LIST,
  'decor_gate-wood-cedar_XL_CA-US-FR-GB-AU':    GATE_VARIANT_LIST,
  'decor_gate-wood-charcoal_XL_CA-US-FR-GB-AU': GATE_VARIANT_LIST,
  'decor_gate-wood-red_XL_CA-US-FR-GB-AU':      GATE_VARIANT_LIST,
  'decor_gate-wood-blue_XL_CA-US-FR-GB-AU':     GATE_VARIANT_LIST,
  'decor_gate-wood-sage_XL_CA-US-FR-GB-AU':     GATE_VARIANT_LIST,
}


// DECOR_VARIANTS — maps each decor group key to its variant list (label, subtitle, size, src, colour)
// Used by RightPanel/MobileSheet to render the colour-picker panel with subtitle display.
export const DECOR_VARIANTS = {
  stairs: [
    { label: 'Stone Stairs',     subtitle: 'Stone Stairs',     size: 'M', colour: '#C8B89A', src: '/stickers/decor_stairs-stone_M_CA-US-FR-GB-AU.webp' },
    { label: 'Wood Stairs',       subtitle: 'Wood Stairs',       size: 'M', colour: '#C07840', src: '/stickers/decor_stairs-wood_M_CA-US-FR-GB-AU.webp' },
    { label: 'Sandstone Stairs',   subtitle: 'Sandstone Stairs',   size: 'M', colour: '#B06030', src: '/stickers/decor_stairs-wood-rail_M_CA-US-FR-GB-AU.webp' },
    { label: 'Brick Stairs',     subtitle: 'Brick Stairs',     size: 'M', colour: '#8B3A28', src: '/stickers/decor_stairs-brick_M_CA-US-FR-GB-AU.webp' },
  ],
  arches: [
    { label: 'Wood Arch',  subtitle: 'Wood Arch',  size: 'XL', colour: '#B5793B', src: '/stickers/decor_arch-wood_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Metal Arch', subtitle: 'Metal Arch', size: 'XL', colour: '#6B7080', src: '/stickers/decor_arch-metal_XL_CA-US-FR-GB-AU.webp' },
  ],
  trellises: [
    { label: 'Wooden Trellis', subtitle: 'Wooden Trellis', size: 'L',  colour: '#C8862A', src: '/stickers/decor_trellis-wood-default_L_CA-US-FR-GB-AU.webp' },
    { label: 'Wooden Lattice', subtitle: 'Wooden Lattice', size: 'L',  colour: '#D4A55A', src: '/stickers/decor_trellis-lattice_L_CA-US-FR-GB-AU.webp' },
    { label: 'Metal Trellis',  subtitle: 'Metal Trellis',  size: 'XL', colour: '#4A4A50', src: '/stickers/decor_trellis-metal_XL_CA-US-FR-GB-AU.webp' },
  ],
  pots: [
    { label: 'Red Round',         subtitle: 'Red Round Pot',        size: 'S', colour: '#C82B2B', src: '/stickers/decor_pot-red-round_S_CA-US-FR-GB-AU.webp' },
    { label: 'Terracotta Round',  subtitle: 'Terracotta Round Pot', size: 'M', colour: '#E87A7A', src: '/stickers/decor_pot-terracotta-round_M_CA-US-FR-GB-AU.webp' },
    { label: 'Blue',              subtitle: 'Blue Pot',             size: 'S', colour: '#3A9AD9', src: '/stickers/decor_pot-blue_S_CA-US-FR-GB-AU.webp' },
    { label: 'Terracotta',        subtitle: 'Terracotta Pot',       size: 'S', colour: '#C2714A', src: '/stickers/decor_pot-terracotta_S_CA-US-FR-GB-AU.webp' },
    { label: 'Green Round',       subtitle: 'Green Round Pot',      size: 'M', colour: '#4A8A52', src: '/stickers/decor_pot-green-round_M_CA-US-FR-GB-AU.webp' },
  ],
  seating: [
    { label: 'Wood Loungers',    subtitle: 'Wood Loungers',    size: 'XL',  colour: '#D4893A', src: '/stickers/decor_lounge-wood_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Modern Loungers',  subtitle: 'Modern Loungers',  size: 'XL',  colour: '#9A9A9A', src: '/stickers/decor_lounge-modern_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Pine Table',       subtitle: 'Pine Table',       size: 'XXL', colour: '#D4A656', src: '/stickers/decor_table-pine_XXL_CA-US-FR-GB-AU.webp' },
    { label: 'Stained Table',    subtitle: 'Stained Table',    size: 'XXL', colour: '#A0522D', src: '/stickers/decor_table-stained_XXL_CA-US-FR-GB-AU.webp' },
    { label: 'Enameled Table',   subtitle: 'Enameled Table',   size: 'XXL', colour: '#C8CDD0', src: '/stickers/decor_table-enameled_XXL_CA-US-FR-GB-AU.webp' },
    { label: 'Bronzed Table',    subtitle: 'Bronzed Table',    size: 'XXL', colour: '#7B3F2E', src: '/stickers/decor_table-bronzed_XXL_CA-US-FR-GB-AU.webp' },
  ],
  wheelbarrows: [
    { label: 'Wheelbarrow (Side)',  subtitle: 'Wheelbarrow (Side)',  size: 'M', colour: '#8B4040', src: '/stickers/decor_wheelbarrow-default_L_CA-US-FR-GB-AU.webp' },
    { label: 'Wheelbarrow (Front)', subtitle: 'Wheelbarrow (Front)', size: 'M', colour: '#7A3A3A', src: '/stickers/decor_wheelbarrow-front_L_CA-US-FR-GB-AU.webp' },
    { label: 'Shovel',             subtitle: 'Garden Shovel',        size: 'M', colour: '#6A6A70', src: '/stickers/decor_tool-shovel_M_CA-US-FR-GB-AU.webp' },
    { label: 'Trowel',             subtitle: 'Garden Trowel',        size: 'M', colour: '#7A7A7A', src: '/stickers/decor_tool-trowel_M_CA-US-FR-GB-AU.webp' },
    { label: 'Watering Can',       subtitle: 'Watering Can',         size: 'M', colour: '#A0A0A8', src: '/stickers/decor_tool-watering-can_M_CA-US-FR-GB-AU.webp' },
    { label: 'Garden Fork',        subtitle: 'Garden Fork',          size: 'M', colour: '#6A6A70', src: '/stickers/decor_tool-garden-fork_M_CA-US-FR-GB-AU.webp' },
    { label: 'Rake',               subtitle: 'Garden Rake',          size: 'M', colour: '#4A7A4A', src: '/stickers/decor_tool-rake_M_CA-US-FR-GB-AU.webp' },
    { label: 'Hose',               subtitle: 'Garden Hose',          size: 'M', colour: '#3A8A70', src: '/stickers/decor_tool-hose_M_CA-US-FR-GB-AU.webp' },
    { label: 'Garden Hoe',         subtitle: 'Garden Hoe',           size: 'M', colour: '#6A6A70', src: '/stickers/decor_tool-garden-hoe_M_CA-US-FR-GB-AU.webp' },
  ],
  sheds: [
    { label: 'Weathered', subtitle: 'Weathered Wood Shed', size: 'XXL', colour: '#A89880', src: '/stickers/decor_shed-default_XXL_CA-US-FR-GB-AU.webp' },
    { label: 'Cedar',     subtitle: 'Cedar Shed',          size: 'XXL', colour: '#C8862A', src: '/stickers/decor_shed-cedar_XXL_CA-US-FR-GB-AU.webp' },
    { label: 'Pine',      subtitle: 'Pine Wood Shed',      size: 'XXL', colour: '#D4A55A', src: '/stickers/decor_shed-pine_XXL_CA-US-FR-GB-AU.webp' },
  ],
  benches: [
    { label: 'Wood',  subtitle: 'Wood Garden Bench',  size: 'L', colour: '#C8862A', src: '/stickers/decor_bench-wood_L_CA-US-FR-GB-AU.webp' },
    { label: 'Stone', subtitle: 'Stone Garden Bench', size: 'L', colour: '#C8BEB0', src: '/stickers/decor_bench-stone_L_CA-US-FR-GB-AU.webp' },
    { label: 'Iron',  subtitle: 'Iron Garden Bench',  size: 'L', colour: '#4A5A45', src: '/stickers/decor_bench-iron_L_CA-US-FR-GB-AU.webp' },
  ],
  compost: [
    { label: 'Wood',    subtitle: 'Wood Compost Bin',    size: 'L', colour: '#C8A060', src: '/stickers/decor_compost-wood_L_CA-US-FR-GB-AU.webp' },
    { label: 'Plastic', subtitle: 'Plastic Compost Bin',  size: 'L', colour: '#5A8A5A', src: '/stickers/decor_compost-plastic_L_CA-US-FR-GB-AU.webp' },
  ],
  sundials: [
    { label: 'Stone', subtitle: 'Garden Sundial', size: 'M', colour: '#C8B090', src: '/stickers/decor_sundial-default_M_CA-US-FR-GB-AU.webp' },
  ],
  gnomes: [
    { label: 'Classic',      subtitle: 'Classic Garden Gnome',  size: 'M', colour: '#CC2222', src: '/stickers/decor_gnome-default_M_CA-US-FR-GB-AU.webp' },
    { label: 'Green Hat',    subtitle: 'Garden Gnome (Green)',   size: 'M', colour: '#4A7A3A', src: '/stickers/decor_gnome-green_M_CA-US-FR-GB-AU.webp' },
  ],
  lights: [
    { label: 'Solar Stake',    subtitle: 'Solar Stake Light',    size: 'M', colour: '#C8C8B0', src: '/stickers/decor_light-solar_M_CA-US-FR-GB-AU.webp' },
    { label: 'Lantern',        subtitle: 'Victorian Lantern',    size: 'M', colour: '#8B6914', src: '/stickers/decor_light-lantern_M_CA-US-FR-GB-AU.webp' },
    { label: 'Stone Lantern',  subtitle: 'Stone Garden Lantern', size: 'M', colour: '#A89070', src: '/stickers/decor_light-stone-lantern_M_CA-US-FR-GB-AU.webp' },
  ],
  beehives: [
    { label: 'Classic',  subtitle: 'Classic Beehive',      size: 'L', colour: '#F5F0E0', src: '/stickers/decor_beehive-default_L_CA-US-FR-GB-AU.webp' },
    { label: 'Natural',  subtitle: 'Natural Wood Beehive',  size: 'L', colour: '#C8862A', src: '/stickers/decor_beehive-natural_L_CA-US-FR-GB-AU.webp' },
  ],
  greenhouses: [
    { label: 'Open Front',       subtitle: 'Open Front Greenhouse',   size: 'XXL', colour: '#6A8A5A', src: '/stickers/decor_greenhouse-default_XXL_CA-US-FR-GB-AU.webp' },
    { label: 'Victorian Open',   subtitle: 'Victorian Open',          size: 'XXL', colour: '#7A8A6A', src: '/stickers/decor_greenhouse-victorian-open_XXL_CA-US-FR-GB-AU.webp' },
    { label: 'Victorian',        subtitle: 'Victorian Greenhouse',    size: 'XXL', colour: '#5A7A5A', src: '/stickers/decor_greenhouse-victorian_XXL_CA-US-FR-GB-AU.webp' },
    { label: 'White Frame',      subtitle: 'White Frame Greenhouse',  size: 'XXL', colour: '#E8E8E0', src: '/stickers/decor_greenhouse-white_XXL_CA-US-FR-GB-AU.webp' },
    { label: 'Open Rectangular', subtitle: 'Open Rectangular',        size: 'XXL', colour: '#8A9A7A', src: '/stickers/decor_greenhouse-open-rect_XXL_CA-US-FR-GB-AU.webp' },
    { label: 'Rectangular',      subtitle: 'Rectangular Greenhouse',  size: 'XXL', colour: '#C8D8B8', src: '/stickers/decor_greenhouse-rect_XXL_CA-US-FR-GB-AU.webp' },
  ],
  gazebos: [
    { label: 'Square',     subtitle: 'Square Gazebo',       size: 'XXL', colour: '#7B5230', src: '/stickers/decor_gazebo-square_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Octagon',    subtitle: 'Octagon Gazebo',      size: 'XXL', colour: '#C06A3A', src: '/stickers/decor_gazebo-oct_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Tiled Roof', subtitle: 'Tiled Roof Gazebo',   size: 'XXL', colour: '#7A8B95', src: '/stickers/decor_gazebo-large_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Corner',     subtitle: 'Pergola',              size: 'XXL', colour: '#C8824A', src: '/stickers/decor_pergola-corner_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Cedar',      subtitle: 'Pergola',              size: 'XXL', colour: '#A0603A', src: '/stickers/decor_pergola-cedar_XL_CA-US-FR-GB-AU.webp' },
    { label: 'White',      subtitle: 'Pergola',              size: 'XXL', colour: '#E8E8F0', src: '/stickers/decor_pergola-white_XL_CA-US-FR-GB-AU.webp' },
  ],
  rocks: [
    { label: 'River Stone', subtitle: 'River Stone', size: 'XS', colour: '#C4A882', src: '/stickers/decor_rock-small_M_CA-US-FR-GB-AU.webp' },
    { label: 'Brown Rock',  subtitle: 'Brown Rock',  size: 'XS', colour: '#7A6A45', src: '/stickers/decor_rock-medium_L_CA-US-FR-GB-AU.webp' },
    { label: 'Grey Rock',       subtitle: 'Grey Rock',       size: 'XS', colour: '#6E7A7A', src: '/stickers/decor_rock-large_XL_CA-US-FR-GB-AU.webp' },
    { label: 'Grey River Stone',  subtitle: 'Grey River Stone', size: 'XS', colour: '#B0AFA8', src: '/stickers/decor_rock-white_L_CA-US-FR-GB-AU.webp' },
    { label: 'Stepping Stone',    subtitle: 'Stepping Stone',   size: 'XS', colour: '#C8A87A', src: '/stickers/decor_rock-brown_L_CA-US-FR-GB-AU.webp' },
    { label: 'Stepping Stone II', subtitle: 'Stepping Stone II',size: 'XS', colour: '#C8B890', src: '/stickers/decor_rock-flat_L_CA-US-FR-GB-AU.webp' },
  ],
  fountains: [
    { label: 'Small',  subtitle: 'Small Fountain',  size: 'S', colour: '#7EC8E3', src: '/stickers/water-feature_fountain-sm_S_CA-US-FR-GB-AU.webp' },
    { label: 'Medium', subtitle: 'Medium Fountain', size: 'M', colour: '#4A9CC7', src: '/stickers/water-feature_fountain-md_M_CA-US-FR-GB-AU.webp' },
    { label: 'Large',  subtitle: 'Large Fountain',  size: 'L', colour: '#1A6A9A', src: '/stickers/water-feature_fountain-lg_L_CA-US-FR-GB-AU.webp' },
  ],
  'pool-railings': [
    { label: 'Pool Railing', subtitle: 'Pool Railing', size: 'M', colour: '#C0C0C0', src: '/stickers/decor_pool-railing_M_CA-US-FR-GB-AU.webp' },
  ],
  gm: [
    { label: 'Text Logo',   subtitle: 'Garden Mapper', size: 'M', colour: '#2D6A2D', src: '/stickers/brand_gm-text_M.webp' },
    { label: 'Ornate Logo', subtitle: 'Garden Mapper', size: 'M', colour: '#1A4A1A', src: '/stickers/brand_gm-ornate_M.webp' },
    { label: 'App Icon',    subtitle: 'Garden Mapper', size: 'M', colour: '#4A7C4A', src: '/stickers/brand_gm-badge_M.webp' },
  ],
  // ── Garden Friends (creatures) ──────────────────────────────────────────────────────
  // Each entry = one size variant. Colour swatch shows the size letter.
  // src points to the creature PNG (static frame used as tray icon + sticker node).
  // The animation engine (useCreatures) detects family==='Garden Friend' and animates it.
  bumbler: [
    // All variants: same display size (BEE=15px). routeSize drives the flight path in useCreatures.
    { label: 'S', subtitle: 'Bumblebee', size: 'BEE', routeSize: 'S', colour: '#e8f5e9', src: '/creatures/bee/Bee-Up-Right.png' },
    { label: 'M', subtitle: 'Bumblebee', size: 'BEE', routeSize: 'M', colour: '#c8e6c9', src: '/creatures/bee/Bee-Up-Right.png' },
    { label: 'L', subtitle: 'Bumblebee', size: 'BEE', routeSize: 'L', colour: '#a5d6a7', src: '/creatures/bee/Bee-Up-Right.png' },
  ],
  squirrel: [
    // All variants: same display size (SQUIRREL=45px). routeSize drives dash distance in useCreatures.
    { label: 'S', subtitle: 'Red Squirrel', size: 'SQUIRREL', routeSize: 'S', colour: '#fff8e1', src: '/creatures/squirrel/squirrel_1.png' },
    { label: 'M', subtitle: 'Red Squirrel', size: 'SQUIRREL', routeSize: 'M', colour: '#ffe082', src: '/creatures/squirrel/squirrel_1.png' },
    { label: 'L', subtitle: 'Red Squirrel', size: 'SQUIRREL', routeSize: 'L', colour: '#ffb300', src: '/creatures/squirrel/squirrel_1.png' },
  ],
}

export const GATE_STYLES = {
  wood:    { stroke: '#8B4513', strokeWidth: 8,  dash: [],      label: 'Wood Gate' },
  metal:   { stroke: '#37474F', strokeWidth: 5,  dash: [6, 4],  label: 'Metal Gate' },
  stone:   { stroke: '#8D6E63', strokeWidth: 10, dash: [10, 5], label: 'Stone Gate' },
  plastic: { stroke: '#CFD8DC', strokeWidth: 7,  dash: [],      label: 'Plastic Gate' },
}

export function useGardenState() {
  // Garden setup
  const [gardenName, setGardenName]   = useState('My Garden')
  const [gardenUnit, setGardenUnit]   = useState('ft')
  const [gardenW, setGardenW]         = useState(60)
  const [gardenH, setGardenH]         = useState(40)
  // Skip setup overlay on startup if a saved garden already exists in localStorage
  const hasSavedGarden = (() => { try { const d = JSON.parse(localStorage.getItem('gardenData') || '[]'); return Array.isArray(d) && d.some(g => g && typeof g === 'object') } catch { return false } })()
  const [isSetup, setIsSetup]         = useState(hasSavedGarden) // true = skip overlay for returning users

  // Canvas / view
  const [showGrid, setShowGrid]       = useState(false)
  const [panMode, setPanMode]           = useState(false)
  const [currentSeason, setCurrentSeason] = useState(0)
  const propBoundsRef                 = useRef(null) // {x,y,w,h} — set after Konva init

  // Tool state
  const [currentMode, setCurrentMode]         = useState('select')
  const [bedSubTool, setBedSubTool]           = useState(null)  // null = no default; user picks
  const [fenceSubTool, setFenceSubTool]       = useState(null)
  const [fenceType, setFenceType]             = useState(null)
  const [pathSubTool, setPathSubTool]         = useState(null)
  const [gateType, setGateType]               = useState('wood')
  const [buildingSubTool, setBuildingSubTool] = useState(null)
  const [waterSubTool, setWaterSubTool]       = useState(null)
  const [decorSubTool, setDecorSubTool]       = useState(null)
  const [undergroundType, setUndergroundType] = useState('electrical')
  const [undergroundColour, setUndergroundColour] = useState('#111111')
  const [undergroundWidth, setUndergroundWidth]   = useState(4)
  const [undergroundOpaque, setUndergroundOpaque] = useState(false)
  const [defaultPathWidth, setDefaultPathWidth]   = useState(36)

  // Selection
  const [selectedPlant, setSelectedPlant]   = useState(null)
  const [selectedStruct, setSelectedStruct] = useState(null)
  const [multiSelection, setMultiSelection] = useState([]) // [{kind, id, shape}]
  const [clipboard, setClipboard]           = useState(null)

  // Edit mode
  const [editingShapeId, setEditingShapeId] = useState(null)
  const [addingPt, setAddingPt] = useState(false)
  const [removingPt, setRemovingPt] = useState(false)

  // Object registries (mutable refs — Konva manages these, React doesn't need to re-render)
  const plantDataRef  = useRef({})  // id → {entry, group, seasons, notes, transparent}
  const structDataRef = useRef({})  // id → {type, shape, ...}

  // Counters (refs — no re-render needed)
  const plantIdCtr  = useRef(0)
  const structIdCtr = useRef(0)
  const groupIdCtr  = useRef(0)

  // Undo stack
  const undoStack = useRef([])
  const [canUndo, setCanUndo] = useState(false)
  const pushUndo = (fn) => {
    undoStack.current.push(fn)
    if (undoStack.current.length > 20) undoStack.current.shift()
    setCanUndo(true)
  }
  const undo = () => {
    const fn = undoStack.current.pop()
    if (fn) fn()
    setCanUndo(undoStack.current.length > 0)
  }

  // Free draw state (refs — updated every mouse move, no re-render)
  const freePtsRef     = useRef([])
  const freeDotsRef    = useRef([])
  const freePreviewRef = useRef(null)

  return {
    // Garden setup
    gardenName, setGardenName,
    gardenUnit, setGardenUnit,
    gardenW, setGardenW,
    gardenH, setGardenH,
    isSetup, setIsSetup,
    propBoundsRef,

    // View
    showGrid, setShowGrid,
    panMode, setPanMode,
    currentSeason, setCurrentSeason,

    // Tools
    currentMode, setCurrentMode,
    bedSubTool, setBedSubTool,
    fenceSubTool, setFenceSubTool,
    fenceType, setFenceType,
    pathSubTool, setPathSubTool,
    gateType, setGateType,
    buildingSubTool, setBuildingSubTool,
    waterSubTool, setWaterSubTool,
    decorSubTool, setDecorSubTool,
    undergroundType, setUndergroundType,
    undergroundColour, setUndergroundColour,
    undergroundWidth, setUndergroundWidth,
    undergroundOpaque, setUndergroundOpaque,
    defaultPathWidth, setDefaultPathWidth,

    // Selection
    selectedPlant, setSelectedPlant,
    selectedStruct, setSelectedStruct,
    multiSelection, setMultiSelection,
    clipboard, setClipboard,

    // Edit mode
    editingShapeId, setEditingShapeId,
    addingPt, setAddingPt,
    removingPt, setRemovingPt,

    // Registries
    plantDataRef,
    structDataRef,

    // Counters
    plantIdCtr,
    structIdCtr,
    groupIdCtr,

    // Undo
    canUndo,
    pushUndo,
    undo,

    // Free draw
    freePtsRef,
    freeDotsRef,
    freePreviewRef,
  }
}
