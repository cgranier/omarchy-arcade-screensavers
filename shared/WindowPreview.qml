import QtQuick
import QtQuick.Window
import QtCore

// Shared native fullscreen / windowed Wayland host (launched via qml6).
// Dynamically mounts any games/<slug>/CanvasHost.qml via --game-qml <path>.
// Supports:
//   --screensaver   Attract mode with hidden cursor, instant exit on mouse/Esc,
//                   and Drop-In Arcade Takeover on Space/Enter ("PLAYER 1 JOINED!").
//   --play          Immediate playable arcade mode.
//   --fullscreen    Launch fullscreen (xdg_toplevel, clean Hyprland keyboard routing).
//   --demo-themes   Cycle Omarchy themes live every 2.8s.
Window {
  id: previewWin
  width: 1280
  height: 720
  visible: false
  title: "Omarchy Arcade Screensaver"
  color: currentPalette.darkerBg

  property string gameQmlUrl: ""
  property bool screensaverMode: false
  property bool playMode: false
  property bool playerJoined: false
  property bool dismissArmed: false
  property bool fullScreenMode: false
  property bool randomMode: false
  property bool demoThemes: false
  property bool debugKeys: false
  property int demoThemeIdx: 0
  property var demoThemeList: ["tokyo-night", "catppuccin-latte", "gruvbox", "everforest", "ethereal", "flexoki-light"]
  property int startStage: 0
  property int startSeed: 0
  property string watchedThemePath: ""
  property string themeNamePath: ""
  property string currentThemeName: ""
  property string lastThemeRaw: ""
  property int paletteRevision: 0
  property var savedScores: ({})
  property var scoreStore: null
  property string hudToastText: ""
  property string hudToastColor: "#7aa2f7"
  property real hudToastOpacity: 0.0

  property var currentPalette: ({
    isLight: false,
    bg: "#1a1b26",
    darkBg: "#13141c",
    darkerBg: "#0e0e14",
    lightBg: "#24283b",
    selection: "#292e42",
    muted: "#414868",
    fg: "#a9b1d6",
    darkFg: "#565f89",
    brightFg: "#c0caf5",
    accent: "#7aa2f7",
    red: "#f7768e",
    brightRed: "#ff7a93",
    yellow: "#e0af68",
    brightYellow: "#ff9e64",
    orange: "#eb927b",
    green: "#9ece6a",
    brightGreen: "#b9f27c",
    cyan: "#449dab",
    brightCyan: "#0db9d7",
    blue: "#7aa2f7",
    magenta: "#ad8ee6",
    brightMagenta: "#bb9af7"
  })

  readonly property var gameCanvas: gameLoader.item

  ArcadeAudio {
    id: arcadeAudio
    bgmTrack: (previewWin.gameCanvas && previewWin.gameCanvas.bgmTrack) ? previewWin.gameCanvas.bgmTrack : "bgm_hypr_blocks.ogg"
    activePlaying: previewWin.playMode || previewWin.playerJoined
  }

  function exitNow() {
    arcadeAudio.stopAll()
    previewWin.visible = false
    previewWin.close()
    Qt.exit(0)
  }

  function requestScreensaverDismiss() {
    if (!screensaverMode || playerJoined || !dismissArmed) return
    exitNow()
  }

  function hexLuminance(hex) {
    var s = String(hex || "").replace("#", "")
    if (s.length !== 6) return 0.1
    return 0.2126 * (parseInt(s.slice(0, 2), 16) / 255)
         + 0.7152 * (parseInt(s.slice(2, 4), 16) / 255)
         + 0.0722 * (parseInt(s.slice(4, 6), 16) / 255)
  }

  function mixHex(hexA, hexB, t) {
    var a = String(hexA || "#000000").replace("#", "")
    var b = String(hexB || "#ffffff").replace("#", "")
    if (a.length !== 6 || b.length !== 6) return hexA
    var r = Math.round(parseInt(a.slice(0, 2), 16) * (1 - t) + parseInt(b.slice(0, 2), 16) * t)
    var g = Math.round(parseInt(a.slice(2, 4), 16) * (1 - t) + parseInt(b.slice(2, 4), 16) * t)
    var bl = Math.round(parseInt(a.slice(4, 6), 16) * (1 - t) + parseInt(b.slice(4, 6), 16) * t)
    function p2(n) { return (n < 16 ? "0" : "") + Math.max(0, Math.min(255, n)).toString(16) }
    return "#" + p2(r) + p2(g) + p2(bl)
  }

  function parseThemeToml(raw) {
    if (!raw || raw === lastThemeRaw) return
    lastThemeRaw = raw
    var lines = String(raw).split("\n")
    var named = Object.create(null)
    var parsedMode = ""
    for (var i = 0; i < lines.length; i++) {
      var mm = lines[i].match(/^\s*mode\s*=\s*["'](dark|light)["']/)
      if (mm) { parsedMode = mm[1]; continue }
      var m = lines[i].match(/^\s*([A-Za-z0-9_-]+)\s*=\s*(?:"(#[0-9A-Fa-f]{6})"|'(#[0-9A-Fa-f]{6})'|(#[0-9A-Fa-f]{6}))(?:\s*(?:#.*)?$)/)
      if (!m) continue
      named[m[1]] = m[2] || m[3] || m[4]
    }
    var bg = named.background || named.color0 || "#1a1b26"
    var fg = named.foreground || named.color7 || "#a9b1d6"
    var isLight = (parsedMode || (hexLuminance(bg) > 0.55 ? "light" : "dark")) === "light"
    var red = named.red || named.color1 || "#f7768e"
    var yellow = named.yellow || named.color3 || "#e0af68"
    var green = named.green || named.color2 || "#9ece6a"
    var cyan = named.cyan || named.color6 || "#449dab"
    var accent = named.accent || named.color4 || "#7aa2f7"
    var magenta = named.magenta || named.color5 || "#ad8ee6"

    currentPalette = {
      isLight: isLight,
      bg: bg,
      darkBg: named.dark_background || mixHex(bg, "#000000", isLight ? 0.04 : 0.22),
      darkerBg: named.darker_background || mixHex(bg, "#000000", isLight ? 0.08 : 0.40),
      lightBg: named.lighter_background || mixHex(bg, fg, isLight ? 0.08 : 0.12),
      selection: named.selection || mixHex(bg, fg, 0.14),
      muted: named.muted || named.color8 || mixHex(bg, fg, 0.35),
      fg: fg,
      darkFg: named.dark_foreground || mixHex(fg, bg, 0.40),
      brightFg: named.bright_foreground || named.color15 || mixHex(fg, isLight ? "#000000" : "#ffffff", 0.25),
      accent: accent,
      red: red,
      brightRed: named.bright_red || named.color9 || red,
      yellow: yellow,
      brightYellow: named.bright_yellow || named.color11 || yellow,
      orange: named.orange || mixHex(red, yellow, 0.5),
      green: green,
      brightGreen: named.bright_green || named.color10 || green,
      cyan: cyan,
      brightCyan: named.bright_cyan || named.color14 || cyan,
      blue: named.blue || named.color4 || accent,
      magenta: magenta,
      brightMagenta: named.bright_magenta || named.color13 || magenta
    }
    paletteRevision += 1
  }

  function loadThemeFile(path, explicitName) {
    if (!path) return
    var xhr = new XMLHttpRequest()
    xhr.open("GET", "file://" + path)
    xhr.onreadystatechange = function() {
      if (xhr.readyState === XMLHttpRequest.DONE && xhr.responseText) {
        parseThemeToml(xhr.responseText)
        if (explicitName) currentThemeName = explicitName
      }
    }
    xhr.send()
  }

  function loadThemeNameFile(path) {
    if (!path) return
    var xhr = new XMLHttpRequest()
    xhr.open("GET", "file://" + path)
    xhr.onreadystatechange = function() {
      if (xhr.readyState === XMLHttpRequest.DONE && xhr.responseText) {
        var n = String(xhr.responseText).replace(/^\s+|\s+$/g, "")
        if (n) currentThemeName = n
      }
    }
    xhr.send()
  }

  function initScoreStore(scoresPath) {
    if (!scoresPath) return
    var iniPath = scoresPath.replace(/\.json$/i, "") + ".ini"
    try {
      var qml = 'import QtCore; Settings { location: ' + JSON.stringify("file://" + iniPath) + ' }'
      scoreStore = Qt.createQmlObject(qml, previewWin, "scoreStore")
      if (scoreStore) {
        var raw = String(scoreStore.value("scoresJson", "{}"))
        if (raw && raw !== "{}") {
          var parsed = JSON.parse(raw)
          if (parsed && typeof parsed === "object") {
            savedScores = parsed
            return
          }
        }
      }
    } catch (e) {}
    loadScoresFile(scoresPath)
  }

  function persistRecord(payloadStr) {
    try {
      var rec = typeof payloadStr === "string" ? JSON.parse(payloadStr) : payloadStr
      if (!rec || typeof rec !== "object") return
      var merged = {}
      if (savedScores && typeof savedScores === "object") {
        var keys = Object.keys(savedScores)
        for (var i = 0; i < keys.length; i++) merged[keys[i]] = savedScores[keys[i]]
      }
      if (rec.code !== undefined && rec.time !== undefined) {
        merged[rec.code] = rec.time
      } else {
        var rkeys = Object.keys(rec)
        for (var j = 0; j < rkeys.length; j++) merged[rkeys[j]] = rec[rkeys[j]]
      }
      savedScores = merged
      if (scoreStore) {
        scoreStore.setValue("scoresJson", JSON.stringify(merged))
        scoreStore.sync()
      }
    } catch (e) {}
  }

  function showHudToast(text, col) {
    hudToastText = text
    hudToastColor = col || currentPalette.accent
    hudToastOpacity = 1.0
    hudToastTimer.restart()
  }

  Timer {
    id: hudToastTimer
    interval: 1200
    repeat: false
    onTriggered: previewWin.hudToastOpacity = 0.0
  }

  function loadScoresFile(path) {
    if (!path) return
    var xhr = new XMLHttpRequest()
    xhr.open("GET", "file://" + path)
    xhr.onreadystatechange = function() {
      if (xhr.readyState === XMLHttpRequest.DONE && xhr.responseText) {
        try {
          var parsed = JSON.parse(xhr.responseText)
          if (parsed && typeof parsed === "object") savedScores = parsed
        } catch (e) {}
      }
    }
    xhr.send()
  }

  Timer {
    running: previewWin.screensaverMode && previewWin.visible
    interval: 450
    repeat: false
    onTriggered: previewWin.dismissArmed = true
  }

  Timer {
    running: !previewWin.demoThemes && previewWin.watchedThemePath.length > 0
    interval: 1500
    repeat: true
    onTriggered: {
      previewWin.loadThemeFile(previewWin.watchedThemePath)
      if (previewWin.themeNamePath) previewWin.loadThemeNameFile(previewWin.themeNamePath)
    }
  }

  Timer {
    running: previewWin.demoThemes
    interval: 2800
    repeat: true
    onTriggered: {
      previewWin.demoThemeIdx = (previewWin.demoThemeIdx + 1) % previewWin.demoThemeList.length
      var tName = previewWin.demoThemeList[previewWin.demoThemeIdx]
      previewWin.loadThemeFile("/usr/share/omarchy/themes/" + tName + "/colors.toml", tName)
    }
  }

  Component.onCompleted: {
    var args = Qt.application.arguments
    var themePath = ""
    var scoresPath = ""
    var gameQml = ""
    for (var i = 0; i < args.length; i++) {
      if (args[i] === "--screensaver") screensaverMode = true
      else if (args[i] === "--play") { playMode = true; playerJoined = true }
      else if (args[i] === "--fullscreen") fullScreenMode = true
      else if (args[i] === "--random") randomMode = true
      else if (args[i] === "--demo-themes") demoThemes = true
      else if (args[i] === "--debug-keys") debugKeys = true
      else if (args[i] === "--game-qml" && i + 1 < args.length) gameQml = args[i + 1]
      else if (args[i] === "--title" && i + 1 < args.length) previewWin.title = args[i + 1]
      else if (args[i] === "--theme-file" && i + 1 < args.length) themePath = args[i + 1]
      else if (args[i] === "--theme-name-file" && i + 1 < args.length) themeNamePath = args[i + 1]
      else if (args[i] === "--scores-file" && i + 1 < args.length) scoresPath = args[i + 1]
      else if (args[i] === "--seed" && i + 1 < args.length) {
        var sd = parseInt(args[i + 1], 10)
        if (!isNaN(sd)) { startSeed = sd; randomMode = true }
      } else if (args[i] === "--stage" && i + 1 < args.length) {
        var st = parseInt(args[i + 1], 10)
        if (!isNaN(st) && st >= 1) startStage = st - 1
      }
    }

    if (demoThemes) {
      var first = demoThemeList[0]
      loadThemeFile("/usr/share/omarchy/themes/" + first + "/colors.toml", first)
    } else if (themePath) {
      watchedThemePath = themePath
      var parts = themePath.split("/")
      var derived = (parts.length >= 2 && parts[parts.length - 2] !== "theme") ? parts[parts.length - 2] : ""
      loadThemeFile(themePath, derived)
      if (!derived && themeNamePath) loadThemeNameFile(themeNamePath)
    }
    if (scoresPath) initScoreStore(scoresPath)
    if (gameQml) {
      gameQmlUrl = gameQml.indexOf("://") >= 0 ? gameQml : ("file://" + gameQml)
    }

    if (fullScreenMode) previewWin.showFullScreen()
    else previewWin.show()
    Qt.callLater(function() { keyRoot.forceActiveFocus() })
  }

  onActiveChanged: {
    if (active) Qt.callLater(function() { keyRoot.forceActiveFocus() })
    else if (gameCanvas) gameCanvas.clearInputs()
  }
  onVisibleChanged: if (visible) Qt.callLater(function() { keyRoot.forceActiveFocus() })
  onActiveFocusItemChanged: {
    if (active && visible && activeFocusItem !== keyRoot) {
      Qt.callLater(function() { keyRoot.forceActiveFocus() })
    }
  }

  Timer {
    running: previewWin.visible && !keyRoot.activeFocus
    interval: 100
    repeat: true
    onTriggered: keyRoot.forceActiveFocus()
  }

  Item {
    id: keyRoot
    anchors.fill: parent
    focus: true
    Keys.priority: Keys.BeforeItem

    Keys.onPressed: function(event) {
      if (previewWin.debugKeys) {
        console.log("[KEY DOWN] key=" + event.key + " text=" + JSON.stringify(event.text) + " repeat=" + event.isAutoRepeat + " joined=" + previewWin.playerJoined)
      }
      if (event.key === Qt.Key_Escape || event.key === Qt.Key_Q) {
        previewWin.exitNow()
        event.accepted = true
        return
      }

      if (!previewWin.gameCanvas) {
        event.accepted = true
        return
      }

      // Screensaver Attract Mode: Space/Enter drops you in as Player 1;
      // any other key dismisses cleanly just like a normal screensaver.
      if (previewWin.screensaverMode && !previewWin.playerJoined) {
        if (!previewWin.dismissArmed) {
          event.accepted = true
          return
        }
        if (event.key === Qt.Key_Space || event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
          previewWin.playerJoined = true
          previewWin.gameCanvas.triggerDropIn()
          event.accepted = true
          return
        }
        previewWin.exitNow()
        event.accepted = true
        return
      }

      if (event.key === Qt.Key_Tab || event.key === Qt.Key_Backtab) {
        if (previewWin.screensaverMode) previewWin.playerJoined = false
        else previewWin.playerJoined = !(previewWin.gameCanvas.gameState && previewWin.gameCanvas.gameState.manualMode)
        if (!previewWin.playerJoined) previewWin.playMode = false
        previewWin.gameCanvas.toggleManualMode()
        event.accepted = true
        return
      }
      if (event.key === Qt.Key_M) {
        var on = arcadeAudio.toggleMute()
        previewWin.showHudToast(on ? "SOUND: ON" : "SOUND: OFF", on ? previewWin.currentPalette.brightGreen : previewWin.currentPalette.muted)
        event.accepted = true
        return
      }
      if (event.key === Qt.Key_R) {
        previewWin.gameCanvas.restartGame()
        event.accepted = true
        return
      }
      if (event.key === Qt.Key_N) {
        previewWin.gameCanvas.nextStage()
        event.accepted = true
        return
      }
      if (event.key === Qt.Key_G) {
        previewWin.gameCanvas.generateRandom(0)
        event.accepted = true
        return
      }
      if (event.key === Qt.Key_I || event.text === "i" || event.text === "I") {
        if (!event.isAutoRepeat) previewWin.gameCanvas.setInput("invertY", true)
        event.accepted = true
        return
      }
      if (event.key >= Qt.Key_1 && event.key <= Qt.Key_7) {
        previewWin.gameCanvas.jumpToStage(event.key - Qt.Key_1)
        event.accepted = true
        return
      }

      // Windowed preview mode: any movement/action key also drops you straight in
      var isPlayKey = (event.key === Qt.Key_Space || event.key === Qt.Key_Return || event.key === Qt.Key_Enter
        || event.key === Qt.Key_Left || event.key === Qt.Key_Right || event.key === Qt.Key_Up || event.key === Qt.Key_Down
        || event.key === Qt.Key_A || event.key === Qt.Key_D || event.key === Qt.Key_W || event.key === Qt.Key_S
        || event.key === Qt.Key_Z || event.key === Qt.Key_X || event.key === Qt.Key_C || event.key === Qt.Key_Shift || event.key === Qt.Key_Slash)
      if (isPlayKey && previewWin.gameCanvas.gameState && !previewWin.gameCanvas.gameState.manualMode) {
        previewWin.playerJoined = true
        previewWin.gameCanvas.triggerDropIn()
      }

      var gc = previewWin.gameCanvas
      if (event.key === Qt.Key_Left || event.key === Qt.Key_A || event.text === "a" || event.text === "A") {
        if (!event.isAutoRepeat) gc.setInput("left", true)
      } else if (event.key === Qt.Key_Right || event.key === Qt.Key_D || event.text === "d" || event.text === "D") {
        if (!event.isAutoRepeat) gc.setInput("right", true)
      } else if (event.key === Qt.Key_Down || event.key === Qt.Key_S || event.text === "s" || event.text === "S") {
        if (!event.isAutoRepeat) gc.setInput("down", true)
      } else if (event.key === Qt.Key_Up || event.key === Qt.Key_W || event.key === Qt.Key_X || event.text === "w" || event.text === "W" || event.text === "x" || event.text === "X") {
        if (!event.isAutoRepeat) { gc.setInput("up", true); gc.setInput("rotCW", true) }
      } else if (event.key === Qt.Key_Z || event.text === "z" || event.text === "Z" || event.key === Qt.Key_Control) {
        if (!event.isAutoRepeat) { gc.setInput("rotCCW", true); gc.setInput("leftShift", true) }
      } else if (event.key === Qt.Key_Slash || event.text === "/") {
        if (!event.isAutoRepeat) gc.setInput("rightShift", true)
      } else if (event.key === Qt.Key_Space) {
        if (!event.isAutoRepeat) gc.setInput("primary", true)
      } else if (event.key === Qt.Key_Shift) {
        if (!event.isAutoRepeat) {
          gc.setInput("hold", true)
          gc.setInput("secondary", true)
          if (event.nativeScanCode === 62) gc.setInput("rightShift", true)
          else gc.setInput("leftShift", true)
        }
      } else if (event.key === Qt.Key_C || event.key === Qt.Key_K || event.text === "c" || event.text === "C") {
        if (!event.isAutoRepeat) { gc.setInput("hold", true); gc.setInput("secondary", true) }
      }
      event.accepted = true
    }

    Keys.onReleased: function(event) {
      if (event.isAutoRepeat) {
        event.accepted = true
        return
      }
      var gc = previewWin.gameCanvas
      if (!gc) {
        event.accepted = true
        return
      }
      if (event.key === Qt.Key_Left || event.key === Qt.Key_A || event.text === "a" || event.text === "A") {
        gc.setInput("left", false)
      }
      if (event.key === Qt.Key_Right || event.key === Qt.Key_D || event.text === "d" || event.text === "D") {
        gc.setInput("right", false)
      }
      if (event.key === Qt.Key_Down || event.key === Qt.Key_S || event.text === "s" || event.text === "S") {
        gc.setInput("down", false)
      }
      if (event.key === Qt.Key_Up || event.key === Qt.Key_W || event.key === Qt.Key_X || event.text === "w" || event.text === "W" || event.text === "x" || event.text === "X") {
        gc.setInput("up", false); gc.setInput("rotCW", false)
      }
      if (event.key === Qt.Key_Z || event.text === "z" || event.text === "Z" || event.key === Qt.Key_Control) {
        gc.setInput("rotCCW", false); gc.setInput("leftShift", false)
      }
      if (event.key === Qt.Key_Slash || event.text === "/") {
        gc.setInput("rightShift", false)
      }
      if (event.key === Qt.Key_Space) {
        gc.setInput("primary", false)
      }
      if (event.key === Qt.Key_Shift) {
        gc.setInput("hold", false); gc.setInput("secondary", false)
        if (event.nativeScanCode === 62) gc.setInput("rightShift", false)
        else gc.setInput("leftShift", false)
      }
      if (event.key === Qt.Key_C || event.key === Qt.Key_K || event.text === "c" || event.text === "C") {
        gc.setInput("hold", false); gc.setInput("secondary", false)
      }
      event.accepted = true
    }

    Loader {
      id: gameLoader
      anchors.fill: parent
      source: previewWin.gameQmlUrl
      onLoaded: {
        if (!item) return
        item.themePalette = Qt.binding(function() { return previewWin.currentPalette })
        item.paletteRevision = Qt.binding(function() { return previewWin.paletteRevision })
        item.themeName = Qt.binding(function() { return previewWin.currentThemeName })
        item.manualMode = previewWin.playMode
        item.randomMode = previewWin.randomMode
        item.initialSeed = previewWin.startSeed
        item.initialStage = previewWin.startStage
        item.savedScores = Qt.binding(function() { return previewWin.savedScores })
        item.sfxTriggered.connect(function(name, extra) { arcadeAudio.playSfx(name) })
        item.recordUpdated.connect(function(payload) { previewWin.persistRecord(payload) })
        if (previewWin.playMode && item.gameState && !item.gameState.manualMode) {
          item.gameState.manualMode = true
        }
      }
    }

    MouseArea {
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: (previewWin.screensaverMode && !previewWin.playerJoined) ? Qt.BlankCursor : Qt.ArrowCursor

      property bool hasAnchor: false
      property real anchorX: 0
      property real anchorY: 0

      onPressed: function(mouse) {
        if (previewWin.screensaverMode && !previewWin.playerJoined) {
          previewWin.requestScreensaverDismiss()
        } else {
          keyRoot.forceActiveFocus()
          if (previewWin.gameCanvas && previewWin.gameCanvas.gameState && previewWin.gameCanvas.gameState.manualMode && previewWin.gameCanvas.engine && previewWin.gameCanvas.engine.setPointer) {
            if (width > 0 && height > 0) {
              previewWin.gameCanvas.setPointer(Math.max(0, Math.min(1, mouse.x / width)), Math.max(0, Math.min(1, mouse.y / height)))
            }
            previewWin.gameCanvas.setInput("primary", true)
          }
        }
      }

      onReleased: {
        if (previewWin.gameCanvas && previewWin.gameCanvas.gameState && previewWin.gameCanvas.gameState.manualMode && previewWin.gameCanvas.engine && previewWin.gameCanvas.engine.setPointer) {
          previewWin.gameCanvas.setInput("primary", false)
        }
      }

      onWheel: previewWin.requestScreensaverDismiss()

      onPositionChanged: function(mouse) {
        if (previewWin.gameCanvas && previewWin.gameCanvas.gameState && previewWin.gameCanvas.gameState.manualMode && width > 0 && height > 0) {
          previewWin.gameCanvas.setPointer(Math.max(0, Math.min(1, mouse.x / width)), Math.max(0, Math.min(1, mouse.y / height)))
        }
        if (!previewWin.screensaverMode || previewWin.playerJoined || !previewWin.dismissArmed) return
        if (!hasAnchor) {
          hasAnchor = true
          anchorX = mouse.x
          anchorY = mouse.y
          return
        }
        var dx = mouse.x - anchorX
        var dy = mouse.y - anchorY
        if (dx * dx + dy * dy > 64) {
          previewWin.requestScreensaverDismiss()
        }
      }
    }

    Rectangle {
      id: hudToast
      anchors.horizontalCenter: parent.horizontalCenter
      anchors.top: parent.top
      anchors.topMargin: Math.round(parent.height * 0.11)
      width: Math.max(180, hudToastLabel.implicitWidth + 32)
      height: 36
      color: previewWin.currentPalette.darkerBg
      border.color: previewWin.hudToastColor
      border.width: 2
      opacity: previewWin.hudToastOpacity * 0.94
      visible: opacity > 0.01
      z: 50

      Behavior on opacity { NumberAnimation { duration: 180 } }

      Text {
        id: hudToastLabel
        anchors.centerIn: parent
        text: previewWin.hudToastText
        color: previewWin.hudToastColor
        font.family: "monospace"
        font.pixelSize: 15
        font.bold: true
      }
    }
  }
}
