import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildEncoderArgs, DEFAULT_STREAM, noFpsMode } from '../src/shared/stream'

describe('round 89: streaming with ffmpeg 8 (no -vsync any more)', () => {
  it('the encoder uses -fps_mode, never the removed -vsync, for every encoder', () => {
    for (const encoder of ['libx264', 'h264_nvenc', 'h264_qsv', 'h264_amf'] as const) {
      const a = buildEncoderArgs({ ...DEFAULT_STREAM, encoder }, 'win32')
      expect(a).not.toContain('-vsync')
      expect(a[a.indexOf('-fps_mode') + 1]).toBe('cfr')
    }
    // ffmpeg older than 5.1 has only -vsync: used after such an ffmpeg refused -fps_mode.
    const old = buildEncoderArgs(DEFAULT_STREAM, 'win32', { legacyVsync: true })
    expect(old).not.toContain('-fps_mode')
    expect(old[old.indexOf('-vsync') + 1]).toBe('cfr')
  })
  it('recognises an old ffmpeg refusing -fps_mode, and not ffmpeg 8 refusing -vsync', () => {
    expect(noFpsMode("Unrecognized option 'fps_mode'.\nError splitting the argument list: Option not found")).toBe(true)
    expect(noFpsMode("Unrecognized option 'vsync'.\nError splitting the argument list: Option not found")).toBe(false)
  })
  it('the controller retries once with -vsync for an old ffmpeg (no count towards the 3 failed starts)', () => {
    const src = readFileSync(join(__dirname, '../src/main/streamController.ts'), 'utf8')
    expect(src).toMatch(/if \(!this\.legacyVsync && noFpsMode\(this\.encTail\)\) \{\s*this\.legacyVsync = true[\s\S]{0,160}this\.startEncoder\(\); return/)
    expect(src).toContain('legacyVsync: this.legacyVsync')
  })
})
