/**
 * Round 179: ready-made slides for the designer, sorted by what a church needs them for. All drawn from the app's own shapes, icons and
 * colours (shared/slideEdit PALETTES), so they weigh nothing, look sharp on any screen and can be changed piece by piece. The Bible
 * words are from the World English Bible and the King James Version, both in the public domain.
 */
import type { ElementFx, Fill, ShapeKind } from './design'
import type { ElementAnimation, ElementAnimType } from './animation'
import { bgGradient } from './format'
import { blankElement, PALETTES, type Palette } from './slideEdit'
import type { PresSlide, SlideElement, TextFormat } from './types'

export type DesignCategory = 'worship' | 'sermon' | 'scripture' | 'lyrics' | 'announcements' | 'events' | 'offering' | 'welcome' | 'countdown' | 'prayer' | 'general'
export const DESIGN_CATEGORIES: { id: DesignCategory; label: string }[] = [
  { id: 'worship', label: 'Church worship' }, { id: 'sermon', label: 'Sermon titles' }, { id: 'scripture', label: 'Bible verses' }, { id: 'lyrics', label: 'Worship lyrics' },
  { id: 'announcements', label: 'Announcements' }, { id: 'events', label: 'Events and conferences' }, { id: 'offering', label: 'Offering and giving' }, { id: 'welcome', label: 'Welcome' },
  { id: 'countdown', label: 'Countdown backgrounds' }, { id: 'prayer', label: 'Prayer and closing' }, { id: 'general', label: 'General' }
]
export interface SlideDesign { id: string; name: string; category: DesignCategory; make: (newId: () => string) => PresSlide }

type Anim = [ElementAnimType, number, number?]
type Piece = Omit<SlideElement, 'id'>
const an = (a?: Anim): { animation?: ElementAnimation } => (a ? { animation: { type: a[0], delayMs: a[1], durationMs: a[2] ?? 700 } } : {})
const box = (kind: SlideElement['kind'], x: number, y: number, w: number, h: number): Piece => { const { id: _i, ...e } = blankElement('', kind, { x, y, w, h }); return e }
interface T { s?: number; c?: string; w?: number; a?: TextFormat['align']; v?: TextFormat['vAlign']; font?: string; sp?: number; lh?: number; caps?: boolean; i?: boolean; fx?: ElementFx; f?: Partial<TextFormat> }
const text = (t: string, x: number, y: number, w: number, h: number, o: T, a?: Anim): Piece => ({
  ...box('text', x, y, w, h), text: t,
  format: { fontFamily: o.font ?? 'Segoe UI', fontScale: o.s ?? 80, color: o.c ?? '#ffffff', bold: (o.w ?? 400) >= 600, weight: o.w ?? 400, align: o.a ?? 'center', vAlign: o.v ?? 'middle', lineHeight: o.lh ?? 1.15, shadow: false,
    ...(o.sp ? { letterSpacing: o.sp } : {}), ...(o.caps ? { caps: 'upper' as const } : {}), ...(o.i ? { italic: true } : {}), ...o.f },
  ...(o.fx ? { fx: o.fx } : {}), ...an(a)
})
const solid = (color: string): Fill => ({ type: 'solid', color })
const grad = (from: string, to: string, angle = 135): Fill => ({ type: 'gradient', from, to, angle })
const shape = (s: ShapeKind, x: number, y: number, w: number, h: number, fill: Fill | string, fx?: ElementFx, a?: Anim): Piece => ({ ...box('shape', x, y, w, h), shape: s, fill: typeof fill === 'string' ? solid(fill) : fill, ...(fx ? { fx: fx.radius ? { ...fx, even: true } : fx } : {}), ...an(a) })
const icon = (name: string, x: number, y: number, h: number, c: string, a?: Anim, stroke = 16, fx?: ElementFx): Piece => ({ ...shape('icon', x, y, Math.round(h * 5.625) / 10, h, c, fx, a), icon: name, line: { w: stroke, dash: 'solid', start: 'none', end: 'none' } })
const line = (x: number, y: number, w: number, c: string, t = 5, a?: Anim): Piece => ({ ...shape('line', x, y, w, 2, c, undefined, a), line: { w: t, dash: 'solid', start: 'none', end: 'none' } })
const pal = (id: string): Palette => PALETTES.find((p) => p.id === id)!

function design(id: string, name: string, category: DesignCategory, palette: string, angle: number | 'radial', pieces: (p: Palette) => Piece[]): SlideDesign {
  return {
    id, name, category,
    make: (newId) => {
      const p = pal(palette)
      return {
        id: newId(), name, media: null, playback: null, notes: '',
        background: bgGradient(angle === 'radial' ? { type: 'gradient', kind: 'radial', from: p.bg2, to: p.bg, angle: 0 } : { type: 'gradient', from: p.bg, to: p.bg2, angle }),
        elements: pieces(p).map((e) => ({ ...e, id: newId() }))
      }
    }
  }
}
const SERIF = 'Georgia', BOOK = 'Palatino Linotype'

export const DESIGNS: SlideDesign[] = [
  // ---- Church worship
  design('worship-rays', 'Rays of light', 'worship', 'midnight', 'radial', (p) => [
    shape('rays', 6, -28, 88, 156, p.accent, { opacity: 10 }, ['spin-in', 0, 1800]), shape('ring', 29.8, 14, 40.4, 72, p.accent, { opacity: 45 }, ['zoom', 200, 900]),
    text('Worship', 10, 34, 80, 24, { s: 190, c: p.text, font: SERIF, w: 700 }, ['blur', 400, 1000]), text('Come, let us sing to the Lord', 15, 60, 70, 9, { s: 58, c: p.soft }, ['fade', 900])]),
  design('worship-arches', 'Chapel arches', 'worship', 'wine', 160, (p) => [
    shape('arch', 3, 22, 22, 78, p.bg2, { opacity: 70 }, ['slide-up', 0]), shape('arch', 75, 22, 22, 78, p.bg2, { opacity: 70 }, ['slide-up', 100]), shape('arch', 27, 8, 46, 92, p.bg, { opacity: 85, borderW: 3, borderColor: p.accent }, ['slide-up', 250, 900]),
    shape('cross', 46.8, 17, 6.4, 18, p.accent, undefined, ['fade', 700]), text('Praise and\nWorship', 29, 38, 42, 30, { s: 125, c: p.text, font: BOOK, w: 700 }, ['fade', 900]), text('Sunday · 9:00 am', 32, 72, 36, 8, { s: 50, c: p.soft, sp: 8 }, ['fade', 1200])]),
  design('worship-wave', 'Living water', 'worship', 'ocean', 170, (p) => [
    shape('wave', -6, 70, 112, 40, p.bg2, { opacity: 80 }, ['slide-up', 0, 1100]), shape('wave', -20, 78, 140, 34, p.accent, { opacity: 22 }, ['slide-up', 200, 1200]),
    text('Spirit\nand truth', 7, 16, 62, 44, { s: 180, c: p.text, a: 'left', w: 800, lh: 1 }, ['fly-right', 300, 900]), line(7.4, 63, 14, p.accent, 8, ['stretch', 900]), text('John 4:24', 24, 60, 40, 8, { s: 54, c: p.accent, a: 'left', w: 600 }, ['fade', 1100])]),
  // ---- Sermon titles
  design('sermon-bold', 'Bold statement', 'sermon', 'ember', 135, (p) => [
    shape('slant', -4, -6, 52, 112, p.bg2, { opacity: 60 }, ['fly-right', 0, 700]), shape('rect', 7, 25, 1.1, 44, p.accent, undefined, ['wipe-from-top', 500]),
    text('Faith that\nmoves', 11, 23, 78, 38, { s: 205, c: p.text, a: 'left', w: 900, lh: 0.98, caps: true }, ['slide-left', 350]), text('Sermon series · Part 1', 11, 63, 70, 8, { s: 58, c: p.accent, a: 'left', w: 600, sp: 4 }, ['fade', 900])]),
  design('sermon-book', 'Open book', 'sermon', 'linen', 160, (p) => [
    shape('ellipse', 55, -14, 62, 110, p.bg2, { opacity: 80 }, ['zoom', 0, 900]), icon('book-open', 64, 22, 52, p.accent, ['fade', 400, 900], 9),
    text('The Book\nthat speaks', 7, 22, 56, 36, { s: 150, c: p.text, a: 'left', font: SERIF, w: 700, lh: 1.05 }, ['slide-up', 250]), line(7.4, 62, 12, p.accent, 7, ['stretch', 700]), text('2 Timothy 3:16', 7, 66, 50, 9, { s: 62, c: p.soft, a: 'left', font: SERIF, i: true }, ['fade', 900])]),
  design('sermon-frame', 'Gold frame', 'sermon', 'midnight', 145, (p) => [
    shape('corners', 6, 10, 88, 80, p.accent, undefined, ['zoom', 0, 900]), text('Sermon series', 20, 22, 60, 8, { s: 52, c: p.accent, sp: 30, caps: true, w: 600 }, ['fade', 400]),
    text('Grace upon\ngrace', 12, 31, 76, 36, { s: 170, c: p.text, font: BOOK, w: 700, lh: 1.02 }, ['blur', 550, 900]), shape('divider', 32, 69, 36, 5, p.accent, undefined, ['stretch', 1000]), text('Pastor’s name', 20, 76, 60, 8, { s: 54, c: p.soft }, ['fade', 1200])]),
  design('sermon-numbers', 'Point by point', 'sermon', 'prism', 150, (p) => [
    text('Three things to remember', 7, 8, 86, 15, { s: 105, c: p.text, a: 'left', w: 800 }, ['fade', 0]),
    ...[['Trust', 'He knows the way'], ['Obey', 'One step at a time'], ['Wait', 'His time is right']].flatMap(([a, b], i): Piece[] => [
      { ...shape('rounded', 7, 28 + i * 21.5, 86, 18, p.bg2, { radius: 16, opacity: 85 }), animation: { type: 'slide-up', delayMs: 0, durationMs: 500, step: i + 1 } },
      { ...text(String(i + 1), 9.5, 29 + i * 21.5, 9, 16, { s: 110, c: p.accent, w: 900 }), animation: { type: 'pop', delayMs: 150, durationMs: 500, step: i + 1 } },
      { ...text(`<b>${a}</b>   ${b}`, 20, 29 + i * 21.5, 70, 16, { s: 74, c: p.text, a: 'left' }), animation: { type: 'fade', delayMs: 200, durationMs: 500, step: i + 1 } }])]),
  // ---- Bible verses
  design('verse-quiet', 'Quiet verse', 'scripture', 'olive', 155, (p) => [
    shape('leaf', -7, 58, 26, 52, p.bg2, { opacity: 90, rotate: -8 }, ['swing', 0, 1200]), shape('leaf', 82, -12, 26, 52, p.bg2, { opacity: 90, rotate: 172 }, ['swing', 150, 1200]),
    text('The Lord is my shepherd;\nI shall not want.', 12, 26, 76, 38, { s: 118, c: p.text, font: SERIF, lh: 1.25 }, ['words', 300, 1600]), line(44, 68, 12, p.accent, 5, ['stretch', 1500]), text('Psalm 23:1', 25, 72, 50, 9, { s: 66, c: p.accent, w: 600, sp: 6 }, ['fade', 1700])]),
  design('verse-quote', 'Big quote', 'scripture', 'sky', 165, (p) => [
    text('“', 4, 4, 24, 44, { s: 480, c: p.accent, font: SERIF, w: 700, v: 'top', lh: 1 }, ['drop', 0, 800]), text('For God so loved the world, that he gave his one and only Son', 14, 26, 74, 42, { s: 105, c: p.text, a: 'left', w: 700, lh: 1.2 }, ['fade', 350]),
    shape('rounded', 14, 74, 26, 10, p.accent, { radius: 50 }, ['pop', 800]), text('John 3:16', 14, 74, 26, 10, { s: 56, c: '#ffffff', w: 700 }, ['fade', 950])]),
  design('verse-card', 'Verse card', 'scripture', 'dawn', 140, (p) => [
    shape('rounded', 14, 13, 72, 74, p.bg, { radius: 5, opacity: 72, shadow: 30 }, ['zoom', 0]), icon('book-open-text', 46.9, 18, 11, p.accent, ['fade', 300]),
    text('Be still, and know that I am God.', 20, 32, 60, 34, { s: 112, c: p.text, font: BOOK, lh: 1.2 }, ['blur', 450, 900]), text('Psalm 46:10', 25, 71, 50, 9, { s: 60, c: p.accent, w: 600 }, ['fade', 900])]),
  // ---- Worship lyrics
  design('lyrics-clean', 'Clean lyrics', 'lyrics', 'mono', 180, (p) => [text('Amazing grace, how sweet the sound\nthat saved a wretch like me', 6, 25, 88, 50, { s: 110, c: p.text, w: 700, lh: 1.35 }, ['fade', 0, 500])]),
  design('lyrics-lower', 'Lyrics below', 'lyrics', 'ocean', 180, (p) => [
    shape('rect', 0, 62, 100, 38, grad(p.bg, p.bg2, 90), { opacity: 85 }, ['wipe-from-left', 0, 600]), shape('rect', 0, 61.3, 100, 1, p.accent, undefined, ['stretch', 200]),
    text('Amazing grace, how sweet the sound\nthat saved a wretch like me', 6, 65, 88, 31, { s: 88, c: p.text, w: 700, lh: 1.3 }, ['slide-up', 300])]),
  design('lyrics-side', 'Verse and chorus', 'lyrics', 'prism', 120, (p) => [
    shape('rect', 0, 0, 1.2, 100, p.accent, undefined, ['wipe-from-top', 0]), text('Chorus', 6, 9, 30, 8, { s: 50, c: p.accent, a: 'left', w: 700, caps: true, sp: 20 }, ['fade', 150]),
    text('Holy, holy, holy\nLord God Almighty\nEarly in the morning\nour song shall rise to thee', 6, 20, 88, 66, { s: 108, c: p.text, a: 'left', w: 700, lh: 1.3 }, ['slide-up', 250])]),
  // ---- Announcements
  design('news-card', 'One announcement', 'announcements', 'mint', 150, (p) => [
    shape('blob', 58, -16, 56, 96, p.bg2, undefined, ['zoom', 0, 900]), icon('megaphone', 68, 20, 40, p.accent, ['swing', 350, 1000], 14), shape('rounded', 7, 17, 24, 9, p.accent, { radius: 50 }, ['pop', 200]), text('Announcement', 7, 17, 24, 9, { s: 44, c: '#ffffff', w: 700 }, ['fade', 300]),
    text('Midweek Bible study', 7, 30, 54, 28, { s: 125, c: p.text, a: 'left', w: 800, v: 'top', lh: 1.05 }, ['slide-up', 400]), text('Wednesday, 7:00 pm\nFellowship hall. Everyone is welcome.', 7, 62, 56, 20, { s: 64, c: p.soft, a: 'left', v: 'top', lh: 1.35 }, ['fade', 650])]),
  design('news-three', 'This week', 'announcements', 'midnight', 160, (p) => [
    text('This week', 7, 7, 60, 15, { s: 115, c: p.text, a: 'left', w: 800 }, ['fade', 0]), line(7.4, 23, 10, p.accent, 7, ['stretch', 200]),
    ...[['users', 'Youth night', 'Friday\n6:00 pm'], ['music', 'Choir practice', 'Saturday\n3:00 pm'], ['coffee', 'Fellowship', 'Sunday\nafter worship']].flatMap(([ic, a, b], i): Piece[] => [
      shape('rounded', 7 + i * 29.5, 31, 27, 57, p.bg2, { radius: 7, opacity: 80 }, ['slide-up', 250 + i * 150]), icon(ic === 'music' ? 'mic-vocal' : ic, 9.8 + i * 29.5, 37, 13, p.accent, ['pop', 450 + i * 150]),
      text(a, 9.6 + i * 29.5, 53, 22, 12, { s: 66, c: p.text, a: 'left', w: 700 }, ['fade', 500 + i * 150]), text(b, 9.6 + i * 29.5, 66, 22, 16, { s: 52, c: p.soft, a: 'left', v: 'top', lh: 1.3 }, ['fade', 600 + i * 150])])]),
  design('news-strip', 'Lower strip', 'announcements', 'wine', 180, (p) => [
    shape('rect', 0, 72, 100, 21, p.bg2, { opacity: 95 }, ['fly-right', 0, 700]), shape('pointer', 0, 72, 24, 21, p.accent, undefined, ['fly-right', 250, 700]), text('News', 2, 72, 17, 21, { s: 84, c: p.bg, w: 900, caps: true }, ['fade', 700]),
    text('Family camp sign-up closes this Sunday', 27, 72, 70, 21, { s: 74, c: p.text, a: 'left', w: 700 }, ['fade', 850])]),
  // ---- Events and conferences
  design('event-poster', 'Conference', 'events', 'lilac', 135, (p) => [
    shape('ellipse', 60, 8, 47.25, 84, grad(p.accent, p.bg2, 160), undefined, ['zoom', 0, 900]), shape('dots', 88, 66, 14, 34, p.text, { opacity: 25 }, ['fade', 500]), text('Annual conference', 7, 14, 50, 7, { s: 50, c: p.accent, a: 'left', w: 700, caps: true, sp: 14 }, ['fade', 200]),
    text('Rooted\n2027', 7, 24, 56, 42, { s: 215, c: p.text, a: 'left', w: 900, lh: 0.95 }, ['slide-up', 300]), icon('calendar-days', 7, 73, 7.5, p.accent, ['fade', 700]), text('May 14 to 16', 12.5, 72.5, 30, 8.5, { s: 58, c: p.text, a: 'left', w: 600 }, ['fade', 750]),
    icon('map-pin', 7, 83, 7.5, p.accent, ['fade', 850]), text('Main sanctuary', 12.5, 82.5, 30, 8.5, { s: 58, c: p.text, a: 'left', w: 600 }, ['fade', 900])]),
  design('event-youth', 'Youth night', 'events', 'prism', 125, (p) => [
    shape('burst', 63, 10, 30, 53.3, p.accent, { rotate: -10 }, ['spin-in', 0, 900]), text('Free\nentry', 63, 10, 30, 53.3, { s: 105, c: p.bg, w: 900, lh: 0.95, fx: { rotate: -10 } }, ['pop', 600]), shape('stripes', -4, 80, 40, 24, p.accent, { opacity: 25, rotate: -8 }, ['fade', 200]),
    text('Youth\nnight', 6, 16, 58, 52, { s: 250, c: p.text, a: 'left', w: 900, lh: 0.9, caps: true, fx: { rotate: -3 } }, ['fly-right', 200, 700]), text('Friday · 6 pm · Games, music, the Word', 7, 76, 70, 9, { s: 62, c: p.soft, a: 'left', w: 600 }, ['fade', 900])]),
  design('event-date', 'Save the date', 'events', 'linen', 170, (p) => [
    shape('frame', 5, 9, 90, 82, p.accent, { opacity: 70 }, ['fade', 0, 900]), text('Save the date', 20, 18, 60, 9, { s: 60, c: p.accent, sp: 24, caps: true, w: 600 }, ['fade', 300]), text('Church anniversary', 10, 30, 80, 20, { s: 135, c: p.text, font: BOOK, w: 700 }, ['blur', 450, 900]),
    shape('divider', 32, 52, 36, 5, p.accent, undefined, ['stretch', 800]), text('Sunday, June 6\n10:00 am', 20, 60, 60, 20, { s: 78, c: p.text, font: BOOK, lh: 1.3 }, ['fade', 1000])]),
  // ---- Offering and giving
  design('offering-give', 'Give with joy', 'offering', 'olive', 145, (p) => [
    shape('ring', 60, 16, 38.25, 68, p.accent, { opacity: 50 }, ['spin-in', 0, 1000]), icon('hand-heart', 69, 32, 36, p.accent, ['pop', 500], 13),
    text('Give\nwith joy', 7, 20, 54, 40, { s: 175, c: p.text, a: 'left', font: SERIF, w: 700, lh: 1 }, ['slide-up', 250]), text('“God loves a cheerful giver.”\n2 Corinthians 9:7', 7, 65, 54, 18, { s: 60, c: p.soft, a: 'left', v: 'top', lh: 1.35 }, ['fade', 700])]),
  design('offering-ways', 'Ways to give', 'offering', 'ocean', 160, (p) => [
    text('Ways to give', 10, 9, 80, 15, { s: 115, c: p.text, w: 800 }, ['fade', 0]),
    ...[['hand-coins', 'In person', 'Offering boxes\nat the doors'], ['smartphone', 'By phone', 'Scan the code\nor use our number'], ['globe', 'Online', 'yourchurch.org\n/give']].flatMap(([ic, a, b], i): Piece[] => [
      shape('ellipse', 14.4 + i * 28, 31, 15.2, 27, p.bg, { opacity: 70, borderW: 3, borderColor: p.accent }, ['pop', 200 + i * 180]), icon(ic, 18.6 + i * 28, 38, 13, p.accent, ['fade', 400 + i * 180]),
      text(a, 9 + i * 28, 61, 26, 9, { s: 68, c: p.text, w: 700 }, ['fade', 450 + i * 180]), text(b, 9 + i * 28, 71, 26, 14, { s: 48, c: p.soft, v: 'top', lh: 1.3 }, ['fade', 550 + i * 180])])]),
  design('offering-simple', 'Offering', 'offering', 'midnight', 'radial', (p) => [
    icon('gift', 45.2, 15, 17, p.accent, ['drop', 0, 800], 14), text('Offering', 10, 36, 80, 22, { s: 185, c: p.text, font: BOOK, w: 700 }, ['fade', 350]), shape('divider', 33, 60, 34, 5, p.accent, undefined, ['stretch', 650]), text('Thank you for your generosity', 15, 68, 70, 9, { s: 62, c: p.soft }, ['fade', 900])]),
  // ---- Welcome
  design('welcome-home', 'Welcome home', 'welcome', 'dawn', 160, (p) => [
    shape('half', 25, 48, 50, 52, p.accent, { opacity: 30 }, ['slide-up', 0, 1200]), shape('half', 33, 64, 34, 36, p.accent, { opacity: 45 }, ['slide-up', 200, 1200]), text('Welcome\nhome', 10, 16, 80, 44, { s: 200, c: p.text, font: SERIF, w: 700, lh: 1 }, ['blur', 400, 1000]), text('We are glad you are here', 15, 80, 70, 9, { s: 64, c: p.text, w: 600 }, ['fade', 1000])]),
  design('welcome-clean', 'Good morning', 'welcome', 'sky', 170, (p) => [
    shape('cloud', 68, 10, 26, 28, '#ffffff', { opacity: 85 }, ['fly-left', 0, 1200]), shape('cloud', 4, 66, 20, 22, '#ffffff', { opacity: 70 }, ['fly-right', 150, 1200]), icon('sun', 45, 12, 18, p.accent, ['spin-in', 300, 1000], 16),
    text('Good morning!', 8, 34, 84, 22, { s: 180, c: p.text, w: 800 }, ['pop', 500]), text('Worship starts at 9:00', 15, 60, 70, 10, { s: 72, c: p.soft, w: 600 }, ['fade', 900])]),
  design('welcome-wifi', 'Welcome and Wi-Fi', 'welcome', 'prism', 140, (p) => [
    text('Welcome', 7, 14, 86, 22, { s: 180, c: p.text, a: 'left', w: 900 }, ['slide-up', 0]), text('Stay connected with us', 7, 37, 60, 8, { s: 60, c: p.soft, a: 'left' }, ['fade', 250]),
    ...[['wifi', 'Wi-Fi', 'Church Guest'], ['globe', 'Website', 'yourchurch.org'], ['message-circle', 'Prayer', 'Talk to an usher']].flatMap(([ic, a, b], i): Piece[] => [
      shape('rounded', 7 + i * 29.5, 56, 27, 30, p.bg2, { radius: 11 }, ['slide-up', 300 + i * 120]), icon(ic, 9.3 + i * 29.5, 61, 9, p.accent, ['fade', 500 + i * 120]), text(a, 15.6 + i * 29.5, 60.5, 17, 10, { s: 56, c: p.text, a: 'left', w: 700 }, ['fade', 500 + i * 120]), text(b, 9.3 + i * 29.5, 72, 23, 9, { s: 50, c: p.soft, a: 'left' }, ['fade', 600 + i * 120])])]),
  // ---- Countdown backgrounds (put a timer or the countdown over the middle)
  design('count-rings', 'Rings', 'countdown', 'midnight', 'radial', (p) => [
    shape('ring', 21.9, 0, 56.2, 100, p.accent, { opacity: 14 }, ['zoom', 0, 1200]), shape('ellipse', 29.75, 14, 40.5, 72, p.bg, { opacity: 60, borderW: 4, borderColor: p.accent }, ['zoom', 200, 900]), text('Service begins in', 25, 24, 50, 8, { s: 50, c: p.soft, sp: 10, caps: true }, ['fade', 600]), text('Find a seat and say hello', 20, 89, 60, 8, { s: 52, c: p.text }, ['fade', 900])]),
  design('count-window', 'Window', 'countdown', 'wine', 160, (p) => [
    shape('arch', 29, 6, 42, 94, p.bg, { opacity: 75, borderW: 3, borderColor: p.accent }, ['slide-up', 0, 900]), shape('cross', 47.2, 13, 5.6, 16, p.accent, undefined, ['fade', 500]), text('We begin soon', 30, 74, 40, 9, { s: 60, c: p.accent, font: BOOK }, ['fade', 700])]),
  design('count-bar', 'Side panel', 'countdown', 'ocean', 140, (p) => [
    shape('slant', -2, 0, 48, 100, p.accent, { opacity: 25 }, ['fly-right', 0, 800]), text('Starting\nsoon', 6, 24, 40, 40, { s: 160, c: p.text, a: 'left', w: 900, lh: 1 }, ['slide-up', 300]), text('Please silence your phones', 6, 72, 40, 9, { s: 50, c: p.text, a: 'left' }, ['fade', 700]), shape('rounded', 53, 28, 40, 44, p.bg, { radius: 8, opacity: 60 }, ['zoom', 200])]),
  // ---- Prayer and closing
  design('prayer-candle', 'Let us pray', 'prayer', 'ember', 'radial', (p) => [
    shape('ellipse', 33.1, 5, 33.8, 60, p.accent, { opacity: 25, blur: 24 }, ['fade', 0, 1500]), icon('flame', 42, 14, 28, p.accent, ['fade', 200, 1200], 13, { glow: 24, glowColor: p.accent }), text('Let us pray', 10, 50, 80, 20, { s: 160, c: p.text, font: SERIF }, ['blur', 500, 1100]), text('Cast all your worries on him, because he cares for you.\n1 Peter 5:7', 15, 72, 70, 14, { s: 50, c: p.soft, lh: 1.35 }, ['fade', 1100])]),
  design('prayer-list', 'Prayer list', 'prayer', 'olive', 150, (p) => [
    text('Please pray for', 7, 9, 60, 14, { s: 105, c: p.text, a: 'left', font: SERIF, w: 700 }, ['fade', 0]), line(7.4, 25, 10, p.accent, 6, ['stretch', 200]), text('The sick and those who care for them\nFamilies in need\nOur missionaries\nOur nation and its leaders', 7, 31, 66, 56, { s: 72, c: p.text, a: 'left', v: 'top', lh: 1.75, f: { list: 'bullet' } }, ['wipe-from-top', 350, 1400]), icon('hand-heart', 76, 38, 32, p.accent, ['fade', 700, 1000], 10)]),
  design('closing-bless', 'Blessing', 'prayer', 'dawn', 'radial', (p) => [
    text('The Lord bless you,\nand keep you.', 10, 24, 80, 34, { s: 135, c: p.text, font: BOOK, lh: 1.2 }, ['words', 200, 1500]), shape('divider', 34, 61, 32, 5, p.accent, undefined, ['stretch', 1200]), text('Numbers 6:24', 25, 69, 50, 8, { s: 58, c: p.accent, w: 600 }, ['fade', 1400]), text('Go in peace. See you next Sunday!', 15, 85, 70, 8, { s: 52, c: p.text }, ['fade', 1700])]),
  // ---- General
  design('general-title', 'Title and line', 'general', 'prism', 150, (p) => [
    text('Your title here', 8, 32, 84, 22, { s: 165, c: p.text, w: 800 }, ['slide-up', 0]), line(44, 57, 12, p.accent, 8, ['stretch', 350]), text('A few words about it', 15, 63, 70, 10, { s: 66, c: p.soft }, ['fade', 550])]),
  design('general-photo', 'Photo and words', 'general', 'linen', 160, (p) => [
    { ...box('image', 52, 0, 48, 100), shape: 'rect', name: 'Picture', ...an(['wipe-from-right', 0, 900]) }, shape('rect', 52, 0, 48, 100, grad(p.bg2, p.soft, 150), { opacity: 60 }, ['fade', 0]), icon('camera', 71, 40, 18, p.accent, ['fade', 300]),
    text('Heading', 7, 22, 40, 24, { s: 130, c: p.text, a: 'left', w: 800, v: 'bottom' }, ['slide-up', 250]), text('Replace the panel on the right with your own picture and write a short text here.', 7, 50, 40, 32, { s: 60, c: p.soft, a: 'left', v: 'top', lh: 1.4 }, ['fade', 500])]),
  design('general-quote', 'Quote', 'general', 'lilac', 150, (p) => [
    shape('speech', 14, 12, 72, 62, '#ffffff', { opacity: 85, shadow: 18 }, ['pop', 0, 600]), text('A short thought worth remembering goes here.', 19, 18, 62, 36, { s: 92, c: p.text, w: 700, lh: 1.2 }, ['fade', 350]), text('Name of the speaker', 33, 80, 52, 9, { s: 58, c: p.accent, a: 'left', w: 700 }, ['fade', 650])]),
  design('general-third', 'Name strip', 'general', 'midnight', 180, (p) => [
    shape('rounded', 5, 71, 52, 19, p.bg, { radius: 14, opacity: 88 }, ['fly-right', 0, 700]), shape('rounded', 5, 71, 1.4, 19, p.accent, { radius: 50 }, ['wipe-from-top', 300]), text('Speaker name', 9, 72.5, 46, 9, { s: 74, c: p.text, a: 'left', w: 800 }, ['fade', 450]), text('Pastor, Church name', 9, 81, 46, 7, { s: 50, c: p.accent, a: 'left' }, ['fade', 600])])
]

// ---------------------------------------------------------------- ready groups of objects
export interface Combo { id: string; name: string; group: 'Headings' | 'Decorations' | 'Photo layouts' | 'Labels'; make: (newId: () => string) => SlideElement[] }
const combo = (id: string, name: string, group: Combo['group'], pieces: Piece[]): Combo => ({ id, name, group, make: (newId) => { const g = newId(); return pieces.map((e) => ({ ...e, id: newId(), ...(pieces.length > 1 ? { groupId: g } : {}) })) } })
const frame = (s: ShapeKind, x: number, y: number, w: number, h: number): Piece => ({ ...box('image', x, y, w, h), shape: s, name: 'Picture frame' })
export const COMBOS: Combo[] = [
  combo('head-line', 'Heading with a line', 'Headings', [text('Heading', 20, 36, 60, 18, { s: 150, w: 800 }), line(43, 56, 14, '#f2b84b', 8), text('Smaller words below', 20, 61, 60, 9, { s: 62 })]),
  combo('head-kicker', 'Small line above', 'Headings', [text('Sermon series', 10, 33, 60, 7, { s: 48, c: '#f2b84b', a: 'left', w: 700, caps: true, sp: 20 }), text('The big idea', 10, 41, 80, 20, { s: 165, a: 'left', w: 900 })]),
  combo('head-block', 'On a block', 'Headings', [shape('rect', 22, 38, 56, 22, '#f2b84b'), text('Bold words', 22, 38, 56, 22, { s: 140, c: '#0b1530', w: 900, caps: true })]),
  combo('head-script', 'Elegant', 'Headings', [text('Grace', 20, 34, 60, 22, { s: 200, font: BOOK, i: true }), text('and peace to you', 25, 57, 50, 8, { s: 56, sp: 24, caps: true })]),
  combo('head-neon', 'Neon', 'Headings', [text('Rejoice', 20, 38, 60, 24, { s: 190, w: 700, f: { effect: 'neon', effectColor: '#19c98a' } })]),
  combo('head-arc', 'Curved words', 'Headings', [text('Holy, holy, holy', 25, 30, 50, 40, { s: 110, w: 800, fx: { curve: 60 } })]),
  combo('deco-corners', 'Corner frame', 'Decorations', [shape('corners', 5, 9, 90, 82, '#f2b84b')]),
  combo('deco-rule', 'Star between lines', 'Decorations', [line(28, 49, 18, '#f2b84b', 4), shape('star4', 48.3, 47, 3.4, 6, '#f2b84b'), line(54, 49, 18, '#f2b84b', 4)]),
  combo('deco-cross', 'Cross in a ring', 'Decorations', [shape('ring', 41, 34, 18, 32, '#f2b84b'), shape('cross', 46.6, 40, 6.8, 19, '#f2b84b')]),
  combo('deco-dots', 'Three circles', 'Decorations', [shape('ellipse', 4, 60, 27, 48, '#19c98a', { opacity: 35 }), shape('ellipse', 18, 76, 18, 32, '#f2b84b', { opacity: 35 }), shape('ellipse', -4, 82, 16, 28.4, '#ffffff', { opacity: 20 })]),
  combo('deco-leaves', 'Leaves', 'Decorations', [shape('leaf', 3, 66, 14, 25, '#4d7a4a', { rotate: -20 }), shape('leaf', 11, 74, 11, 20, '#7da06a', { rotate: 12 }), shape('leaf', -2, 78, 12, 21, '#a8c48f', { rotate: -48 })]),
  combo('label-pill', 'Pill', 'Labels', [shape('rounded', 38, 45, 24, 10, '#19c98a', { radius: 50 }), text('New', 38, 45, 24, 10, { s: 60, c: '#0b1530', w: 800 })]),
  combo('label-ribbon', 'Ribbon', 'Labels', [shape('ribbon', 27, 42, 46, 14, '#a83246'), text('Special offering', 31, 42, 38, 14, { s: 74, w: 700 })]),
  combo('label-badge', 'Badge', 'Labels', [shape('burst', 40, 32, 20, 35.6, '#f2b84b'), text('Free', 40, 32, 20, 35.6, { s: 100, c: '#0b1530', w: 900 })]),
  combo('label-date', 'Date block', 'Labels', [shape('rounded', 42, 32, 16, 34, '#ffffff', { radius: 9 }), shape('rect', 42, 32, 16, 10, '#a83246'), text('May', 42, 32, 16, 10, { s: 56, w: 800, caps: true }), text('14', 42, 42, 16, 22, { s: 150, c: '#1c2030', w: 900 })]),
  combo('photo-two', 'Two pictures', 'Photo layouts', [frame('rounded', 6, 15, 43, 70), frame('rounded', 51, 15, 43, 70)]),
  combo('photo-three', 'Three pictures', 'Photo layouts', [frame('rounded', 5, 20, 29, 60), frame('rounded', 35.5, 20, 29, 60), frame('rounded', 66, 20, 29, 60)]),
  combo('photo-grid', 'Four pictures', 'Photo layouts', [frame('rect', 0, 0, 49.6, 49.3), frame('rect', 50.4, 0, 49.6, 49.3), frame('rect', 0, 50.7, 49.6, 49.3), frame('rect', 50.4, 50.7, 49.6, 49.3)]),
  combo('photo-big', 'One large, two small', 'Photo layouts', [frame('rounded', 5, 9, 57, 82), frame('rounded', 64, 9, 31, 40), frame('rounded', 64, 51, 31, 40)]),
  combo('photo-circles', 'Three circles', 'Photo layouts', [frame('ellipse', 9, 25, 25, 44.4), frame('ellipse', 37.5, 25, 25, 44.4), frame('ellipse', 66, 25, 25, 44.4)])
]
/** Shapes a picture can be put into. */
export const FRAME_SHAPES: ShapeKind[] = ['rect', 'rounded', 'ellipse', 'arch', 'hexagon', 'diamond', 'heart', 'star5', 'shield', 'cloud', 'blob', 'leaf', 'drop', 'burst', 'triangle', 'octagon']

/** Ready backgrounds of two or three colours. */
export const BACKGROUNDS: { name: string; value: string }[] = [
  ...PALETTES.map((p) => ({ name: p.name, value: bgGradient({ type: 'gradient', from: p.bg, to: p.bg2, angle: 150 }) })),
  { name: 'Sunrise', value: bgGradient({ type: 'gradient', from: '#1f1147', mid: '#a0397a', to: '#ffb36b', angle: 170 }) },
  { name: 'Northern light', value: bgGradient({ type: 'gradient', from: '#06121f', mid: '#0f5c5a', to: '#7be0a5', angle: 160 }) },
  { name: 'Spotlight blue', value: bgGradient({ type: 'gradient', kind: 'radial', from: '#2f6fd6', to: '#050b1c', angle: 0 }) },
  { name: 'Spotlight gold', value: bgGradient({ type: 'gradient', kind: 'radial', from: '#b07a2a', to: '#120a02', angle: 0 }) }
]
