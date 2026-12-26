/**
 * Round 193: more ready designs and blocks for the slide designer, made for this app from its own shapes, icons and colours. The Bible
 * words are from the World English Bible and the King James Version, both in the public domain.
 */
import { an, BOOK, box, combo, design, frame, grad, icon, line, SERIF, shape, text, type Combo, type Piece, type SlideDesign } from './designParts'

/** A picture place that already looks finished without a picture: a soft panel with a camera, and the empty frame in front, so a picture put into it covers both. */
const photo = (x: number, y: number, w: number, h: number, from: string, to: string, mark: string): Piece[] => [
  shape('rect', x, y, w, h, grad(from, to, 150), { opacity: 60 }, ['fade', 0]), icon('camera', x + w / 2 - 4.5, y + h / 2 - 8, 16, mark, ['fade', 300]), { ...box('image', x, y, w, h), shape: 'rect', name: 'Picture', ...an(['fade', 0, 900]) }]
const HAND = 'Segoe Print', POSTER = 'Impact'

export const MORE_DESIGNS: SlideDesign[] = [
  // ---- Church worship
  design('worship-sunrise', 'Morning praise', 'worship', 'easter', 180, (p) => [
    shape('sunrise', 14, 47, 72, 55, p.accent, { opacity: 30 }, ['grow-up', 0, 1300]), text('This is the day', 8, 14, 84, 20, { s: 170, c: p.text, font: SERIF, w: 700 }, ['drift', 400, 1000]), text('We will rejoice and be glad in it! · Psalm 118:24', 14, 35, 72, 8, { s: 54, c: p.soft }, ['fade', 900])]),
  design('worship-halo', 'Majesty', 'worship', 'royal', 'radial', (p) => [
    shape('target', 21.9, 0, 56.2, 100, p.accent, { opacity: 14 }, ['iris', 0, 1400]), icon('crown', 44.4, 13, 20, p.accent, ['drop', 500, 900], 12), text('King of glory', 8, 37, 84, 22, { s: 185, c: p.text, font: BOOK, w: 700 }, ['shine-in', 300, 1100]), shape('divider', 34, 63, 32, 5, p.accent, undefined, ['stretch', 900]), text('Lift up your heads, you gates!', 18, 71, 64, 8, { s: 56, c: p.soft, i: true, font: BOOK }, ['fade', 1200])]),
  design('worship-night', 'Night of worship', 'worship', 'electric', 160, (p) => [
    shape('bars', 6, 72, 88, 36, p.accent, { opacity: 20 }, ['grow-up', 0, 1000]), text('Night of', 10, 16, 80, 13, { s: 100, c: p.soft, w: 300, sp: 14 }, ['fade', 200]), text('Worship', 6, 28, 88, 30, { s: 270, c: p.text, w: 900, caps: true, lh: 1, f: { effect: 'glow', effectColor: p.accent } }, ['zoom-out', 350, 1100]), text('Friday · 7:30 pm · Main hall', 15, 61, 70, 8, { s: 58, c: p.accent, w: 600 }, ['fade', 1000])]),
  // ---- Sermon titles
  design('sermon-mountain', 'The higher way', 'sermon', 'winter', 180, (p) => [
    shape('mountain', 38, 34, 72, 68, p.bg2, { opacity: 90 }, ['slide-up', 0, 1000]), shape('mountain', 58, 52, 56, 50, p.accent, { opacity: 26 }, ['slide-up', 200, 1000]), text('Sermon series', 7, 16, 60, 7, { s: 50, c: p.accent, a: 'left', w: 700, caps: true, sp: 22 }, ['fade', 300]),
    text('The higher\nway', 7, 25, 70, 38, { s: 200, c: p.text, a: 'left', w: 900, lh: 1 }, ['slide-right', 450, 800]), text('Isaiah 55:8-9', 7, 66, 40, 8, { s: 60, c: p.soft, a: 'left' }, ['fade', 900])]),
  design('sermon-split', 'Two halves', 'sermon', 'teal', 90, (p) => [
    shape('rect', 0, 0, 42, 100, p.accent, undefined, ['wipe-from-left', 0, 800]), icon('scroll-text', 12.2, 34, 32, p.bg, ['fade', 500, 800], 10), text('Week 1', 4, 74, 34, 8, { s: 60, c: p.bg, w: 800 }, ['fade', 700]),
    text('Living by\nthe Word', 47, 26, 48, 34, { s: 150, c: p.text, a: 'left', w: 800, lh: 1.05 }, ['slide-left', 400]), line(47.4, 63, 10, p.accent, 7, ['stretch', 750]), text('Speaker’s name', 47, 66, 46, 8, { s: 58, c: p.soft, a: 'left' }, ['fade', 900])]),
  design('sermon-poster', 'Big word', 'sermon', 'graphite', 150, (p) => [
    text('Hope', 2, 8, 96, 60, { s: 520, c: p.accent, font: POSTER, caps: true, lh: 1 }, ['stamp', 0, 800]), shape('rect', 12, 69, 76, 12, p.bg, { opacity: 90 }, ['split', 600, 600]), text('An anchor for the soul · Hebrews 6:19', 13, 69, 74, 12, { s: 66, c: p.text, w: 600 }, ['fade', 900])]),
  design('sermon-point', 'One main point', 'sermon', 'paper', 160, (p) => [
    shape('ellipse', 6, 26, 27, 48, p.accent, undefined, ['pop', 0, 600]), text('1', 6, 26, 27, 48, { s: 300, c: '#ffffff', w: 900 }, ['fade', 300]), text('Write the main point here', 38, 24, 56, 28, { s: 125, c: p.text, a: 'left', w: 800, v: 'bottom', lh: 1.08 }, ['slide-left', 350]), text('One sentence that explains it, or the verse it comes from.', 38, 55, 54, 22, { s: 66, c: p.soft, a: 'left', v: 'top', lh: 1.35 }, ['fade', 750])]),
  // ---- Bible verses
  design('verse-lamp', 'A light for my path', 'scripture', 'harvest', 'radial', (p) => [
    shape('ellipse', 30.3, -14, 39.4, 70, p.accent, { opacity: 26, blur: 24 }, ['fade', 0, 1400]), shape('candle', 46.2, 9, 7.6, 22, p.accent, undefined, ['fade', 200, 900]), text('Your word is a lamp to my feet,\nand a light for my path.', 8, 36, 84, 32, { s: 118, c: p.text, font: SERIF, lh: 1.25 }, ['words-fade', 400, 1700]), text('Psalm 119:105', 25, 74, 50, 9, { s: 64, c: p.accent, w: 700 }, ['fade', 1500])]),
  design('verse-shepherd', 'Green pastures', 'scripture', 'sage', 180, (p) => [
    shape('hills', -4, 64, 108, 40, p.accent, { opacity: 35 }, ['slide-up', 0, 900]), shape('hills', -10, 76, 124, 34, p.accent, { opacity: 70, flipH: true }, ['slide-up', 150, 900]), text('The Lord is my shepherd;\nI shall not want.', 9, 15, 82, 34, { s: 128, c: p.text, font: BOOK, lh: 1.2 }, ['drift', 350, 1000]), text('Psalm 23:1', 30, 52, 40, 8, { s: 60, c: p.accent, w: 700 }, ['fade', 900])]),
  design('verse-side', 'Verse at the side', 'scripture', 'graphite', 140, (p) => [
    shape('rect', 0, 0, 30, 100, p.accent, undefined, ['wipe-from-top', 0, 700]), text('John\n3:16', 2, 30, 26, 40, { s: 150, c: p.bg, w: 900, lh: 1.05 }, ['fade', 450]), text('For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.', 35, 12, 60, 76, { s: 92, c: p.text, a: 'left', lh: 1.35 }, ['fade', 600, 1000])]),
  design('verse-frame', 'Framed verse', 'scripture', 'blush', 160, (p) => [
    shape('double-frame', 5, 8.9, 90, 82.2, p.accent, { opacity: 80 }, ['zoom', 0, 900]), shape('leaf', 7, 70, 9, 16, p.accent, { opacity: 35 }, ['pop', 500]), shape('leaf', 84, 14, 9, 16, p.accent, { opacity: 35, rotate: 180 }, ['pop', 600]), text('Be still, and know\nthat I am God.', 14, 27, 72, 32, { s: 145, c: p.text, font: BOOK, i: true, lh: 1.15 }, ['blur', 350, 900]), text('Psalm 46:10', 30, 65, 40, 8, { s: 60, c: p.accent, w: 700 }, ['fade', 900])]),
  // ---- Worship lyrics
  design('lyrics-glow', 'Soft light', 'lyrics', 'royal', 'radial', (p) => [
    shape('ellipse', 21.9, 0, 56.2, 100, p.accent, { opacity: 10, blur: 24 }, ['fade', 0, 1500]), text('First line of the song\nSecond line of the song\nThird line of the song\nFourth line of the song', 6, 14, 88, 72, { s: 112, c: p.text, w: 600, lh: 1.45, f: { effect: 'lift' } }, ['fade', 200, 900])]),
  design('lyrics-two', 'Two languages', 'lyrics', 'ocean', 160, (p) => [
    text('First language, line one\nFirst language, line two', 6, 16, 88, 32, { s: 115, c: p.text, w: 700, lh: 1.3 }, ['fade', 0]), line(43, 50, 14, p.accent, 5, ['stretch', 250]), text('Second language, line one\nSecond language, line two', 6, 56, 88, 28, { s: 86, c: p.accent, i: true, lh: 1.35 }, ['fade', 350])]),
  design('lyrics-big', 'Few big words', 'lyrics', 'mono', 180, (p) => [
    text('Holy, holy,\nholy', 3, 12, 94, 66, { s: 280, c: p.text, w: 900, lh: 1.02 }, ['zoom-out', 0, 1000]), text('is the Lord of Hosts · Isaiah 6:3', 15, 82, 70, 9, { s: 60, c: p.soft }, ['fade', 700])]),
  // ---- Announcements
  design('news-photo', 'News with a picture', 'announcements', 'paper', 160, (p) => [
    ...photo(0, 0, 44, 100, p.bg2, p.soft, p.accent), shape('rounded', 48, 12, 18, 7, p.accent, { radius: 50 }, ['pop', 200]), text('This week', 48, 12, 18, 7, { s: 44, c: '#ffffff', w: 700 }, ['fade', 350]),
    text('What is happening', 48, 23, 48, 24, { s: 120, c: p.text, a: 'left', w: 800, lh: 1.05 }, ['slide-up', 300]), text('A sentence or two about it: who it is for and what to bring.', 48, 50, 46, 22, { s: 62, c: p.soft, a: 'left', v: 'top', lh: 1.4 }, ['fade', 550]), icon('calendar-days', 48, 78, 8, p.accent, ['fade', 750]), text('Saturday, 10:00 am', 54, 77.5, 40, 9, { s: 62, c: p.text, a: 'left', w: 700 }, ['fade', 750])]),
  design('news-list', 'Week at a glance', 'announcements', 'forest', 150, (p) => [
    text('This week', 7, 7, 60, 14, { s: 118, c: p.text, a: 'left', w: 800 }, ['fade', 0]),
    ...([['Wed', 'Prayer meeting', '7:00 pm'], ['Fri', 'Youth night', '6:30 pm'], ['Sat', 'Music practice', '4:00 pm'], ['Sun', 'Worship service', '9:00 am']] as const).flatMap(([d, what, when], i) => [
      shape('rounded', 7, 25 + i * 17.2, 86, 14.6, p.bg, { radius: 16, opacity: 70 }, ['slide-right', 150 + i * 120]), shape('rounded', 7, 25 + i * 17.2, 12, 14.6, p.accent, { radius: 16 }, ['fade', 250 + i * 120]), text(d, 7, 25 + i * 17.2, 12, 14.6, { s: 68, c: p.bg, w: 900 }, ['fade', 300 + i * 120]),
      text(what, 22, 25 + i * 17.2, 48, 14.6, { s: 74, c: p.text, a: 'left', w: 600 }, ['fade', 300 + i * 120]), text(when, 68, 25 + i * 17.2, 23, 14.6, { s: 62, c: p.accent, a: 'right', w: 600 }, ['fade', 300 + i * 120])])]),
  design('news-alert', 'Please note', 'announcements', 'noel', 150, (p) => [
    icon('megaphone', 8, 27, 46, p.accent, ['swing', 0, 1000], 10), text('Please note', 38, 22, 56, 9, { s: 66, c: p.accent, a: 'left', w: 700, caps: true, sp: 16 }, ['fade', 250]), text('Next Sunday we meet at 8:00 am', 38, 32, 56, 30, { s: 122, c: p.text, a: 'left', w: 800, lh: 1.1 }, ['slide-left', 350]), text('Same place. Tell a friend!', 38, 66, 56, 9, { s: 64, c: p.soft, a: 'left' }, ['fade', 700])]),
  // ---- Events and conferences
  design('event-conference', 'Three-day conference', 'events', 'electric', 130, (p) => [
    shape('grid', 0, 0, 100, 100, p.accent, { opacity: 8 }, ['fade', 0, 900]), shape('gem', 70, 10, 34, 60, grad(p.accent, p.bg2, 140), { opacity: 55 }, ['whirl', 100, 1300]), text('Annual conference', 7, 15, 60, 8, { s: 56, c: p.accent, a: 'left', w: 700, sp: 10 }, ['fade', 250]),
    text('Rooted', 7, 24, 70, 28, { s: 270, c: p.text, a: 'left', w: 900, lh: 1 }, ['dash', 350, 800]), text('Three days of teaching, prayer and fellowship', 7, 55, 58, 9, { s: 60, c: p.soft, a: 'left' }, ['fade', 800]), shape('rounded', 7, 74, 40, 12, p.accent, { radius: 50 }, ['pop', 900]), text('June 12 to 14', 7, 74, 40, 12, { s: 74, c: p.bg, w: 800 }, ['fade', 1050])]),
  design('event-camp', 'Camp', 'events', 'forest', 180, (p) => [
    shape('moon', 78, 8, 11, 22, p.accent, { opacity: 90 }, ['fade', 0, 900]), shape('hills', -4, 56, 108, 50, p.bg2, undefined, ['slide-up', 0]), shape('tree', 5, 47, 14, 32, p.soft, { opacity: 40 }, ['grow-up', 300]), shape('tree', 15, 54, 11, 26, p.soft, { opacity: 60 }, ['grow-up', 400]), shape('tree', 82, 50, 14, 33, p.soft, { opacity: 45 }, ['grow-up', 500]),
    icon('tent', 45, 63, 18, p.accent, ['pop', 600], 14), text('Church camp', 8, 16, 84, 20, { s: 175, c: p.text, w: 900 }, ['drop', 300, 900]), text('April 20 to 23 · Sign up at the welcome desk', 12, 38, 76, 8, { s: 58, c: p.accent, w: 600 }, ['fade', 800])]),
  design('event-ticket', 'Ticket', 'events', 'berry', 150, (p) => [
    shape('ticket', 9, 24, 82, 52, p.text, { shadow: 16 }, ['roll', 0, 900]), shape('ticket', 9, 24, 22, 52, p.accent, undefined, ['fade', 500]), icon('eighth-notes', 13.8, 39, 22, p.bg2, ['fade', 650], 14), text('Concert evening', 34, 31, 54, 17, { s: 118, c: p.bg, a: 'left', w: 900 }, ['fade', 650]), text('Saturday · 6:00 pm · Everyone is welcome', 34, 50, 54, 8, { s: 50, c: p.bg2, a: 'left' }, ['fade', 800]), text('Free entrance', 34, 61, 40, 8, { s: 58, c: p.bg2, a: 'left', w: 800 }, ['fade', 900])]),
  design('event-party', 'Anniversary', 'events', 'royal', 'radial', (p) => [
    shape('confetti', 0, 0, 100, 100, p.accent, { opacity: 32 }, ['fly-down', 0, 1600]), shape('bunting', 0, 0, 100, 22, p.soft, { opacity: 80 }, ['slide-down', 0, 800]), text('25', 25, 24, 50, 42, { s: 400, c: p.accent, w: 900, lh: 1 }, ['jelly-in', 400, 1000]), text('years of God’s faithfulness', 12, 67, 76, 11, { s: 88, c: p.text, w: 600 }, ['fade', 900]), text('Thanksgiving service · Sunday, 9:00 am', 15, 81, 70, 8, { s: 54, c: p.soft }, ['fade', 1150])]),
  // ---- Offering and giving
  design('offering-seed', 'Cheerful giver', 'offering', 'sage', 150, (p) => [
    shape('scallop', 63, 14, 40.5, 72, p.accent, { opacity: 22 }, ['spin-in', 0, 1200]), icon('sprout', 71.5, 29, 42, p.accent, ['grow-up', 400, 1000], 10), text('Tithes and offerings', 7, 18, 56, 9, { s: 60, c: p.accent, a: 'left', w: 700 }, ['fade', 200]), text('God loves a cheerful giver.', 7, 29, 56, 32, { s: 140, c: p.text, a: 'left', font: SERIF, w: 700, lh: 1.1 }, ['drift', 350]), text('2 Corinthians 9:7', 7, 66, 50, 8, { s: 58, c: p.soft, a: 'left' }, ['fade', 800])]),
  design('offering-scan', 'Scan to give', 'offering', 'paper', 160, (p) => [
    shape('rounded', 58, 14, 34, 60.4, '#ffffff', { radius: 8, shadow: 14 }, ['pop', 0]), icon('qr-code', 65.6, 27.6, 33.4, p.soft, ['fade', 300], 12), { ...box('image', 61, 19.4, 28, 49.8), shape: 'rect', name: 'QR code', fit: 'contain' }, text('Put your QR code here', 58, 77, 34, 7, { s: 44, c: p.soft }, ['fade', 500]),
    text('Scan to give', 7, 24, 48, 28, { s: 160, c: p.text, a: 'left', w: 900, lh: 1.02 }, ['slide-right', 200]), line(7.4, 55, 10, p.accent, 8, ['stretch', 500]), text('Thank you for giving with a willing heart.', 7, 59, 46, 18, { s: 66, c: p.soft, a: 'left', v: 'top', lh: 1.35 }, ['fade', 700])]),
  design('offering-basket', 'First fruits', 'offering', 'harvest', 'radial', (p) => [
    icon('wheat', 4, 30, 34, p.accent, ['drift', 0, 1100], 10, { opacity: 60 }), icon('grape', 77, 30, 34, p.accent, ['drift', 150, 1100], 10, { opacity: 60 }), text('Offering', 20, 26, 60, 24, { s: 200, c: p.text, font: BOOK, w: 700 }, ['fade', 300]), text('Honour the Lord with thy substance,\nand with the firstfruits of all thine increase.', 17, 54, 66, 16, { s: 60, c: p.soft, lh: 1.35 }, ['fade', 650]), text('Proverbs 3:9', 30, 73, 40, 8, { s: 54, c: p.accent, w: 700 }, ['fade', 900])]),
  // ---- Welcome
  design('welcome-badge', 'We are glad you came', 'welcome', 'teal', 'radial', (p) => [
    shape('scallop', 28.6, 12, 42.8, 76, p.accent, undefined, ['spin-in', 0, 1000]), text('Welcome', 29, 36, 42, 16, { s: 130, c: p.bg, w: 900 }, ['fade', 500]), text('We are glad\nyou came', 32, 52, 36, 16, { s: 58, c: p.bg, w: 600, lh: 1.25 }, ['fade', 700])]),
  design('welcome-photo', 'Picture behind', 'welcome', 'graphite', 180, (p) => [
    ...photo(0, 0, 100, 68, p.bg2, p.soft, p.accent), shape('rect', 0, 60, 100, 40, p.bg, undefined, ['slide-up', 200, 700]), shape('rect', 0, 60, 100, 1.2, p.accent, undefined, ['split', 500]), text('Welcome to church', 7, 65, 86, 17, { s: 140, c: p.text, a: 'left', w: 800 }, ['slide-up', 450]), text('Find a seat, say hello to someone new', 7, 82, 86, 9, { s: 62, c: p.soft, a: 'left' }, ['fade', 750])]),
  design('welcome-steps', 'First time here?', 'welcome', 'mint', 160, (p) => [
    text('First time here?', 7, 9, 86, 17, { s: 135, c: p.text, w: 800 }, ['fade', 0]),
    ...([['map-pin', 'Find us', 'The welcome desk is by the door'], ['coffee', 'Have coffee', 'Free, before and after the service'], ['handshake', 'Meet someone', 'Ask anyone with a name badge']] as const).flatMap(([ic, a, b], i) => [
      shape('rounded', 7 + i * 29.7, 33, 26.6, 54, '#ffffff', { radius: 9, shadow: 10 }, ['slide-up', 150 + i * 150]), shape('ellipse', 14.7 + i * 29.7, 38, 11.2, 20, p.bg2, undefined, ['pop', 300 + i * 150]), icon(ic, 17.2 + i * 29.7, 42.4, 11, p.accent, ['fade', 400 + i * 150]), text(a, 8 + i * 29.7, 60, 24.6, 9, { s: 66, c: p.text, w: 800 }, ['fade', 400 + i * 150]), text(b, 9 + i * 29.7, 69, 22.6, 15, { s: 46, c: p.soft, v: 'top', lh: 1.3 }, ['fade', 450 + i * 150])])]),
  // ---- Countdown backgrounds: the middle stays free for the clock
  design('count-sunrise', 'Sunrise', 'countdown', 'dawn', 180, (p) => [
    shape('sunrise', 0, 46, 100, 58, p.accent, { opacity: 24 }, ['grow-up', 0, 1400]), text('The service begins in', 15, 10, 70, 10, { s: 72, c: p.text, w: 600 }, ['fade', 300]), text('Good morning, church!', 15, 85, 70, 9, { s: 62, c: p.text }, ['fade', 700])]),
  design('count-bars', 'Sound check', 'countdown', 'electric', 'radial', (p) => [
    shape('bars', 2, 66, 96, 34, p.accent, { opacity: 30 }, ['grow-up', 0, 900]), text('Starting soon', 12, 8, 76, 14, { s: 115, c: p.text, w: 900, f: { effect: 'glow', effectColor: p.accent } }, ['fade', 300])]),
  design('count-scallop', 'Medallion', 'countdown', 'forest', 'radial', (p) => [
    shape('scallop', 26.4, 8, 47.2, 84, p.bg, { opacity: 85, borderW: 5, borderColor: p.accent }, ['zoom', 0, 900]), text('We begin in', 34, 19, 32, 8, { s: 58, c: p.accent, w: 600 }, ['fade', 500]), text('Come and worship', 33, 74, 34, 7, { s: 48, c: p.soft }, ['fade', 700])]),
  // ---- Prayer and closing
  design('prayer-moment', 'Quiet moment', 'prayer', 'winter', 'radial', (p) => [
    shape('target', 27.5, 10, 45, 80, p.accent, { opacity: 16 }, ['iris', 0, 1800]), text('Be quiet\nbefore God', 12, 26, 76, 40, { s: 185, c: p.text, font: SERIF, lh: 1.08 }, ['drift', 300, 1300]), text('A minute of silent prayer', 25, 72, 50, 8, { s: 58, c: p.accent }, ['fade', 1100])]),
  design('prayer-steps', 'Four ways to pray', 'prayer', 'lilac', 160, (p) => [
    text('Let us pray', 7, 8, 86, 16, { s: 130, c: p.text, font: SERIF, w: 700 }, ['fade', 0]),
    ...([['Praise', 'who God is'], ['Confess', 'what we did'], ['Thank', 'for his gifts'], ['Ask', 'for our needs']] as const).flatMap(([a, b], i) => [
      shape('scallop', 7.6 + i * 22, 32, 18.6, 33, p.accent, { opacity: 90 }, ['jelly-in', 150 + i * 160]), text(String(i + 1), 7.6 + i * 22, 32, 18.6, 33, { s: 170, c: '#ffffff', w: 900 }, ['fade', 300 + i * 160]), text(a, 6 + i * 22, 68, 21.8, 9, { s: 76, c: p.text, w: 800 }, ['fade', 350 + i * 160]), text(b, 6 + i * 22, 77, 21.8, 7, { s: 50, c: p.soft }, ['fade', 400 + i * 160])])]),
  design('closing-next', 'See you next Sunday', 'prayer', 'easter', 150, (p) => [
    shape('sun', 66, -14, 45, 80, p.accent, { opacity: 25 }, ['spin-in', 0, 1300]), text('Thank you\nfor coming', 7, 22, 70, 36, { s: 180, c: p.text, a: 'left', w: 900, lh: 1.02 }, ['slide-up', 200]), line(7.4, 62, 12, p.accent, 8, ['stretch', 600]), text('See you next Sunday at 9:00 am', 7, 66, 70, 9, { s: 72, c: p.soft, a: 'left' }, ['fade', 800])]),
  // ---- Christmas
  design('christmas-star', 'The star', 'christmas', 'midnight', 180, (p) => [
    shape('star4', 41.6, 2, 16.8, 34, p.accent, { glow: 24, glowColor: p.accent }, ['shine-in', 0, 1300]), shape('hills', -4, 78, 108, 26, p.bg, undefined, ['slide-up', 0]), text('Unto you is born', 10, 38, 80, 16, { s: 125, c: p.text, font: BOOK, i: true }, ['drift', 500, 900]), text('this day … a Saviour, which is Christ the Lord', 10, 54, 80, 10, { s: 76, c: p.accent, font: BOOK }, ['fade', 900]), text('Luke 2:11', 30, 66, 40, 7, { s: 52, c: p.soft }, ['fade', 1200])]),
  design('christmas-red', 'Merry Christmas', 'christmas', 'noel', 'radial', (p) => [
    ...([[5, 6, 15], [84, 10, 12], [14, 72, 11], [78, 66, 18], [46, 4, 9], [48, 84, 9]] as const).map(([x, y, h], i) => icon('snowflake', x, y, h, p.text, ['drift', i * 120, 1200], 10, { opacity: 45 })), text('Merry', 15, 20, 70, 20, { s: 165, c: p.accent, font: BOOK, i: true }, ['fade', 300]), text('Christmas', 8, 38, 84, 26, { s: 240, c: p.text, font: SERIF, w: 700 }, ['drift', 450, 900]), text('Joy to the world, the Lord is come!', 15, 69, 70, 8, { s: 62, c: p.soft }, ['fade', 1000])]),
  design('christmas-service', 'Christmas Eve service', 'christmas', 'forest', 150, (p) => [
    shape('double-frame', 4, 7, 92, 86, p.accent, { opacity: 75 }, ['zoom', 0, 900]), icon('tree-pine', 9, 28, 44, p.accent, ['grow-up', 250, 900], 9), text('Christmas Eve', 37, 22, 56, 22, { s: 145, c: p.text, a: 'left', font: SERIF, w: 700 }, ['slide-left', 400]), text('Candlelight service', 37, 44, 56, 10, { s: 78, c: p.accent, a: 'left', font: SERIF, i: true }, ['fade', 700]), text('December 24 · 6:00 pm\nBring your family and friends', 37, 57, 54, 18, { s: 60, c: p.soft, a: 'left', lh: 1.4, v: 'top' }, ['fade', 900])]),
  design('christmas-name', 'His name', 'christmas', 'winter', 'radial', (p) => [
    text('For a child is born to us', 12, 10, 76, 9, { s: 66, c: p.accent, i: true, font: SERIF }, ['fade', 0]), ...['Wonderful Counselor', 'Mighty God', 'Everlasting Father', 'Prince of Peace'].map((t, i) => text(t, 8, 23 + i * 14.5, 84, 13.5, { s: 124, c: p.text, font: SERIF, w: 700 }, ['zoom-out', 300 + i * 350, 800])), text('Isaiah 9:6', 30, 85, 40, 7, { s: 54, c: p.soft }, ['fade', 1900])]),
  // ---- Easter
  design('easter-risen', 'He is risen', 'easter', 'easter', 'radial', (p) => [
    shape('rays', 6, -28, 88, 156, p.accent, { opacity: 12 }, ['spin-in', 0, 1800]), shape('cross', 45.4, 7, 9.2, 26, p.accent, undefined, ['grow-up', 300, 900]), text('He is risen!', 5, 36, 90, 26, { s: 235, c: p.text, font: SERIF, w: 700 }, ['shine-in', 500, 1100]), text('He is not here, for he has risen, just like he said.', 12, 65, 76, 9, { s: 62, c: p.soft }, ['fade', 1000]), text('Matthew 28:6', 30, 76, 40, 7, { s: 54, c: p.accent, w: 700 }, ['fade', 1200])]),
  design('easter-tomb', 'The empty tomb', 'easter', 'dawn', 180, (p) => [
    shape('hills', -4, 52, 108, 54, p.bg, { opacity: 85 }, ['slide-up', 0]), shape('arch', 61, 47, 21, 42, p.accent, { glow: 30, glowColor: p.accent }, ['shine-in', 400, 1300]), shape('ellipse', 83, 58, 17.4, 31, p.bg2, { borderW: 4, borderColor: p.bg }, ['slide-right', 300, 1200]), text('Death has\nlost', 7, 15, 60, 36, { s: 180, c: p.text, a: 'left', w: 900, lh: 1 }, ['slide-up', 300]), text('Death, where is your sting? · 1 Corinthians 15:55', 7, 88, 80, 7, { s: 52, c: p.soft, a: 'left' }, ['fade', 900])]),
  design('easter-friday', 'Good Friday', 'easter', 'wine', 'radial', (p) => [
    shape('cross', 43.5, 6, 13, 42, p.accent, { opacity: 90 }, ['fade', 0, 1500]), shape('cross', 28.5, 20, 8, 27, p.soft, { opacity: 45 }, ['fade', 300, 1500]), shape('cross', 63.5, 20, 8, 27, p.soft, { opacity: 45 }, ['fade', 300, 1500]), shape('hills', -4, 44, 108, 60, p.bg, undefined, ['slide-up', 0]), text('Good Friday', 10, 58, 80, 18, { s: 170, c: p.text, font: BOOK }, ['fade', 600, 1100]), text('It is finished. · John 19:30', 20, 77, 60, 8, { s: 58, c: p.accent, i: true, font: BOOK }, ['fade', 1100])]),
  design('easter-sunday', 'Resurrection Sunday', 'easter', 'sage', 160, (p) => [
    ...([[4, 58, 27, 48], [16, 74, 18, 32], [79, 62, 25, 44], [70, 78, 17, 30]] as const).map(([x, y, w, h], i) => shape('flower', x, y, w, h, i % 2 ? p.accent : '#ffffff', { opacity: i % 2 ? 45 : 85 }, ['spin-in', i * 150, 900])), text('Resurrection', 8, 14, 84, 20, { s: 190, c: p.text, font: SERIF, w: 700 }, ['drift', 200, 900]), text('Sunday', 15, 33, 70, 16, { s: 140, c: p.accent, font: SERIF, i: true }, ['drift', 400, 900]), text('Celebrate with us at 6:00 and 9:00 am', 18, 53, 64, 8, { s: 58, c: p.soft }, ['fade', 900])]),
  // ---- Baptism and communion
  design('communion-table', 'The Lord’s Supper', 'sacraments', 'wine', 160, (p) => [
    shape('cup', 9, 24, 19, 50, p.accent, undefined, ['grow-up', 0, 900]), icon('wheat', 24, 40, 34, p.soft, ['fade', 400, 900], 11), text('The Lord’s\nSupper', 47, 20, 48, 36, { s: 155, c: p.text, a: 'left', font: BOOK, w: 700, lh: 1.05 }, ['drift', 250]), line(47.4, 59, 12, p.accent, 6, ['stretch', 650]), text('Do this in memory of me.\nLuke 22:19', 47, 63, 48, 18, { s: 62, c: p.soft, a: 'left', font: BOOK, i: true, lh: 1.4, v: 'top' }, ['fade', 850])]),
  design('communion-quiet', 'Come to the table', 'sacraments', 'linen', 'radial', (p) => [
    icon('grape', 44.4, 8, 20, p.accent, ['fade', 0, 900], 12), text('Come to the table', 7, 33, 86, 20, { s: 165, c: p.text, font: SERIF }, ['blur', 250, 1000]), shape('divider', 34, 56, 32, 5, p.accent, undefined, ['stretch', 700]), text('Please hold the bread and the cup until everyone is served.', 18, 65, 64, 16, { s: 62, c: p.soft, lh: 1.4 }, ['fade', 900])]),
  design('baptism-water', 'Baptism', 'sacraments', 'ocean', 180, (p) => [
    shape('waves', -4, 67, 108, 38, p.accent, { opacity: 40 }, ['slide-up', 0, 1100]), shape('drop', 44.6, 8, 10.8, 24, p.accent, { opacity: 90 }, ['drop', 200, 1000]), text('Baptism', 10, 33, 80, 22, { s: 205, c: p.text, w: 800 }, ['fade', 500]), text('Buried with him, raised with him', 15, 55, 70, 8, { s: 60, c: p.soft }, ['fade', 800])]),
  design('baptism-names', 'Being baptized today', 'sacraments', 'sky', 160, (p) => [
    ...photo(6, 17, 30, 62, p.bg2, p.soft, p.accent), text('Being baptized today', 41, 17, 54, 9, { s: 60, c: p.accent, a: 'left', w: 700 }, ['fade', 150]), text('Name of the person', 41, 27, 54, 24, { s: 130, c: p.text, a: 'left', w: 800, lh: 1.05 }, ['slide-left', 300]), text('A few words of their testimony, in their own voice.', 41, 54, 52, 24, { s: 66, c: p.soft, a: 'left', v: 'top', lh: 1.4 }, ['fade', 650]), shape('waves', 0, 87, 100, 15, p.accent, { opacity: 35 }, ['slide-up', 200])]),
  // ---- Children and youth
  design('kids-sunday', 'Sunday school', 'youth', 'sky', 150, (p) => [
    shape('rainbow', 16, 7, 68, 56, grad('#e2703a', '#f2b84b', 90), { opacity: 85 }, ['grow-up', 0, 900]), shape('cloud', 6, 42, 29, 31, '#ffffff', undefined, ['jelly-in', 300, 800]), shape('cloud', 65, 42, 29, 31, '#ffffff', undefined, ['jelly-in', 400, 800]), text('Sunday school', 10, 71, 80, 18, { s: 150, c: p.text, font: HAND, w: 700 }, ['letters', 500, 1100]), text('Children may go to their classes now', 22, 89, 56, 7, { s: 54, c: p.text }, ['fade', 1200])]),
  design('youth-night', 'Paint stroke', 'youth', 'electric', 135, (p) => [
    shape('brush', 8, 22, 84, 46, grad(p.accent, '#ff4fd8', 100), undefined, ['wipe-from-left', 0, 700]), text('Youth night', 8, 24, 84, 40, { s: 235, c: p.bg, font: POSTER, caps: true }, ['stamp', 450, 700]), text('Fridays at 6:30 · Games, music, the Word', 12, 74, 76, 9, { s: 66, c: p.text, w: 600 }, ['fade', 900])]),
  design('kids-verse', 'Memory verse', 'youth', 'teal', 150, (p) => [
    shape('bubble', 8, 7, 84, 72, '#ffffff', { shadow: 14 }, ['jelly-in', 0, 800]), text('Memory verse', 20, 14, 60, 8, { s: 58, c: '#c2543a', w: 800, font: HAND }, ['fade', 350]), text('I can do all things through\nChrist, who strengthens me.', 14, 24, 72, 28, { s: 86, c: p.bg, font: HAND, w: 700, lh: 1.3 }, ['words', 450, 1500]), text('Philippians 4:13', 44, 85, 48, 8, { s: 64, c: p.accent, a: 'right', w: 700 }, ['fade', 1300])]),
  design('kids-check', 'Picking up children', 'youth', 'mint', 160, (p) => [
    icon('baby', 9, 28, 42, p.accent, ['jelly-in', 0, 800], 11), text('Parents, please come to the children’s room', 38, 18, 56, 40, { s: 118, c: p.text, a: 'left', w: 800, lh: 1.12 }, ['slide-left', 200]), shape('rounded', 38, 64, 30, 16, p.accent, { radius: 20 }, ['pop', 500]), text('No. 27', 38, 64, 30, 16, { s: 105, c: '#ffffff', w: 900 }, ['fade', 650])]),
  // ---- General
  design('general-agenda', 'Order of service', 'general', 'paper', 160, (p) => [
    shape('rect', 0, 0, 2.2, 100, p.accent, undefined, ['wipe-from-top', 0]), text('Order of service', 7, 8, 80, 15, { s: 120, c: p.text, a: 'left', w: 800 }, ['fade', 100]), text('Welcome\nWorship\nPrayer\nMessage\nOffering\nClosing', 7, 27, 80, 65, { s: 80, c: p.text, a: 'left', v: 'top', lh: 1.75, f: { list: 'number' } }, ['wipe-from-top', 300, 1400])]),
  design('general-compare', 'Side by side', 'general', 'graphite', 150, (p) => [
    text('Then and now', 7, 8, 86, 15, { s: 118, c: p.text, w: 800 }, ['fade', 0]), shape('rounded', 7, 29, 41, 58, p.bg, { radius: 7, opacity: 75 }, ['slide-right', 150]), shape('rounded', 52, 29, 41, 58, p.accent, { radius: 7 }, ['slide-left', 250]),
    text('Before', 10, 33, 35, 10, { s: 82, c: p.accent, w: 800 }, ['fade', 400]), text('Write a few short points about how it was.', 11, 46, 33, 36, { s: 64, c: p.text, v: 'top', lh: 1.45 }, ['fade', 500]), text('After', 55, 33, 35, 10, { s: 82, c: p.bg, w: 800 }, ['fade', 500]), text('Write a few short points about how it is.', 56, 46, 33, 36, { s: 64, c: p.bg, v: 'top', lh: 1.45 }, ['fade', 600])]),
  design('general-number', 'One big number', 'general', 'teal', 150, (p) => [
    text('120', 5, 14, 90, 48, { s: 480, c: p.accent, w: 900, lh: 1 }, ['zoom-out', 0, 900]), text('people were served this month', 12, 64, 76, 12, { s: 92, c: p.text, w: 600 }, ['fade', 500]), text('Thank you for every hour you gave', 18, 79, 64, 8, { s: 58, c: p.soft }, ['fade', 800])]),
  design('general-team', 'Meet the team', 'general', 'blush', 160, (p) => [
    text('Meet the team', 7, 7, 86, 16, { s: 128, c: p.text, w: 800 }, ['fade', 0]), ...[0, 1, 2].flatMap((i) => [
      shape('ellipse', 11.5 + i * 28, 30, 21, 37.3, p.accent, { opacity: 25 }, ['pop', 150 + i * 150]), icon('user', 18 + i * 28, 41.4, 14.2, p.accent, ['fade', 300 + i * 150]), { ...box('image', 11.5 + i * 28, 30, 21, 37.3), shape: 'ellipse' as const, name: 'Picture', ...an(['pop', 150 + i * 150]) },
      text('Name', 8 + i * 28, 70, 28, 9, { s: 74, c: p.text, w: 800 }, ['fade', 350 + i * 150]), text('What they do', 8 + i * 28, 79, 28, 7, { s: 50, c: p.soft }, ['fade', 400 + i * 150])])])
]

const GOLD = '#f2b84b', GREEN = '#19c98a', NAVY = '#0b1530', RED = '#a83246', CARD = '#ffffff', INK = '#1c2030', GREY = '#5b6478'
export const MORE_COMBOS: Combo[] = [
  combo('head-side', 'Bar at the side', 'Headings', [shape('rect', 12, 34, 1.2, 28, GREEN), text('The heading', 15, 33, 72, 18, { s: 155, a: 'left', w: 800 }), text('And a line below it', 15, 51, 72, 11, { s: 72, a: 'left', c: '#c9d2e6' })]),
  combo('head-poster', 'Poster word', 'Headings', [text('Rejoice', 12, 32, 76, 36, { s: 330, font: POSTER, caps: true, f: { effect: 'block', effectColor: RED } })]),
  combo('head-sticker', 'Sticker', 'Headings', [text('Good news!', 14, 38, 72, 24, { s: 190, c: NAVY, w: 900, f: { effect: 'sticker', effectColor: CARD } })]),
  combo('head-glow', 'Glowing', 'Headings', [text('Light of the world', 8, 38, 84, 24, { s: 170, w: 700, f: { effect: 'glow', effectColor: '#4a8dff' } })]),
  combo('head-brush', 'On a brush stroke', 'Headings', [shape('brush', 20, 36, 60, 28, GOLD), text('By grace', 20, 36, 60, 26, { s: 160, c: NAVY, font: HAND, w: 700 })]),
  combo('head-number', 'Number and heading', 'Headings', [text('1', 10, 30, 16, 40, { s: 340, c: GOLD, w: 900, lh: 1 }), text('The first point', 28, 34, 64, 18, { s: 135, a: 'left', w: 800 }), text('What it means for us', 28, 53, 64, 10, { s: 68, a: 'left', c: '#c9d2e6' })]),
  combo('head-lines', 'Between two lines', 'Headings', [line(25, 35, 50, GOLD, 4), text('Together', 20, 38, 60, 22, { s: 170, font: SERIF }), line(25, 61, 50, GOLD, 4)]),
  combo('head-ring', 'In a circle', 'Headings', [shape('ring', 32, 18, 36, 64, GOLD), text('He is\nable', 36, 32, 28, 36, { s: 150, w: 800, lh: 1.05 })]),

  combo('block-quote', 'Quote card', 'Content blocks', [shape('rounded', 14, 22, 72, 56, CARD, { radius: 6, shadow: 14 }), text('“', 17, 24, 12, 24, { s: 300, c: GOLD, font: SERIF, lh: 1, a: 'left', v: 'top' }), text('Write the words worth remembering here.', 26, 30, 54, 28, { s: 92, c: INK, a: 'left', w: 600, lh: 1.25 }), text('Name of the speaker', 26, 63, 54, 8, { s: 56, c: GREY, a: 'left' })]),
  combo('block-steps', 'Three steps', 'Content blocks', [line(20, 38.5, 60, '#8b94a9', 4), ...[0, 1, 2].flatMap((i) => [shape('ellipse', 14.4 + i * 30, 30.4, 11.2, 20, GREEN), text(String(i + 1), 14.4 + i * 30, 30.4, 11.2, 20, { s: 110, c: NAVY, w: 900 }), text(['First', 'Then', 'Last'][i], 8 + i * 30, 54, 24, 10, { s: 72, w: 700 })])]),
  combo('block-list', 'List with ticks', 'Content blocks', [0, 1, 2].flatMap((i) => [icon('circle-check', 16, 28 + i * 16, 11, GREEN), text(['The first point', 'The second point', 'The third point'][i], 25, 27 + i * 16, 62, 13, { s: 84, a: 'left', w: 600 })])),
  combo('block-contact', 'Contact lines', 'Content blocks', ([['phone', '0900 000 0000'], ['mail', 'hello@church.org'], ['globe', 'www.church.org']] as const).flatMap(([ic, t], i) => [shape('ellipse', 20, 26 + i * 17, 7.9, 14, GOLD), icon(ic, 21.7, 29 + i * 17, 8, NAVY), text(t, 31, 26 + i * 17, 55, 14, { s: 76, a: 'left' })])),
  combo('block-time', 'Time and place', 'Content blocks', [shape('rounded', 12, 36, 76, 28, NAVY, { radius: 14, opacity: 88 }), icon('clock', 17, 42, 16, GOLD), text('9:00 am', 28, 40, 24, 20, { s: 92, a: 'left', w: 800 }), icon('map-pin', 53, 42, 16, GOLD), text('Main hall', 64, 40, 23, 20, { s: 80, a: 'left', w: 600 })]),
  combo('block-qr', 'QR code card', 'Content blocks', [shape('rounded', 35, 16, 30, 68, CARD, { radius: 7, shadow: 14 }), icon('qr-code', 42, 28, 28.4, '#aab2c2'), { ...box('image', 38, 21, 24, 42.7), shape: 'rect', name: 'QR code', fit: 'contain' }, text('Scan me', 36, 67, 28, 11, { s: 78, c: INK, w: 800 })]),
  combo('block-numbers', 'Three numbers', 'Content blocks', [0, 1, 2].flatMap((i) => [text(['12', '48', '300'][i], 8 + i * 29, 30, 26, 24, { s: 220, c: GOLD, w: 900, lh: 1 }), text(['churches', 'volunteers', 'families'][i], 8 + i * 29, 55, 26, 9, { s: 62, c: '#c9d2e6' })])),
  combo('block-verse', 'Verse strip', 'Content blocks', [shape('rect', 0, 72, 100, 20, NAVY, { opacity: 85 }), shape('rect', 0, 72, 1.6, 20, GOLD), text('In the beginning, God created the heavens and the earth.', 5, 73, 90, 11, { s: 70, a: 'left', w: 600 }), text('Genesis 1:1', 5, 83, 60, 7, { s: 48, a: 'left', c: GOLD })]),
  combo('block-progress', 'Goal bar', 'Content blocks', [text('Building fund', 15, 33, 46, 10, { s: 74, a: 'left', w: 700 }), text('65 %', 61, 33, 24, 10, { s: 80, a: 'right', c: GOLD, w: 900 }), shape('rounded', 15, 46, 70, 7, '#ffffff', { radius: 50, opacity: 25 }), shape('rounded', 15, 46, 45.5, 7, GOLD, { radius: 50 })]),

  combo('deco-bunting', 'Bunting', 'Decorations', [shape('bunting', 0, 0, 100, 24, GOLD)]),
  combo('deco-confetti', 'Confetti', 'Decorations', [shape('confetti', 0, 0, 100, 100, GOLD, { opacity: 80 }), shape('confetti', 0, 0, 100, 100, GREEN, { opacity: 80, flipH: true })]),
  combo('deco-waves', 'Waves below', 'Decorations', [shape('wave', -4, 74, 108, 32, '#0b6e86', { opacity: 70 }), shape('wave', -14, 82, 128, 26, '#67e3d3', { opacity: 45 })]),
  combo('deco-hills', 'Hills below', 'Decorations', [shape('hills', -4, 66, 108, 40, '#2f5a3a'), shape('hills', -8, 78, 120, 30, '#5f8f4e', { flipH: true })]),
  combo('deco-sunrise', 'Sunrise below', 'Decorations', [shape('sunrise', 15, 46, 70, 58, GOLD, { opacity: 45 })]),
  combo('deco-stars', 'Small stars', 'Decorations', ([[8, 12, 9], [20, 30, 5], [83, 9, 7], [91, 27, 10], [72, 20, 4], [6, 74, 6], [88, 72, 8], [78, 86, 5], [30, 8, 4]] as const).map(([x, y, h]) => shape('star4', x, y, Math.round(h * 5.625) / 10, h, GOLD))),
  combo('deco-flowers', 'Flowers', 'Decorations', [shape('flower', 3, 66, 16.9, 30, '#f3b8c6'), shape('flower', 15, 78, 11.2, 20, CARD), shape('flower', -3, 58, 9, 16, GOLD)]),
  combo('deco-frame', 'Double frame', 'Decorations', [shape('double-frame', 3, 5.3, 94, 89.4, GOLD)]),
  combo('deco-panel', 'Panel for words', 'Decorations', [shape('rounded', 10, 18, 80, 64, NAVY, { radius: 6, opacity: 70, borderW: 2, borderColor: GOLD })]),

  combo('label-tag', 'Tag', 'Labels', [shape('tag', 36, 42, 28, 16, GOLD), text('Today', 43, 42, 20, 16, { s: 84, c: NAVY, w: 900 })]),
  combo('label-ticket', 'Ticket', 'Labels', [shape('ticket', 32, 38, 36, 24, CARD), text('Admit one', 35, 41, 30, 11, { s: 80, c: INK, w: 900 }), text('Friday, 7:00 pm', 35, 51, 30, 7, { s: 50, c: GREY })]),
  combo('label-banner', 'Banner', 'Labels', [shape('banner', 24, 40, 52, 20, RED), text('Welcome home', 30, 40, 40, 16, { s: 88, w: 800 })]),
  combo('label-callout', 'Callout', 'Labels', [shape('callout', 32, 34, 36, 26, CARD), text('Look here!', 33, 34, 34, 21, { s: 88, c: INK, w: 800 })]),
  combo('label-shout', 'Shout', 'Labels', [shape('shout', 32, 28, 36, 44, GOLD), text('New!', 36, 32, 28, 34, { s: 150, c: NAVY, w: 900 })]),
  combo('label-live', 'Live', 'Labels', [shape('rounded', 41, 45, 18, 10, '#d8232f', { radius: 22 }), shape('ellipse', 43, 48, 2.3, 4, CARD), text('Live', 46, 45, 12, 10, { s: 68, w: 900, caps: true })]),
  combo('label-name', 'Name strip', 'Labels', [shape('rect', 6, 74, 46, 11, GOLD), shape('rect', 6, 85, 46, 7, NAVY), text('Speaker name', 8, 74, 42, 11, { s: 80, c: NAVY, a: 'left', w: 800 }), text('What they do', 8, 85, 42, 7, { s: 48, a: 'left' })]),
  combo('label-stamp', 'Seal', 'Labels', [shape('scallop', 40, 32, 20.3, 36, GREEN), shape('ellipse', 42, 35.5, 16.3, 29, NAVY), text('Est.\n1998', 42, 35.5, 16.3, 29, { s: 74, w: 800, lh: 1.1 })]),

  combo('photo-arches', 'Three arches', 'Photo layouts', [frame('arch', 7, 14, 26, 74), frame('arch', 37, 6, 26, 82), frame('arch', 67, 14, 26, 74)]),
  combo('photo-row', 'Four in a row', 'Photo layouts', [0, 1, 2, 3].map((i) => ({ ...frame('rounded', 4 + i * 23.4, 24, 21.8, 52), fx: { radius: 10, even: true } }))),
  combo('photo-mosaic', 'Mosaic', 'Photo layouts', [frame('rect', 0, 0, 33, 60), frame('rect', 0, 61.3, 33, 38.7), frame('rect', 33.7, 0, 32.6, 38.7), frame('rect', 33.7, 40, 32.6, 60), frame('rect', 67, 0, 33, 60), frame('rect', 67, 61.3, 33, 38.7)]),
  combo('photo-strip', 'One wide, three below', 'Photo layouts', [frame('rect', 0, 0, 100, 62), frame('rect', 0, 63.3, 32.9, 36.7), frame('rect', 33.6, 63.3, 32.8, 36.7), frame('rect', 67.1, 63.3, 32.9, 36.7)]),
  combo('photo-polaroid', 'Instant pictures', 'Photo layouts', ([[14, 18, -6], [38, 24, 3], [62, 16, 7]] as const).flatMap(([x, y, r]) => [{ ...shape('rect', x, y, 25, 56, CARD, { rotate: r, shadow: 14 }) }, { ...frame('rect', x + 1.4, y + 2.5, 22.2, 43), fx: { rotate: r } }])),
  combo('photo-slants', 'Slanted strips', 'Photo layouts', [frame('parallelogram', 2, 10, 36, 80), frame('parallelogram', 32, 10, 36, 80), frame('parallelogram', 62, 10, 36, 80)]),
  combo('photo-badge', 'Round picture with a ring', 'Photo layouts', [shape('scallop', 31.4, 17, 37.2, 66, GOLD), frame('ellipse', 34, 21.6, 32, 56.8)])
]
