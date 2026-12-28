import type { Dict } from './en'
export const zh: Dict = {
  'nav.songs': '诗歌', 'nav.scratch': '临时幻灯片', 'nav.playlists': '敬拜流程', 'nav.presentations': '演示文稿', 'nav.bible': '圣经',
  'nav.media': '媒体库', 'nav.images': '图片', 'nav.videos': '视频', 'nav.audio': '音频', 'nav.backgrounds': '背景', 'nav.announcements': '通知',
  'nav.themes': '主题和模板', 'nav.show': '计时器、消息、舞台', 'nav.control': '宏、音频、直播', 'nav.recent': '最近使用',
  'top.saved': '所有更改已保存', 'top.saving': '正在保存…', 'top.saveFailed': '保存失败', 'top.undo': '撤销', 'top.redo': '重做',
  'top.transfer': '导入和导出', 'top.rehearsal': '彩排', 'top.rehearsalOn': '彩排已开启 — 退出', 'top.audienceOff': '观众屏幕已关闭',
  'top.audienceOn': '观众：{name}', 'top.audienceWindow': '观众：窗口（单显示器）', 'top.open': '打开', 'top.close': '关闭',
  'top.exitFullscreen': '退出全屏', 'top.returnFullscreen': '返回全屏', 'top.stageOff': '舞台屏幕已关闭 — 打开',
  'top.stageOn': '舞台：{name} — 关闭', 'top.stageFull': '舞台全屏', 'top.stageExitFull': '退出舞台全屏',
  'top.settings': '设置', 'top.help': '帮助和快捷键', 'top.helpHere': '此屏幕的帮助',
  'top.windowWord': '窗口',
  'live.clear': '输出已清空', 'live.black': '黑屏', 'live.test': '测试图案', 'live.frozen': '已冻结', 'live.live': '直播中',
  'ctl.previous': '上一页', 'ctl.next': '下一页', 'ctl.item': '项目', 'ctl.goLive': '上屏', 'ctl.endLive': '结束直播', 'ctl.show': '显示', 'ctl.cut': '直接切换', 'ctl.clearText': '隐藏文字',
  'ctl.clearBackground': '清除背景', 'ctl.clearAll': '全部清除', 'ctl.freeze': '冻结', 'ctl.unfreeze': '取消冻结', 'ctl.zoomIn': '放大', 'ctl.zoomOut': '缩小',
  'ctl.resetZoom': '重置', 'ctl.transition': '转场', 'ctl.black': '黑屏', 'ctl.blackOn': '黑屏已开启',
  'ctl.onAir': '正在上屏：第 {n} 张，共 {total} 张', 'ctl.onAirOther': '正在上屏：来自其他列表的幻灯片', 'ctl.nothingOnAir': '没有上屏内容',
  'banner.rehearsal': '彩排 — 您在这里的任何操作都不会出现在观众屏幕、舞台屏幕或浏览器源上。', 'banner.exit': '退出彩排',
  'banner.rehearsalStage': '彩排 — 舞台屏幕会跟随您的操作。观众屏幕和浏览器源保持不变。', 'banner.stageToo': '舞台屏幕也跟随',
  'pane.preview': '预览 — 未显示在观众屏幕上', 'pane.rehearsal': '彩排 — 观众看不到这里', 'pane.live': '直播中 — 观众现在看到的画面', 'pane.nothing': '直播中 — 没有内容',
  'settings.language': '语言', 'settings.languageHint': '更改操作员窗口的语言。歌词、圣经经文、帮助文章和观众屏幕不会被翻译。',
  'settings.title': '设置', 'settings.general': '常规', 'settings.screens': '屏幕', 'settings.playback': '播放', 'settings.appearance': '外观', 'settings.theme': '主题', 'settings.themeDark': '深色', 'settings.themeLight': '浅色', 'settings.themeSystem': '跟随系统',
  'nav.groupLibrary': '资料库', 'nav.groupMedia': '媒体', 'nav.groupTools': '工具',
  'settings.displays': '显示与输出', 'settings.logo': '标志与水印', 'settings.ccli': '歌曲版权与 CCLI', 'settings.midi': 'MIDI 控制', 'settings.playbackThemes': '播放与主题',
  'mod.overlays': '计时器和消息', 'mod.countdown': '倒计时', 'mod.audience': '观众屏幕', 'mod.stage': '舞台屏幕', 'mod.audienceLayout': '观众屏幕布局', 'mod.stageLayout': '舞台屏幕布局', 'mod.streamLayout': '直播布局', 'mod.motion': '动态循环', 'mod.more': '更多', 'top.unsaved': '有未保存的更改', 'top.search': '搜索歌曲、演示文稿、播放列表…', 'top.playlist': '选择播放列表',
  'ui.pickSong': '从列表中选择一首诗歌，或点“新建诗歌”粘贴歌词。', 'ui.pickService': '从列表中选择一场聚会，或点“新建聚会”来安排。', 'ui.pickPresentation': '从列表中选择演示文稿或模板，或点“新建”。', 'ui.quick': '快速显示', 'ui.timers': '计时器', 'ui.chat': '聊天', 'ui.viewers': '观众', 'ui.camera': '摄像机', 'ui.mic': '麦克风', 'ui.new': '新建', 'ui.newSong': '新建诗歌', 'ui.newService': '新建聚会', 'ui.deleted': '已删除', 'ui.findLyrics': '在线查找歌词', 'ui.searchSongs': '搜索标题、作者、歌词 (Ctrl+F)', 'ui.serviceOrder': '聚会流程', 'ui.services': '聚会', 'ui.sendToStream': '发送到直播',
  // Round 229: asked before the library opens (src/main/libraryQuestion.ts).
  'lib.damaged': 'LeurCast 的资料库文件已损坏', 'lib.badBackup': '无法使用该备份', 'lib.about': '断电后或硬盘出现故障时可能会发生这种情况。诗歌、演示文稿、聚会和设置可以从备份中恢复。您的图片和视频不受影响。损坏的文件会保留在新文件旁边。', 'lib.use': '使用 {date} 的备份', 'lib.choose': '选择备份…', 'lib.chooseTitle': '选择备份', 'lib.file': 'LeurCast 备份', 'lib.empty': '从空的资料库开始', 'lib.quit': '退出'
}
