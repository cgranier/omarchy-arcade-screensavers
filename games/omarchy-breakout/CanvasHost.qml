import QtQuick
import "../../shared" as Shared
import "engine/game.js" as Breakout

Shared.ArcadeCanvas {
  bgmTrack: "bgm_arcade.ogg"

  engine: ({
    createGame: Breakout.createGame,
    stepGame: Breakout.stepGame,
    renderGame: Breakout.renderGame,
    setInput: Breakout.setInput,
    setPointer: Breakout.setPointer,
    clearInputs: Breakout.clearInputs,
    triggerDropIn: Breakout.triggerDropIn,
    toggleManualMode: Breakout.toggleManualMode,
    restartGame: Breakout.restartGame,
    nextStage: Breakout.nextStage,
    generateRandom: Breakout.generateRandom,
    jumpToStage: Breakout.jumpToStage,
    setThemeName: Breakout.setThemeName,
    loadSavedScores: Breakout.loadSavedScores
  })
}
