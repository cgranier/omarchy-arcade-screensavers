import QtQuick
import QtQuick.Window

// Generic 60fps GPU-scaled pixel-art Canvas host shared by every game in
// omarchy-arcade-screensavers. Renders into a crisp 2x native buffer (~584px
// physical height) and upscales to fullscreen on the GPU with smooth: false.
Item {
  id: root
  clip: true

  // Provided by each game's tiny CanvasHost.qml wrapper
  property var engine: null
  property string bgmTrack: "bgm_hypr_blocks.ogg"

  property var themePalette: ({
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

  property int paletteRevision: 0
  property string themeName: ""
  property bool manualMode: false
  property int initialStage: 0
  property bool randomMode: false
  property int initialSeed: 0
  property var savedScores: ({})

  signal recordUpdated(string scoresJson)
  signal sfxTriggered(string name, int extra)

  property var gameState: null

  readonly property real dpr: (root.Window.window && root.Window.window.devicePixelRatio > 0)
    ? root.Window.window.devicePixelRatio : 1.0
  readonly property real canvasLogicalH: (root.height > 0)
    ? Math.max(1, Math.min(root.height, Math.round(584 / dpr)))
    : 292
  readonly property real canvasLogicalW: (root.width > 0 && root.height > 0)
    ? Math.max(1, Math.round(canvasLogicalH * (root.width / root.height)))
    : 520

  function ensureInitialized() {
    if (gameState || !engine || !engine.createGame) return
    gameState = engine.createGame({
      manualMode: manualMode,
      initialStage: initialStage,
      randomMode: randomMode,
      initialSeed: initialSeed
    })
    if (savedScores && engine.loadSavedScores) engine.loadSavedScores(gameState, savedScores)
    if (themeName && engine.setThemeName) engine.setThemeName(gameState, themeName, false)
    canvas.requestPaint()
  }

  function requestPaint() {
    canvas.requestPaint()
  }

  function setInput(name, active) {
    if (!gameState || !engine || !engine.setInput) return
    engine.setInput(gameState, name, active)
  }

  function setPointer(normX, normY) {
    if (!gameState || !engine || !engine.setPointer) return
    engine.setPointer(gameState, normX, normY !== undefined ? normY : 0.5)
  }

  function clearInputs() {
    if (!gameState || !engine) return
    if (engine.clearInputs) {
      engine.clearInputs(gameState)
    } else if (engine.setInput) {
      var names = ["left", "right", "up", "down", "primary", "secondary", "rotCW", "rotCCW", "hold"]
      for (var i = 0; i < names.length; i++) engine.setInput(gameState, names[i], false)
    }
  }

  function triggerDropIn() {
    if (!gameState || !engine || !engine.triggerDropIn) return
    engine.triggerDropIn(gameState)
    canvas.requestPaint()
  }

  function toggleManualMode() {
    if (!gameState || !engine || !engine.toggleManualMode) return
    engine.toggleManualMode(gameState)
    canvas.requestPaint()
  }

  function restartGame() {
    if (!gameState || !engine || !engine.restartGame) return
    engine.restartGame(gameState)
    canvas.requestPaint()
  }

  function nextStage() {
    if (!gameState || !engine || !engine.nextStage) return
    engine.nextStage(gameState)
    canvas.requestPaint()
  }

  function generateRandom(seed) {
    if (!gameState || !engine || !engine.generateRandom) return
    engine.generateRandom(gameState, seed || 0)
    canvas.requestPaint()
  }

  function jumpToStage(idx) {
    if (!gameState || !engine || !engine.jumpToStage) return
    engine.jumpToStage(gameState, idx)
    canvas.requestPaint()
  }

  function setThemeName(name, announce) {
    if (!gameState || !engine || !engine.setThemeName) return
    engine.setThemeName(gameState, name, !!announce)
    canvas.requestPaint()
  }

  Component.onCompleted: ensureInitialized()
  onEngineChanged: ensureInitialized()
  onPaletteRevisionChanged: canvas.requestPaint()
  onThemeNameChanged: if (gameState && themeName && engine && engine.setThemeName) engine.setThemeName(gameState, themeName, true)
  onSavedScoresChanged: if (gameState && savedScores && engine && engine.loadSavedScores) engine.loadSavedScores(gameState, savedScores)

  Canvas {
    id: canvas
    width: root.canvasLogicalW
    height: root.canvasLogicalH
    smooth: false
    antialiasing: false
    renderStrategy: Canvas.Cooperative

    transform: Scale {
      origin.x: 0
      origin.y: 0
      xScale: canvas.width > 0 ? root.width / canvas.width : 1
      yScale: canvas.height > 0 ? root.height / canvas.height : 1
    }

    onPaint: {
      if (!root.gameState || !root.engine || !root.engine.renderGame) return
      var ctx = getContext("2d")
      root.engine.renderGame(ctx, width, height, root.gameState, root.themePalette)
    }
  }

  FrameAnimation {
    running: root.visible && root.width > 0 && root.height > 0 && root.gameState !== null
    onTriggered: {
      if (!root.gameState || !root.engine || !root.engine.stepGame) return
      root.engine.stepGame(root.gameState, frameTime > 0 ? frameTime : (1 / 60))
      if (root.gameState.sfxQueue && root.gameState.sfxQueue.length > 0) {
        while (root.gameState.sfxQueue.length > 0) {
          var ev = root.gameState.sfxQueue.shift()
          if (ev && ev.name) root.sfxTriggered(ev.name, ev.extra || 0)
        }
      }
      if (root.gameState.newRecordEvent) {
        var payload = root.gameState.newRecordEvent
        root.gameState.newRecordEvent = null
        root.recordUpdated(typeof payload === "string" ? payload : JSON.stringify(payload))
      }
      canvas.requestPaint()
    }
  }
}
