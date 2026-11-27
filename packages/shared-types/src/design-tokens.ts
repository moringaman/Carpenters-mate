// Design tokens — "warm glass": airy off-white backgrounds, frosted white cards
// with large radii, warm orange → amber accents and soft peach washes.

export const colors = {
  // Primary — warm orange (500 is the main accent)
  primary: { 50:'#FFF5EE', 100:'#FDE6D6', 200:'#F9CBAB', 300:'#F3A97A', 400:'#EE9460', 500:'#E8834A', 600:'#D06A30', 700:'#A85223', 800:'#7A3B19', 900:'#4A230F' },
  // Amber — the yellow end of the accent gradient
  amber: { 100:'#FCF0D2', 300:'#F6D88B', 500:'#F2C14E', 700:'#C8962A' },
  // Peach — pale wash used for hatching, chips and gradient tails
  peach: { 50:'#FDF4EE', 100:'#FAE9DD', 200:'#F6D9C4', 300:'#F0C4A5' },
  // Neutral — warm grey
  neutral: { 0:'#FFFFFF', 50:'#F7F5F2', 100:'#EFECE8', 200:'#E2DDD7', 300:'#C9C2BA', 400:'#A39B92', 500:'#7E766D', 600:'#5E5750', 700:'#423C36', 800:'#2A2622', 900:'#171411' },
  // Semantic
  success: { light:'#EAF5EA', DEFAULT:'#3E8E4A', dark:'#2A6B34' },
  warning: { light:'#FDF1DC', DEFAULT:'#E09A2B', dark:'#B4741A' },
  error:   { light:'#FCE9E5', DEFAULT:'#C9472F', dark:'#93301F' },
  info:    { light:'#FDEDE2', DEFAULT:'#D06A30', dark:'#A85223' },
  // UI semantic colors
  background: '#F4F2EF',
  backgroundWarm: '#FBF1EA',
  surface: '#FFFFFF',
  card: 'rgba(255,255,255,0.78)',
  cardSolid: '#FFFFFF',
  cardBorder: 'rgba(255,255,255,0.95)',
  border: '#E6E1DB',
  inputBorder: '#DDD6CE',
  input: 'rgba(255,255,255,0.9)',
  text: '#1E1A17',
  textSecondary: '#6E665E',
  textLight: '#A0978D',
  accent: '#E8834A',
  primaryDark: '#A85223',
  // Frosted glass
  glass: 'rgba(255,255,255,0.72)',
  glassStrong: 'rgba(255,255,255,0.9)',
  glassMuted: 'rgba(255,255,255,0.45)',
  glassBorder: 'rgba(255,255,255,0.95)',
  overlay: 'rgba(30,26,23,0.35)',
} as const;

// Gradients — stops from top/left to bottom/right, used through <Gradient>.
export const gradients = {
  accent: ['#E8834A', '#F2C14E'],          // orange → amber (primary buttons, hero)
  accentSoft: ['#F3A97A', '#F6D88B'],
  // whole-screen backdrop: off-white fading into a peach/orange wash at the bottom
  backdrop: ['#F6F4F1', '#F4F1ED', '#F7E3D4', '#F3C7A5'],
  peach: ['#FDF4EE', '#F6D9C4'],
  glass: ['rgba(255,255,255,0.92)', 'rgba(255,255,255,0.62)'],
} as const;

// Spacing — 4px base grid
export const spacing = { xs:4, sm:8, md:16, lg:24, xl:32, '2xl':48, '3xl':64 } as const;

// Typography — light display numbers, bold emphasis
export const typography = {
  fontFamily: { ui:"System", mono:"Courier New" },
  fontSize: { xs:12, sm:14, md:16, lg:18, xl:20, '2xl':24, '3xl':32, '4xl':44, display:64 },
  fontWeight: { light:'300', regular:'400', medium:'500', semibold:'600', bold:'700', heavy:'800' },
  lineHeight: { tight:1.2, normal:1.5, relaxed:1.75 },
  letterSpacing: { tight:-0.8, normal:0, label:0.6, caps:1.4 },
} as const;

// Radii — generous, rounded
export const radii = { none:0, sm:10, md:14, lg:20, xl:28, '2xl':36, full:9999 } as const;

// Shadows — soft, warm, diffuse
export const shadows = {
  none: { shadowColor:'transparent', shadowOffset:{width:0,height:0}, shadowOpacity:0, shadowRadius:0, elevation:0 },
  sm:   { shadowColor:'#8A5A3C', shadowOffset:{width:0,height:2}, shadowOpacity:0.06, shadowRadius:6, elevation:1 },
  md:   { shadowColor:'#8A5A3C', shadowOffset:{width:0,height:6}, shadowOpacity:0.08, shadowRadius:16, elevation:3 },
  lg:   { shadowColor:'#8A5A3C', shadowOffset:{width:0,height:12}, shadowOpacity:0.12, shadowRadius:28, elevation:6 },
  card: { shadowColor:'#8A5A3C', shadowOffset:{width:0,height:8}, shadowOpacity:0.07, shadowRadius:20, elevation:2 },
  button: { shadowColor:'#E8834A', shadowOffset:{width:0,height:6}, shadowOpacity:0.28, shadowRadius:12, elevation:4 },
} as const;

// Component tokens
export const componentTokens = {
  buttonHeight: { sm:36, md:48, lg:56 },
  inputHeight: { sm:40, md:52, lg:58 },
  iconSize: { sm:16, md:20, lg:24 },
  iconButton: { sm:36, md:44, lg:52 },
  cardPadding: 20,
  hatch: { gap:7, stroke:3 },
} as const;

export type Colors = typeof colors;
export type Spacing = typeof spacing;
export type Typography = typeof typography;
export type Gradients = typeof gradients;
